/**
 * BugSnap Local — Manifest V3 Service Worker
 *
 * Stateless design: all persistent state lives in chrome.storage.local / chrome.storage.session.
 */

import { captureBugOnTab, startRecordingOnTab, stopRecordingOnTab } from '../shared/capture.js';
import { setTabRecording } from '../shared/storage.js';

const CONTEXT_MENU_SNAP = 'bugsnap-snap-page';
const CONTEXT_MENU_RECORD = 'bugsnap-record-tab';

async function setupContextMenus() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CONTEXT_MENU_SNAP,
      title: 'Snap Bug with BugSnap Local',
      contexts: ['page', 'image', 'selection', 'link'],
    });
    chrome.contextMenus.create({
      id: CONTEXT_MENU_RECORD,
      title: 'Start Recording Console & Network Logs',
      contexts: ['page'],
    });
  } catch (err) {
    console.error('BugSnap context menu setup error:', err);
  }
}

async function flashBadge(tabId, text, color) {
  try {
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
  } catch {
    // Tab may no longer exist
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await setupContextMenus();
});

chrome.runtime.onStartup.addListener(async () => {
  await setupContextMenus();
});

// Keyboard shortcut: Alt+Shift+B -> instant capture
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'snap-bug') return;
  try {
    let activeTab = tab;
    if (!activeTab) {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tabs[0];
    }
    if (!activeTab) return;
    await captureBugOnTab(activeTab);
  } catch (err) {
    console.error('BugSnap shortcut capture failed:', err);
    if (tab?.id) {
      await flashBadge(tab.id, 'ERR', '#ef4444');
    }
  }
});

// Context menu actions (always provide clear user feedback!)
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || typeof tab.id !== 'number') return;

  if (info.menuItemId === CONTEXT_MENU_SNAP) {
    try {
      await captureBugOnTab(tab);
    } catch (err) {
      console.error('BugSnap context menu capture failed:', err);
      await flashBadge(tab.id, 'ERR', '#ef4444');
    }
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_RECORD) {
    try {
      await startRecordingOnTab(tab.id);
    } catch (err) {
      console.error('BugSnap context menu record failed:', err);
      await flashBadge(tab.id, 'ERR', '#ef4444');
    }
  }
});

// Clean up session recording state when a tab closes or reloads to a fresh document
chrome.tabs.onRemoved.addListener(async (tabId) => {
  await setTabRecording(tabId, false);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    await setTabRecording(tabId, false);
    try {
      await chrome.action.setBadgeText({ tabId, text: '' });
    } catch {
      // ignore
    }
  }
});

// Runtime messaging bridge (if needed by extension views)
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === 'STOP_RECORDING' && typeof message.tabId === 'number') {
        await stopRecordingOnTab(message.tabId);
        sendResponse({ ok: true });
        return;
      }
      sendResponse({ ok: false, error: 'Unknown message type' });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Action failed' });
    }
  })();
  return true;
});
