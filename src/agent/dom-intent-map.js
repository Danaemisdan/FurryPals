import { scanDomPlatforms, collectSearchRoots, findVisiblePopups, MODAL_SELECTOR } from '../terrain.js';

const INTENT_RULES = [
  { intent: 'close', patterns: [/\bclose\b/i, /\bcancel\b/i, /\bdismiss\b/i, /\bminimize\b/i, /^[×✕✖]$/] },
  { intent: 'submit', patterns: [/^(?:submit|send application|finish|confirm|complete application)\b/i, /\bsubmit application\b/i] },
  { intent: 'apply', patterns: [/\beasy apply\b/i, /\bquick apply\b/i, /^(?:apply|apply now|apply for this job|apply on company site)\b/i] },
  { intent: 'next', patterns: [/^(?:next|continue|proceed|save & continue)\b/i] },
  { intent: 'compose', patterns: [/\bcompose\b/i, /\bnew message\b/i] },
  { intent: 'search', patterns: [/\bsearch\b/i, /\bfind\b/i, /\bfilter\b/i] },
  { intent: 'oauth_google', patterns: [/\b(?:continue|sign in|log in|login)\s+with\s+google\b/i] },
  { intent: 'auth', patterns: [/^(?:sign in|log in|login|sign in to apply|sign up)\b/i, /\bsign in with\b/i] }
];

function getInputPlaceholderHint(el) {
  if (!el) return '';
  const candidates = [
    el.getAttribute('aria-label'),
    el.getAttribute('aria-placeholder'),
    el.getAttribute('title'),
    el.getAttribute('data-tooltip'),
    el.getAttribute('placeholder'),
    el.getAttribute('name')
  ];

  if (!candidates.some(Boolean)) {
    const id = el.getAttribute('id');
    const lbl = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : el.closest('label');
    if (lbl?.innerText) candidates.push(lbl.innerText);
    const nested = el.querySelector?.('[aria-label], [title], img[alt]');
    if (nested) {
      candidates.push(nested.getAttribute('aria-label') || nested.getAttribute('title') || nested.getAttribute('alt'));
    }
  }

  if (!candidates.some(Boolean) || el.isContentEditable) {
    // Check sibling placeholder nodes (Discord Slate / Slack Quill / LinkedIn / ProseMirror)
    const phEl = el.parentElement?.querySelector?.('[data-slate-placeholder], [data-placeholder], [class*="placeholder" i], .msg-form__placeholder');
    if (phEl?.innerText) candidates.push(phEl.innerText);
    else if (el.getAttribute('data-placeholder')) candidates.push(el.getAttribute('data-placeholder'));
    const parentAria = el.parentElement?.getAttribute?.('aria-label') || el.closest?.('[role="combobox"], [role="search"]')?.getAttribute?.('aria-label');
    if (parentAria) candidates.push(parentAria);
  }

  const seen = new Set();
  const unique = [];
  for (const c of candidates) {
    const clean = (c || '').replace(/\s+/g, ' ').trim();
    const low = clean.toLowerCase();
    if (clean && !seen.has(low)) {
      seen.add(low);
      unique.push(clean);
    }
  }
  return unique.join(' ').trim();
}

function inferIntent(platform) {
  const el = platform.el;
  if (!el) return 'floor';

  const inputHint = getInputPlaceholderHint(el);
  const rawLabel = [inputHint, el.innerText].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  if (platform.kind === 'input' || el.isContentEditable) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    const role = (el.getAttribute('role') || '').toLowerCase();
    const searchWrapper = el.closest('[role="search"], [class*="searchBar" i], [class*="search-box" i], [class*="searchBox" i], [data-list-id="search"]');
    const hint = `${rawLabel} ${el.id || ''} ${el.className || ''}`.toLowerCase();
    if (type === 'password' || /\bpassword|passcode\b/.test(hint)) return 'input_password';
    if (type === 'email' || hint.includes('email')) return 'input_email';
    if (type === 'tel' || /\b(phone|mobile|cell|tel)\b/.test(hint)) return 'input_phone';
    if (type === 'url' || /\b(linkedin|github|portfolio|website|url|link)\b/.test(hint)) return 'input_link';
    if (hint.includes('name')) return 'input_name';
    if (searchWrapper || type === 'search' || /\bsearch\b/.test(hint) || (role === 'combobox' && !/\b(message|chat|reply|comment|dm|write)\b/.test(hint))) {
      return 'search_input';
    }
    if (
      el.isContentEditable ||
      role === 'textbox' ||
      el.getAttribute('aria-multiline') === 'true' ||
      el.tagName.toLowerCase() === 'textarea' ||
      /\b(message|chat|reply|note|write|comment|post|dm|compose)\b/.test(hint)
    ) {
      return 'input_message';
    }
    return 'input_text';
  }

  // Never classify chat message rows or long paragraphs as job apply/submit action triggers
  const isChatMessageNode = Boolean(
    el.closest?.('[id^="chat-messages-"], [data-list-item-id*="chat-messages"], [role="log"]')
    || el.matches?.('[id^="chat-messages-"], [data-list-item-id*="chat-messages"], .msg-s-event-listitem')
  );
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute('role') || '').toLowerCase();
  const isTrueTrigger = tag === 'button' || tag === 'a' || role === 'button' || (tag === 'input' && /^(submit|button)$/i.test(el.type || ''));

  if (!isChatMessageNode && rawLabel.length <= 64) {
    for (const rule of INTENT_RULES) {
      if ((rule.intent === 'apply' || rule.intent === 'submit' || rule.intent === 'next') && !isTrueTrigger) continue;
      if (rule.patterns.some((re) => re.test(rawLabel))) return rule.intent;
    }
  }

  if (platform.kind === 'button') {
    if (el.getAttribute('role') === 'tab') return 'tab_switch';
    return 'action';
  }
  if (el.tagName.toLowerCase() === 'a') return 'navigation';
  return 'read';
}

function getContextLabel(el) {
  const container = el.closest('[role="dialog"], .modal, [data-pawply-modal], [class*="overlay-card"], [class*="msg-convo"], section, aside');
  if (!container) return '';
  const heading = container.querySelector('h1, h2, h3, [class*="header"] a, [class*="title"]');
  return heading ? (heading.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 42) : '';
}

function getElementLabel(el) {
  if (!el) return '';
  const hint = getInputPlaceholderHint(el);
  const text = (
    hint ||
    el.innerText ||
    el.value ||
    ''
  ).replace(/\s+/g, ' ').trim();
  return text.slice(0, 64);
}

const SYNONYM_MAP = {
  search: ['find', 'lookup', 'query', 'filter', 'browse'],
  find: ['search', 'lookup', 'query'],
  message: ['chat', 'dm', 'reply', 'comment', 'post', 'send', 'compose', 'write', 'textbox'],
  chat: ['message', 'dm', 'reply', 'comment'],
  send: ['submit', 'post', 'reply', 'confirm', 'enter'],
  submit: ['send', 'apply', 'confirm', 'save', 'next', 'continue'],
  apply: ['submit', 'enroll', 'join', 'register'],
  login: ['signin', 'sign', 'auth', 'account', 'enter'],
  signin: ['login', 'auth', 'account'],
  signup: ['register', 'join', 'create', 'account'],
  cart: ['bag', 'basket', 'checkout', 'buy', 'order'],
  buy: ['purchase', 'order', 'checkout', 'cart', 'add'],
  play: ['watch', 'start', 'resume', 'stream', 'listen'],
  pause: ['stop', 'halt', 'mute'],
  like: ['upvote', 'favorite', 'heart', 'react', 'thumbs'],
  upvote: ['like', 'thumbs', 'vote'],
  comments: ['comment', 'reply', 'discussion', 'replies'],
  share: ['copy', 'forward', 'repost', 'export', 'download'],
  present: ['preview', 'fullscreen', 'slideshow', 'play'],
  undo: ['revert', 'back'],
  zoom: ['fit', 'scale', 'percent'],
  save: ['bookmark', 'keep', 'store', 'star', 'download'],
  bookmark: ['save', 'star', 'favorite'],
  back: ['previous', 'prev', 'return'],
  next: ['forward', 'continue', 'proceed', 'skip'],
  subscribe: ['follow', 'join', 'connect'],
  join: ['subscribe', 'follow', 'member'],
  settings: ['preferences', 'config', 'options', 'gear'],
  profile: ['account', 'user', 'avatar', 'me'],
  home: ['feed', 'main', 'dashboard', 'start'],
  download: ['export', 'get', 'fetch'],
  upload: ['attach', 'import', 'choose'],
  delete: ['remove', 'trash', 'discard', 'clear']
};

function inferElementRegion(el, p) {
  if (p.isModal || el.closest(MODAL_SELECTOR)) return 'modal';
  if (el.closest('header, [role="banner"]')) return 'header';
  if (el.closest('nav, [role="navigation"]')) return 'nav';
  if (el.closest('aside, [role="complementary"]')) return 'sidebar';
  if (el.closest('footer, [role="contentinfo"]')) return 'footer';
  if (el.closest('form')) return 'form';
  const vh = window.innerHeight || 800;
  const vw = window.innerWidth || 1280;
  if (p.y < Math.min(88, vh * 0.12)) return 'header';
  if (p.xMin < Math.min(260, vw * 0.22) && p.height < 64) return 'sidebar';
  return 'main';
}

function inferElementPurpose(el, kind, intent, region, label) {
  const low = (label || '').toLowerCase();
  if (intent === 'close') return 'dismiss or close overlay';
  if (intent === 'search_input') return 'search or filter content';
  if (intent === 'input_message') return 'compose message or post';
  if (kind === 'input') {
    if (/\b(email|mail)\b/.test(low)) return 'enter email address';
    if (/\b(pass|password)\b/.test(low)) return 'enter password';
    if (/\b(name|user)\b/.test(low)) return 'enter name or username';
    if (/\b(phone|mobile|tel)\b/.test(low)) return 'enter phone number';
    if (/\b(url|link|website)\b/.test(low)) return 'enter link or URL';
    return 'text input field';
  }
  if (intent === 'submit' || el.getAttribute('type') === 'submit') return 'submit action or form';
  if (/\b(apply|enroll|register|sign up)\b/.test(low)) return 'apply or register';
  if (/\b(sign in|log in|login)\b/.test(low)) return 'sign in to account';
  if (/\b(add to cart|buy|checkout|purchase|order)\b/.test(low)) return 'purchase or cart action';
  if (/\b(play|watch|pause|mute|volume|fullscreen)\b/.test(low)) return 'media playback control';
  if (/\b(like|upvote|react|share|save|bookmark|follow|subscribe|connect)\b/.test(low)) return 'social or list action';
  if (/\b(reply|comment|message|dm|compose|new post|tweet|post)\b/.test(low)) return 'communication action';
  if (/\b(download|export|upload|attach)\b/.test(low)) return 'file transfer action';
  if (/\b(settings|preferences|account|profile|notifications)\b/.test(low)) return 'account or settings control';
  if (region === 'nav' || region === 'header' || kind === 'link') return 'navigate to view or section';
  if (region === 'modal') return 'dialog control';
  return kind === 'button' ? 'trigger action' : 'interactive element';
}

export function buildDomIntentMap(ignoreHost) {
  const platforms = scanDomPlatforms(ignoreHost);
  const nodes = [];
  let seq = 0;

  for (const p of platforms) {
    if (!p.el || p.kind === 'floor') continue;
    const label = getElementLabel(p.el);
    const contextLabel = getContextLabel(p.el);
    const intent = inferIntent(p);
    const region = inferElementRegion(p.el, p);
    const purpose = inferElementPurpose(p.el, p.kind, intent, region, `${label} ${contextLabel}`);
    const keywords = `${label} ${contextLabel} ${region} ${purpose}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2);

    nodes.push({
      id: `n-${++seq}`,
      el: p.el,
      kind: p.kind,
      intent,
      region,
      purpose,
      label,
      contextLabel,
      keywords,
      isModal: p.isModal,
      checkpointState: p.el.dataset.pawplyCp || null,
      rect: {
        left: p.xMin,
        right: p.xMax,
        top: p.y,
        bottom: p.bottom,
        width: p.width,
        height: p.height,
        centerX: p.centerX,
        centerY: p.y + p.height / 2
      },
      z: p.z
    });
  }

  return nodes;
}

const FILLER_WORDS = new Set([
  'can', 'you', 'could', 'would', 'please', 'pls', 'hey', 'pawply',
  'click', 'press', 'tap', 'open', 'hit', 'select', 'go', 'to', 'jump', 'hop',
  'on', 'the', 'a', 'an', 'this', 'that', 'button', 'link', 'tab', 'icon', 'field', 'box'
]);

export function cleanActionQuery(query) {
  const words = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !FILLER_WORDS.has(w));
  return words.join(' ').trim();
}

export function findBestIntentTarget(intentMap, query, { preferredKind = null, ignoreHost = null, allowClose = false } = {}) {
  const cleaned = cleanActionQuery(query);
  const q = cleaned || String(query || '').toLowerCase().trim();
  if (!q) return null;
  const qWords = q.split(/\s+/).filter((w) => w.length >= 2);
  const explicitClose = allowClose || /\b(close|cancel|dismiss|exit|minimize)\b/i.test(query);
  const hasModalOpen = intentMap.some((n) => n.isModal || n.region === 'modal');

  let best = null;
  let bestScore = 0;

  for (const node of intentMap) {
    if (node.checkpointState === 'done') continue;
    if (node.intent === 'close' && !explicitClose) continue;
    let score = 0;
    const labelOnlyLower = (node.label || '').toLowerCase();
    const labelLower = `${node.label} ${node.contextLabel || ''}`.toLowerCase();
    const semanticLower = `${node.region || ''} ${node.purpose || ''} ${node.intent || ''}`.toLowerCase();

    if (labelOnlyLower === q) score += 130;
    else if (labelOnlyLower.startsWith(q)) score += 92;
    else if (labelLower.includes(q)) score += 72;

    for (const w of qWords) {
      if (node.keywords.includes(w)) score += 32;
      else if (labelLower.includes(w)) score += 20;
      else if (semanticLower.includes(w)) score += 18;
      else {
        const syns = SYNONYM_MAP[w];
        if (syns && syns.some((s) => labelLower.includes(s) || semanticLower.includes(s))) {
          score += 18;
        }
      }
      if (node.intent.includes(w)) score += 20;
    }

    if (preferredKind && node.kind === preferredKind) score += 22;
    if (preferredKind === 'input' && !/\b(search|find|lookup|query)\b/.test(q)) {
      if (node.intent === 'input_message') score += 48;
      else if (node.intent === 'search_input') score -= 60;
    }
    if (node.isModal || node.region === 'modal') score += (hasModalOpen ? 46 : 12);
    if (node.region === 'main' || node.region === 'form') score += 4;
    if (node.kind === 'button' || node.kind === 'input') score += 8;

    if (score > bestScore) {
      bestScore = score;
      best = node;
    }
  }

  if (best && bestScore >= 16) {
    best._score = bestScore;
    return best;
  }

  // Fallback: live TreeWalker text scan for custom spans/divs not in standard selectors
  const fb = findFallbackClickableByText(q, ignoreHost, explicitClose);
  if (fb) fb._score = 18;
  return fb;
}

export function findFallbackClickableByText(query, ignoreHost, allowClose = false) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return null;

  let bestFallback = null;
  let bestScore = 0;

  const roots = collectSearchRoots(ignoreHost);
  for (const { root, ox, oy } of roots) {
    const startNode = root.body || root;
    if (!startNode) continue;

    try {
      const walker = (root.ownerDocument || document).createTreeWalker(startNode, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const txt = (node.textContent || '').trim();
        if (txt.length < 2 || txt.length > 90) continue;
        const txtLow = txt.toLowerCase();
        if (!txtLow.includes(q)) continue;

        const parent = node.parentElement;
        if (!parent) continue;
        if (ignoreHost && (parent === ignoreHost || ignoreHost.contains(parent))) continue;

        const win = parent.ownerDocument?.defaultView || window;
        const pStyle = win.getComputedStyle(parent);
        if (pStyle.display === 'none' || pStyle.visibility === 'hidden' || parseFloat(pStyle.opacity) === 0) continue;

        const clickable = parent.closest('a, button, [role="button"], [role="listitem"], [role="treeitem"], [role="tab"], [role="link"], [role="option"], [tabindex="0"], [data-list-item-id], li') || parent;
        const aria = `${clickable.getAttribute?.('aria-label') || ''} ${clickable.getAttribute?.('title') || ''}`;
        if (!allowClose && /\b(close|dismiss|cancel|minimize)\b/i.test(aria)) continue;
        const r = clickable.getBoundingClientRect();
        const rect = {
          left: r.left + ox,
          right: r.right + ox,
          top: r.top + oy,
          bottom: r.bottom + oy,
          width: r.width,
          height: r.height
        };
        if (rect.width < 10 || rect.height < 10) continue;
        if (rect.bottom < -window.innerHeight * 0.4 || rect.top > window.innerHeight * 1.4 || rect.right < 0 || rect.left > window.innerWidth) continue;

        const isInteractive = clickable !== parent || /^(a|button)$/i.test(clickable.tagName);
        const matchScore = (txtLow === q ? 100 : txtLow.startsWith(q) ? 65 : 30) + (isInteractive ? 25 : 0);
        if (matchScore > bestScore) {
          bestScore = matchScore;
          bestFallback = {
            id: 'fallback',
            el: clickable,
            kind: isInteractive ? 'button' : 'text',
            intent: 'action',
            label: txt.slice(0, 48),
            keywords: txtLow.split(/[^a-z0-9]+/).filter(Boolean),
            isModal: Boolean(clickable.closest('[role="dialog"], .modal')),
            rect: {
              ...rect,
              centerX: rect.left + rect.width / 2,
              centerY: rect.top + rect.height / 2
            }
          };
        }
      }
    } catch (_) {}
  }
  return bestFallback;
}

const SCREEN_NOISE_RE = /^(?:\d+\s+notifications?|no pending invitations|no results found|are these results helpful\??|is this information helpful\??|skip to.*|main navigation|search|menu|close|loading\.+)$/i;

function readSiteName(host, cleanTitle) {
  const metaSite = document.querySelector('meta[property="og:site_name"], meta[name="application-name"], meta[name="apple-mobile-web-app-title"]')?.getAttribute('content')?.trim();
  if (metaSite && metaSite.length >= 2 && metaSite.length <= 42) return metaSite;
  if (host) {
    const parts = host.split('.').filter(Boolean);
    const core = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    if (core && core.length >= 2) return core.charAt(0).toUpperCase() + core.slice(1);
  }
  return cleanTitle.split(/[\|\-–—·:]/).pop()?.trim() || 'this site';
}

function readJsonLdTypes() {
  const types = [];
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (let i = 0; i < Math.min(scripts.length, 4); i++) {
    try {
      const raw = scripts[i].textContent || '';
      if (!raw || raw.length > 24000) continue;
      const matches = raw.matchAll(/"@type"\s*:\s*"([^"]{2,40})"/g);
      for (const m of matches) types.push(m[1].toLowerCase());
    } catch {}
  }
  return types;
}

export function classifyWebsite(intentMap = []) {
  const host = (window.location?.hostname || '').replace(/^www\./, '').toLowerCase();
  const path = (window.location?.pathname || '/').toLowerCase();
  const cleanTitle = (document.title || '').replace(/^\(\d+\)\s*/, '').trim();
  const appName = readSiteName(host, cleanTitle);

  const activeTab = (document.querySelector('[aria-current="page"], [role="tab"][aria-selected="true"]')?.innerText || '')
    .replace(/\s+/g, ' ')
    .trim();

  const topPopup = findVisiblePopups()[0]?.el || null;
  const headingEl = (topPopup && topPopup.querySelector('h1, h2, h3, [role="heading"], [class*="header" i]'))
    || document.querySelector('[role="dialog"] h1, [role="dialog"] h2, .artdeco-modal h2, main h1, article h1, h1');
  const h1 = (headingEl?.innerText || '').replace(/\s+/g, ' ').trim();
  const section = (!topPopup && activeTab && activeTab.length <= 42 ? activeTab : '')
    || (h1 && h1.length <= 64 && !SCREEN_NOISE_RE.test(h1) ? h1 : '')
    || cleanTitle.split(/[\|\-–—]/)[0]?.trim()
    || '';

  // Fast O(1) structural scoring across universal UI & schema signals
  const scores = {
    'Job / Career Portal': 0,
    'Messaging / Chat App': 0,
    'Video / Media Player': 0,
    'E-commerce / Store': 0,
    'Code / Repository': 0,
    'Social Feed / Community': 0,
    'Form / Application': 0,
    'Authentication / Sign-In': 0,
    'Search Results': 0,
    'Article / Documentation': 0
  };

  const jsonTypes = readJsonLdTypes();
  for (const t of jsonTypes) {
    if (t.includes('jobposting')) scores['Job / Career Portal'] += 50;
    if (t.includes('product') || t.includes('offer')) scores['E-commerce / Store'] += 45;
    if (t.includes('video')) scores['Video / Media Player'] += 45;
    if (t.includes('article') || t.includes('news') || t.includes('techarticle')) scores['Article / Documentation'] += 35;
    if (t.includes('softwaresourcecode')) scores['Code / Repository'] += 45;
  }

  const labelBlob = intentMap.map((n) => `${n.label} ${n.purpose}`).join(' ').toLowerCase();
  const urlText = `${path} ${cleanTitle.toLowerCase()}`;

  // Structural DOM probes (instant querySelector checks)
  const hasPassword = !!document.querySelector('input[type="password"]');
  const videos = [...document.querySelectorAll('video')];
  const hasHeroVideo = videos.some((v) => {
    const r = v.getBoundingClientRect();
    return r.width >= 460 && r.height >= 240 && !v.closest('article, [data-urn*="activity"], [class*="feed" i]');
  });
  const formInputs = intentMap.filter((n) => n.kind === 'input' && n.intent !== 'search_input').length;
  const messageBoxes = intentMap.filter((n) => n.intent === 'input_message').length;
  const articleCount = document.querySelectorAll('article').length;
  const hasPreCode = document.querySelectorAll('pre code').length >= 2;
  const hasFileInput = !!document.querySelector('input[type="file"]');

  if (hasPassword) scores['Authentication / Sign-In'] += 45;
  if (/\b(youtube\.com|vimeo\.com|twitch\.tv|netflix\.com)\b/i.test(host) || /^\/(watch|shorts|video)/i.test(path)) {
    scores['Video / Media Player'] += 48;
  } else if (hasHeroVideo) {
    scores['Video / Media Player'] += 34;
  } else if (videos.length > 0) {
    scores['Video / Media Player'] += 8;
  }
  if (/\b(feed|start a post|my network|repost|like|comment|connect|followers?)\b/.test(labelBlob + ' ' + urlText)) {
    scores['Social Feed / Community'] += 40;
  }
  if (messageBoxes > 0 && /\b(send|reply|channel|dm|message|chat|inbox|thread)\b/.test(labelBlob + ' ' + urlText) && !/\/feed\b/.test(path)) {
    scores['Messaging / Chat App'] += 40;
  }
  if (/\b(apply|easy apply|save job|resume|salary|applicant|careers?|jobs?|hiring)\b/.test(labelBlob + ' ' + urlText)) {
    scores['Job / Career Portal'] += 36;
  }
  if (hasFileInput && formInputs >= 2) scores['Form / Application'] += 28;
  if (formInputs >= 3) scores['Form / Application'] += 26;
  if (/\b(add to cart|buy now|checkout|cart|bag|wishlist|price|qty)\b/.test(labelBlob)) {
    scores['E-commerce / Store'] += 40;
  }
  if (hasPreCode || /\b(pull requests?|commits?|issues?|branches?|code|fork|star|repository)\b/.test(labelBlob + ' ' + urlText)) {
    scores['Code / Repository'] += 34;
  }
  if (/\b(like|upvote|repost|comment|share|follow|feed|post)\b/.test(labelBlob) && articleCount >= 1) {
    scores['Social Feed / Community'] += 30;
  }
  if (/[?&](q|query|search|k|keyword)=/.test(window.location?.search || '') || /\bsearch\b/.test(path)) {
    scores['Search Results'] += 28;
  }
  if (articleCount >= 1 || document.querySelectorAll('main p, article p').length >= 4) {
    scores['Article / Documentation'] += 16;
  }

  let siteCategory = 'Web Application';
  let topScore = 15;
  for (const [cat, sc] of Object.entries(scores)) {
    if (sc > topScore) {
      topScore = sc;
      siteCategory = cat;
    }
  }

  const purposeMap = {
    'Job / Career Portal': 'Browse job listings, review role details, or submit applications',
    'Messaging / Chat App': 'Read threads, switch channels, and write or send messages',
    'Video / Media Player': 'Play or control media and browse recommendations or comments',
    'E-commerce / Store': 'Inspect products, filter catalog items, or manage your cart',
    'Code / Repository': 'Browse source files, issues, pull requests, and documentation',
    'Social Feed / Community': 'Browse posts, react or comment, and navigate feeds',
    'Form / Application': 'Fill input fields, upload files, and submit the form',
    'Authentication / Sign-In': 'Enter credentials to sign in or create an account',
    'Search Results': 'Review matched results, filter queries, or open a result',
    'Article / Documentation': 'Read structured documentation or article content',
    'Web Application': 'Navigate sections, trigger controls, or fill interactive inputs'
  };

  return {
    appName,
    section,
    cleanTitle,
    siteCategory,
    purposeSummary: purposeMap[siteCategory]
  };
}

export function describeSiteMap(intentMap = [], screen = null) {
  const ctx = screen || analyzeScreenContext(intentMap);
  const byRegion = {};
  for (const node of intentMap) {
    if (!node.label || node.label.length < 2 || SCREEN_NOISE_RE.test(node.label)) continue;
    const reg = node.region || 'main';
    if (!byRegion[reg]) byRegion[reg] = [];
    if (byRegion[reg].length < 4 && !byRegion[reg].some((x) => x.label === node.label)) {
      byRegion[reg].push({ label: node.label, purpose: node.purpose, kind: node.kind });
    }
  }
  const regionSummaries = Object.entries(byRegion)
    .slice(0, 4)
    .map(([reg, items]) => `${reg}: ${items.map((it) => `"${it.label}" (${it.purpose})`).join(', ')}`);
  return {
    where: ctx.where,
    siteCategory: ctx.siteCategory,
    purposeSummary: ctx.purposeSummary,
    regionSummaries
  };
}

export function readAndAnalyzeScreen(intentMap = [], ignoreHost = null) {
  const screen = analyzeScreenContext(intentMap);
  const vh = window.innerHeight || 800;

  // 1. Extract live conversation messages when on Messaging / Chat / Mail apps
  const messageNodes = document.querySelectorAll(
    '[id^="chat-messages-"], [data-list-item-id*="chat-messages"], [class*="messageContent" i], [data-message-id], [data-testid*="message" i], .msg-s-event-listitem, [data-legacy-thread-id]'
  );
  const recentMessages = [];
  for (const el of messageNodes) {
    if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 10 || r.bottom < 0 || r.top > vh) continue;
    const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (txt.length >= 2 && txt.length <= 240 && !SCREEN_NOISE_RE.test(txt)) {
      if (!recentMessages.includes(txt)) recentMessages.push(txt);
    }
  }
  const latestMessages = recentMessages.slice(-5);

  // 2. Extract high-information visible paragraphs / list items from main/article/dialog
  const blocks = document.querySelectorAll('[role="dialog"] p, [role="dialog"] li, main p, main li, article p, article li, [role="main"] p');
  const candidateSentences = [];
  for (const b of blocks) {
    if (ignoreHost && (b === ignoreHost || ignoreHost.contains(b))) continue;
    const r = b.getBoundingClientRect();
    if (r.width < 80 || r.height < 12 || r.bottom < 0 || r.top > vh * 1.2) continue;
    const txt = (b.innerText || '').replace(/\s+/g, ' ').trim();
    if (txt.length >= 24 && txt.length <= 280 && !SCREEN_NOISE_RE.test(txt)) {
      candidateSentences.push(txt);
      if (candidateSentences.length >= 16) break;
    }
  }

  // Score sentences by information density (numbers, proper nouns/colons, non-boilerplate)
  const rankedPoints = [...new Set(candidateSentences)]
    .map((s) => {
      let score = Math.min(20, s.length / 12);
      if (/\d|%|\$|₹/.test(s)) score += 12;
      if (/[A-Z][a-z]+/.test(s)) score += 6;
      if (/cookie|privacy|terms of service|all rights reserved|sign up to continue/i.test(s)) score -= 30;
      return { s, score };
    })
    .filter((x) => x.score > 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.s);

  const primaryActions = intentMap
    .filter((n) => (n.kind === 'button' || n.kind === 'input') && n.label && n.intent !== 'close' && !SCREEN_NOISE_RE.test(n.label))
    .slice(0, 5)
    .map((n) => n.label);

  let analysisText = '';
  if (latestMessages.length > 0) {
    analysisText = `On ${screen.where} (${screen.siteCategory}) — recent visible messages:\n• ${latestMessages.join('\n• ')}`;
  } else if (rankedPoints.length > 0) {
    const head = screen.headings.length ? ` [${screen.headings[0]}]` : '';
    analysisText = `On ${screen.where}${head} (${screen.siteCategory}):\n• ${rankedPoints.join('\n• ')}`;
  } else if (screen.mainSnippet) {
    analysisText = `On ${screen.where} (${screen.siteCategory}): ${screen.mainSnippet.slice(0, 220)}`;
  } else {
    analysisText = `On ${screen.where} (${screen.siteCategory}): ${screen.purposeSummary}.`;
  }

  return {
    screen,
    latestMessages,
    rankedPoints,
    primaryActions,
    analysisText
  };
}

export function analyzeScreenContext(intentMap = []) {
  const { appName, section, cleanTitle, siteCategory, purposeSummary } = classifyWebsite(intentMap);
  const topPopup = findVisiblePopups()[0]?.el || null;

  const modalHeadingNodes = topPopup
    ? [...topPopup.querySelectorAll('h1, h2, h3, [role="heading"], [class*="header" i]')]
    : [];
  const pageHeadingNodes = [...document.querySelectorAll('[role="dialog"] h1, [role="dialog"] h2, .artdeco-modal h2, main h1, main h2, article h1, article h2, h1, h2')];

  const headings = [...modalHeadingNodes, ...pageHeadingNodes]
    .filter((h) => {
      const r = h.getBoundingClientRect();
      if (r.width < 24 || r.height < 12) return false;
      const st = window.getComputedStyle(h);
      return st.display !== 'none' && st.visibility !== 'hidden' && st.clip !== 'rect(0px, 0px, 0px, 0px)';
    })
    .map((h) => (h.innerText || '').replace(/\s+/g, ' ').trim())
    .filter((t) => t.length >= 3 && t.length <= 80 && !SCREEN_NOISE_RE.test(t))
    .slice(0, 4);

  const visibleTopics = [...new Set(
    intentMap
      .filter((n) => n.label && n.label.length >= 3 && n.label.length <= 46 && !SCREEN_NOISE_RE.test(n.label) && n.intent !== 'close')
      .map((n) => n.label)
  )].slice(0, 8);

  const topLabels = visibleTopics.slice(0, 6);
  const mainEl = topPopup || document.querySelector('[role="dialog"], .artdeco-modal, main, article, [role="main"]') || document.body;
  const rawMain = (mainEl?.innerText || '').replace(/\s+/g, ' ').trim();
  const mainSnippet = rawMain.slice(0, 520);
  const where = section && section.toLowerCase() !== appName.toLowerCase()
    ? `${appName} (${section})`
    : appName;

  return {
    appName,
    section,
    where,
    siteCategory,
    purposeSummary,
    title: cleanTitle,
    headings: [...new Set(headings)],
    visibleTopics,
    topLabels,
    mainSnippet,
    hasModal: Boolean(topPopup) || intentMap.some((n) => n.isModal)
  };
}

export function summarizeVisibleContext(intentMap) {
  return analyzeScreenContext(intentMap);
}
