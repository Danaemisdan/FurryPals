// Algorithmic Task Parser, Website Resolver, and Multi-Step Workflow Bifurcator

const SITE_DIRECTORY = {
  linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com', searchUrl: 'https://www.linkedin.com/search/results/all/?keywords={q}' },
  github: { name: 'GitHub', url: 'https://github.com', searchUrl: 'https://github.com/search?q={q}' },
  gh: { name: 'GitHub', url: 'https://github.com', searchUrl: 'https://github.com/search?q={q}' },
  youtube: { name: 'YouTube', url: 'https://www.youtube.com', searchUrl: 'https://www.youtube.com/results?search_query={q}' },
  yt: { name: 'YouTube', url: 'https://www.youtube.com', searchUrl: 'https://www.youtube.com/results?search_query={q}' },
  google: { name: 'Google', url: 'https://www.google.com', searchUrl: 'https://www.google.com/search?q={q}' },
  gmail: { name: 'Gmail', url: 'https://mail.google.com', searchUrl: 'https://mail.google.com/mail/u/0/#search/{q}' },
  discord: { name: 'Discord', url: 'https://discord.com/app' },
  twitter: { name: 'X', url: 'https://x.com', searchUrl: 'https://x.com/search?q={q}' },
  x: { name: 'X', url: 'https://x.com', searchUrl: 'https://x.com/search?q={q}' },
  reddit: { name: 'Reddit', url: 'https://www.reddit.com', searchUrl: 'https://www.reddit.com/search/?q={q}' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com' },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com' },
  claude: { name: 'Claude', url: 'https://claude.ai' },
  gemini: { name: 'Gemini', url: 'https://gemini.google.com' },
  notion: { name: 'Notion', url: 'https://www.notion.so' },
  figma: { name: 'Figma', url: 'https://www.figma.com' },
  indeed: { name: 'Indeed', url: 'https://www.indeed.com', searchUrl: 'https://www.indeed.com/jobs?q={q}' },
  naukri: { name: 'Naukri', url: 'https://www.naukri.com' },
  glassdoor: { name: 'Glassdoor', url: 'https://www.glassdoor.com' },
  wellfound: { name: 'Wellfound', url: 'https://wellfound.com/jobs' },
  angellist: { name: 'Wellfound', url: 'https://wellfound.com/jobs' },
  lever: { name: 'Lever', url: 'https://jobs.lever.co' },
  greenhouse: { name: 'Greenhouse', url: 'https://boards.greenhouse.io' },
  amazon: { name: 'Amazon', url: 'https://www.amazon.com', searchUrl: 'https://www.amazon.com/s?k={q}' },
  flipkart: { name: 'Flipkart', url: 'https://www.flipkart.com', searchUrl: 'https://www.flipkart.com/search?q={q}' },
  netflix: { name: 'Netflix', url: 'https://www.netflix.com', searchUrl: 'https://www.netflix.com/search?q={q}' },
  spotify: { name: 'Spotify', url: 'https://open.spotify.com', searchUrl: 'https://open.spotify.com/search/{q}' },
  stackoverflow: { name: 'Stack Overflow', url: 'https://stackoverflow.com', searchUrl: 'https://stackoverflow.com/search?q={q}' },
  wikipedia: { name: 'Wikipedia', url: 'https://en.wikipedia.org', searchUrl: 'https://en.wikipedia.org/wiki/Special:Search?search={q}' },
  wiki: { name: 'Wikipedia', url: 'https://en.wikipedia.org', searchUrl: 'https://en.wikipedia.org/wiki/Special:Search?search={q}' },
  drive: { name: 'Google Drive', url: 'https://drive.google.com' },
  docs: { name: 'Google Docs', url: 'https://docs.google.com' },
  sheets: { name: 'Google Sheets', url: 'https://docs.google.com/spreadsheets' },
  slides: { name: 'Google Slides', url: 'https://docs.google.com/presentation' },
  calendar: { name: 'Google Calendar', url: 'https://calendar.google.com' },
  maps: { name: 'Google Maps', url: 'https://maps.google.com', searchUrl: 'https://www.google.com/maps/search/{q}' },
  whatsapp: { name: 'WhatsApp', url: 'https://web.whatsapp.com' },
  slack: { name: 'Slack', url: 'https://app.slack.com' },
  linear: { name: 'Linear', url: 'https://linear.app' },
  vercel: { name: 'Vercel', url: 'https://vercel.com' },
  hackernews: { name: 'Hacker News', url: 'https://news.ycombinator.com' },
  hn: { name: 'Hacker News', url: 'https://news.ycombinator.com' },
  leetcode: { name: 'LeetCode', url: 'https://leetcode.com' },
  coursera: { name: 'Coursera', url: 'https://www.coursera.org' },
  udemy: { name: 'Udemy', url: 'https://www.udemy.com' },
  twitch: { name: 'Twitch', url: 'https://www.twitch.tv' },
  pinterest: { name: 'Pinterest', url: 'https://www.pinterest.com' },
  canva: { name: 'Canva', url: 'https://www.canva.com' }
};

const TLD_REGEX = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|ai|dev|app|co|in|edu|gov|xyz|me|tv|gg|us|uk|so|fm|info|biz|site|tech)(?:\/[^\s]*)?)$/i;
const LOCAL_URL_REGEX = /^(?:https?:\/\/)?((?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/[^\s]*)?)$/i;

const LEADING_STEP_VERBS = '(?:open|go|visit|launch|navigate|browse|hover|click|press|tap|hit|select|jump|hop|type|write|enter|say|send|reply|text|dm|message|tell|search|find|google|scroll|page|wait|pause|play|mute|unmute|close|dismiss|cancel|minimize|apply|fill|submit|refresh|reload|back|forward|skip|if|try|ask|explain|summariz\\w*|what|check|show|hide|reset|spin|flip|dance|portal|teleport|save|download|grab|like|upvote|star|follow|subscribe|present|share|undo|zoom|copy|read)';

function maskQuotedStrings(text) {
  const quotes = [];
  const masked = String(text || '').replace(/(["'])(?:(?=(\\?))\2.)*?\1/g, (m) => {
    const idx = quotes.length;
    quotes.push(m);
    return `\u0000Q${idx}\u0000`;
  });
  return { masked, quotes };
}

function unmaskQuotedStrings(text, quotes) {
  return String(text || '').replace(/\u0000Q(\d+)\u0000/g, (_, idx) => quotes[Number(idx)] || '');
}

export function resolveWebsiteTarget(rawTarget) {
  let cleaned = String(rawTarget || '').trim();
  const newTab = /\b(?:in\s+(?:a\s+)?new\s+tab|new\s+tab|new\s+window|another\s+tab)\b/i.test(cleaned);
  cleaned = cleaned
    .replace(/\b(?:in\s+(?:a\s+)?new\s+tab|new\s+tab|new\s+window|another\s+tab)\b/gi, '')
    .replace(/^(?:the|my|a|an)\s+/i, '')
    .replace(/^(?:website|site|url|page|app)\s+(?:for|called|named|of)?\s*/i, '')
    .replace(/\s+(?:website|site|page|app|please|pls|now|right now|for me)$/gi, '')
    .replace(/\s+(?:please|pls)$/i, '')
    .trim();

  if (!cleaned) return null;

  // 1. Direct localhost / IP or explicit protocol URL
  const localMatch = cleaned.match(LOCAL_URL_REGEX);
  if (localMatch) {
    const url = /^https?:\/\//i.test(cleaned) ? cleaned : `http://${localMatch[1]}`;
    return { name: localMatch[1], url, newTab, isExplicitUrl: true };
  }

  // 2. Explicit domain with TLD (e.g. "linkedin.com/jobs" or "openai.com")
  const tldMatch = cleaned.match(TLD_REGEX);
  if (tldMatch) {
    const url = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${tldMatch[1]}`;
    const hostLabel = tldMatch[1].split('/')[0].replace(/^www\./, '');
    return { name: hostLabel, url, newTab, isExplicitUrl: true };
  }

  // 3. Known site dictionary (handles "linkedin", "linkedin jobs", "github trending", etc.)
  const key = cleaned.toLowerCase().replace(/\s+/g, '');
  if (SITE_DIRECTORY[key]) {
    const entry = SITE_DIRECTORY[key];
    return { ...entry, newTab, isExplicitUrl: false };
  }

  const words = cleaned.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 1 && SITE_DIRECTORY[words[0]]) {
    const entry = SITE_DIRECTORY[words[0]];
    const rest = words.slice(1).join(' ');
    // Known subpaths like "linkedin jobs" or "github settings"
    if (rest && /^(jobs|feed|messaging|notifications|mynetwork|profile|settings|explore|issues|trending|reels|shorts|watch|inbox|compose)$/i.test(rest)) {
      const subPath = rest === 'profile' ? '' : `/${rest}`;
      return { name: `${entry.name} ${rest}`, url: `${entry.url.replace(/\/$/, '')}${subPath}`, searchUrl: entry.searchUrl, newTab, isExplicitUrl: false };
    }
    if (!rest) return { ...entry, newTab, isExplicitUrl: false };
  }

  return null;
}

export function resolveWebSearch(rawText) {
  const trimmed = String(rawText || '').trim();
  const newTab = /\b(?:in\s+(?:a\s+)?new\s+tab|new\s+tab|another\s+tab)\b/i.test(trimmed);
  const body = trimmed.replace(/\b(?:in\s+(?:a\s+)?new\s+tab|new\s+tab|another\s+tab)\b/gi, '').trim();

  // "google <query>" or "search google for <query>" or "search the web for <query>"
  let m = body.match(/^(?:please\s+)?google\s+(?:for\s+)?(.+)$/i);
  if (m) {
    const q = m[1].trim();
    return { engine: 'Google', query: q, url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, newTab };
  }

  m = body.match(/^(?:please\s+)?(?:search|look\s*up|find)\s+(?:the\s+web|online|internet)\s+(?:for\s+)?(.+)$/i);
  if (m) {
    const q = m[1].trim();
    return { engine: 'Google', query: q, url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, newTab };
  }

  // "search <site> for <query>" (e.g. "search youtube for lofi beats", "search linkedin for ai engineer")
  m = body.match(/^(?:please\s+)?(?:search|look\s*up|find)\s+(?:on\s+)?([a-z0-9.-]+)\s+for\s+(.+)$/i);
  if (m) {
    const siteKey = m[1].toLowerCase().replace(/^www\./, '').replace(/\.(com|org|io|ai)$/, '');
    const q = m[2].trim();
    const entry = SITE_DIRECTORY[siteKey];
    if (entry?.searchUrl) {
      return {
        engine: entry.name,
        hostMatch: siteKey,
        query: q,
        url: entry.searchUrl.replace('{q}', encodeURIComponent(q)),
        newTab
      };
    }
    if (TLD_REGEX.test(m[1])) {
      return {
        engine: m[1],
        query: q,
        url: `https://www.google.com/search?q=${encodeURIComponent(`site:${m[1]} ${q}`)}`,
        newTab
      };
    }
  }

  // "search <query> on <site>" (e.g. "search react hooks on github")
  m = body.match(/^(?:please\s+)?(?:search|look\s*up|find)\s+(.+?)\s+(?:on|in)\s+([a-z0-9.-]+)$/i);
  if (m) {
    const q = m[1].trim();
    const siteKey = m[2].toLowerCase().replace(/^www\./, '').replace(/\.(com|org|io|ai)$/, '');
    const entry = SITE_DIRECTORY[siteKey];
    if (entry?.searchUrl) {
      return {
        engine: entry.name,
        hostMatch: siteKey,
        query: q,
        url: entry.searchUrl.replace('{q}', encodeURIComponent(q)),
        newTab
      };
    }
  }

  return null;
}

export function splitCompoundClauses(rawText) {
  const { masked, quotes } = maskQuotedStrings(rawText);

  // Protect multi-word compound phrases like "watch and reply" from splitting on "and"
  let normalized = masked
    .replace(/\bwatch\s+(?:and|&)\s+reply\b/gi, 'watch\u0000AND\u0000reply')
    .replace(
      /\b((?:if|when)\s+(?:(?!(?:;|->|=>)).){2,60}?)\s*(?:,\s*(?:then\s+)?|\bthen\s+)/gi,
      '$1 \u0000THEN\u0000 '
    );

  // Split implicit missing conjunction after "open <site>" / "go to <site>" (e.g. "open linkedin search ai")
  normalized = normalized.replace(
    new RegExp(`\\b((?:open|go\\s+to|visit|launch)\\s+[a-z0-9.-]+)\\s+(?=${LEADING_STEP_VERBS}\\b)`, 'gi'),
    '$1 ; '
  );

  const splitRegex = new RegExp(
    `(?:\\s*[\\n;]+\\s*|\\s*(?:->|=>)\\s*|\\s*,\\s*then\\s+|\\s+and\\s+then\\s+|\\s+then\\s+|\\s*,?\\s*after\\s+that\\s*,?\\s*|\\s*,?\\s*finally\\s*,?\\s*|\\s+once\\s+(?:it|that|the\\s+page)\\s+loads\\s*,?\\s*|\\s*,\\s*(?=${LEADING_STEP_VERBS}\\b)|\\s+and\\s+(?=${LEADING_STEP_VERBS}\\b))`,
    'gi'
  );

  return normalized
    .split(splitRegex)
    .map((s) => unmaskQuotedStrings(
      s.replace(/\u0000THEN\u0000/g, ', ').replace(/\u0000AND\u0000/g, ' and '),
      quotes
    ).trim())
    .filter((s) => s.length >= 2)
    .slice(0, 8);
}

function unwrapConditional(clause) {
  const trimmed = clause.trim();
  // "if <cond> [is visible/present/appears/exists] [then/,] <action>"
  const ifMatch = trimmed.match(/^(?:if|when)\s+(?:there(?:'s|\s+is)\s+(?:a|an)?\s*)?(.+?)(?:\s*,?\s*then\s+|\s*,\s*)(.+)$/i);
  if (ifMatch) {
    const cleanCond = ifMatch[1]
      .replace(/\s+(?:is\s+(?:visible|present|there|open)|appears?|exists?|shows?\s+up)$/i, '')
      .trim();
    return {
      optional: true,
      condition: cleanCond,
      innerClause: ifMatch[2].trim()
    };
  }
  const tryMatch = trimmed.match(/^(?:try\s+to|optionally)\s+(.+)$/i);
  if (tryMatch) {
    return { optional: true, condition: null, innerClause: tryMatch[1].trim() };
  }
  const suffixOpt = trimmed.match(/^(.+?)\s+(?:if\s+(?:possible|available|present|visible)|otherwise\s+skip)$/i);
  if (suffixOpt) {
    return { optional: true, condition: null, innerClause: suffixOpt[1].trim() };
  }
  return { optional: false, condition: null, innerClause: trimmed };
}

function stripCourtesy(clause) {
  return String(clause || '')
    .replace(/^(?:(?:hey|hi|yo|ok|okay)\s+)?(?:pawply\s*,?\s*)?(?:can\s+you|could\s+you|would\s+you|will\s+you|pls|please|kindly|help\s+me|just|go\s+ahead\s+and)\s+/gi, '')
    .replace(/\s+(?:please|pls|thanks|thank\s+you|for\s+me|right\s+now)$/gi, '')
    .trim();
}

export function classifyStep(clause, currentHostname = '') {
  const { optional, condition, innerClause } = unwrapConditional(clause);
  const text = stripCourtesy(innerClause) || innerClause;
  const lower = text.toLowerCase().trim();
  const base = { raw: text, original: clause, optional, condition };

  // 1. Wait step: "wait 2s", "wait 1500ms", "wait for apply button", "wait for load"
  const waitTimeMatch = lower.match(/^(?:wait|pause|sleep)(?:\s+for)?\s+(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|second|seconds)?$/i);
  if (waitTimeMatch) {
    const num = parseFloat(waitTimeMatch[1]);
    const unit = (waitTimeMatch[2] || 's').toLowerCase();
    const ms = Math.min(8000, Math.max(200, unit.startsWith('ms') ? num : num * 1000));
    return { ...base, kind: 'wait', ms, waitForQuery: null };
  }
  const waitElMatch = lower.match(/^wait\s+(?:until|for)\s+(?:the\s+)?(.+?)(?:\s+to\s+(?:load|appear|show))?$/i);
  if (waitElMatch) {
    const q = waitElMatch[1].trim();
    const isLoadOnly = /^(?:page|site|it|tab)$/i.test(q);
    return { ...base, kind: 'wait', ms: isLoadOnly ? 900 : 3500, waitForQuery: isLoadOnly ? null : q };
  }

  // 2. Document preview / history / scroll
  if (/^(close|hide|exit)\s*(pdf|doc|document|file|preview|viewer)\b/i.test(lower)) {
    return { ...base, kind: 'doc_viewer', action: 'close' };
  }
  if (/^(open|show|view)\s*(pdf|doc|document|file|preview)\b/i.test(lower)) {
    return { ...base, kind: 'doc_viewer', action: 'open' };
  }
  if (/^(go\s+back|back|previous\s+page)$/i.test(lower)) return { ...base, kind: 'history', dir: 'back' };
  if (/^(go\s+forward|forward|next\s+page)$/i.test(lower)) return { ...base, kind: 'history', dir: 'forward' };
  if (/^(refresh|reload)(\s+page)?$/i.test(lower)) return { ...base, kind: 'history', dir: 'reload' };
  if (/^(scroll|page down|page up|go to top|go to bottom|top of page|bottom of page)\b|\bscroll\s+(down|up|top|bottom|to|more)\b/i.test(lower)) {
    return { ...base, kind: 'scroll' };
  }
  if (/^hover\b/i.test(lower)) {
    return { ...base, kind: 'hover', target: lower.replace(/^hover(?:\s+(?:over|on|at))?\s*/i, '').trim() };
  }

  // 2b. Quick Voice / Menu utility triggers ("download this thumbnail", "save this pic", "subscribe to X", "skip ad")
  if (/\b(?:save|download|grab)\s+(?:this\s+|the\s+)?(?:pic|picture|photo|image|img|thumbnail|thumb)\b/i.test(lower)) {
    return { ...base, kind: 'save_image' };
  }
  const subMatch = lower.match(/^(?:subscribe|follow)(?:\s+(?:to\s+)?(.+))?$/i);
  if (subMatch) {
    return { ...base, kind: 'skill_trigger', actionId: 'engage_cta', targetName: (subMatch[1] || '').trim() };
  }
  if (/\b(?:career\s*mode|job\s*apply\s*mode|apply\s*mode)\b/i.test(lower)) {
    const enable = !/\b(off|disable|stop|exit)\b/i.test(lower);
    return { ...base, kind: 'career_mode', enable };
  }
  if (/\b(?:turn\s+off|stop|disable|mute)\s+voice(?:\s+commands?)?\b/i.test(lower)) {
    return { ...base, kind: 'voice_control', enable: false };
  }
  if (/\b(?:watch\s+(?:and\s+)?reply|reply\s+(?:to\s+)?(?:all\s+)?(?:incoming\s+)?messages?|auto\s+reply)\b/i.test(lower)) {
    return { ...base, kind: 'skill_trigger', actionId: 'watch_reply_loop' };
  }
  if (/^(?:skip\s+ad|skip\s+this\s+ad|skip\s+ads)\b/i.test(lower)) {
    return { ...base, kind: 'skill_trigger', actionId: 'skip_ad_now' };
  }
  if (/^(?:next\s+(?:short|reel|video))\b/i.test(lower)) {
    return { ...base, kind: 'skill_trigger', actionId: 'next_short_now' };
  }
  if (/^(?:play|pause|resume)\s*(?:video|media|this)?$/i.test(lower)) {
    return { ...base, kind: 'skill_trigger', actionId: 'media_toggle' };
  }
  if (/^(?:clear|dismiss|close)\s+(?:popup|modal|banner)\b/i.test(lower)) {
    return { ...base, kind: 'skill_trigger', actionId: 'clear_popup_now' };
  }

  // 3. Pet animation / debug / resume actions
  if (/^(spin|flip|dance|do a flip|teleport|portal|hop|sit on dock|come here|show boxes|show intent|debug|hide boxes|clear checkpoints|reset checkpoints|chill|auto\s+walk|parkour|match|score job|fit score|roast|improve resume|fix resume)\b/i.test(lower)
    || /\b(match\s+(?:this\s+)?job|score\s+(?:this\s+)?job|roast\s+(?:my\s+)?resume|resume\s+vs\s+job|match\s+(?:my\s+)?pdf)\b/i.test(lower)
    || /\b(checkpoint|checkpoints|status|scan dom)\b/i.test(lower)
    || /^(apply|auto apply|fill form|submit|next step|run)$/i.test(lower)
    || /\b(apply to this|fill form)\b/i.test(lower)) {
    return { ...base, kind: 'builtin' };
  }

  // 4. Web search ("google react hooks", "search youtube for lofi")
  const webSearch = resolveWebSearch(text);
  if (webSearch) {
    const curHost = (currentHostname || '').toLowerCase();
    // If user didn't ask for a new tab and we're already on that target search site (e.g. searching on YouTube while on YouTube), use in-page search!
    if (!webSearch.newTab && webSearch.hostMatch && curHost.includes(webSearch.hostMatch)) {
      return { ...base, kind: 'type', searchQueryOverride: webSearch.query, wantsSearch: true, pressEnter: true };
    }
    return { ...base, kind: 'web_search', ...webSearch };
  }

  // 5. External website opening ("open linkedin", "can you go to github.com", "take me to notion in new tab", or bare domain)
  const navMatch = text.match(/^(?:open\s+up|open|go\s+to|go\s+into|go|goto|visit|launch|navigate\s+to|navigate|browse\s+to|browse|load\s+up|load|head\s+to|take\s+me\s+to|bring\s+up|pull\s+up|switch\s+to|redirect\s+to)\s+(.+)$/i);
  if (navMatch) {
    const site = resolveWebsiteTarget(navMatch[1]);
    if (site) {
      const curHost = (currentHostname || '').replace(/^www\./, '').toLowerCase();
      let targetHost = '';
      try { targetHost = new URL(site.url).hostname.replace(/^www\./, '').toLowerCase(); } catch {}
      // Stay in-page ONLY if we're already on that host, user didn't want a new tab, and it isn't a bare home navigation like "linkedin jobs"
      const sameHost = curHost && targetHost && (curHost === targetHost || curHost.endsWith(`.${targetHost}`));
      if (!sameHost || site.newTab || site.isExplicitUrl) {
        return { ...base, kind: 'open_url', ...site };
      }
      // Already on site root (e.g., on linkedin.com and user asks "open linkedin"): still allow subpath or report already here
      return { ...base, kind: 'open_url', ...site, alreadyHere: new URL(site.url).pathname === '/' };
    }

    // Fallback heuristic: "open <x> site/website/com" -> try direct .com URL
    const explicitSiteNoun = navMatch[1].match(/^([a-z0-9-]{2,28})\s+(?:website|site)$/i);
    if (explicitSiteNoun) {
      return {
        ...base,
        kind: 'open_url',
        name: explicitSiteNoun[1],
        url: `https://www.${explicitSiteNoun[1].toLowerCase()}.com`,
        newTab: /\bnew\s+tab\b/i.test(text)
      };
    }
  } else if (TLD_REGEX.test(lower) || LOCAL_URL_REGEX.test(lower)) {
    const site = resolveWebsiteTarget(text);
    if (site) return { ...base, kind: 'open_url', ...site };
  }

  // 6. Question / Page reading / Inspect clause inside a multi-step command
  if (/^(what|why|how|who|where|when|explain|summariz|tell me|list|read\s+page|what'?s)\b/i.test(lower) || /\?$/.test(lower)) {
    return { ...base, kind: 'question' };
  }

  // 7. Type / Search / Message vs Click
  const wantsSearch = /\b(search|find|lookup|query)\b/i.test(lower);
  const wantsType = /\b(type|write|enter|say|reply|send|fill|comment|text|dm)\b/i.test(lower)
    || /\b(?:tell|dm|message|text)\s+(?!me\b)[a-z0-9_.-]+/i.test(lower)
    || /\bsaying\b/i.test(lower)
    || wantsSearch;

  const isDirectSend = wantsSearch || /\b(send|submit|search|find|text|dm|tell)\b/i.test(lower);
  if (wantsType) {
    return { ...base, kind: 'type', wantsSearch, pressEnter: isDirectSend };
  }

  const jumpOnly = /\b(jump to|hop to)\b/i.test(lower);
  const allowClose = /\b(close|cancel|dismiss|exit|minimize)\b/i.test(lower);
  return { ...base, kind: 'click', jumpOnly, allowClose };
}

export function parseAndBifurcateTask(rawText, currentHostname = '') {
  const clauses = splitCompoundClauses(rawText);
  const steps = clauses.map((c) => classifyStep(c, currentHostname));
  return {
    clauses,
    steps,
    isMultiStep: steps.length > 1
  };
}
