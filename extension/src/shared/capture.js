/**
 * BugSnap Local — Core Capture & Diagnostics Collector
 *
 * Works from both the popup and the background service worker during activeTab gestures.
 */

import { getLicenseStatus } from './license.js';
import { maskSensitiveText, sanitizeUrl, truncateText } from './sanitize.js';
import { getSettings, saveSnap, setTabRecording } from './storage.js';

const RESTRICTED_PROTOCOLS = ['chrome:', 'chrome-extension:', 'edge:', 'about:', 'devtools:', 'view-source:'];

export function isRestrictedUrl(url) {
  if (!url) return false;
  if (RESTRICTED_PROTOCOLS.some((proto) => url.startsWith(proto))) return true;
  if (url.startsWith('https://chromewebstore.google.com') || url.startsWith('https://chrome.google.com/webstore')) {
    return true;
  }
  return false;
}

/**
 * Self-contained function executed inside the active tab's MAIN world.
 * Must NOT reference any outer closures!
 */
function collectPageDiagnosticsInMainWorld() {
  const safeString = (val) => (val == null ? '' : String(val));

  // 1. Environment metadata
  const env = {
    url: window.location.href,
    title: document.title || window.location.hostname || 'Untitled Page',
    referrer: document.referrer || '',
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    screenWidth: window.screen?.width || 0,
    screenHeight: window.screen?.height || 0,
    devicePixelRatio: Number((window.devicePixelRatio || 1).toFixed(2)),
    scrollX: Math.round(window.scrollX || 0),
    scrollY: Math.round(window.scrollY || 0),
    userAgent: navigator.userAgent,
    language: navigator.language || '',
    platform: navigator.userAgentData?.platform || navigator.platform || '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    readyState: document.readyState,
    capturedAt: new Date().toISOString(),
  };

  // 2. Navigation & performance timings
  let performanceSummary = {
    ttfbMs: null,
    domContentLoadedMs: null,
    loadEventMs: null,
    transferSizeKb: null,
  };
  try {
    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries && navEntries.length > 0) {
      const nav = navEntries[0];
      performanceSummary = {
        ttfbMs: nav.responseStart > 0 ? Math.round(nav.responseStart - nav.requestStart) : null,
        domContentLoadedMs: nav.domContentLoadedEventEnd > 0 ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadEventMs: nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null,
        transferSizeKb: typeof nav.transferSize === 'number' ? Number((nav.transferSize / 1024).toFixed(1)) : null,
      };
    }
  } catch {
    // ignore
  }

  // 3. Retroactive Resource Timing scan (catches HTTP 4xx/5xx & slow >1000ms requests even without pre-recording!)
  const perfNetworkEntries = [];
  try {
    const resources = performance.getEntriesByType('resource') || [];
    const recent = resources.slice(-100);
    for (const r of recent) {
      const status = typeof r.responseStatus === 'number' ? r.responseStatus : null;
      const durationMs = Math.round(r.duration || 0);
      const isFailed = status !== null && status >= 400;
      const isSlow = durationMs >= 1000;
      if (isFailed || isSlow || r.initiatorType === 'fetch' || r.initiatorType === 'xmlhttprequest') {
        perfNetworkEntries.push({
          source: `perf:${r.initiatorType || 'resource'}`,
          method: 'GET',
          url: safeString(r.name),
          status: status ?? 0,
          statusText: isFailed ? `HTTP ${status}` : status ? 'OK' : 'CORS/Opaque',
          ok: !isFailed,
          durationMs,
          error: isFailed ? `HTTP ${status} (${r.initiatorType})` : '',
          responseSnippet: '',
          timestamp: new Date(performance.timeOrigin + (r.startTime || 0)).toISOString(),
        });
      }
    }
  } catch {
    // ignore
  }

  // 4. Broken images & Storage key inventory (names ONLY — never values!)
  const brokenImages = [];
  try {
    const imgs = document.querySelectorAll('img');
    for (const img of imgs) {
      if (img.complete && img.naturalWidth === 0 && img.src) {
        brokenImages.push(img.src.slice(0, 240));
        if (brokenImages.length >= 20) break;
      }
    }
  } catch {
    // ignore
  }

  let localStorageKeys = [];
  let sessionStorageKeys = [];
  try {
    localStorageKeys = Object.keys(window.localStorage).slice(0, 60);
  } catch {
    // blocked by cross-origin/sandbox
  }
  try {
    sessionStorageKeys = Object.keys(window.sessionStorage).slice(0, 60);
  } catch {
    // ignore
  }

  // 5. Pull live recorder buffer if previously armed on this tab
  const recorder = window.__BUGSNAP_LOCAL_RECORDER__;
  const recorderActive = Boolean(recorder?.installed && recorder?.active);
  const consoleLogs = recorder?.consoleLogs ? recorder.consoleLogs.slice() : [];
  const recordedNetwork = recorder?.networkLogs ? recorder.networkLogs.slice() : [];
  const breadcrumbs = recorder?.breadcrumbs ? recorder.breadcrumbs.slice() : [];

  return {
    environment: env,
    performance: performanceSummary,
    recorderActive,
    consoleLogs,
    recordedNetwork,
    perfNetworkEntries,
    breadcrumbs,
    brokenImages,
    storageInventory: {
      localStorageKeys,
      sessionStorageKeys,
    },
  };
}

/**
 * Starts the live MAIN-world diagnostic recorder on the active tab.
 * @param {number} tabId
 */
export async function startRecordingOnTab(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    files: ['src/injected/recorder.js'],
  });
  await setTabRecording(tabId, true);
  await chrome.action.setBadgeText({ tabId, text: 'REC' });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#ef4444' });
}

/**
 * Stops the live recorder on a tab without losing collected logs.
 * @param {number} tabId
 */
export async function stopRecordingOnTab(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        if (window.__BUGSNAP_LOCAL_RECORDER__) {
          window.__BUGSNAP_LOCAL_RECORDER__.active = false;
        }
      },
    });
  } catch {
    // Tab may have navigated or closed
  }
  await setTabRecording(tabId, false);
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
  } catch {
    // Tab closed
  }
}

/**
 * Merges recorded fetch/XHR entries with retroactive performance resource entries,
 * deduplicating overlapping URLs and applying optional secret masking.
 */
function buildDiagnostics(raw, maskSecrets) {
  const cleanUrl = (u) => (maskSecrets ? sanitizeUrl(u) : u);
  const cleanText = (t) => (maskSecrets ? maskSensitiveText(t) : t);

  const consoleLogs = (raw.consoleLogs || []).map((entry) => ({
    level: entry.level || 'log',
    message: cleanText(entry.message || ''),
    stack: cleanText(entry.stack || ''),
    timestamp: entry.timestamp || new Date().toISOString(),
  }));

  const consoleErrors = consoleLogs.filter((c) => c.level === 'error');
  const consoleWarnings = consoleLogs.filter((c) => c.level === 'warn');

  const seenUrls = new Set();
  const networkLogs = [];

  for (const item of raw.recordedNetwork || []) {
    const url = cleanUrl(item.url || '');
    seenUrls.add(`${url}|${item.status}`);
    networkLogs.push({
      ...item,
      url,
      error: cleanText(item.error || ''),
      responseSnippet: cleanText(item.responseSnippet || ''),
    });
  }

  for (const item of raw.perfNetworkEntries || []) {
    const url = cleanUrl(item.url || '');
    const sig = `${url}|${item.status}`;
    if (seenUrls.has(sig)) continue;
    seenUrls.add(sig);
    networkLogs.push({
      ...item,
      url,
    });
  }

  const failedNetwork = networkLogs.filter((n) => !n.ok || (n.status >= 400 && n.status < 600));
  const slowNetwork = networkLogs.filter((n) => n.durationMs >= 1000);

  const breadcrumbs = (raw.breadcrumbs || []).map((b) => ({
    ...b,
    description: cleanText(b.description || ''),
    url: cleanUrl(b.url || ''),
  }));

  const brokenImages = (raw.brokenImages || []).map(cleanUrl);

  return {
    recorderActive: Boolean(raw.recorderActive),
    consoleLogs,
    consoleErrors,
    consoleWarnings,
    networkLogs,
    failedNetwork,
    slowNetwork,
    breadcrumbs,
    brokenImages,
    storageInventory: raw.storageInventory || { localStorageKeys: [], sessionStorageKeys: [] },
  };
}

/**
 * Generates a smart default bug title from captured errors or page title.
 */
function suggestBugTitle(environment, diagnostics) {
  const firstError = diagnostics.consoleErrors[0];
  if (firstError?.message) {
    const firstLine = firstError.message.split('\n')[0].replace(/^\[Uncaught\]\s*/, '');
    return truncateText(firstLine, 72);
  }
  const firstFailedNet = diagnostics.failedNetwork[0];
  if (firstFailedNet) {
    try {
      const path = new URL(firstFailedNet.url).pathname;
      return truncateText(
        `${firstFailedNet.method} ${path} failed (${firstFailedNet.status || 'Network Error'})`,
        72
      );
    } catch {
      return truncateText(`Network request failed (${firstFailedNet.status || 'Error'})`, 72);
    }
  }
  return truncateText(`Bug on ${environment.title || 'Page'}`, 72);
}

/**
 * Captures the active tab's screenshot + diagnostics, saves locally, and opens BugSnap Studio.
 * @param {chrome.tabs.Tab} tab
 * @param {{ initialTool?: string }} [options]
 */
export async function captureBugOnTab(tab, options = {}) {
  if (!tab || typeof tab.id !== 'number') {
    throw new Error('No active browser tab found.');
  }

  if (isRestrictedUrl(tab.url)) {
    throw new Error(
      'Chrome restricts extensions on internal browser pages (chrome://, Web Store). Switch to any regular webpage and snap again.'
    );
  }

  // 1. Capture visible tab screenshot immediately while activeTab gesture is hot
  const screenshotDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: 'png',
  });

  // 2. Collect diagnostics from MAIN world
  let rawDiagnostics = null;
  try {
    const execResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: collectPageDiagnosticsInMainWorld,
    });
    rawDiagnostics = execResults?.[0]?.result || null;
  } catch (err) {
    // Graceful degradation if page blocks scripting (e.g., PDF viewer)
    rawDiagnostics = {
      environment: {
        url: tab.url || '',
        title: tab.title || 'Captured Tab',
        viewportWidth: tab.width || 0,
        viewportHeight: tab.height || 0,
        screenWidth: 0,
        screenHeight: 0,
        devicePixelRatio: 1,
        userAgent: navigator.userAgent,
        language: navigator.language || '',
        platform: '',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        readyState: 'unknown',
        capturedAt: new Date().toISOString(),
      },
      performance: {},
      recorderActive: false,
      consoleLogs: [],
      recordedNetwork: [],
      perfNetworkEntries: [],
      breadcrumbs: [],
      brokenImages: [],
      storageInventory: { localStorageKeys: [], sessionStorageKeys: [] },
      collectionWarning: err?.message || 'Diagnostics script could not inspect this document.',
    };
  }

  const [settings, licenseStatus] = await Promise.all([getSettings(), getLicenseStatus()]);
  const maskSecrets = settings.maskSecrets !== false;

  const environment = {
    ...rawDiagnostics.environment,
    url: maskSecrets
      ? sanitizeUrl(rawDiagnostics.environment?.url || tab.url || '')
      : rawDiagnostics.environment?.url || tab.url || '',
    referrer: maskSecrets
      ? sanitizeUrl(rawDiagnostics.environment?.referrer || '')
      : rawDiagnostics.environment?.referrer || '',
  };

  const diagnostics = buildDiagnostics(rawDiagnostics, maskSecrets);
  const snapId = `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const defaultSteps =
    diagnostics.breadcrumbs.length > 0
      ? diagnostics.breadcrumbs.map((b) => b.description)
      : [`Open ${environment.url || 'the affected page'}`, 'Observe the issue shown in the screenshot'];

  const snap = {
    id: snapId,
    createdAt: new Date().toISOString(),
    title: suggestBugTitle(environment, diagnostics),
    severity: diagnostics.consoleErrors.length > 0 || diagnostics.failedNetwork.length > 0 ? 'high' : 'medium',
    expectedBehavior: '',
    actualBehavior: '',
    reproSteps: defaultSteps,
    screenshotDataUrl,
    annotations: [],
    cropRect: null,
    environment,
    performance: rawDiagnostics.performance || {},
    diagnostics,
    collectionWarning: rawDiagnostics.collectionWarning || '',
  };

  await saveSnap(snap, licenseStatus.isPro);

  const query = new URLSearchParams({ snap: snapId });
  if (options.initialTool) {
    query.set('tool', options.initialTool);
  }
  const studioUrl = chrome.runtime.getURL(`src/studio/studio.html?${query.toString()}`);
  await chrome.tabs.create({ url: studioUrl });

  return snap;
}
