/**
 * BugSnap Local — Popup Controller
 */

import { captureBugOnTab, isRestrictedUrl, startRecordingOnTab, stopRecordingOnTab } from '../shared/capture.js';
import { APP_CONFIG } from '../shared/config.js';
import { activateLicenseKey, deactivateLicense, getLicenseStatus } from '../shared/license.js';
import {
  clearAllSnaps,
  deleteSnap,
  getSettings,
  isTabRecording,
  listSnapSummaries,
  updateSettings,
} from '../shared/storage.js';

const el = {
  tierBtn: document.getElementById('tier-btn'),
  errorBanner: document.getElementById('error-banner'),
  infoBanner: document.getElementById('info-banner'),
  btnSnap: document.getElementById('btn-snap'),
  btnCrop: document.getElementById('btn-crop'),
  btnRecord: document.getElementById('btn-record'),
  recordLabel: document.getElementById('record-label'),
  snapsList: document.getElementById('snaps-list'),
  emptyState: document.getElementById('empty-state'),
  historyQuota: document.getElementById('history-quota'),
  btnClearAll: document.getElementById('btn-clear-all'),
  toggleMask: document.getElementById('toggle-mask'),
  licenseDialog: document.getElementById('license-dialog'),
  btnCloseLicense: document.getElementById('btn-close-license'),
  proActiveView: document.getElementById('pro-active-view'),
  proUpgradeView: document.getElementById('pro-upgrade-view'),
  proEmailLabel: document.getElementById('pro-email-label'),
  gumroadBuyLink: document.getElementById('gumroad-buy-link'),
  licenseKeyInput: document.getElementById('license-key-input'),
  licenseFeedback: document.getElementById('license-feedback'),
  btnActivateKey: document.getElementById('btn-activate-key'),
  btnDeactivate: document.getElementById('btn-deactivate'),
  btnDonePro: document.getElementById('btn-done-pro'),
};

let activeTab = null;
let currentIsPro = false;
let currentRecording = false;

function showBanner(type, message) {
  el.errorBanner.hidden = true;
  el.infoBanner.hidden = true;
  if (!message) return;
  const target = type === 'error' ? el.errorBanner : el.infoBanner;
  target.textContent = message;
  target.hidden = false;
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function renderRecordButton() {
  el.btnRecord.classList.toggle('recording', currentRecording);
  el.btnRecord.setAttribute('aria-pressed', String(currentRecording));
  el.recordLabel.textContent = currentRecording ? 'Recording… (Stop)' : 'Record Logs';
}

function renderTierUI(licenseStatus) {
  currentIsPro = Boolean(licenseStatus.isPro);
  if (currentIsPro) {
    el.tierBtn.textContent = 'PRO Lifetime';
    el.tierBtn.classList.add('is-pro');
    el.proActiveView.hidden = false;
    el.proUpgradeView.hidden = true;
    el.proEmailLabel.textContent = licenseStatus.license?.email
      ? `Licensed to ${licenseStatus.license.email}`
      : 'Verified Gumroad License Key';
  } else {
    el.tierBtn.textContent = 'Free · Upgrade';
    el.tierBtn.classList.remove('is-pro');
    el.proActiveView.hidden = true;
    el.proUpgradeView.hidden = false;
  }
}

async function renderSnapsList() {
  const snaps = await listSnapSummaries();
  const maxSnaps = currentIsPro
    ? APP_CONFIG.limits.proMaxHistorySnaps
    : APP_CONFIG.limits.freeMaxHistorySnaps;

  el.historyQuota.textContent = `${snaps.length} / ${maxSnaps}`;
  el.btnClearAll.hidden = snaps.length === 0;
  el.emptyState.hidden = snaps.length > 0;
  el.snapsList.replaceChildren();

  for (const item of snaps) {
    const li = document.createElement('li');
    li.className = 'snap-item';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'snap-open-btn';
    openBtn.addEventListener('click', async () => {
      const studioUrl = chrome.runtime.getURL(`src/studio/studio.html?snap=${encodeURIComponent(item.id)}`);
      await chrome.tabs.create({ url: studioUrl });
      window.close();
    });

    const titleSpan = document.createElement('span');
    titleSpan.className = 'snap-title';
    titleSpan.textContent = item.title || 'Untitled Bug Snap';

    const metaDiv = document.createElement('div');
    metaDiv.className = 'snap-meta';

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatRelativeTime(item.createdAt);
    metaDiv.appendChild(timeSpan);

    if (item.errorCount > 0) {
      const errSpan = document.createElement('span');
      errSpan.className = 'err-chip';
      errSpan.textContent = `· ${item.errorCount} err`;
      metaDiv.appendChild(errSpan);
    }
    if (item.failedNetworkCount > 0) {
      const netSpan = document.createElement('span');
      netSpan.className = 'err-chip';
      netSpan.textContent = `· ${item.failedNetworkCount} net`;
      metaDiv.appendChild(netSpan);
    }

    openBtn.append(titleSpan, metaDiv);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'snap-del-btn';
    delBtn.title = 'Delete local snap';
    delBtn.setAttribute('aria-label', 'Delete snap');
    delBtn.textContent = '×';
    delBtn.addEventListener('click', async () => {
      await deleteSnap(item.id);
      await renderSnapsList();
    });

    li.append(openBtn, delBtn);
    el.snapsList.appendChild(li);
  }
}

async function triggerSnap(initialTool = '') {
  showBanner('', '');
  el.btnSnap.disabled = true;
  el.btnCrop.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('Could not find active tab.');
    await captureBugOnTab(tab, { initialTool });
    window.close();
  } catch (err) {
    showBanner('error', err?.message || 'Failed to capture this tab.');
  } finally {
    el.btnSnap.disabled = false;
    el.btnCrop.disabled = false;
  }
}

async function handleToggleRecord() {
  showBanner('', '');
  if (!activeTab || typeof activeTab.id !== 'number') {
    showBanner('error', 'No active tab detected.');
    return;
  }
  if (isRestrictedUrl(activeTab.url)) {
    showBanner('error', 'Cannot record logs on internal Chrome pages. Open any normal website first.');
    return;
  }

  try {
    if (currentRecording) {
      await stopRecordingOnTab(activeTab.id);
      currentRecording = false;
      renderRecordButton();
      showBanner('info', 'Recording paused. Collected logs stay ready until you Snap Bug.');
    } else {
      await startRecordingOnTab(activeTab.id);
      currentRecording = true;
      renderRecordButton();
      showBanner('info', 'Recording live Console, Network & Steps on this tab! Reproduce your bug, then Snap.');
    }
  } catch (err) {
    showBanner('error', err?.message || 'Could not start log recorder on this page.');
  }
}

async function init() {
  el.gumroadBuyLink.href = APP_CONFIG.gumroad.checkoutUrl;
  el.gumroadBuyLink.textContent = `Get Lifetime Pro — ${APP_CONFIG.gumroad.priceDisplay}`;

  const [[tab], settings, licenseStatus] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    getSettings(),
    getLicenseStatus(),
  ]);

  activeTab = tab || null;
  el.toggleMask.checked = settings.maskSecrets !== false;
  renderTierUI(licenseStatus);

  if (activeTab && typeof activeTab.id === 'number') {
    currentRecording = await isTabRecording(activeTab.id);
    renderRecordButton();
  }

  await renderSnapsList();

  // Bind UI events
  el.btnSnap.addEventListener('click', () => triggerSnap(''));
  el.btnCrop.addEventListener('click', () => triggerSnap('crop'));
  el.btnRecord.addEventListener('click', handleToggleRecord);

  el.btnClearAll.addEventListener('click', async () => {
    await clearAllSnaps();
    await renderSnapsList();
  });

  el.toggleMask.addEventListener('change', async () => {
    await updateSettings({ maskSecrets: el.toggleMask.checked });
  });

  // License dialog wiring
  el.tierBtn.addEventListener('click', () => {
    el.licenseFeedback.textContent = '';
    el.licenseFeedback.className = 'feedback';
    el.licenseDialog.showModal();
  });

  el.btnCloseLicense.addEventListener('click', () => el.licenseDialog.close());
  el.btnDonePro.addEventListener('click', () => el.licenseDialog.close());
  el.licenseDialog.addEventListener('click', (event) => {
    if (event.target === el.licenseDialog) el.licenseDialog.close();
  });

  el.btnActivateKey.addEventListener('click', async () => {
    const key = el.licenseKeyInput.value.trim();
    el.btnActivateKey.disabled = true;
    el.licenseFeedback.className = 'feedback';
    el.licenseFeedback.textContent = 'Verifying license with Gumroad…';

    const res = await activateLicenseKey(key);
    el.btnActivateKey.disabled = false;

    if (res.valid) {
      el.licenseFeedback.className = 'feedback ok';
      el.licenseFeedback.textContent = 'Pro Lifetime unlocked!';
      el.licenseKeyInput.value = '';
      renderTierUI({ isPro: true, license: res.license });
      await renderSnapsList();
    } else {
      el.licenseFeedback.className = 'feedback err';
      el.licenseFeedback.textContent = res.error || 'Invalid license key.';
    }
  });

  el.btnDeactivate.addEventListener('click', async () => {
    await deactivateLicense();
    renderTierUI({ isPro: false, license: null });
    await renderSnapsList();
  });
}

init();
