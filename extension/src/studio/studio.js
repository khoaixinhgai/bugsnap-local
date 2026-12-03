/**
 * BugSnap Local — Studio Workspace Controller
 */

import { APP_CONFIG, PRO_FEATURES } from '../shared/config.js';
import {
  buildJsonReport,
  buildSelfContainedHtmlReport,
  formatBugReportText,
  parseBrowserSummary,
} from '../shared/formatters.js';
import {
  activateLicenseKey,
  deactivateLicense,
  getLicenseStatus,
  hasFeatureAccess,
} from '../shared/license.js';
import { slugifyFilename } from '../shared/sanitize.js';
import { getSettings, getSnap, listSnapSummaries, updateSettings, updateSnap } from '../shared/storage.js';
import { BugCanvasEditor } from './canvas-editor.js';

const el = {
  bugTitle: document.getElementById('bug-title'),
  severitySelect: document.getElementById('severity-select'),
  btnTheme: document.getElementById('btn-theme'),
  btnProStatus: document.getElementById('btn-pro-status'),
  btnCopyImg: document.getElementById('btn-copy-img'),
  btnCopyMd: document.getElementById('btn-copy-md'),
  btnCopyMdInline: document.getElementById('btn-copy-md-inline'),
  btnDlPng: document.getElementById('btn-dl-png'),
  btnDlHtml: document.getElementById('btn-dl-html'),
  btnDlJson: document.getElementById('btn-dl-json'),
  btnUndo: document.getElementById('btn-undo'),
  btnRedo: document.getElementById('btn-redo'),
  btnResetCrop: document.getElementById('btn-reset-crop'),
  btnClearDraw: document.getElementById('btn-clear-draw'),
  canvas: document.getElementById('editor-canvas'),
  missingSnap: document.getElementById('missing-snap'),
  canvasMeta: document.getElementById('canvas-meta'),
  blurProTag: document.getElementById('blur-pro-tag'),
  htmlProTag: document.getElementById('html-pro-tag'),
  jsonProTag: document.getElementById('json-pro-tag'),
  templateSelect: document.getElementById('template-select'),
  actualInput: document.getElementById('actual-input'),
  expectedInput: document.getElementById('expected-input'),
  stepsInput: document.getElementById('steps-input'),
  incSteps: document.getElementById('inc-steps'),
  incEnv: document.getElementById('inc-env'),
  incConsole: document.getElementById('inc-console'),
  incNetwork: document.getElementById('inc-network'),
  incPerf: document.getElementById('inc-perf'),
  incStorage: document.getElementById('inc-storage'),
  markdownPreview: document.getElementById('markdown-preview'),
  badgeConsole: document.getElementById('badge-console'),
  badgeNetwork: document.getElementById('badge-network'),
  consoleHint: document.getElementById('console-hint'),
  consoleList: document.getElementById('console-list'),
  consoleSearch: document.getElementById('console-search'),
  networkList: document.getElementById('network-list'),
  envTable: document.getElementById('env-table'),
  brokenImagesBox: document.getElementById('broken-images-box'),
  brokenImagesList: document.getElementById('broken-images-list'),
  storageKeysContent: document.getElementById('storage-keys-content'),
  toast: document.getElementById('toast'),
  textDialog: document.getElementById('text-dialog'),
  textForm: document.getElementById('text-form'),
  calloutTextInput: document.getElementById('callout-text-input'),
  btnCancelText: document.getElementById('btn-cancel-text'),
  btnCancelText2: document.getElementById('btn-cancel-text-2'),
  proDialog: document.getElementById('pro-dialog'),
  proReasonBanner: document.getElementById('pro-reason-banner'),
  btnClosePro: document.getElementById('btn-close-pro'),
  studioProActive: document.getElementById('studio-pro-active'),
  studioProUpgrade: document.getElementById('studio-pro-upgrade'),
  studioProEmail: document.getElementById('studio-pro-email'),
  studioBuyLink: document.getElementById('studio-buy-link'),
  studioLicenseInput: document.getElementById('studio-license-input'),
  studioLicenseFeedback: document.getElementById('studio-license-feedback'),
  btnStudioActivate: document.getElementById('btn-studio-activate'),
  btnStudioDeactivate: document.getElementById('btn-studio-deactivate'),
  btnStudioDone: document.getElementById('btn-studio-done'),
};

let snap = null;
let editor = null;
let isPro = false;
let currentLicense = null;
let consoleFilter = 'all';
let networkFilter = 'all';
let saveTimer = null;
let toastTimer = null;

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2400);
}

function scheduleSave() {
  if (!snap) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await updateSnap(snap);
    } catch (err) {
      console.error('Failed to auto-save snap:', err);
    }
  }, 250);
}

function openProModal(reason = '') {
  el.studioLicenseFeedback.textContent = '';
  el.studioLicenseFeedback.className = 'feedback';
  if (reason && !isPro) {
    el.proReasonBanner.textContent = reason;
    el.proReasonBanner.hidden = false;
  } else {
    el.proReasonBanner.hidden = true;
  }
  el.proDialog.showModal();
}

function applyProUIState() {
  if (isPro) {
    el.btnProStatus.textContent = 'PRO Lifetime';
    el.btnProStatus.classList.add('is-pro');
    el.studioProActive.hidden = false;
    el.studioProUpgrade.hidden = true;
    el.studioProEmail.textContent = currentLicense?.email
      ? `Licensed to ${currentLicense.email}`
      : 'Verified Gumroad License Key';
  } else {
    el.btnProStatus.textContent = `Free · Unlock Pro (${APP_CONFIG.gumroad.priceDisplay})`;
    el.btnProStatus.classList.remove('is-pro');
    el.studioProActive.hidden = true;
    el.studioProUpgrade.hidden = false;
  }

  el.blurProTag.hidden = isPro;
  el.htmlProTag.hidden = isPro;
  el.jsonProTag.hidden = isPro;

  // Update template labels cleanly
  const labels = {
    github: 'GitHub / GitLab Markdown',
    jira: isPro ? 'Jira Wiki Markup' : 'Jira Wiki Markup (PRO)',
    linear: isPro ? 'Linear / Notion Markdown' : 'Linear / Notion Markdown (PRO)',
    slack: isPro ? 'Slack Message' : 'Slack Message (PRO)',
  };
  for (const option of el.templateSelect.options) {
    if (labels[option.value]) option.textContent = labels[option.value];
  }

  refreshMarkdownPreview();
}

function getSelectedSections() {
  return {
    steps: el.incSteps.checked,
    environment: el.incEnv.checked,
    console: el.incConsole.checked,
    network: el.incNetwork.checked,
    performance: el.incPerf.checked,
    storage: el.incStorage.checked,
  };
}

function refreshMarkdownPreview() {
  if (!snap) return;
  const output = formatBugReportText(snap, {
    template: el.templateSelect.value,
    isPro,
    sections: getSelectedSections(),
  });
  el.markdownPreview.textContent = output;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function requestCalloutText() {
  return new Promise((resolve) => {
    el.calloutTextInput.value = '';
    const cleanup = (value) => {
      el.textDialog.close();
      el.textForm.removeEventListener('submit', onSubmit);
      el.btnCancelText.removeEventListener('click', onCancel);
      el.btnCancelText2.removeEventListener('click', onCancel);
      el.textDialog.removeEventListener('cancel', onCancel);
      resolve(value);
    };
    const onSubmit = (e) => {
      e.preventDefault();
      cleanup(el.calloutTextInput.value);
    };
    const onCancel = () => cleanup(null);

    el.textForm.addEventListener('submit', onSubmit);
    el.btnCancelText.addEventListener('click', onCancel);
    el.btnCancelText2.addEventListener('click', onCancel);
    el.textDialog.addEventListener('cancel', onCancel);

    el.textDialog.showModal();
    el.calloutTextInput.focus();
  });
}

function renderConsoleList() {
  if (!snap) return;
  const logs = snap.diagnostics?.consoleLogs || [];
  const query = el.consoleSearch.value.trim().toLowerCase();

  el.consoleHint.hidden = snap.diagnostics?.recorderActive || logs.length > 0;
  el.consoleList.replaceChildren();

  const filtered = logs.filter((item) => {
    if (consoleFilter !== 'all' && item.level !== consoleFilter) return false;
    if (query && !`${item.message} ${item.stack}`.toLowerCase().includes(query)) return false;
    return true;
  });

  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = logs.length === 0 ? 'No console logs captured on this snap.' : 'No logs match current filter.';
    el.consoleList.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const card = document.createElement('div');
    card.className = `log-card lvl-${item.level || 'log'}`;

    const head = document.createElement('div');
    head.className = 'log-card-head';

    const pill = document.createElement('span');
    pill.className = `lvl-pill ${item.level === 'error' ? 'error' : item.level === 'warn' ? 'warn' : 'info'}`;
    pill.textContent = item.level || 'log';

    const time = document.createElement('span');
    time.className = 'muted mono';
    time.textContent = (item.timestamp || '').slice(11, 19);

    head.append(pill, time);

    const body = document.createElement('pre');
    body.className = 'log-body';
    body.textContent = item.stack ? `${item.message}\n${item.stack}` : item.message;

    card.append(head, body);
    el.consoleList.appendChild(card);
  }
}

function renderNetworkList() {
  if (!snap) return;
  const logs = snap.diagnostics?.networkLogs || [];
  el.networkList.replaceChildren();

  const filtered = logs.filter((item) => {
    const failed = !item.ok || (item.status >= 400 && item.status < 600);
    if (networkFilter === 'failed') return failed;
    if (networkFilter === 'slow') return (item.durationMs || 0) >= 1000;
    return true;
  });

  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent =
      logs.length === 0
        ? 'No network requests recorded. Use "Record Logs" in the popup to inspect API calls.'
        : 'No requests match this filter.';
    el.networkList.appendChild(empty);
    return;
  }

  for (const req of filtered) {
    const failed = !req.ok || (req.status >= 400 && req.status < 600);
    const card = document.createElement('div');
    card.className = `log-card ${failed ? 'lvl-error' : ''}`;

    const head = document.createElement('div');
    head.className = 'log-card-head';

    const left = document.createElement('div');
    const methodSpan = document.createElement('strong');
    methodSpan.className = 'mono';
    methodSpan.textContent = `${req.method || 'GET'} `;

    const statusPill = document.createElement('span');
    statusPill.className = `lvl-pill ${failed ? 'error' : 'ok'}`;
    statusPill.textContent = req.status ? String(req.status) : 'NET_ERR';
    left.append(methodSpan, statusPill);

    const dur = document.createElement('span');
    dur.className = 'muted mono';
    dur.textContent = `${req.durationMs ?? 0}ms`;

    head.append(left, dur);

    const urlPre = document.createElement('pre');
    urlPre.className = 'log-body';
    urlPre.textContent = req.responseSnippet ? `${req.url}\n↳ ${req.responseSnippet}` : req.url;

    card.append(head, urlPre);
    el.networkList.appendChild(card);
  }
}

function renderEnvironmentTab() {
  if (!snap) return;
  const env = snap.environment || {};
  const perf = snap.performance || {};
  const diag = snap.diagnostics || {};

  const rows = [
    ['Page URL', env.url || 'N/A'],
    ['Page Title', env.title || 'N/A'],
    ['Browser / OS', parseBrowserSummary(env.userAgent, env.platform)],
    ['Viewport', `${env.viewportWidth || 0} × ${env.viewportHeight || 0} (DPR ${env.devicePixelRatio || 1})`],
    ['Screen', `${env.screenWidth || 0} × ${env.screenHeight || 0}`],
    ['Timezone / Language', `${env.timezone || '—'} · ${env.language || '—'}`],
    ['Captured At', snap.createdAt || env.capturedAt || ''],
    [
      'Performance',
      `TTFB ${perf.ttfbMs ?? '—'}ms · DOM Ready ${perf.domContentLoadedMs ?? '—'}ms · Load ${perf.loadEventMs ?? '—'}ms`,
    ],
  ];

  el.envTable.replaceChildren();
  for (const [label, value] of rows) {
    const wrap = document.createElement('div');
    wrap.className = 'env-row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.className = label === 'Page URL' || label === 'Performance' ? 'mono' : '';
    dd.textContent = value;
    wrap.append(dt, dd);
    el.envTable.appendChild(wrap);
  }

  const broken = diag.brokenImages || [];
  if (broken.length > 0) {
    el.brokenImagesBox.hidden = false;
    el.brokenImagesList.replaceChildren();
    for (const src of broken) {
      const li = document.createElement('li');
      li.textContent = src;
      el.brokenImagesList.appendChild(li);
    }
  } else {
    el.brokenImagesBox.hidden = true;
  }

  const ls = diag.storageInventory?.localStorageKeys || [];
  const ss = diag.storageInventory?.sessionStorageKeys || [];
  el.storageKeysContent.textContent =
    ls.length === 0 && ss.length === 0
      ? 'No storage keys detected.'
      : `localStorage (${ls.length}): ${ls.join(', ') || 'none'} | sessionStorage (${ss.length}): ${ss.join(', ') || 'none'}`;
}

function selectTool(toolName) {
  if (toolName === 'blur' && !hasFeatureAccess(PRO_FEATURES.BLUR_REDACT, isPro)) {
    openProModal('Blur / Pixelate Redaction is a Pro feature. Unlock lifetime Pro ($9) to redact sensitive PII, tokens, and customer emails.');
    return;
  }
  editor?.setTool(toolName);
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === toolName);
  });
}

function bindEvents() {
  // Title, severity & editable report fields
  el.bugTitle.addEventListener('input', () => {
    if (!snap) return;
    snap.title = el.bugTitle.value;
    document.title = `${snap.title || 'BugSnap Studio'} — BugSnap Local`;
    refreshMarkdownPreview();
    scheduleSave();
  });

  el.severitySelect.addEventListener('change', () => {
    if (!snap) return;
    snap.severity = el.severitySelect.value;
    refreshMarkdownPreview();
    scheduleSave();
  });

  el.actualInput.addEventListener('input', () => {
    if (!snap) return;
    snap.actualBehavior = el.actualInput.value;
    refreshMarkdownPreview();
    scheduleSave();
  });

  el.expectedInput.addEventListener('input', () => {
    if (!snap) return;
    snap.expectedBehavior = el.expectedInput.value;
    refreshMarkdownPreview();
    scheduleSave();
  });

  el.stepsInput.addEventListener('input', () => {
    if (!snap) return;
    snap.reproSteps = el.stepsInput.value
      .split('\n')
      .map((l) => l.replace(/^\d+\.\s*/, '').trim())
      .filter(Boolean);
    refreshMarkdownPreview();
    scheduleSave();
  });

  // Template selector with Pro gate
  el.templateSelect.addEventListener('change', async () => {
    const val = el.templateSelect.value;
    if (val !== 'github' && !hasFeatureAccess(PRO_FEATURES.MULTI_TEMPLATES, isPro)) {
      el.templateSelect.value = 'github';
      openProModal('Jira Wiki, Linear/Notion, and Slack output templates unlock with BugSnap Local Pro ($9 lifetime).');
      return;
    }
    await updateSettings({ defaultTemplate: val });
    refreshMarkdownPreview();
  });

  // Section checkboxes
  for (const cb of [el.incSteps, el.incEnv, el.incConsole, el.incNetwork, el.incPerf, el.incStorage]) {
    cb.addEventListener('change', refreshMarkdownPreview);
  }

  // Theme toggle
  el.btnTheme.addEventListener('click', async () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    await updateSettings({ theme: next });
  });

  // Drawing tools
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => selectTool(btn.dataset.tool));
  });

  document.querySelectorAll('.swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      editor?.setColor(btn.dataset.color);
    });
  });

  document.querySelectorAll('.size-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.size-btn').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      editor?.setStrokeWidth(Number(btn.dataset.size));
    });
  });

  el.btnUndo.addEventListener('click', () => editor?.undo());
  el.btnRedo.addEventListener('click', () => editor?.redo());
  el.btnClearDraw.addEventListener('click', () => editor?.clearAnnotations());
  el.btnResetCrop.addEventListener('click', () => {
    editor?.resetCrop();
    el.btnResetCrop.hidden = true;
  });

  // Keyboard shortcuts (ignore when typing in inputs/textareas)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) editor?.redo();
      else editor?.undo();
      return;
    }

    const keyMap = { a: 'arrow', r: 'rect', n: 'step', t: 'text', p: 'pen', b: 'blur', c: 'crop' };
    const mapped = keyMap[e.key.toLowerCase()];
    if (mapped) {
      e.preventDefault();
      selectTool(mapped);
    }
  });

  // Copy Markdown
  const handleCopyMarkdown = async () => {
    if (!snap) return;
    const text = formatBugReportText(snap, {
      template: el.templateSelect.value,
      isPro,
      sections: getSelectedSections(),
    });
    await navigator.clipboard.writeText(text);
    showToast('Bug report copied to clipboard! Paste straight into your issue tracker.');
  };
  el.btnCopyMd.addEventListener('click', handleCopyMarkdown);
  el.btnCopyMdInline.addEventListener('click', handleCopyMarkdown);

  // Copy Annotated PNG
  el.btnCopyImg.addEventListener('click', async () => {
    if (!editor) return;
    try {
      const blob = await editor.toPngBlob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Annotated screenshot copied! Press Cmd/Ctrl+V to paste.');
    } catch {
      showToast('Clipboard image copy blocked by browser — downloading PNG instead.');
      const blob = await editor.toPngBlob();
      triggerDownload(blob, `${slugifyFilename(snap?.title)}.png`);
    }
  });

  // Download PNG
  el.btnDlPng.addEventListener('click', async () => {
    if (!editor || !snap) return;
    const blob = await editor.toPngBlob();
    triggerDownload(blob, `${slugifyFilename(snap.title)}.png`);
    showToast('PNG downloaded locally.');
  });

  // Export Offline HTML (Pro)
  el.btnDlHtml.addEventListener('click', () => {
    if (!snap || !editor) return;
    if (!hasFeatureAccess(PRO_FEATURES.HTML_EXPORT, isPro)) {
      openProModal('Self-contained Offline HTML Reports unlock with Pro ($9 lifetime). Share 1 single file with screenshot + filterable Console & Network logs!');
      return;
    }
    const imgDataUrl = editor.toPngDataUrl();
    const html = buildSelfContainedHtmlReport(snap, imgDataUrl);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, `${slugifyFilename(snap.title)}-report.html`);
    showToast('Self-contained HTML report exported!');
  });

  // Export JSON (Pro)
  el.btnDlJson.addEventListener('click', () => {
    if (!snap) return;
    if (!hasFeatureAccess(PRO_FEATURES.JSON_EXPORT, isPro)) {
      openProModal('Structured JSON Bundle export unlocks with Pro ($9 lifetime).');
      return;
    }
    const json = buildJsonReport(snap, false);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, `${slugifyFilename(snap.title)}-report.json`);
    showToast('JSON report exported!');
  });

  // Tabs
  document.querySelectorAll('.tab[data-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      document.querySelectorAll('.tab[data-tab]').forEach((t) => {
        const active = t.dataset.tab === target;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-panel').forEach((panel) => {
        const active = panel.id === `panel-${target}`;
        panel.hidden = !active;
        panel.classList.toggle('active', active);
      });
    });
  });

  // Console filters
  document.querySelectorAll('[data-cfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      consoleFilter = btn.dataset.cfilter;
      document.querySelectorAll('[data-cfilter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderConsoleList();
    });
  });
  el.consoleSearch.addEventListener('input', renderConsoleList);

  // Network filters
  document.querySelectorAll('[data-nfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      networkFilter = btn.dataset.nfilter;
      document.querySelectorAll('[data-nfilter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderNetworkList();
    });
  });

  // Pro License Modal
  el.btnProStatus.addEventListener('click', () => openProModal(''));
  el.btnClosePro.addEventListener('click', () => el.proDialog.close());
  el.btnStudioDone.addEventListener('click', () => el.proDialog.close());
  el.proDialog.addEventListener('click', (e) => {
    if (e.target === el.proDialog) el.proDialog.close();
  });

  el.btnStudioActivate.addEventListener('click', async () => {
    const key = el.studioLicenseInput.value.trim();
    el.btnStudioActivate.disabled = true;
    el.studioLicenseFeedback.className = 'feedback';
    el.studioLicenseFeedback.textContent = 'Verifying key with Gumroad…';

    const res = await activateLicenseKey(key);
    el.btnStudioActivate.disabled = false;

    if (res.valid) {
      isPro = true;
      currentLicense = res.license;
      el.studioLicenseInput.value = '';
      el.studioLicenseFeedback.className = 'feedback ok';
      el.studioLicenseFeedback.textContent = 'Pro Lifetime unlocked!';
      applyProUIState();
      showToast('BugSnap Local Pro unlocked!');
    } else {
      el.studioLicenseFeedback.className = 'feedback err';
      el.studioLicenseFeedback.textContent = res.error || 'Invalid license key.';
    }
  });

  el.btnStudioDeactivate.addEventListener('click', async () => {
    await deactivateLicense();
    isPro = false;
    currentLicense = null;
    if (el.templateSelect.value !== 'github') el.templateSelect.value = 'github';
    applyProUIState();
    showToast('License removed from this browser.');
  });
}

async function init() {
  el.studioBuyLink.href = APP_CONFIG.gumroad.checkoutUrl;
  el.studioBuyLink.textContent = `Buy Lifetime Pro — ${APP_CONFIG.gumroad.priceDisplay}`;

  const [settings, licenseStatus] = await Promise.all([getSettings(), getLicenseStatus()]);
  if (settings.theme === 'light') {
    document.documentElement.dataset.theme = 'light';
  }
  isPro = Boolean(licenseStatus.isPro);
  currentLicense = licenseStatus.license;

  const params = new URLSearchParams(window.location.search);
  let snapId = params.get('snap');
  const initialTool = params.get('tool') || 'arrow';

  if (!snapId) {
    const summaries = await listSnapSummaries();
    snapId = summaries[0]?.id || null;
  }

  snap = snapId ? await getSnap(snapId) : null;

  bindEvents();

  if (!snap) {
    el.canvas.hidden = true;
    el.missingSnap.hidden = false;
    applyProUIState();
    return;
  }

  document.title = `${snap.title || 'BugSnap Studio'} — BugSnap Local`;
  el.bugTitle.value = snap.title || '';
  el.severitySelect.value = snap.severity || 'medium';
  el.actualInput.value = snap.actualBehavior || '';
  el.expectedInput.value = snap.expectedBehavior || '';
  el.stepsInput.value = (snap.reproSteps || []).join('\n');

  if (isPro && settings.defaultTemplate) {
    el.templateSelect.value = settings.defaultTemplate;
  }

  const errCount = snap.diagnostics?.consoleErrors?.length || 0;
  const failedNetCount = snap.diagnostics?.failedNetwork?.length || 0;
  el.badgeConsole.textContent = String(snap.diagnostics?.consoleLogs?.length || 0);
  el.badgeConsole.classList.toggle('has-errors', errCount > 0);
  el.badgeNetwork.textContent = String(snap.diagnostics?.networkLogs?.length || 0);
  el.badgeNetwork.classList.toggle('has-errors', failedNetCount > 0);

  el.canvasMeta.textContent = `${snap.environment?.viewportWidth || 0}×${snap.environment?.viewportHeight || 0} · ${errCount} console err · ${failedNetCount} failed req · 100% local`;

  editor = new BugCanvasEditor(el.canvas, {
    onRequestText: requestCalloutText,
    onChange: ({ annotations, cropRect }) => {
      snap.annotations = annotations;
      snap.cropRect = cropRect;
      el.btnResetCrop.hidden = !cropRect;
      scheduleSave();
    },
  });

  await editor.load(snap.screenshotDataUrl, snap.annotations || [], snap.cropRect || null);
  el.btnResetCrop.hidden = !snap.cropRect;
  selectTool(initialTool);

  renderConsoleList();
  renderNetworkList();
  renderEnvironmentTab();
  applyProUIState();
}

init();
