import { DEFAULT_SETTINGS } from './config.js';
import { generateAutonomousQuip, runLocalTextPrompt, runLocalVisionPrompt } from './ai/ai-brain.js';

let activeTabId = null;
let lastYRatio = 0.72;
let lastHopAt = 0;

async function ensureOffscreenDocument() {
  if (!chrome.offscreen) return false;
  try {
    const offscreenUrl = chrome.runtime.getURL('offscreen.html');
    if (typeof chrome.runtime.getContexts === 'function') {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [offscreenUrl]
      });
      if (contexts.length > 0) return true;
    }
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['WORKERS'],
      justification: 'Run embedded quantized local LLM and local PDF parser.'
    });
    return true;
  } catch (err) {
    if (String(err?.message || '').includes('Only a single offscreen')) return true;
    return false;
  }
}

async function bootAll() {
  const existing = await chrome.storage.local.get('pawplySettings');
  if (!existing?.pawplySettings || existing.pawplySettings.settingsVersion !== DEFAULT_SETTINGS.settingsVersion) {
    await chrome.storage.local.set({ pawplySettings: DEFAULT_SETTINGS });
  }
  await ensureOffscreenDocument();
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_LLM_WARMUP' }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(() => { bootAll(); });
chrome.runtime.onStartup.addListener(() => { bootAll(); });

function isTabInDnd(settings, tabId) {
  if (!settings) return false;
  if (settings.dnd) return true;
  return Boolean(tabId && Array.isArray(settings.dndTabIds) && settings.dndTabIds.includes(tabId));
}

// Clicking extension icon summons/toggles the bottom dock & pet portal (or wakes a DND-silenced tab)
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  const stored = await chrome.storage.local.get('pawplySettings');
  const cur = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}) };
  const wasTabDnd = Array.isArray(cur.dndTabIds) && cur.dndTabIds.includes(tab.id);
  const nextDndTabIds = wasTabDnd
    ? cur.dndTabIds.filter((id) => id !== tab.id)
    : (Array.isArray(cur.dndTabIds) ? cur.dndTabIds : []);

  const next = {
    ...cur,
    enabled: true,
    dnd: wasTabDnd ? false : cur.dnd,
    dndTabIds: nextDndTabIds,
    dockOpen: wasTabDnd ? true : !cur.dockOpen
  };
  await chrome.storage.local.set({ pawplySettings: next });
  chrome.tabs.sendMessage(tab.id, {
    type: 'PAWPLY_UPDATE_SETTINGS',
    payload: next
  }).catch(() => {});
  if (next.dockOpen && !isTabInDnd(next, tab.id)) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'PAWPLY_PORTAL_ENTER',
      payload: { fromDock: true, text: wasTabDnd ? 'back!' : 'im here!' }
    }).catch(() => {});
  }
});

// Prune closed tabs from per-tab DND list
chrome.tabs.onRemoved.addListener(async (closedTabId) => {
  const stored = await chrome.storage.local.get('pawplySettings');
  const cur = stored?.pawplySettings;
  if (!Array.isArray(cur?.dndTabIds) || !cur.dndTabIds.includes(closedTabId)) return;
  await chrome.storage.local.set({
    pawplySettings: {
      ...cur,
      dndTabIds: cur.dndTabIds.filter((id) => id !== closedTabId)
    }
  });
});

// Single-portal cross-tab hopping (skips tabs marked Do Not Disturb)
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const prevTabId = activeTabId;
  activeTabId = tabId;

  const now = Date.now();
  if (now - lastHopAt < 500) return;
  lastHopAt = now;

  const stored = await chrome.storage.local.get('pawplySettings');
  const settings = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}) };
  if (!settings.enabled || !settings.followAcrossTabs) return;

  const targetIsDnd = isTabInDnd(settings, tabId);
  const prevIsDnd = isTabInDnd(settings, prevTabId);

  if (prevTabId && prevTabId !== tabId && !prevIsDnd) {
    try {
      const exitRes = await chrome.tabs.sendMessage(prevTabId, {
        type: 'PAWPLY_PORTAL_EXIT',
        payload: { side: 'right' }
      });
      if (typeof exitRes?.yRatio === 'number') lastYRatio = exitRes.yRatio;
    } catch (_) {}
  }

  // Never come onto DND-selected tabs
  if (targetIsDnd) return;

  const targetTab = await chrome.tabs.get(tabId).catch(() => null);
  if (targetTab?.status === 'complete') {
    chrome.tabs.sendMessage(tabId, {
      type: 'PAWPLY_PORTAL_ENTER',
      payload: { side: 'left', yRatio: lastYRatio, text: 'new tab!' }
    }).catch(() => {});
  }
});

const WORKFLOW_TTL_MS = 90000;

async function saveWorkflowForTab(tabId, steps, priorResults = [], totalSteps = 0) {
  if (!tabId || !Array.isArray(steps) || steps.length === 0) return;
  const { pawplyWorkflows = {} } = await chrome.storage.local.get('pawplyWorkflows');
  const now = Date.now();
  // Prune expired entries
  for (const [k, v] of Object.entries(pawplyWorkflows)) {
    if (!v || now - (v.savedAt || 0) > WORKFLOW_TTL_MS) delete pawplyWorkflows[k];
  }
  pawplyWorkflows[String(tabId)] = {
    steps,
    priorResults,
    totalSteps: totalSteps || steps.length,
    savedAt: now
  };
  await chrome.storage.local.set({ pawplyWorkflows });
}

async function clearWorkflowForTab(tabId) {
  if (!tabId) return;
  const { pawplyWorkflows = {} } = await chrome.storage.local.get('pawplyWorkflows');
  if (pawplyWorkflows[String(tabId)]) {
    delete pawplyWorkflows[String(tabId)];
    await chrome.storage.local.set({ pawplyWorkflows });
  }
}

async function consumeWorkflowForTab(tabId) {
  if (!tabId) return null;
  const { pawplyWorkflows = {} } = await chrome.storage.local.get('pawplyWorkflows');
  const entry = pawplyWorkflows[String(tabId)];
  if (!entry) return null;
  delete pawplyWorkflows[String(tabId)];
  await chrome.storage.local.set({ pawplyWorkflows });
  if (Date.now() - (entry.savedAt || 0) > WORKFLOW_TTL_MS) return null;
  return entry;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'PAWPLY_ENSURE_OFFSCREEN') {
    ensureOffscreenDocument().then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg?.type === 'PAWPLY_OPEN_URL') {
    (async () => {
      const { url, newTab, pendingSteps, priorResults, totalSteps } = msg.payload || {};
      if (!url) {
        sendResponse({ ok: false, error: 'Missing URL' });
        return;
      }
      const senderTabId = sender?.tab?.id;
      if (newTab || !senderTabId) {
        const created = await chrome.tabs.create({ url, active: true });
        if (created?.id && pendingSteps?.length) {
          await saveWorkflowForTab(created.id, pendingSteps, priorResults, totalSteps);
        }
        sendResponse({ ok: true, tabId: created?.id || null });
      } else {
        if (pendingSteps?.length) {
          await saveWorkflowForTab(senderTabId, pendingSteps, priorResults, totalSteps);
        }
        await chrome.tabs.update(senderTabId, { url });
        sendResponse({ ok: true, tabId: senderTabId });
      }
    })().catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (msg?.type === 'PAWPLY_SAVE_WORKFLOW') {
    const tabId = sender?.tab?.id;
    const { pendingSteps, priorResults, totalSteps } = msg.payload || {};
    saveWorkflowForTab(tabId, pendingSteps, priorResults, totalSteps)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_CLEAR_WORKFLOW') {
    clearWorkflowForTab(sender?.tab?.id)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_CONSUME_WORKFLOW') {
    consumeWorkflowForTab(sender?.tab?.id)
      .then((workflow) => sendResponse({ ok: true, workflow }))
      .catch(() => sendResponse({ ok: false, workflow: null }));
    return true;
  }

  if (msg?.type === 'PAWPLY_GET_MY_TAB') {
    (async () => {
      const tabId = sender?.tab?.id || null;
      const stored = await chrome.storage.local.get('pawplySettings');
      const settings = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}) };
      sendResponse({
        ok: true,
        tabId,
        isDnd: isTabInDnd(settings, tabId),
        dndTabIds: Array.isArray(settings.dndTabIds) ? settings.dndTabIds : []
      });
    })().catch(() => sendResponse({ ok: false, tabId: null, isDnd: false, dndTabIds: [] }));
    return true;
  }

  if (msg?.type === 'PAWPLY_TOGGLE_TAB_DND') {
    (async () => {
      const targetTabId = msg.payload?.tabId || sender?.tab?.id;
      if (!targetTabId) { sendResponse({ ok: false }); return; }
      const stored = await chrome.storage.local.get('pawplySettings');
      const cur = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}) };
      const existing = Array.isArray(cur.dndTabIds) ? [...cur.dndTabIds] : [];
      const idx = existing.indexOf(targetTabId);
      const nextIsDnd = typeof msg.payload?.force === 'boolean' ? msg.payload.force : idx === -1;

      if (nextIsDnd && idx === -1) existing.push(targetTabId);
      else if (!nextIsDnd && idx !== -1) existing.splice(idx, 1);

      const next = { ...cur, dndTabIds: existing };
      await chrome.storage.local.set({ pawplySettings: next });

      chrome.tabs.sendMessage(targetTabId, {
        type: 'PAWPLY_UPDATE_SETTINGS',
        payload: next
      }).catch(() => {});

      if (nextIsDnd) {
        chrome.tabs.sendMessage(targetTabId, {
          type: 'PAWPLY_PORTAL_EXIT',
          payload: { side: 'right' }
        }).catch(() => {});
      }

      sendResponse({ ok: true, tabId: targetTabId, isDnd: nextIsDnd, dndTabIds: existing });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_LIST_TABS') {
    (async () => {
      const [tabs, stored] = await Promise.all([
        chrome.tabs.query({ currentWindow: true }),
        chrome.storage.local.get('pawplySettings')
      ]);
      const cur = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}) };
      const dndSet = new Set(Array.isArray(cur.dndTabIds) ? cur.dndTabIds : []);
      const items = tabs
        .filter((t) => t.id && t.url && !t.url.startsWith('chrome://') && !t.url.startsWith('chrome-extension://pawply-internal'))
        .map((t) => ({
          id: t.id,
          index: t.index,
          windowId: t.windowId,
          active: Boolean(t.active),
          title: (t.title || t.url || 'Tab').slice(0, 56),
          url: t.url,
          isDnd: dndSet.has(t.id),
          isJobTab: /linkedin\.com\/jobs|indeed\.com|greenhouse\.io|lever\.co|myworkdayjobs|wellfound\.com|glassdoor|naukri\.com|demo\.html/i.test(t.url)
        }));
      sendResponse({ ok: true, tabs: items, globalDnd: Boolean(cur.dnd) });
    })().catch(() => sendResponse({ ok: false, tabs: [] }));
    return true;
  }

  if (msg?.type === 'PAWPLY_SWITCH_TAB') {
    (async () => {
      const { tabId } = msg.payload || {};
      if (!tabId) { sendResponse({ ok: false }); return; }
      const tab = await chrome.tabs.update(tabId, { active: true });
      if (tab?.windowId) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      sendResponse({ ok: true, tabId });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_CYCLE_TAB') {
    (async () => {
      const dir = msg.payload?.dir || 'next';
      const [tabs, stored] = await Promise.all([
        chrome.tabs.query({ currentWindow: true }),
        chrome.storage.local.get('pawplySettings')
      ]);
      const dndSet = new Set(Array.isArray(stored?.pawplySettings?.dndTabIds) ? stored.pawplySettings.dndTabIds : []);
      const allowedTabs = tabs.filter((t) => !dndSet.has(t.id) || t.active);
      if (!allowedTabs.length) { sendResponse({ ok: false }); return; }
      const curIdx = allowedTabs.findIndex((t) => t.id === sender?.tab?.id || t.active);
      let target = null;
      if (dir === 'job') {
        target = allowedTabs.find((t) => t.id !== sender?.tab?.id && /linkedin\.com\/jobs|indeed\.com|greenhouse\.io|lever\.co|myworkdayjobs|wellfound\.com|glassdoor|naukri\.com|demo\.html/i.test(t.url || ''));
      }
      if (!target) {
        const step = dir === 'prev' ? -1 : 1;
        target = allowedTabs[(curIdx + step + allowedTabs.length) % allowedTabs.length];
      }
      if (!target?.id) { sendResponse({ ok: false }); return; }
      await chrome.tabs.update(target.id, { active: true });
      sendResponse({ ok: true, tabId: target.id, title: target.title || target.url });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_LAUNCH_DND_AUTOMATION') {
    (async () => {
      const { url, pendingSteps, priorResults, totalSteps } = msg.payload || {};
      if (!url) { sendResponse({ ok: false, error: 'Missing URL' }); return; }
      // Launch dedicated unfocused background tab so user's current tab & focus stay undisturbed
      const bgTab = await chrome.tabs.create({ url, active: false });
      if (bgTab?.id && pendingSteps?.length) {
        await saveWorkflowForTab(bgTab.id, pendingSteps, priorResults || [], totalSteps || pendingSteps.length);
      }
      sendResponse({ ok: true, tabId: bgTab?.id || null });
    })().catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (msg?.type === 'PAWPLY_ASK_AI_QUIP') {
    (async () => {
      await ensureOffscreenDocument();
      const res = await generateAutonomousQuip(msg.payload || {});
      sendResponse(res);
    })();
    return true;
  }

  if (msg?.type === 'PAWPLY_RUN_CHAT_PROMPT') {
    (async () => {
      await ensureOffscreenDocument();
      const res = await runLocalTextPrompt(msg.payload || {});
      sendResponse(res);
    })();
    return true;
  }

  if (msg?.type === 'PAWPLY_SKIP_AD_MAIN') {
    (async () => {
      const tabId = sender?.tab?.id;
      if (!tabId || !chrome.scripting?.executeScript) {
        sendResponse({ ok: false });
        return;
      }
      const res = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: () => {
          let acted = false;
          const player = document.querySelector('#movie_player, .html5-video-player');
          if (player && typeof player.skipAd === 'function') {
            try { player.skipAd(); acted = true; } catch (_) {}
          }
          const adPlayer = document.querySelector('.html5-video-player.ad-showing');
          if (adPlayer) {
            const vid = adPlayer.querySelector('video');
            if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
              try {
                vid.currentTime = Math.max(0, vid.duration - 0.05);
                acted = true;
              } catch (_) {}
            }
          }
          const btns = document.querySelectorAll('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button, button[aria-label*="Skip" i]');
          for (const b of btns) {
            try { b.click(); acted = true; } catch (_) {}
          }
          return acted;
        }
      });
      sendResponse({ ok: Boolean(res?.[0]?.result) });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'PAWPLY_ANALYZE_IMAGE_AI') {
    (async () => {
      await ensureOffscreenDocument();
      const res = await runLocalVisionPrompt(msg.payload || {});
      sendResponse(res);
    })();
    return true;
  }

  if (msg?.type === 'PAWPLY_DOWNLOAD_IMAGE') {
    (async () => {
      const { url, filename } = msg.payload || {};
      if (!url || !chrome.downloads?.download) {
        sendResponse({ ok: false, error: 'downloads_unavailable' });
        return;
      }
      const cleanName = String(filename || 'furrypals-image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
      const downloadId = await chrome.downloads.download({
        url,
        filename: cleanName,
        saveAs: false
      });
      sendResponse({ ok: Boolean(downloadId), downloadId });
    })().catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (msg?.type === 'PAWPLY_NOTIFY') {
    (async () => {
      const { title = 'Pawply', message = 'New update spotted.' } = msg.payload || {};
      if (!chrome.notifications?.create) {
        sendResponse({ ok: false, error: 'notifications_unavailable' });
        return;
      }
      await chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: String(title).slice(0, 80),
        message: String(message).slice(0, 220),
        priority: 1
      });
      sendResponse({ ok: true });
    })().catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
});
