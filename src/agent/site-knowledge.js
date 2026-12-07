// Hierarchical Website Knowledge Taxonomy, Platform Action Mappings,
// Categorized Obstacle Engine, Ad/Shorts/Popup Detectors, and Smart Reply Brain.

import { sanitizeLLMResponse } from '../ai/ai-brain.js';

function isNodeVisible(el, ignoreHost) {
  if (!el || !el.isConnected) return false;
  if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) return false;
  try {
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.04) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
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

/**
 * Reliable multi-event click for modern React / Shadow DOM / YouTube Polymer / Canva / Discord apps.
 */
export function dispatchRealClick(el) {
  if (!el || !el.isConnected) return false;
  try {
    const r = el.getBoundingClientRect?.();
    const cx = r ? Math.round(r.left + r.width * 0.5) : 0;
    const cy = r ? Math.round(r.top + r.height * 0.5) : 0;
    const common = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...common, pointerId: 1, button: 0 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...common, button: 0 }));
    el.dispatchEvent(new PointerEvent('pointerup', { ...common, pointerId: 1, button: 0 }));
    el.dispatchEvent(new MouseEvent('mouseup', { ...common, button: 0 }));
    el.click?.();
    return true;
  } catch (_) {
    try { el.click?.(); return true; } catch (__) { return false; }
  }
}

// =============================================================================
// LAYER 1: BASE USE CATEGORIES (Inherited by Platforms & Sub-Surfaces)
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
      '.ytp-ad-skip-button-slot button',
      '.ytp-ad-skip-button-container button',
      'button.ytp-ad-overlay-close-button',
      '.ytp-ad-overlay-close-button',
      '[id^="skip-button"] button',
      '[class*="skip-ad" i] button',
      'button[class*="skip" i]'
    ],
    defaultLoops: [],
    suggestedActions: [
      { id: 'like_target', label: 'Like Video', desc: 'Give this video a thumbs up' },
      { id: 'engage_cta', label: 'Subscribe to Channel', desc: 'Follow the open creator or pick one' },
      { id: 'save_image', label: 'Download Thumbnail', desc: 'Save video thumbnail in full res' },
      { id: 'read_screen', label: 'Summarize Page', desc: 'Read key details & comments' }
    ]
  },
  short_form_feed: {
    categoryId: 'short_form_feed',
    label: 'Short-Form Video Feed',
    parentCategory: 'video_media',
    capabilities: { ads: true, media: true, popups: true, shorts: true, replies: false, jobs: false },
    nextShortSelectors: [
      '#navigation-button-down button',
      '[id="navigation-button-down"] yt-button-shape button',
      'button[aria-label*="Next video" i]',
      'button[aria-label*="Next short" i]',
      'button[aria-label="Next"]',
      '[data-e2e="arrow-right"]',
      '[class*="down" i] button[aria-label*="next" i]'
    ],
    defaultLoops: [],
    suggestedActions: [
      { id: 'next_short_now', label: 'Skip to Next', desc: 'Jump to the next clip manually' },
      { id: 'like_target', label: 'Like Clip', desc: 'Heart or thumbs up this clip' },
      { id: 'save_image', label: 'Download Frame / Cover', desc: 'Save image from current view' },
      { id: 'read_screen', label: 'Summarize Caption', desc: 'Read description & comments' }
    ]
  },
  messaging_inbox: {
    categoryId: 'messaging_inbox',
    label: 'Messaging & Team Chat',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: true, jobs: false },
    threadRowSelectors: [
      '.msg-conversation-listitem',
      '.msg-overlay-list-bubble__convo-item',
      'tr.zE',
      '[data-qa="virtual-list-item"]',
      '[data-list-item-id*="channels"]',
      '[data-testid="conversation-list-item"]'
    ],
    composerSelectors: [
      '.msg-form__contenteditable[contenteditable="true"]',
      '[data-slate-editor="true"]',
      '.ql-editor[contenteditable="true"]',
      '[role="textbox"][aria-label*="message" i]',
      '[role="textbox"][aria-label*="reply" i]',
      '#pg-msg-input',
      'textarea[placeholder*="reply" i]',
      'textarea[placeholder*="message" i]',
      'div[contenteditable="true"][role="textbox"]'
    ],
    incomingBubbleSelectors: [
      '.pg-incoming-bubble',
      '[data-message-direction="incoming"]',
      '[data-from="incoming"]',
      '[id^="chat-messages-"] [id^="message-content-"]',
      '.c-message_kit__blocks',
      '.a3s.aiL'
    ],
    defaultLoops: ['watch_notify_loop'],
    suggestedActions: [
      { id: 'watch_notify_loop', label: 'Watch & Notify New Messages', desc: 'Alert you right away when new replies land', primary: true },
      { id: 'view_unread', label: 'View Unread Summary', desc: 'List unread senders and snippets' },
      { id: 'reply_all_now', label: 'Draft Smart Reply', desc: 'Reply to the active thread & suggest a time' },
      { id: 'watch_reply_loop', label: 'Auto-Reply Loop', desc: 'Watch inbox & respond automatically' }
    ]
  },
  social_community: {
    categoryId: 'social_community',
    label: 'Community & Social',
    capabilities: { ads: false, media: true, popups: true, shorts: false, replies: true, jobs: false },
    defaultLoops: [],
    suggestedActions: [
      { id: 'upvote_target', label: 'Upvote / Like', desc: 'React to the visible post' },
      { id: 'open_comments', label: 'Open Comments', desc: 'Jump into the thread discussion' },
      { id: 'read_screen', label: 'Summarize Thread', desc: 'Digest top takeaways' },
      { id: 'save_image', label: 'Download Media', desc: 'Pick & save a post image' }
    ]
  },
  design_workspace: {
    categoryId: 'design_workspace',
    label: 'Design Studio',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: false },
    defaultLoops: [],
    suggestedActions: [
      { id: 'canva_present', label: 'Present', desc: 'Open presentation or preview mode' },
      { id: 'canva_share', label: 'Share / Export', desc: 'Open export & sharing dialog' },
      { id: 'canva_zoom_fit', label: 'Fit Canvas', desc: 'Zoom design to fit screen' },
      { id: 'canva_undo', label: 'Undo', desc: 'Revert last canvas change' }
    ]
  },
  dev_workspace: {
    categoryId: 'dev_workspace',
    label: 'Code Workspace',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: false, code: true },
    defaultLoops: [],
    suggestedActions: [
      { id: 'read_screen', label: 'Summarize Repo / PR', desc: 'Overview of README, code & status', primary: true },
      { id: 'star_follow_repo', label: 'Star / Follow', desc: 'Star repo or follow maintainer' },
      { id: 'open_issues_prs', label: 'Issues / Pull Requests', desc: 'Open active issues & PRs' },
      { id: 'copy_code_block', label: 'Copy Code Snippet', desc: 'Copy visible code block' }
    ]
  },
  jobs_ats: {
    categoryId: 'jobs_ats',
    label: 'Job Portal',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: true },
    defaultLoops: ['auto_apply_loop'],
    suggestedActions: [
      { id: 'toggle_career_mode', label: 'Enter Job Focus', desc: 'Open dedicated auto-apply mode', primary: true },
      { id: 'score_match', label: 'Score Job Match', desc: 'Compare listing against your CV' },
      { id: 'check_replies', label: 'Scan Recruiter Replies', desc: 'Check inbox for interview invites' }
    ]
  },
  general_web: {
    categoryId: 'general_web',
    label: 'Web Page',
    capabilities: { ads: false, media: false, popups: true, shorts: false, replies: false, jobs: false },
    defaultLoops: [],
    suggestedActions: [
      { id: 'read_screen', label: 'Summarize Page', desc: 'Concise digest of what is on screen', primary: true },
      { id: 'save_image', label: 'Download Image', desc: 'Save image or pick from gallery' },
      { id: 'extract_contacts', label: 'Extract Links & Emails', desc: 'Copy emails & profiles on page' }
    ]
  }
};

// =============================================================================
// LAYER 2: PLATFORM PLAYBOOKS BY USE CATEGORY (With Real Mapped Actions)
// =============================================================================
export const SITE_PLAYBOOKS = [
  {
    domainId: 'github',
    hosts: ['github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com', 'codepen.io', 'replit.com'],
    category: 'dev_workspace',
    label: 'GitHub',
    suggestedActions: [
      { id: 'read_screen', label: 'Summarize Repo / PR', desc: 'Digest README, files & status', primary: true },
      { id: 'star_follow_repo', label: 'Star / Follow Repo', desc: 'Star repository or follow creator' },
      { id: 'open_issues_prs', label: 'Issues / Pull Requests', desc: 'Open active issues or PR tabs' },
      { id: 'copy_code_block', label: 'Copy Code Snippet', desc: 'Copy visible code block' }
    ]
  },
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
        label: 'YouTube Video',
        category: 'video_media',
        pathMatch: (p) => p.startsWith('/watch'),
        suggestedActions: [
          { id: 'save_image', label: 'Download Thumbnail', desc: 'Save full-res thumbnail for this video', primary: true },
          { id: 'engage_cta', label: 'Subscribe to Channel', desc: 'Subscribe to the open video creator' },
          { id: 'like_target', label: 'Like Video', desc: 'Thumbs up on the active player' },
          { id: 'read_screen', label: 'Summarize Video', desc: 'Key points from title & comments' }
        ]
      },
      {
        siteId: 'youtube_home',
        label: 'YouTube',
        category: 'video_media',
        pathMatch: () => true,
        detectDynamicCapabilities: (doc) => ({
          ads: Boolean(doc?.querySelector?.('.html5-video-player video'))
        }),
        suggestedActions: [
          { id: 'save_image', label: 'Download Thumbnail', desc: 'Choose which visible thumbnail to save', primary: true },
          { id: 'engage_cta', label: 'Subscribe to Channel', desc: 'Pick a creator or answer by voice' },
          { id: 'read_screen', label: 'Summarize Feed', desc: 'Digest videos currently visible' }
        ]
      }
    ]
  },
  {
    domainId: 'reddit',
    hosts: ['reddit.com'],
    category: 'social_community',
    label: 'Reddit',
    suggestedActions: [
      { id: 'upvote_target', label: 'Upvote Post', desc: 'Upvote the visible Reddit post', primary: true },
      { id: 'open_comments', label: 'Open Comments', desc: 'Expand post discussion' },
      { id: 'read_screen', label: 'Summarize Thread', desc: 'Key points from discussion' },
      { id: 'save_image', label: 'Download Media', desc: 'Save post meme or image' }
    ]
  },
  {
    domainId: 'discord',
    hosts: ['discord.com'],
    category: 'messaging_inbox',
    label: 'Discord',
    suggestedActions: [
      { id: 'watch_notify_loop', label: 'Watch & Notify DMs', desc: 'Alert you when new messages arrive', primary: true },
      { id: 'view_unread', label: 'View Unread Channels', desc: 'Summarize unread activity' },
      { id: 'reply_all_now', label: 'Draft Reply', desc: 'Respond cleanly in active channel' },
      { id: 'save_image', label: 'Download Shared Image', desc: 'Save media from chat' }
    ]
  },
  {
    domainId: 'slack',
    hosts: ['slack.com'],
    category: 'messaging_inbox',
    label: 'Slack',
    suggestedActions: [
      { id: 'watch_notify_loop', label: 'Watch & Notify Slack', desc: 'Notify you on incoming mentions/DMs', primary: true },
      { id: 'view_unread', label: 'View Unread Threads', desc: 'Digest unread channels' },
      { id: 'reply_all_now', label: 'Reply + Propose Call', desc: 'Respond to open Slack thread' },
      { id: 'watch_reply_loop', label: 'Auto-Reply Loop', desc: 'Monitor & reply continuously' }
    ]
  },
  {
    domainId: 'canva',
    hosts: ['canva.com'],
    category: 'design_workspace',
    label: 'Canva',
    suggestedActions: [
      { id: 'canva_share', label: 'Share / Export', desc: 'Open export & download options', primary: true },
      { id: 'canva_present', label: 'Present Mode', desc: 'Preview design full screen' },
      { id: 'canva_undo', label: 'Undo Edit', desc: 'Step back one canvas action' },
      { id: 'canva_zoom_fit', label: 'Fit to Screen', desc: 'Center and fit canvas zoom' }
    ]
  },
  {
    domainId: 'figma',
    hosts: ['figma.com', 'notion.so'],
    category: 'design_workspace',
    label: 'Workspace Studio',
    suggestedActions: [
      { id: 'canva_present', label: 'Present / Preview', desc: 'Launch preview mode', primary: true },
      { id: 'canva_share', label: 'Share / Copy Link', desc: 'Open sharing controls' },
      { id: 'read_screen', label: 'Summarize Page', desc: 'Digest visible page text' }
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
          { id: 'next_short_now', label: 'Next Reel', desc: 'Advance to next reel' },
          { id: 'like_target', label: 'Like Reel', desc: 'Heart current reel' },
          { id: 'save_image', label: 'Save Cover', desc: 'Save visible cover/media' }
        ]
      }
    ]
  },
  {
    domainId: 'tiktok',
    hosts: ['tiktok.com'],
    category: 'short_form_feed',
    label: 'TikTok'
  },
  {
    domainId: 'x_twitter',
    hosts: ['x.com', 'twitter.com'],
    category: 'social_community',
    label: 'X / Twitter',
    suggestedActions: [
      { id: 'like_target', label: 'Like Post', desc: 'Like the active post', primary: true },
      { id: 'engage_cta', label: 'Follow Creator', desc: 'Follow visible profile or choose one' },
      { id: 'save_image', label: 'Download Post Image', desc: 'Save photo from feed' },
      { id: 'read_screen', label: 'Summarize Thread', desc: 'Read key points on screen' }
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
          { id: 'watch_notify_loop', label: 'Watch & Notify Replies', desc: 'Alert immediately on new messages', primary: true },
          { id: 'view_unread', label: 'View Unread Inbox', desc: 'Scan unread recruiter threads' },
          { id: 'reply_all_now', label: 'Reply + Ask Meeting', desc: 'Respond smartly on open thread' },
          { id: 'watch_reply_loop', label: 'Auto-Reply Loop', desc: 'Reply continuously to incoming DMs' }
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
          { id: 'toggle_career_mode', label: 'Open Job Focus', desc: 'Switch to dedicated Auto-Apply mode', primary: true },
          { id: 'watch_notify_loop', label: 'Watch & Notify DMs', desc: 'Watch bottom chat bubbles for replies' },
          { id: 'score_match', label: 'Score Job Match', desc: 'Compare this role with your CV' }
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
      { id: 'watch_notify_loop', label: 'Watch Inbox & Notify', desc: 'Desktop alert whenever new mail arrives', primary: true },
      { id: 'view_unread', label: 'View Unread Emails', desc: 'Summarize unread senders & subjects' },
      { id: 'reply_all_now', label: 'Reply + Propose Time', desc: 'Draft smart reply on open email' },
      { id: 'watch_reply_loop', label: 'Auto-Reply Loop', desc: 'Continuously monitor & reply to inbox' }
    ]
  },
  {
    domainId: 'whatsapp',
    hosts: ['web.whatsapp.com', 'whatsapp.com'],
    category: 'messaging_inbox',
    label: 'WhatsApp Web',
    suggestedActions: [
      { id: 'watch_notify_loop', label: 'Watch & Notify Chats', desc: 'Alert whenever a new chat lands', primary: true },
      { id: 'view_unread', label: 'View Unread Chats', desc: 'List active unread chats' },
      { id: 'reply_all_now', label: 'Reply Unread', desc: 'Draft reply to active chat' },
      { id: 'save_image', label: 'Download Media', desc: 'Save shared picture' }
    ]
  },
  {
    domainId: 'streaming',
    hosts: ['twitch.tv', 'netflix.com', 'vimeo.com'],
    category: 'video_media',
    label: 'Video Stream'
  },
  {
    domainId: 'job_boards',
    hosts: ['indeed.com', 'wellfound.com', 'greenhouse.io', 'lever.co', 'glassdoor.com', 'naukri.com', 'myworkdayjobs.com', 'ashbyhq.com'],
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
    containers: ['[id*="cookie" i]', '[class*="cookie-banner" i]', 'ytd-consent-bump-v2-lightbox', '[role="dialog"]', '[aria-modal="true"]'],
    buttonMatch: /^(?:accept all|accept cookies|reject non-essential|reject all|accept|got it)$/i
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

  if (!domain && doc?.querySelector?.('[id*="msg-input"], [contenteditable="true"], textarea')) {
    capabilities.replies = true;
  }
  if (!domain && doc?.querySelector?.('video')) {
    capabilities.media = true;
    capabilities.ads = true;
  }

  let suggestedActions = sub?.suggestedActions || domain?.suggestedActions || catBase.suggestedActions || [];
  if (!domain && doc?.querySelectorAll) {
    // Dynamically synthesize high-value automations on ANY unmapped site from live DOM signals!
    const dynamicList = [];
    if (capabilities.replies) {
      dynamicList.push(
        { id: 'watch_notify_loop', label: 'Watch & Notify Replies', desc: 'Alert you when new replies arrive here', primary: true },
        { id: 'reply_all_now', label: 'Draft Smart Reply', desc: 'Reply to open conversation' }
      );
    }
    if (findCareerEntryLink(doc, null)) {
      dynamicList.push({ id: 'find_careers_here', label: 'Open Careers / Jobs', desc: 'Navigate to this site\'s job openings' });
    }
    dynamicList.push(
      { id: 'read_screen', label: 'Summarize Page', desc: 'Read key info on this page', primary: dynamicList.length === 0 },
      { id: 'save_image', label: 'Download Image', desc: 'Save prominent pic or choose from page' },
      { id: 'extract_contacts', label: 'Extract Links & Emails', desc: 'Grab contact links & emails' }
    );
    suggestedActions = dynamicList;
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
    suggestedActions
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

export function findAdSkipTarget(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const play = classifyWebsiteKnowledge(typeof window !== 'undefined' ? window.location.href : '', doc);
  const selectors = [
    ...(play.adSelectors || SITE_CATEGORIES.video_media.adSelectors),
    '.ytp-skip-ad-button__text',
    'button[aria-label*="Skip" i]',
    '[class*="skip-ad" i]'
  ];

  // Wake modern YouTube ad player controls with pointermove + mousemove so hidden/fading skip button exposes itself
  const adPlayer = doc.querySelector('.html5-video-player.ad-showing, .html5-video-player');
  if (adPlayer && adPlayer.classList?.contains('ad-showing')) {
    try {
      adPlayer.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
      adPlayer.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      adPlayer.querySelector('video')?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    } catch (_) {}
  }

  for (const sel of selectors) {
    const list = doc.querySelectorAll(sel);
    for (const rawEl of list) {
      const el = rawEl.closest('button, [role="button"]') || rawEl;
      if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') continue;
      if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) continue;
      try {
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
      } catch (_) { continue; }
      const lbl = getElLabel(el).toLowerCase();
      if (lbl && (/^\d+$/.test(lbl) || /^skip\s+in\s+\d+/i.test(lbl) || /\bin\s+\d+\s*s\b/i.test(lbl))) continue;
      if (sel.includes('skip') && lbl && !/\bskip\b/i.test(lbl) && !el.classList?.contains('ytp-skip-ad-button') && !el.classList?.contains('ytp-ad-skip-button-modern')) continue;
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
 * Clicks an active skip button AND invokes YouTube MAIN-world skip/ad-seek fallback,
 * verifying the ad actually cleared before reporting success.
 */
export async function executeAdSkipAttempt(doc = document, ignoreHost = null) {
  const adHit = findAdSkipTarget(doc, ignoreHost);
  if (!adHit?.el) return { found: false, skipped: false, target: null };

  dispatchRealClick(adHit.el);
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      await new Promise((res) => {
        chrome.runtime.sendMessage({ type: 'PAWPLY_SKIP_AD_MAIN' }, () => {
          void chrome.runtime.lastError;
          res();
        });
      });
    } catch (_) {}
  }

  await new Promise((r) => setTimeout(r, 320));
  const stillShowingAd = Boolean(doc.querySelector('.html5-video-player.ad-showing')) && Boolean(findAdSkipTarget(doc, ignoreHost));
  return { found: true, skipped: !stillShowingAd, target: adHit };
}

/**
 * Reliable Short-Form Video end & loop-wrap detector for YouTube Shorts / Instagram Reels / TikTok.
 * Prioritizes actively playing / marked-active reel video over preloaded paused siblings.
 */
export function detectShortVideoEnded(doc = document, urlStr = '', trackerMap = new WeakMap(), ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const play = classifyWebsiteKnowledge(urlStr, doc);
  if (!play.supportsShorts) return null;
  const nextSelectors = play.nextShortSelectors?.length
    ? play.nextShortSelectors
    : SITE_CATEGORIES.short_form_feed.nextShortSelectors;

  let activeVideo = doc.querySelector('ytd-reel-video-renderer[is-active] video, [data-e2e="feed-video"] video');
  if (activeVideo && !isNodeVisible(activeVideo, ignoreHost)) activeVideo = null;

  if (!activeVideo) {
    const candidates = [...doc.querySelectorAll('video')].filter((v) => {
      if (!isNodeVisible(v, ignoreHost)) return false;
      const r = v.getBoundingClientRect();
      return r.height >= 160 && r.width >= 110;
    });
    const centerY = (window.innerHeight || 800) * 0.5;
    candidates.sort((a, b) => {
      const playingDiff = ((!b.paused && b.readyState >= 2) ? 1 : 0) - ((!a.paused && a.readyState >= 2) ? 1 : 0);
      if (playingDiff !== 0) return playingDiff;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return Math.abs((ra.top + ra.height * 0.5) - centerY) - Math.abs((rb.top + rb.height * 0.5) - centerY);
    });
    activeVideo = candidates[0] || null;
  }
  if (!activeVideo) return null;

  const dur = Number(activeVideo.duration || 0);
  const cur = Number(activeVideo.currentTime || 0);
  if (!Number.isFinite(dur) || dur < 1.5 || activeVideo.paused) return null;

  const prev = trackerMap.get(activeVideo) || { maxSeen: 0, lastTime: cur, lastTriggeredAt: 0 };
  const now = Date.now();
  const nearEnd = (dur - cur) <= 0.65;
  const wrappedBackward = cur + 0.5 < prev.lastTime && prev.maxSeen >= Math.max(1.2, dur * 0.65);
  const loopedAfterEnd = wrappedBackward && (now - prev.lastTriggeredAt > 1800);

  if (cur > prev.maxSeen) prev.maxSeen = cur;
  prev.lastTime = cur;

  if (activeVideo.ended || nearEnd || loopedAfterEnd) {
    if (now - prev.lastTriggeredAt < 1800) {
      trackerMap.set(activeVideo, prev);
      return null;
    }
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

export function advanceShortVideo(shortHit, doc = document) {
  let clicked = false;
  if (shortHit?.nextEl) {
    clicked = dispatchRealClick(shortHit.nextEl);
  }
  try {
    const ytHost = doc.querySelector('ytd-shorts, #shorts-container, #shorts-inner-container');
    if (clicked) {
      ytHost?.scrollBy?.({ top: Math.round((ytHost.clientHeight || window.innerHeight || 720) * 0.9), behavior: 'smooth' });
      return true;
    }
    const keyOpts = { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true };
    ytHost?.dispatchEvent?.(new KeyboardEvent('keydown', keyOpts));
    doc.body?.dispatchEvent?.(new KeyboardEvent('keydown', keyOpts));
    doc.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
    const scroller = doc.querySelector('#shorts-container, ytd-shorts #shorts-inner-container, [role="feed"]');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 40) {
      scroller.scrollBy({ top: scroller.clientHeight || 720, behavior: 'smooth' });
    } else {
      ytHost?.dispatchEvent?.(new WheelEvent('wheel', { deltaY: 480, bubbles: true }));
      window.scrollBy({ top: Math.round((window.innerHeight || 800) * 0.92), behavior: 'smooth' });
    }
    return true;
  } catch (_) {
    return clicked;
  }
}

export function detectBlockingPopup(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return null;
  const orderedRules = [...OBSTACLE_TAXONOMY].sort((a, b) => b.priority - a.priority);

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

export function scanIncomingMessages(doc = document, ignoreHost = null) {
  if (!doc?.querySelectorAll) return { unreadThreads: [], activeIncoming: null };
  const play = classifyWebsiteKnowledge(typeof window !== 'undefined' ? window.location.href : '', doc);

  const unreadThreads = [];
  for (const row of doc.querySelectorAll(play.threadRowSelectors.join(','))) {
    if (!isNodeVisible(row, ignoreHost)) continue;
    const hasUnread = row.classList.contains('zE')
      || Boolean(row.querySelector('.msg-conversation-card__unread-count, .notification-badge--show, [aria-label*="unread" i], [class*="unread" i]'));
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

export function getContextualImageOptions(doc = document, urlStr = '', mousePt = null, ignoreHost = null) {
  if (!doc?.querySelectorAll) return { empty: true };

  // 1. Exact single video watch page -> resolve exact YouTube video thumbnail directly!
  try {
    const u = new URL(urlStr || (typeof window !== 'undefined' ? window.location.href : ''));
    if (/youtube\.com$/i.test(u.hostname.replace(/^www\./, '')) && u.pathname.startsWith('/watch')) {
      const vidId = u.searchParams.get('v');
      if (vidId) {
        const title = getElLabel(doc.querySelector('ytd-watch-metadata h1, #title h1, h1')) || `youtube-${vidId}`;
        return {
          exact: {
            el: doc.querySelector('video, .html5-video-player') || doc.body,
            src: `https://i.ytimg.com/vi/${vidId}/maxresdefault.jpg`,
            fallbackSrc: `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
            alt: title.slice(0, 64)
          }
        };
      }
    }
  } catch (_) {}

  // 2. If user is literally pointing at a specific large image, prefer it directly
  if (mousePt && Number.isFinite(mousePt.x) && Number.isFinite(mousePt.y) && typeof doc.elementsFromPoint === 'function') {
    for (const el of doc.elementsFromPoint(mousePt.x, mousePt.y)) {
      if (el?.tagName === 'IMG' && (el.currentSrc || el.src) && isNodeVisible(el, ignoreHost)) {
        const r = el.getBoundingClientRect();
        if (r.width >= 90 && r.height >= 70) {
          return { exact: { el, src: el.currentSrc || el.src, alt: getElLabel(el) } };
        }
      }
    }
  }

  // 3. Collect all distinct visible candidate thumbnails / pictures on screen
  const seenSrc = new Set();
  const candidates = [];
  for (const img of doc.querySelectorAll('img[src]')) {
    if (!isNodeVisible(img, ignoreHost)) continue;
    const src = img.currentSrc || img.src || '';
    if (!src || src.startsWith('data:image/svg') || seenSrc.has(src)) continue;
    const r = img.getBoundingClientRect();
    if (r.width < 110 || r.height < 72) continue;
    // Skip tiny channel avatars
    if (img.closest('#avatar, ytd-channel-avatar, [class*="avatar" i]')) continue;
    seenSrc.add(src);
    const card = img.closest('ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, shreddit-post, article, [role="listitem"]');
    const titleEl = card?.querySelector?.('#video-title, h1, h2, h3, [slot="title"]');
    const label = (getElLabel(titleEl) || getElLabel(img) || `Image ${candidates.length + 1}`).slice(0, 56);
    candidates.push({
      id: `img_${candidates.length + 1}`,
      label,
      src,
      el: img,
      area: r.width * r.height
    });
  }

  candidates.sort((a, b) => b.area - a.area);
  if (candidates.length === 0) {
    const single = findProminentImageTarget(doc, null, ignoreHost);
    return single ? { exact: single } : { empty: true };
  }
  if (candidates.length === 1) {
    return { exact: { el: candidates[0].el, src: candidates[0].src, alt: candidates[0].label } };
  }
  return {
    ambiguous: true,
    kind: 'save_image',
    prompt: 'Which thumbnail or pic should I download? Pick one or tell me the number/name:',
    options: candidates.slice(0, 4)
  };
}

export function getContextualSubscribeOptions(doc = document, urlStr = '', queryName = '', ignoreHost = null) {
  if (!doc?.querySelectorAll) return { empty: true };
  const cleanTarget = String(queryName || '').replace(/^(?:to|the)\s+/i, '').trim().toLowerCase();

  const isValidSubBtn = (el) => {
    if (!el || !isNodeVisible(el, ignoreHost)) return false;
    if (el.closest?.('ytd-guide-renderer, ytd-mini-guide-renderer, nav[aria-label*="sidebar" i], [role="navigation"]')) return false;
    if (el.tagName === 'A') return false;
    return true;
  };

  // 1. Direct visible Subscribe / Follow buttons (like YouTube watch page or open channel profile)
  const directBtns = [];
  for (const sel of [
    'ytd-subscribe-button-renderer button',
    '#subscribe-button button',
    'button[aria-label*="Subscribe to" i]',
    'button[aria-label^="Subscribe" i]',
    'button[aria-label^="Follow" i]',
    'button[aria-label^="Connect" i]'
  ]) {
    for (const el of doc.querySelectorAll(sel)) {
      if (!isValidSubBtn(el) || directBtns.includes(el)) continue;
      directBtns.push(el);
    }
  }

  if (directBtns.length === 1 && !cleanTarget) {
    const chTitle = getElLabel(doc.querySelector('ytd-watch-metadata #channel-name a, #channel-name #text, ytd-c4-tabbed-header-renderer #channel-name, h1')) || getElLabel(directBtns[0]);
    return { exact: { el: directBtns[0], label: chTitle || 'Subscribe' } };
  }

  // 2. Match explicit channel/creator name if user already said e.g. "subscribe to Fireship"
  if (cleanTarget) {
    const btnHit = directBtns.find((b) => getElLabel(b).toLowerCase().includes(cleanTarget));
    if (btnHit) return { exact: { el: btnHit, label: getElLabel(btnHit) } };
  }

  // 3. Scan visible creator/channel cards on feed
  const seenCh = new Set();
  const channels = [];
  for (const a of doc.querySelectorAll('#channel-name a, ytd-channel-name a, [data-testid="User-Name"] a, a[href^="/@"], a[href*="/channel/"]')) {
    if (!isNodeVisible(a, ignoreHost)) continue;
    if (a.closest?.('ytd-guide-renderer, ytd-mini-guide-renderer, [role="navigation"]')) continue;
    const ch = getElLabel(a);
    const href = a.href || a.getAttribute('href') || '';
    if (!ch || ch.length < 2 || seenCh.has(ch.toLowerCase())) continue;
    seenCh.add(ch.toLowerCase());
    channels.push({ id: `ch_${channels.length + 1}`, label: ch.slice(0, 44), href, el: a });
  }

  if (cleanTarget) {
    const matchedCh = channels.find((c) => c.label.toLowerCase().includes(cleanTarget));
    if (matchedCh) return { openUrl: matchedCh.href, label: matchedCh.label };
    return { openSearchChannel: queryName.trim() };
  }

  if (channels.length >= 1) {
    return {
      ambiguous: true,
      kind: 'subscribe',
      prompt: 'Who should I subscribe to? Pick a creator below or say a channel name:',
      options: channels.slice(0, 4)
    };
  }

  return directBtns.length ? { exact: { el: directBtns[0], label: getElLabel(directBtns[0]) } } : { empty: true };
}
