/**
 * BugSnap Local — Storage Layer
 *
 * Uses chrome.storage.local exclusively (never chrome.storage.sync) so zero
 * screenshots, logs, or metadata ever leave the user's device.
 * Ephemeral per-tab recording flags live in chrome.storage.session.
 */

import { APP_CONFIG } from './config.js';

const KEYS = Object.freeze({
  SNAPS_INDEX: 'bugsnap_snaps_index',
  SNAP_PREFIX: 'bugsnap_snap_',
  SETTINGS: 'bugsnap_settings',
  LICENSE: 'bugsnap_license',
  RECORDING_TABS: 'bugsnap_recording_tabs',
});

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark', // 'dark' | 'light'
  defaultTemplate: 'github', // 'github' | 'jira' | 'gitlab' | 'linear' | 'slack'
  maskSecrets: true,
  includeStorageKeys: true,
  includePerformance: true,
});

/**
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function getSettings() {
  const result = await chrome.storage.local.get(KEYS.SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(result[KEYS.SETTINGS] || {}) };
}

/**
 * @param {Partial<typeof DEFAULT_SETTINGS>} patch
 */
export async function updateSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [KEYS.SETTINGS]: next });
  return next;
}

/**
 * Saves a captured bug snap into local storage and enforces Free/Pro history limits.
 * @param {object} snap
 * @param {boolean} isPro
 */
export async function saveSnap(snap, isPro = false) {
  const maxSnaps = isPro
    ? APP_CONFIG.limits.proMaxHistorySnaps
    : APP_CONFIG.limits.freeMaxHistorySnaps;

  const { [KEYS.SNAPS_INDEX]: index = [] } = await chrome.storage.local.get(KEYS.SNAPS_INDEX);

  const summary = {
    id: snap.id,
    title: snap.title,
    url: snap.environment?.url || '',
    createdAt: snap.createdAt,
    severity: snap.severity || 'medium',
    errorCount: snap.diagnostics?.consoleErrors?.length || 0,
    failedNetworkCount: snap.diagnostics?.failedNetwork?.length || 0,
  };

  const filtered = index.filter((item) => item.id !== snap.id);
  const nextIndex = [summary, ...filtered];
  const overflow = nextIndex.slice(maxSnaps);
  const trimmedIndex = nextIndex.slice(0, maxSnaps);

  await chrome.storage.local.set({
    [`${KEYS.SNAP_PREFIX}${snap.id}`]: snap,
    [KEYS.SNAPS_INDEX]: trimmedIndex,
  });

  if (overflow.length > 0) {
    const keysToRemove = overflow.map((item) => `${KEYS.SNAP_PREFIX}${item.id}`);
    await chrome.storage.local.remove(keysToRemove);
  }

  return summary;
}

/**
 * Updates an existing snap's editable metadata/annotations without reordering history.
 * @param {object} snap
 */
export async function updateSnap(snap) {
  const { [KEYS.SNAPS_INDEX]: index = [] } = await chrome.storage.local.get(KEYS.SNAPS_INDEX);
  const nextIndex = index.map((item) =>
    item.id === snap.id
      ? {
          ...item,
          title: snap.title,
          severity: snap.severity || item.severity,
        }
      : item
  );

  await chrome.storage.local.set({
    [`${KEYS.SNAP_PREFIX}${snap.id}`]: snap,
    [KEYS.SNAPS_INDEX]: nextIndex,
  });
}

/**
 * @param {string} id
 */
export async function getSnap(id) {
  if (!id) return null;
  const key = `${KEYS.SNAP_PREFIX}${id}`;
  const result = await chrome.storage.local.get(key);
  return result[key] || null;
}

/**
 * @returns {Promise<Array<object>>}
 */
export async function listSnapSummaries() {
  const result = await chrome.storage.local.get(KEYS.SNAPS_INDEX);
  return Array.isArray(result[KEYS.SNAPS_INDEX]) ? result[KEYS.SNAPS_INDEX] : [];
}

/**
 * @param {string} id
 */
export async function deleteSnap(id) {
  const index = await listSnapSummaries();
  const nextIndex = index.filter((item) => item.id !== id);
  await chrome.storage.local.set({ [KEYS.SNAPS_INDEX]: nextIndex });
  await chrome.storage.local.remove(`${KEYS.SNAP_PREFIX}${id}`);
}

export async function clearAllSnaps() {
  const index = await listSnapSummaries();
  const keys = index.map((item) => `${KEYS.SNAP_PREFIX}${item.id}`);
  keys.push(KEYS.SNAPS_INDEX);
  await chrome.storage.local.remove(keys);
}

/**
 * License cache helpers
 */
export async function getStoredLicense() {
  const result = await chrome.storage.local.get(KEYS.LICENSE);
  return result[KEYS.LICENSE] || null;
}

export async function saveStoredLicense(licenseRecord) {
  await chrome.storage.local.set({ [KEYS.LICENSE]: licenseRecord });
}

export async function clearStoredLicense() {
  await chrome.storage.local.remove(KEYS.LICENSE);
}

/**
 * Ephemeral session tracking for tabs currently running the live log recorder.
 */
export async function getRecordingTabs() {
  if (!chrome.storage?.session) return {};
  const result = await chrome.storage.session.get(KEYS.RECORDING_TABS);
  return result[KEYS.RECORDING_TABS] || {};
}

export async function setTabRecording(tabId, isRecording) {
  if (!chrome.storage?.session) return;
  const tabs = await getRecordingTabs();
  if (isRecording) {
    tabs[String(tabId)] = { startedAt: Date.now() };
  } else {
    delete tabs[String(tabId)];
  }
  await chrome.storage.session.set({ [KEYS.RECORDING_TABS]: tabs });
}

export async function isTabRecording(tabId) {
  const tabs = await getRecordingTabs();
  return Boolean(tabs[String(tabId)]);
}
