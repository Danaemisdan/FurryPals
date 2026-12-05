// Website Playbook Knowledge Base: Ad Skipping, Shorts/Reels Auto-Scroll, Popup Clearing,
// Incoming Message Detection, and Smart Contextual + LLM Reply Generation.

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

export function classifyWebsiteKnowledge(urlStr = '', doc = null) {
  let host = '';
  let path = '';
  try {
    const u = new URL(urlStr || (typeof window !== 'undefined' ? window.location.href : 'https://example.com'));
    host = u.hostname.replace(/^www\./i, '').toLowerCase();
    path = (u.pathname + u.search).toLowerCase();
  } catch (_) {}

  if (host.includes('youtube.com')) {
    if (path.startsWith('/shorts')) {
      return {
        siteId: 'youtube_shorts',
        label: 'YouTube Shorts',
        supportsShorts: true,
        supportsAds: true,
        recommendedLoops: ['youtube_chill_loop', 'auto_clear_popups_once'],
        suggestedActions: [
          { id: 'toggle_shorts_loop', label: 'Auto-Scroll Shorts', loop: true },
          { id: 'toggle_skip_ads', label: 'Auto-Skip Ads', watcher: true },
          { id: 'clear_popup_now', label: 'Clear Popups' },
          { id: 'media_toggle', label: 'Play / Pause' }
        ]
      };
    }
    return {
      siteId: 'youtube',
      label: 'YouTube',
      supportsShorts: false,
      supportsAds: true,
      recommendedLoops: ['youtube_chill_loop'],
      suggestedActions: [
        { id: 'skip_ad_now', label: 'Skip Ad Now' },
        { id: 'toggle_skip_ads', label: 'Auto-Skip Ads', watcher: true },
        { id: 'clear_popup_now', label: 'Clear Nag Popup' },
        { id: 'media_toggle', label: 'Play / Pause' }
      ]
    };
  }

  if (host.includes('instagram.com') && path.includes('/reel')) {
    return {
      siteId: 'instagram_reels',
      label: 'Instagram Reels',
      supportsShorts: true,
      supportsAds: false,
      recommendedLoops: ['youtube_chill_loop'],
      suggestedActions: [
        { id: 'toggle_shorts_loop', label: 'Auto-Scroll Reels', loop: true },
        { id: 'clear_popup_now', label: 'Clear Popups' },
        { id: 'media_toggle', label: 'Play / Pause' }
      ]
    };
  }

  if (host.includes('tiktok.com')) {
    return {
      siteId: 'tiktok',
      label: 'TikTok',
      supportsShorts: true,
      supportsAds: false,
      recommendedLoops: ['youtube_chill_loop'],
      suggestedActions: [
        { id: 'toggle_shorts_loop', label: 'Auto-Scroll Feed', loop: true },
        { id: 'clear_popup_now', label: 'Clear Popups' }
      ]
    };
  }

  if (host.includes('linkedin.com')) {
    if (path.includes('/messaging')) {
      return {
        siteId: 'linkedin_messaging',
        label: 'LinkedIn Messaging',
        supportsReplies: true,
        recommendedLoops: ['watch_reply_loop'],
        suggestedActions: [
          { id: 'watch_reply_loop', label: 'Watch & Reply DMs (Loop)', primary: true },
          { id: 'reply_all_now', label: 'Reply Unread Now' },
          { id: 'check_replies', label: 'Scan Signals' },
          { id: 'auto_apply_loop', label: 'Auto-Apply Loop' }
        ]
      };
    }
    return {
      siteId: 'linkedin_jobs',
      label: 'LinkedIn',
      supportsJobs: true,
      supportsReplies: Boolean(doc?.querySelector?.('.msg-overlay-list-bubble, .msg-form__contenteditable')),
      recommendedLoops: ['auto_apply_loop', 'watch_reply_loop'],
      suggestedActions: [
        { id: 'auto_apply_loop', label: 'Auto-Apply Loop', primary: true },
        { id: 'watch_reply_loop', label: 'Watch & Reply DMs (Loop)' },
        { id: 'clear_popup_now', label: 'Climb Popups' },
        { id: 'check_replies', label: 'Check Replies' }
      ]
    };
  }

  if (host.includes('mail.google.com')) {
    return {
      siteId: 'gmail',
      label: 'Gmail',
      supportsReplies: true,
      recommendedLoops: ['watch_reply_loop'],
      suggestedActions: [
        { id: 'watch_reply_loop', label: 'Watch & Reply Inbox (Loop)', primary: true },
        { id: 'check_replies', label: 'Scan Interviews' },
        { id: 'read_screen', label: 'Summarize Email' }
      ]
    };
  }

  if (host.includes('slack.com') || host.includes('whatsapp.com') || host.includes('discord.com')) {
    return {
      siteId: 'chat_app',
      label: host.split('.')[0],
      supportsReplies: true,
      recommendedLoops: ['watch_reply_loop'],
      suggestedActions: [
        { id: 'watch_reply_loop', label: 'Watch & Reply Chats (Loop)', primary: true },
        { id: 'read_screen', label: 'Summarize Chat' },
        { id: 'clear_popup_now', label: 'Clear Popups' }
      ]
    };
  }

  if (/indeed\.com|wellfound\.com|greenhouse\.io|lever\.co|glassdoor\.com|naukri\.com/.test(host)) {
    return {
      siteId: 'job_portal',
      label: host,
      supportsJobs: true,
      recommendedLoops: ['auto_apply_loop'],
      suggestedActions: [
        { id: 'auto_apply_loop', label: 'Auto-Apply Loop', primary: true },
        { id: 'fill_form', label: 'Fill Form w/ CV' },
        { id: 'clear_popup_now', label: 'Clear Popups' }
      ]
    };
  }

  return {
    siteId: 'generic',
    label: host || 'This Page',
    supportsReplies: Boolean(doc?.querySelector?.('[id*="msg-input"], [contenteditable="true"], textarea')),
    suggestedActions: [
      { id: 'auto_apply_loop', label: 'Auto-Apply Loop' },
      { id: 'watch_reply_loop', label: 'Watch & Reply (Loop)' },
      { id: 'clear_popup_now', label: 'Clear Popups' },
      { id: 'read_screen', label: 'Summarize Page' }
    ]
  };
}

/**
 * Finds clickable YouTube / video-player Skip Ad or ad-overlay close buttons.
 */
export function findAdSkipTarget(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;

  const selectors = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    'button.ytp-ad-overlay-close-button',
    '.ytp-ad-overlay-close-button',
    '[id^="skip-button"] button',
    '[class*="skip-ad" i] button',
    'button[class*="skip" i]'
  ];

  for (const sel of selectors) {
    const list = doc.querySelectorAll(sel);
    for (const el of list) {
      if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') continue;
      if (!isNodeVisible(el, ignoreHost)) continue;
      const lbl = getElLabel(el).toLowerCase();
      // Skip buttons on YouTube often have countdown text like "5" before becoming "Skip"
      if (sel.includes('skip') && lbl && /^\d+$/.test(lbl)) continue;
      if (sel === 'button[class*="skip" i]' && !/\bskip\b/i.test(lbl)) continue;
      return { el, kind: sel.includes('overlay-close') ? 'ad_overlay_close' : 'skip_ad', label: lbl || 'Skip Ad' };
    }
  }

  // Fallback text scan on video containers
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
 * Detects whether a YouTube Short, Instagram Reel, or TikTok video has finished
 * (including seamless auto-loop wrap-around where currentTime drops from >=85% back to <0.45s).
 */
export function detectShortVideoEnded(doc = document, urlStr = '', trackerMap = new WeakMap(), ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const videos = [...doc.querySelectorAll('video')];
  let activeVideo = null;

  for (const v of videos) {
    if (!isNodeVisible(v, ignoreHost)) continue;
    const r = v.getBoundingClientRect();
    if (r.height < 180 || r.width < 120) continue;
    // Prefer whichever video covers the center of viewport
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

    // Find next button if available (YouTube Shorts / Reels / TikTok)
    const nextSelectors = [
      '#navigation-button-down button',
      'button[aria-label*="Next video" i]',
      'button[aria-label*="Next short" i]',
      'button[aria-label="Next"]',
      '[data-e2e="arrow-right"]',
      '[class*="down" i] button[aria-label*="next" i]'
    ];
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

const HUMAN_GATE_RE = /\b(captcha|recaptcha|hcaptcha|turnstile|two-factor|2fa|verification code|enter otp|one-time password|credit card|cvv|payment|checkout|confirm identity)\b/i;
const SAFE_POPUP_DISMISS_RE = /^(?:continue applying|accept all|accept cookies|accept|got it|no thanks|not now|maybe later|skip|skip trial|dismiss|close)$/i;

/**
 * Finds safe blocking popups (cookie walls, "not a fit" nudges, promo dialogs)
 * while NEVER dismissing authentication, 2FA, CAPTCHA, or payment modals.
 */
export function detectBlockingPopup(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const containers = doc.querySelectorAll([
    'ytd-popup-container tp-yt-paper-dialog',
    'yt-mealbar-promo-renderer',
    '[role="dialog"]',
    '[aria-modal="true"]',
    '.artdeco-modal',
    '[id*="cookie" i]',
    '[class*="cookie-banner" i]',
    '[class*="modal-backdrop" i].open',
    '.pg-modal-backdrop.open'
  ].join(','));

  for (const box of containers) {
    if (!isNodeVisible(box, ignoreHost)) continue;
    const text = (box.innerText || '').replace(/\s+/g, ' ').trim();
    if (text.length < 8) continue;

    if (HUMAN_GATE_RE.test(text) || box.querySelector('input[type="password"], iframe[src*="captcha" i], iframe[src*="turnstile" i]')) {
      return { kind: 'human_gate', box, text: text.slice(0, 140), actionEl: null };
    }

    const buttons = [...box.querySelectorAll('button, a[role="button"], [role="button"], input[type="button"]')];
    let bestBtn = null;
    let bestScore = -1;

    for (const b of buttons) {
      if (b.disabled || !isNodeVisible(b, ignoreHost)) continue;
      const lbl = getElLabel(b);
      if (!lbl && b.getAttribute?.('aria-label')) {
        // Icon-only close button
        const al = b.getAttribute('aria-label');
        if (/close|dismiss/i.test(al) && bestScore < 4) {
          bestBtn = b;
          bestScore = 4;
        }
        continue;
      }
      if (/continue applying/i.test(lbl)) {
        bestBtn = b;
        bestScore = 10;
        break;
      }
      if (SAFE_POPUP_DISMISS_RE.test(lbl)) {
        const sc = /no thanks|not now|dismiss|skip/i.test(lbl) ? 8 : 6;
        if (sc > bestScore) {
          bestBtn = b;
          bestScore = sc;
        }
      } else if (/^(x|×|✕)$/i.test(lbl) && bestScore < 3) {
        bestBtn = b;
        bestScore = 3;
      }
    }

    if (bestBtn) {
      return {
        kind: 'dismissible_popup',
        box,
        actionEl: bestBtn,
        label: getElLabel(bestBtn) || 'Dismiss popup'
      };
    }
  }
  return null;
}

/**
 * Scans open messaging UIs (LinkedIn Messaging / overlays, Gmail, Slack, WhatsApp, or generic inbox)
 * for unread conversations and incoming messages that haven't been replied to yet.
 */
export function scanIncomingMessages(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return { unreadThreads: [], activeIncoming: null };

  const unreadThreads = [];
  // 1. LinkedIn unread conversations + Gmail unread rows
  const rowSelectors = [
    '.msg-conversation-listitem',
    '.msg-overlay-list-bubble__convo-item',
    'tr.zE',
    '[data-testid="conversation-list-item"]'
  ];
  for (const row of doc.querySelectorAll(rowSelectors.join(','))) {
    if (!isNodeVisible(row, ignoreHost)) continue;
    const hasUnread = row.classList.contains('zE')
      || Boolean(row.querySelector('.msg-conversation-card__unread-count, .notification-badge--show, [aria-label*="unread" i]'));
    if (!hasUnread) continue;
    const sender = getElLabel(row.querySelector('.msg-conversation-listitem__participant-names, .yW span, strong')) || 'Contact';
    const preview = getElLabel(row.querySelector('.msg-conversation-card__message-snippet, .y6, p, span')) || '';
    unreadThreads.push({ el: row, sender: sender.slice(0, 50), preview: preview.slice(0, 120) });
  }

  // 2. Find visible reply composer & send button on active view
  const inputSelectors = [
    '.msg-form__contenteditable[contenteditable="true"]',
    '[role="textbox"][aria-label*="reply" i]',
    '[role="textbox"][aria-label*="message" i]',
    '#pg-msg-input',
    'textarea[placeholder*="reply" i]',
    'textarea[placeholder*="message" i]',
    'div[contenteditable="true"][role="textbox"]'
  ];
  let replyEl = null;
  for (const sel of inputSelectors) {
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

  // 3. Extract active incoming message + verify the LAST message wasn't already sent by the user
  let activeIncoming = null;

  // LinkedIn active message list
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

  // Playground / Generic / Chat message containers
  if (!activeIncoming) {
    const incomingNodes = [...doc.querySelectorAll('.pg-incoming-bubble, [data-message-direction="incoming"], [data-from="incoming"], .a3s.aiL')].filter((e) => isNodeVisible(e, ignoreHost));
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
 * Generates a natural reply (asking for a meeting when appropriate) via Local LLM + smart heuristics.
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

  // Deterministic intent-aware human reply fallback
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
