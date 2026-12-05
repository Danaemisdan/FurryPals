// Hierarchical Website Knowledge Taxonomy, Categorized Obstacle Engine,
// Message Scanner, and Smart Contextual + LLM Reply Synthesizer.

import { sanitizeLLMResponse } from '../ai/ai-brain.js';

function isNodeVisible(el, ignoreHost) {
  if (!el || !el.isConnected) return false;
  if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) return false;
  try {
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 10 && r.height >= 10 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  } catch (_) {
    return false;
  }
}

function getElLabel(el) {
  if (!el) return '';
  return String(
    el.getAttribute?.('aria-label') ||
    el.innerText ||
    el.textContent ||
    el.value ||
    el.title ||
    ''
  ).replace(/\s+/g, ' ').trim();
}

// =============================================================================
// LAYER 1: BASE CATEGORY CAPABILITIES (Inherited by Domains & Sub-Surfaces)
// =============================================================================
export const SITE_CATEGORIES = {
  video_media: {
    categoryId: 'video_media',
    label: 'Video & Streaming',
    capabilities: { ads: true, media: true, popups: true, shorts: false, replies: false, jobs: false },
    adSelectors: [
      '.ytp-skip-ad-button',
      '.ytp-ad-skip-button',
      '.ytp-ad-skip-button-modern',
      '.ytp-ad-skip-button-container button',
      'button.ytp-ad-overlay-close-button',
      '.ytp-ad-overlay-close-button',
      '[id^="skip-button"] button',
      '[class*="skip-ad" i] button',
      'button[class*="skip" i]'
    ],
    defaultLoops: ['youtube_chill_loop'],
    suggestedActions: [
      { id: 'skip_ad_now', label: 'Skip Ad Now' },
      { id: 'toggle_skip_ads', label: 'Auto-Skip Ads', watcher: true },
      { id: 'clear_popup_now', label: 'Clear Nag Popup' },
      { id: 'media_toggle', label: 'Play / Pause' }
    ]
  },
  short_form_feed: {
    categoryId: 'short_form_feed',
    label: 'Short-Form Video Feed',
    parentCategory: 'video_media',
    capabilities: { ads: true, media: true, popups: true, shorts: true, replies: false, jobs: false },
    nextShortSelectors: [
      '#navigation-button-down button',
      'button[aria-label*="Next video" i]',
      'button[aria-label*="Next short" i]',
      'button[aria-label="Next"]',
      '[data-e2e="arrow-right"]',
      '[class*="down" i] button[aria-label*="next" i]'
    ],
    defaultLoops: ['youtube_chill_loop'],
    suggestedActions: [
      { id: 'toggle_shorts_loop', label: 'Auto-Scroll Shorts', loop: true },
      { id: 'toggle_skip_ads', label: 'Auto-Skip Ads', watcher: true },
      { id: 'clear_popup_now', label: 'Clear Popups' },
      { id: 'media_toggle', label: 'Play / Pause' }
    ]
  },
  messaging_inbox: {
    categoryId: 'messaging_inbox',
    label: 'Messaging & Inbox',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: true, jobs: false },
    threadRowSelectors: [
      '.msg-conversation-listitem',
      '.msg-overlay-list-bubble__convo-item',
      'tr.zE',
      '[data-testid="conversation-list-item"]'
    ],
    composerSelectors: [
      '.msg-form__contenteditable[contenteditable="true"]',
      '[role="textbox"][aria-label*="reply" i]',
      '[role="textbox"][aria-label*="message" i]',
      '#pg-msg-input',
      'textarea[placeholder*="reply" i]',
      'textarea[placeholder*="message" i]',
      'div[contenteditable="true"][role="textbox"]'
    ],
    incomingBubbleSelectors: [
      '.pg-incoming-bubble',
      '[data-message-direction="incoming"]',
      '[data-from="incoming"]',
      '.a3s.aiL'
    ],
    defaultLoops: ['watch_reply_loop'],
    suggestedActions: [
      { id: 'watch_reply_loop', label: 'Watch & Reply DMs (Loop)', primary: true },
      { id: 'reply_all_now', label: 'Reply Unread Now' },
      { id: 'check_replies', label: 'Scan Signals' },
      { id: 'clear_popup_now', label: 'Clear Popups' }
    ]
  },
  jobs_ats: {
    categoryId: 'jobs_ats',
    label: 'Job Boards & ATS',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: true },
    defaultLoops: ['auto_apply_loop'],
    suggestedActions: [
      { id: 'auto_apply_loop', label: 'Auto-Apply Loop', primary: true },
      { id: 'fill_form', label: 'Fill Form w/ CV' },
      { id: 'clear_popup_now', label: 'Climb Popups' },
      { id: 'check_replies', label: 'Check Replies' }
    ]
  },
  social_community: {
    categoryId: 'social_community',
    label: 'Social & Community',
    capabilities: { ads: false, media: true, popups: true, shorts: false, replies: false, jobs: false },
    defaultLoops: [],
    suggestedActions: [
      { id: 'clear_popup_now', label: 'Clear Popups' },
      { id: 'engage_cta', label: 'Connect / Follow CTA' },
      { id: 'read_screen', label: 'Summarize Feed' }
    ]
  },
  general_web: {
    categoryId: 'general_web',
    label: 'General Web Page',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: false },
    defaultLoops: [],
    suggestedActions: [
      { id: 'auto_apply_loop', label: 'Auto-Apply Loop' },
      { id: 'watch_reply_loop', label: 'Watch & Reply (Loop)' },
      { id: 'clear_popup_now', label: 'Clear Popups' },
      { id: 'read_screen', label: 'Summarize Page' }
    ]
  }
};

// =============================================================================
// LAYER 2: DOMAIN -> SUB-SURFACE PLAYBOOKS (Inherits Category Capabilities)
// =============================================================================
export const SITE_PLAYBOOKS = [
  {
    domainId: 'youtube',
    hosts: ['youtube.com'],
    category: 'video_media',
    label: 'YouTube',
    subSurfaces: [
      {
        siteId: 'youtube_shorts',
        label: 'YouTube Shorts',
        category: 'short_form_feed',
        pathMatch: (p) => p.startsWith('/shorts')
      },
      {
        siteId: 'youtube',
        label: 'YouTube',
        category: 'video_media',
        pathMatch: () => true
      }
    ]
  },
  {
    domainId: 'instagram',
    hosts: ['instagram.com'],
    category: 'social_community',
    label: 'Instagram',
    subSurfaces: [
      {
        siteId: 'instagram_reels',
        label: 'Instagram Reels',
        category: 'short_form_feed',
        pathMatch: (p) => p.includes('/reel'),
        suggestedActions: [
          { id: 'toggle_shorts_loop', label: 'Auto-Scroll Reels', loop: true },
          { id: 'clear_popup_now', label: 'Clear Popups' },
          { id: 'media_toggle', label: 'Play / Pause' }
        ]
      }
    ]
  },
  {
    domainId: 'tiktok',
    hosts: ['tiktok.com'],
    category: 'short_form_feed',
    label: 'TikTok',
    suggestedActions: [
      { id: 'toggle_shorts_loop', label: 'Auto-Scroll Feed', loop: true },
      { id: 'clear_popup_now', label: 'Clear Popups' }
    ]
  },
  {
    domainId: 'linkedin',
    hosts: ['linkedin.com'],
    category: 'jobs_ats',
    label: 'LinkedIn',
    subSurfaces: [
      {
        siteId: 'linkedin_messaging',
        label: 'LinkedIn Messaging',
        category: 'messaging_inbox',
        pathMatch: (p) => p.includes('/messaging'),
        suggestedActions: [
          { id: 'watch_reply_loop', label: 'Watch & Reply DMs (Loop)', primary: true },
          { id: 'reply_all_now', label: 'Reply Unread Now' },
          { id: 'check_replies', label: 'Scan Signals' },
          { id: 'auto_apply_loop', label: 'Auto-Apply Loop' }
        ]
      },
      {
        siteId: 'linkedin_jobs',
        label: 'LinkedIn',
        category: 'jobs_ats',
        pathMatch: () => true,
        detectDynamicCapabilities: (doc) => ({
          replies: Boolean(doc?.querySelector?.('.msg-overlay-list-bubble, .msg-form__contenteditable'))
        }),
        suggestedActions: [
          { id: 'auto_apply_loop', label: 'Auto-Apply Loop', primary: true },
          { id: 'watch_reply_loop', label: 'Watch & Reply DMs (Loop)' },
          { id: 'clear_popup_now', label: 'Climb Popups' },
          { id: 'check_replies', label: 'Check Replies' }
        ]
      }
    ]
  },
  {
    domainId: 'gmail',
    hosts: ['mail.google.com'],
    category: 'messaging_inbox',
    label: 'Gmail',
    suggestedActions: [
      { id: 'watch_reply_loop', label: 'Watch & Reply Inbox (Loop)', primary: true },
      { id: 'check_replies', label: 'Scan Interviews' },
      { id: 'read_screen', label: 'Summarize Email' }
    ]
  },
  {
    domainId: 'chat_apps',
    hosts: ['slack.com', 'whatsapp.com', 'discord.com'],
    category: 'messaging_inbox',
    label: 'Team Chat',
    suggestedActions: [
      { id: 'watch_reply_loop', label: 'Watch & Reply Chats (Loop)', primary: true },
      { id: 'read_screen', label: 'Summarize Chat' },
      { id: 'clear_popup_now', label: 'Clear Popups' }
    ]
  },
  {
    domainId: 'job_boards',
    hosts: ['indeed.com', 'wellfound.com', 'greenhouse.io', 'lever.co', 'glassdoor.com', 'naukri.com'],
    category: 'jobs_ats',
    label: 'Job Portal'
  }
];

// =============================================================================
// LAYER 3: CATEGORIZED OBSTACLE TAXONOMY (Security Gates vs Safe Dismissals)
// =============================================================================
export const OBSTACLE_TAXONOMY = [
  {
    category: 'security_gate',
    policy: 'pause_for_human',
    priority: 100,
    containers: ['[role="dialog"]', '[aria-modal="true"]', '.artdeco-modal', 'form'],
    textMatch: /\b(captcha|recaptcha|hcaptcha|turnstile|two-factor|2fa|verification code|enter otp|one-time password|credit card|cvv|payment|checkout|confirm identity)\b/i,
    selectorMatch: 'input[type="password"], iframe[src*="captcha" i], iframe[src*="turnstile" i]'
  },
  {
    category: 'application_nudge',
    policy: 'auto_dismiss',
    priority: 80,
    containers: ['.artdeco-modal', '.pg-modal-backdrop.open', '[role="dialog"]', '[aria-modal="true"]'],
    buttonMatch: /^(?:continue applying|proceed anyway|yes, continue)$/i
  },
  {
    category: 'consent_privacy',
    policy: 'auto_dismiss',
    priority: 60,
    containers: ['[id*="cookie" i]', '[class*="cookie-banner" i]', '[role="dialog"]', '[aria-modal="true"]'],
    buttonMatch: /^(?:accept all|accept cookies|reject non-essential|accept|got it)$/i
  },
  {
    category: 'promo_nag',
    policy: 'auto_dismiss',
    priority: 40,
    containers: ['ytd-popup-container tp-yt-paper-dialog', 'yt-mealbar-promo-renderer', '[role="dialog"]', '[aria-modal="true"]', '[class*="modal-backdrop" i].open'],
    buttonMatch: /^(?:no thanks|not now|maybe later|skip|skip trial|dismiss|close|x|×|✕)$/i
  }
];

function mergeCategoryChain(catId) {
  const visited = new Set();
  const chain = [];
  let cur = SITE_CATEGORIES[catId] || SITE_CATEGORIES.general_web;
  while (cur && !visited.has(cur.categoryId)) {
    visited.add(cur.categoryId);
    chain.unshift(cur);
    cur = cur.parentCategory ? SITE_CATEGORIES[cur.parentCategory] : null;
  }
  const mergedCaps = {};
  for (const node of chain) Object.assign(mergedCaps, node.capabilities || {});
  const merged = Object.assign({}, ...chain);
  merged.capabilities = mergedCaps;
  merged.categoryChain = chain.map((n) => n.categoryId);
  return merged;
}

/**
 * Resolves hierarchical website classification:
 * Category Defaults -> Sub-Category Inheritance -> Domain Playbook -> Path Sub-Surface.
 */
export function classifyWebsiteKnowledge(urlStr = '', doc = null) {
  let host = '';
  let path = '';
  try {
    const u = new URL(urlStr || (typeof window !== 'undefined' ? window.location.href : 'https://example.com'));
    host = u.hostname.replace(/^www\./i, '').toLowerCase();
    path = (u.pathname + u.search).toLowerCase();
  } catch (_) {}

  const domain = SITE_PLAYBOOKS.find((d) => d.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
  const sub = domain?.subSurfaces?.find((s) => s.pathMatch(path));
  const categoryId = sub?.category || domain?.category || 'general_web';
  const catBase = mergeCategoryChain(categoryId);

  const dynamicCaps = sub?.detectDynamicCapabilities?.(doc) || {};
  const capabilities = { ...catBase.capabilities, ...dynamicCaps };

  // Dynamic fallback for unrecognized sites that still have an active composer on screen
  if (!domain && doc?.querySelector?.('[id*="msg-input"], [contenteditable="true"], textarea')) {
    capabilities.replies = true;
  }

  return {
    siteId: sub?.siteId || domain?.domainId || 'generic',
    domainId: domain?.domainId || (host || 'generic'),
    categoryId,
    categoryLabel: catBase.label,
    categoryChain: catBase.categoryChain,
    label: sub?.label || (domain ? `${domain.label}${domain.domainId === 'job_boards' ? ` (${host})` : ''}` : (host || 'This Page')),
    capabilities,
    supportsAds: Boolean(capabilities.ads),
    supportsShorts: Boolean(capabilities.shorts),
    supportsReplies: Boolean(capabilities.replies),
    supportsJobs: Boolean(capabilities.jobs),
    adSelectors: sub?.adSelectors || domain?.adSelectors || catBase.adSelectors || [],
    nextShortSelectors: sub?.nextShortSelectors || domain?.nextShortSelectors || catBase.nextShortSelectors || [],
    threadRowSelectors: catBase.threadRowSelectors || SITE_CATEGORIES.messaging_inbox.threadRowSelectors,
    composerSelectors: catBase.composerSelectors || SITE_CATEGORIES.messaging_inbox.composerSelectors,
    incomingBubbleSelectors: catBase.incomingBubbleSelectors || SITE_CATEGORIES.messaging_inbox.incomingBubbleSelectors,
    recommendedLoops: sub?.defaultLoops || domain?.defaultLoops || catBase.defaultLoops || [],
    suggestedActions: sub?.suggestedActions || domain?.suggestedActions || catBase.suggestedActions || []
  };
}

export function getWebsiteTaxonomySummary() {
  return {
    categories: Object.keys(SITE_CATEGORIES),
    domains: SITE_PLAYBOOKS.map((d) => ({
      domainId: d.domainId,
      category: d.category,
      subSurfaces: (d.subSurfaces || []).map((s) => ({ siteId: s.siteId, category: s.category }))
    })),
    obstacleCategories: OBSTACLE_TAXONOMY.map((o) => ({ category: o.category, policy: o.policy, priority: o.priority }))
  };
}

/**
 * Finds clickable ad-skip or ad-overlay close buttons using resolved category/site selectors.
 */
export function findAdSkipTarget(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const play = classifyWebsiteKnowledge(typeof window !== 'undefined' ? window.location.href : '', doc);
  const selectors = play.adSelectors?.length
    ? play.adSelectors
    : SITE_CATEGORIES.video_media.adSelectors;

  for (const sel of selectors) {
    const list = doc.querySelectorAll(sel);
    for (const el of list) {
      if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') continue;
      if (!isNodeVisible(el, ignoreHost)) continue;
      const lbl = getElLabel(el).toLowerCase();
      if (sel.includes('skip') && lbl && /^\d+$/.test(lbl)) continue;
      if (sel === 'button[class*="skip" i]' && !/\bskip\b/i.test(lbl)) continue;
      return { el, kind: sel.includes('overlay-close') ? 'ad_overlay_close' : 'skip_ad', label: lbl || 'Skip Ad' };
    }
  }

  const buttons = doc.querySelectorAll('.html5-video-player button, [class*="player" i] button, [role="button"]');
  for (const el of buttons) {
    if (el.disabled || !isNodeVisible(el, ignoreHost)) continue;
    const lbl = getElLabel(el);
    if (/^skip(\s+(ad|ads))?$/i.test(lbl)) {
      return { el, kind: 'skip_ad', label: lbl };
    }
  }

  return null;
}

/**
 * Detects whether a Short-Form Video (YouTube Shorts, Instagram Reels, TikTok) has finished
 * (including seamless auto-loop wrap-around where currentTime wraps after reaching >= duration - 0.45).
 */
export function detectShortVideoEnded(doc = document, urlStr = '', trackerMap = new WeakMap(), ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const play = classifyWebsiteKnowledge(urlStr, doc);
  const nextSelectors = play.nextShortSelectors?.length
    ? play.nextShortSelectors
    : SITE_CATEGORIES.short_form_feed.nextShortSelectors;

  const videos = [...doc.querySelectorAll('video')];
  let activeVideo = null;
  for (const v of videos) {
    if (!isNodeVisible(v, ignoreHost)) continue;
    const r = v.getBoundingClientRect();
    if (r.height < 180 || r.width < 120) continue;
    const cy = r.top + r.height * 0.5;
    if (cy >= 0 && cy <= window.innerHeight) {
      activeVideo = v;
      break;
    }
  }
  if (!activeVideo) return null;

  const dur = Number(activeVideo.duration || 0);
  const cur = Number(activeVideo.currentTime || 0);
  if (!Number.isFinite(dur) || dur < 1.5 || activeVideo.paused) return null;

  const prev = trackerMap.get(activeVideo) || { maxSeen: 0, lastTriggeredAt: 0 };
  const now = Date.now();
  const nearEnd = cur >= dur - 0.24;
  const loopedAfterEnd = prev.maxSeen >= Math.max(1.2, dur - 0.45) && cur < 0.45 && (now - prev.lastTriggeredAt > 1800);

  if (cur > prev.maxSeen) prev.maxSeen = cur;

  if (activeVideo.ended || nearEnd || loopedAfterEnd) {
    if (now - prev.lastTriggeredAt < 1800) return null;
    prev.lastTriggeredAt = now;
    prev.maxSeen = 0;
    trackerMap.set(activeVideo, prev);

    let nextEl = null;
    for (const sel of nextSelectors) {
      const cand = doc.querySelector(sel);
      if (cand && isNodeVisible(cand, ignoreHost)) {
        nextEl = cand;
        break;
      }
    }
    return { videoEl: activeVideo, nextEl, duration: dur, url: urlStr };
  }

  trackerMap.set(activeVideo, prev);
  return null;
}

/**
 * Hierarchical priority-ordered Obstacle Resolver using OBSTACLE_TAXONOMY.
 * Always evaluates security gates FIRST so 2FA/CAPTCHAs/payments are never bypassed.
 */
export function detectBlockingPopup(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const orderedRules = [...OBSTACLE_TAXONOMY].sort((a, b) => b.priority - a.priority);

  // 1. Check critical security_gate obstacles across the page before attempting any dismissal
  const gateRule = orderedRules.find((r) => r.category === 'security_gate');
  if (gateRule) {
    for (const box of doc.querySelectorAll(gateRule.containers.join(','))) {
      if (!isNodeVisible(box, ignoreHost)) continue;
      const text = (box.innerText || '').replace(/\s+/g, ' ').trim();
      if (gateRule.textMatch.test(text) || (gateRule.selectorMatch && box.querySelector(gateRule.selectorMatch))) {
        return { kind: 'human_gate', obstacleCategory: 'security_gate', policy: 'pause_for_human', box, text: text.slice(0, 140), actionEl: null };
      }
    }
  }

  // 2. Check safe auto_dismiss categories in strict priority order (application_nudge -> consent_privacy -> promo_nag)
  for (const rule of orderedRules) {
    if (rule.policy !== 'auto_dismiss') continue;
    for (const box of doc.querySelectorAll(rule.containers.join(','))) {
      if (!isNodeVisible(box, ignoreHost)) continue;
      const text = (box.innerText || '').replace(/\s+/g, ' ').trim();
      if (text.length < 8) continue;

      const buttons = [...box.querySelectorAll('button, a[role="button"], [role="button"], input[type="button"]')];
      for (const b of buttons) {
        if (b.disabled || !isNodeVisible(b, ignoreHost)) continue;
        const lbl = getElLabel(b);
        const aria = b.getAttribute?.('aria-label') || '';
        if (rule.buttonMatch.test(lbl) || (rule.category === 'promo_nag' && /close|dismiss/i.test(aria))) {
          return {
            kind: 'dismissible_popup',
            obstacleCategory: rule.category,
            policy: rule.policy,
            box,
            actionEl: b,
            label: lbl || aria || 'Dismiss popup'
          };
        }
      }
    }
  }

  return null;
}

/**
 * Scans Messaging/Inbox DOM using hierarchical playbook selectors.
 */
export function scanIncomingMessages(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return { unreadThreads: [], activeIncoming: null };
  const play = classifyWebsiteKnowledge(typeof window !== 'undefined' ? window.location.href : '', doc);

  const unreadThreads = [];
  for (const row of doc.querySelectorAll(play.threadRowSelectors.join(','))) {
    if (!isNodeVisible(row, ignoreHost)) continue;
    const hasUnread = row.classList.contains('zE')
      || Boolean(row.querySelector('.msg-conversation-card__unread-count, .notification-badge--show, [aria-label*="unread" i]'));
    if (!hasUnread) continue;
    const sender = getElLabel(row.querySelector('.msg-conversation-listitem__participant-names, .yW span, strong')) || 'Contact';
    const preview = getElLabel(row.querySelector('.msg-conversation-card__message-snippet, .y6, p, span')) || '';
    unreadThreads.push({ el: row, sender: sender.slice(0, 50), preview: preview.slice(0, 120) });
  }

  let replyEl = null;
  for (const sel of play.composerSelectors) {
    const el = doc.querySelector(sel);
    if (el && isNodeVisible(el, ignoreHost)) {
      replyEl = el;
      break;
    }
  }

  let sendEl = null;
  if (replyEl) {
    const scope = replyEl.closest('form, .msg-form, .pg-msg-detail, .pg-msg-card, main, body') || doc;
    const sendCandidates = scope.querySelectorAll('button.msg-form__send-button, #pg-msg-send, button[type="submit"], button[aria-label*="Send" i], [role="button"][aria-label*="Send" i], button');
    for (const btn of sendCandidates) {
      if (btn.disabled || !isNodeVisible(btn, ignoreHost)) continue;
      const lbl = getElLabel(btn);
      if (/^(send(\s+reply|\s+✓)?|reply)$/i.test(lbl) || btn.classList.contains('msg-form__send-button')) {
        sendEl = btn;
        break;
      }
    }
  }

  let activeIncoming = null;
  const liEvents = [...doc.querySelectorAll('.msg-s-event-listitem')].filter((e) => isNodeVisible(e, ignoreHost));
  if (liEvents.length > 0) {
    const last = liEvents[liEvents.length - 1];
    const isFromSelf = last.classList.contains('msg-s-event-listitem--other') === false
      && /you/i.test(getElLabel(last.querySelector('.msg-s-message-group__name')) || '');
    const sender = getElLabel(doc.querySelector('#thread-detail-jump-target, .msg-entity-lockup__entity-title'))
      || getElLabel(last.querySelector('.msg-s-message-group__name'))
      || 'Contact';
    const text = getElLabel(last.querySelector('.msg-s-event-listitem__body, p')) || '';
    if (text && !isFromSelf) {
      activeIncoming = {
        sender: sender.slice(0, 50),
        text: text.slice(0, 320),
        fingerprint: `${sender.toLowerCase()}::${text.slice(0, 96).toLowerCase()}`,
        replyEl,
        sendEl
      };
    }
  }

  if (!activeIncoming) {
    const incomingNodes = [...doc.querySelectorAll(play.incomingBubbleSelectors.join(','))].filter((e) => isNodeVisible(e, ignoreHost));
    if (incomingNodes.length > 0) {
      const last = incomingNodes[incomingNodes.length - 1];
      const text = getElLabel(last);
      const container = last.closest('.pg-msg-detail, .pg-msg-card, main, body') || doc;
      const sender = getElLabel(container.querySelector('.pg-msg-head strong, h2, h3')) || 'Contact';
      if (text.length >= 4) {
        activeIncoming = {
          sender: sender.slice(0, 50),
          text: text.slice(0, 320),
          fingerprint: `${sender.toLowerCase()}::${text.slice(0, 96).toLowerCase()}`,
          replyEl,
          sendEl
        };
      }
    }
  }

  return { unreadThreads, activeIncoming };
}

/**
 * Generates a natural reply (asking for a meeting when appropriate) via Local LLM + intent fallback.
 */
export async function buildSmartReply({
  sender = 'there',
  incomingText = '',
  profile = null,
  autoProposeMeeting = true,
  tone = 'friendly',
  sendRuntime = null
} = {}) {
  const firstName = String(sender || 'there').split(/[\s·|]+/)[0].replace(/[^a-zA-Z0-9_-]/g, '') || 'there';
  const cleanIn = String(incomingText || '').replace(/\s+/g, ' ').trim();
  const wantsMeeting = autoProposeMeeting || /\b(chat|call|meet|sync|thursday|friday|monday|tuesday|wednesday|calendar|slot|time|interview|available|connect)\b/i.test(cleanIn);

  if (typeof sendRuntime === 'function' && cleanIn.length >= 6) {
    const profileCtx = profile
      ? `Candidate: ${profile.name || 'Alex'}, Role/Skills: ${(profile.skills || []).slice(0, 4).join(', ')}.`
      : '';
    const meetingRule = wantsMeeting
      ? 'Propose a concrete 15-min call window (like Thursday afternoon or Friday morning) and ask for their calendar link.'
      : 'Keep it warm, helpful, and concise.';
    const res = await sendRuntime({
      type: 'PAWPLY_RUN_CHAT_PROMPT',
      payload: {
        systemPrompt: `Write a single concise, polite ${tone} reply (max 32 words, no quotes, no placeholders like [Name]) to an incoming message. ${meetingRule}`,
        userPrompt: `${profileCtx}\nSender: ${firstName}\nMessage: "${cleanIn}"`,
        maxTokens: 80,
        preferLLM: true
      }
    }, 2400).catch(() => null);

    const cleanOut = sanitizeLLMResponse(res?.text || '');
    if (cleanOut && cleanOut.length >= 12 && !/\[.*?\]/.test(cleanOut)) {
      return { text: cleanOut.replace(/^["']|["']$/g, '').trim(), source: res?.source || 'llm' };
    }
  }

  const low = cleanIn.toLowerCase();
  if (/\b(thursday|friday|monday|tuesday|wednesday|\d{1,2}\s*(?:am|pm))\b/i.test(low)) {
    const timeMention = cleanIn.match(/\b((?:mon|tues|wednes|thurs|fri)day(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?)\b/i)?.[1] || 'that time';
    return {
      text: `Hi ${firstName}! ${timeMention} works great for me — feel free to send over the calendar invite and I'll be there!`,
      source: 'intent'
    };
  }
  if (/\b(interview|chat|call|meet|connect|opportunity|role|portfolio|resume)\b/i.test(low) || wantsMeeting) {
    const skillNote = profile?.skills?.length ? ` (${profile.skills.slice(0, 2).join(' / ')})` : '';
    return {
      text: `Hi ${firstName}, thanks for reaching out${skillNote}! Would love to hop on a quick 15-min meeting — are you free Thursday afternoon or Friday morning?`,
      source: 'intent'
    };
  }
  return {
    text: `Thanks for the message, ${firstName}! I'd be happy to connect — let me know if a quick call this week works for you.`,
    source: 'intent'
  };
}

/**
 * Finds the best "Careers / Jobs / We're Hiring" entry link on ANY website when Career Mode is active.
 */
export function findCareerEntryLink(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const links = [...doc.querySelectorAll('a[href], button[role="link"], [role="button"]')];
  let best = null;
  let bestScore = -1;

  for (const el of links) {
    if (!isNodeVisible(el, ignoreHost)) continue;
    const lbl = getElLabel(el).toLowerCase();
    const href = String(el.getAttribute?.('href') || '').toLowerCase();
    if (!lbl && !href) continue;

    let score = 0;
    if (/^(?:careers?|jobs?|open roles?|join us|work with us|we'?re hiring)$/i.test(lbl)) score += 10;
    else if (/\b(careers?|job\s+openings?|view\s+jobs|see\s+open\s+roles)\b/i.test(lbl)) score += 7;
    if (/\/(careers?|jobs?|openings|join|work-with-us)\b/i.test(href)) score += 6;
    if (score > bestScore && score >= 6) {
      bestScore = score;
      best = { el, label: getElLabel(el) || 'Careers', href: el.href || href };
    }
  }
  return best;
}

/**
 * Finds the best image to save ("save this pic") prioritizing cursor hover target -> prominent visible <img>.
 */
export function findProminentImageTarget(doc = document, mousePt = null, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  if (mousePt && Number.isFinite(mousePt.x) && Number.isFinite(mousePt.y) && typeof doc.elementsFromPoint === 'function') {
    for (const el of doc.elementsFromPoint(mousePt.x, mousePt.y)) {
      if (el?.tagName === 'IMG' && (el.currentSrc || el.src) && isNodeVisible(el, ignoreHost)) {
        return { el, src: el.currentSrc || el.src, alt: getElLabel(el) };
      }
    }
  }

  let best = null;
  let bestArea = 0;
  for (const img of doc.querySelectorAll('img[src]')) {
    if (!isNodeVisible(img, ignoreHost)) continue;
    const src = img.currentSrc || img.src || '';
    if (!src || src.startsWith('data:image/svg')) continue;
    const r = img.getBoundingClientRect();
    const area = r.width * r.height;
    if (r.width >= 64 && r.height >= 64 && area > bestArea) {
      bestArea = area;
      best = { el: img, src, alt: getElLabel(img) };
    }
  }
  return best;
}

