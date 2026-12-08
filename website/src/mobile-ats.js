// Live Free Multi-Source ATS Job Fetcher & Algorithmic Form-Question Mapper
// Fetches thousands of live unauthenticated JSON jobs across Greenhouse, Lever, Ashby,
// SmartRecruiters, Remotive, Arbeitnow, Jobicy & RemoteOK covering India (Hyderabad,
// Bengaluru, Mumbai, Pune, NCR), US, UK/EU, Singapore/APAC, and Worldwide Remote.

import { mapProfileToAtsQuestions, scoreJobMatchFast, tailorResumeForJob } from '../../src/resume/profile-engine.js';

export const GREENHOUSE_BOARDS = [
  // India + Global Mega Hubs (Hyderabad, Bengaluru, Mumbai, US, UK/EU, APAC, Gaming, AI)
  { token: 'highradius', company: 'HighRadius' },
  { token: 'zscaler', company: 'Zscaler' },
  { token: 'databricks', company: 'Databricks' },
  { token: 'mongodb', company: 'MongoDB' },
  { token: 'okta', company: 'Okta' },
  { token: 'rubrik', company: 'Rubrik' },
  { token: 'cloudflare', company: 'Cloudflare' },
  { token: 'elastic', company: 'Elastic' },
  { token: 'gitlab', company: 'GitLab' },
  { token: 'fivetran', company: 'Fivetran' },
  { token: 'twilio', company: 'Twilio' },
  { token: 'airbnb', company: 'Airbnb' },
  { token: 'coinbase', company: 'Coinbase' },
  { token: 'commvault', company: 'Commvault' },
  { token: 'coursera', company: 'Coursera' },
  { token: 'razorpaysoftwareprivatelimited', company: 'Razorpay' },
  { token: 'druva', company: 'Druva' },
  { token: 'groww', company: 'Groww' },
  { token: 'stripe', company: 'Stripe' },
  { token: 'figma', company: 'Figma' },
  { token: 'vercel', company: 'Vercel' },
  { token: 'anthropic', company: 'Anthropic' },
  { token: 'scaleai', company: 'Scale AI' },
  { token: 'datadog', company: 'Datadog' },
  { token: 'airtable', company: 'Airtable' },
  { token: 'discord', company: 'Discord' },
  { token: 'reddit', company: 'Reddit' },
  { token: 'roblox', company: 'Roblox' },
  { token: 'epicgames', company: 'Epic Games' },
  { token: 'riotgames', company: 'Riot Games' },
  { token: 'duolingo', company: 'Duolingo' },
  { token: 'cultureamp', company: 'Culture Amp' },
  { token: 'monzo', company: 'Monzo' },
  { token: 'wise', company: 'Wise' },
  { token: 'deliveroo', company: 'Deliveroo' },
  { token: 'n26', company: 'N26' },
  { token: 'instacart', company: 'Instacart' },
  { token: 'lyft', company: 'Lyft' },
  { token: 'dropbox', company: 'Dropbox' },
  { token: 'pinterest', company: 'Pinterest' },
  { token: 'chime', company: 'Chime' },
  { token: 'brex', company: 'Brex' },
  { token: 'gusto', company: 'Gusto' },
  { token: 'cockroachlabs', company: 'Cockroach Labs' },
  { token: 'netlify', company: 'Netlify' },
  { token: 'calendly', company: 'Calendly' },
  { token: 'mercury', company: 'Mercury' },
  { token: 'verkada', company: 'Verkada' }
];

export const LEVER_BOARDS = [
  { slug: 'paytm', company: 'Paytm' },
  { slug: 'meesho', company: 'Meesho' },
  { slug: 'cred', company: 'CRED' },
  { slug: 'spotify', company: 'Spotify' },
  { slug: 'palantir', company: 'Palantir' },
  { slug: 'plaid', company: 'Plaid' },
  { slug: 'zoox', company: 'Zoox' },
  { slug: 'kavak', company: 'Kavak' },
  { slug: 'gopuff', company: 'Gopuff' },
  { slug: 'binance', company: 'Binance' },
  { slug: 'wealthfront', company: 'Wealthfront' }
];

export const ASHBY_BOARDS = [
  { slug: 'notion', company: 'Notion' },
  { slug: 'openai', company: 'OpenAI' },
  { slug: 'ramp', company: 'Ramp' },
  { slug: 'perplexity', company: 'Perplexity' },
  { slug: 'supabase', company: 'Supabase' },
  { slug: 'linear', company: 'Linear' },
  { slug: 'replit', company: 'Replit' },
  { slug: 'vanta', company: 'Vanta' },
  { slug: 'watershed', company: 'Watershed' },
  { slug: 'hex', company: 'Hex' },
  { slug: 'harvey', company: 'Harvey' },
  { slug: 'elevenlabs', company: 'ElevenLabs' },
  { slug: 'pika', company: 'Pika' },
  { slug: 'suno', company: 'Suno' },
  { slug: 'cognition', company: 'Cognition' },
  { slug: 'lovable', company: 'Lovable' },
  { slug: 'posthog', company: 'PostHog' },
  { slug: 'mux', company: 'Mux' },
  { slug: 'resend', company: 'Resend' },
  { slug: 'neon', company: 'Neon' },
  { slug: 'modal', company: 'Modal' },
  { slug: 'character', company: 'Character.AI' },
  { slug: 'writer', company: 'Writer' },
  { slug: 'braintrust', company: 'Braintrust' },
  { slug: 'crusoe', company: 'Crusoe' }
];

export const SMARTRECRUITERS_BOARDS = [
  { companyId: 'Freshworks', company: 'Freshworks', maxPages: 2 },
  { companyId: 'NielsenIQ', company: 'NielsenIQ', maxPages: 1 },
  { companyId: 'BoschGroup', company: 'Bosch', maxPages: 1 },
  { companyId: 'Sutherland', company: 'Sutherland', maxPages: 1 },
  { companyId: 'WesternDigital', company: 'Western Digital', maxPages: 1 },
  { companyId: 'Experian', company: 'Experian', maxPages: 1 }
];

const FALLBACK_SNAPSHOT = [
  {
    id: 'gh:highradius:fallback1',
    source: 'greenhouse',
    boardToken: 'highradius',
    externalId: 'fallback1',
    company: 'HighRadius',
    title: 'Software Engineer — Full-Stack (React / Java)',
    location: 'Hyderabad, India · Hybrid',
    remote: false,
    applyUrl: 'https://boards.greenhouse.io/highradius',
    description: 'Build enterprise fintech web products using React, TypeScript, JavaScript, Java, and SQL in Hyderabad.',
    tags: ['react', 'typescript', 'javascript', 'java', 'sql'],
    isLive: false
  },
  {
    id: 'gh:zscaler:fallback2',
    source: 'greenhouse',
    boardToken: 'zscaler',
    externalId: 'fallback2',
    company: 'Zscaler',
    title: 'Senior Software Engineer — Cloud UI & API',
    location: 'Hyderabad / Bengaluru, India',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/zscaler',
    description: 'Work on distributed cloud security interfaces with TypeScript, React, Python, Go, Docker, and Kubernetes.',
    tags: ['react', 'typescript', 'python', 'docker', 'kubernetes'],
    isLive: false
  },
  {
    id: 'lv:paytm:fallback3',
    source: 'lever',
    boardToken: 'paytm',
    externalId: 'fallback3',
    company: 'Paytm',
    title: 'Software Engineer, Backend & Payments API',
    location: 'Hyderabad / Noida, India',
    remote: false,
    applyUrl: 'https://jobs.lever.co/paytm',
    description: 'Scale high-throughput payment APIs with Node.js, Java, Python, PostgreSQL, AWS, and Redis.',
    tags: ['node.js', 'python', 'java', 'postgresql', 'aws'],
    isLive: false
  },
  {
    id: 'ash:notion:fallback4',
    source: 'ashby',
    boardToken: 'notion',
    externalId: 'fallback4',
    company: 'Notion',
    title: 'Software Engineer, Full-Stack Core',
    location: 'Hyderabad, India',
    remote: false,
    applyUrl: 'https://jobs.ashbyhq.com/notion',
    description: 'Build collaborative AI workspace workflows using TypeScript, React, Node.js, and PostgreSQL.',
    tags: ['typescript', 'react', 'node.js', 'postgresql'],
    isLive: false
  },
  {
    id: 'gh:stripe:fallback5',
    source: 'greenhouse',
    boardToken: 'stripe',
    externalId: 'fallback5',
    company: 'Stripe',
    title: 'Software Engineer, Frontend & Product',
    location: 'Bengaluru / Remote India',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/stripe',
    description: 'Build fast user-facing interfaces with TypeScript, React, Next.js, REST APIs, and GraphQL.',
    tags: ['react', 'typescript', 'javascript', 'graphql'],
    isLive: false
  },
  {
    id: 'remotive:fallback6',
    source: 'remotive',
    boardToken: 'remotive',
    externalId: 'fallback6',
    company: 'Linear Ecosystem',
    title: 'React & Node.js Founding Engineer',
    location: 'Worldwide Remote',
    remote: true,
    applyUrl: 'https://remotive.com',
    description: 'Ship modern SaaS apps in TypeScript, React, Node.js, Tailwind CSS, and Postgres.',
    tags: ['react', 'node.js', 'typescript', 'tailwind', 'postgresql'],
    isLive: false
  }
];

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferTagsFromTitle(title = '', extra = '') {
  const t = `${title} ${extra}`.toLowerCase();
  const tags = [];
  const kws = ['react', 'typescript', 'javascript', 'python', 'node.js', 'node', 'java', 'go', 'c++', 'sql', 'aws', 'docker', 'kubernetes', 'ios', 'android', 'flutter', 'ai', 'ml', 'machine learning', 'llm', 'data', 'frontend', 'backend', 'full stack', 'full-stack', 'devops', 'product', 'figma'];
  for (const kw of kws) {
    if (t.includes(kw)) tags.push(kw);
  }
  return tags;
}

async function fetchJson(url, timeoutMs = 4600) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl?.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Fetch lightweight full Greenhouse index (omits ?content=true so 500-800 jobs load in ~200ms per board!)
async function fetchGreenhouseBoard(board) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs`);
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => {
    const loc = String(j.location?.name || 'Remote / Global').trim();
    const title = String(j.title || 'Open Role').trim();
    const dept = (j.departments || []).map((d) => d.name).filter(Boolean).join(', ');
    return {
      id: `gh:${board.token}:${j.id}`,
      source: 'greenhouse',
      boardToken: board.token,
      externalId: String(j.id),
      company: board.company,
      title,
      location: loc,
      remote: /remote|anywhere|worldwide|flexible/i.test(loc),
      applyUrl: j.absolute_url || `https://boards.greenhouse.io/${board.token}/jobs/${j.id}`,
      description: dept ? `${title} · Team: ${dept}` : '',
      tags: inferTagsFromTitle(title, dept),
      updatedAt: j.updated_at || '',
      isLive: true
    };
  });
}

async function fetchLeverBoard(board) {
  const list = await fetchJson(`https://api.lever.co/v0/postings/${board.slug}?mode=json`);
  if (!Array.isArray(list)) return [];
  return list.map((j) => {
    const loc = String(j.categories?.location || 'Remote').trim();
    const title = String(j.text || 'Open Role').trim();
    const team = [j.categories?.team, j.categories?.department].filter(Boolean).join(' ');
    return {
      id: `lv:${board.slug}:${j.id}`,
      source: 'lever',
      boardToken: board.slug,
      externalId: String(j.id),
      company: board.company,
      title,
      location: loc,
      remote: /remote|anywhere|worldwide/i.test(`${loc} ${j.workplaceType || ''}`),
      applyUrl: j.applyUrl || j.hostedUrl || `https://jobs.lever.co/${board.slug}/${j.id}/apply`,
      description: stripHtml(j.descriptionPlain || j.description || team || '').slice(0, 900),
      tags: [...new Set([j.categories?.team, j.categories?.department, ...inferTagsFromTitle(title, team)].filter(Boolean))],
      updatedAt: j.createdAt ? new Date(j.createdAt).toISOString() : '',
      isLive: true
    };
  });
}

async function fetchAshbyBoard(board) {
  const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${board.slug}`);
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => {
    const loc = String(j.location || (j.isRemote ? 'Remote' : 'Global')).trim();
    const title = String(j.title || 'Open Role').trim();
    const dept = [j.department, j.team].filter(Boolean).join(' ');
    return {
      id: `ash:${board.slug}:${j.id}`,
      source: 'ashby',
      boardToken: board.slug,
      externalId: String(j.id),
      company: board.company,
      title,
      location: loc,
      remote: Boolean(j.isRemote) || /remote|anywhere|worldwide/i.test(loc),
      applyUrl: j.applyUrl || j.jobUrl || `https://jobs.ashbyhq.com/${board.slug}/${j.id}`,
      description: stripHtml(j.descriptionPlain || dept || '').slice(0, 900),
      tags: inferTagsFromTitle(title, dept),
      updatedAt: j.publishedAt || '',
      isLive: true
    };
  });
}

async function fetchSmartRecruitersBoard(board) {
  const pages = board.maxPages || 1;
  const pageReqs = [];
  for (let p = 0; p < pages; p++) {
    pageReqs.push(fetchJson(`https://api.smartrecruiters.com/v1/companies/${board.companyId}/postings?limit=100&offset=${p * 100}`));
  }
  const results = await Promise.all(pageReqs);
  const all = [];
  for (const data of results) {
    if (!Array.isArray(data?.content)) continue;
    for (const j of data.content) {
      const city = j.location?.city || '';
      const region = j.location?.region || '';
      const countryCode = String(j.location?.country || '').toUpperCase();
      const countryLabel = countryCode === 'IN' ? 'India' : countryCode;
      const loc = [city, region, countryLabel].filter(Boolean).join(', ') || 'Global';
      const title = String(j.name || 'Open Role').trim();
      const dept = j.department?.label || '';
      all.push({
        id: `sr:${board.companyId}:${j.id}`,
        source: 'smartrecruiters',
        boardToken: board.companyId,
        externalId: String(j.id),
        company: board.company,
        title,
        location: loc,
        remote: Boolean(j.location?.remote) || /remote|anywhere/i.test(loc),
        applyUrl: `https://jobs.smartrecruiters.com/${board.companyId}/${j.id}`,
        description: `${title} · ${dept} · ${loc}`,
        tags: inferTagsFromTitle(title, dept),
        updatedAt: j.releasedDate || '',
        isLive: true
      });
    }
  }
  return all;
}

function extractDirectApplyEmail(rawText = '', rawUrl = '') {
  const fromUrl = /^mailto:([^\s?]+)/i.exec(String(rawUrl || '').trim())?.[1];
  if (fromUrl) return fromUrl.toLowerCase();
  const clean = stripHtml(rawText);
  const all = [...clean.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map((m) => m[0].toLowerCase());
  const blocked = /^(?:noreply|no-reply|donotreply|privacy|gdpr|legal|dpo|security|abuse|compliance|billing|press|media|support@remotive|info@arbeitnow)|(?:@example\.com|@test\.com)/i;
  const filtered = all.filter((e) => !blocked.test(e));
  if (!filtered.length) return null;
  const recruiting = filtered.find((e) => /^(?:careers?|jobs?|hiring|talent|recruit|apply|founders?|hr|people)/i.test(e));
  return recruiting || filtered[0];
}

async function fetchRemotiveJobs() {
  const data = await fetchJson('https://remotive.com/api/remote-jobs?limit=60');
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => {
    const rawDesc = String(j.description || '');
    const applyUrl = j.url || 'https://remotive.com';
    return {
      id: `rem:${j.id}`,
      source: 'remotive',
      boardToken: 'remotive',
      externalId: String(j.id),
      company: String(j.company_name || 'Company').trim(),
      title: String(j.title || 'Remote Role').trim(),
      location: String(j.candidate_required_location || 'Worldwide Remote').trim(),
      remote: true,
      applyUrl,
      applyEmail: extractDirectApplyEmail(rawDesc, applyUrl),
      description: stripHtml(rawDesc).slice(0, 900),
      tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
      updatedAt: j.publication_date || '',
      isLive: true
    };
  });
}

async function fetchArbeitnowJobs() {
  const [p1, p2] = await Promise.allSettled([
    fetchJson('https://www.arbeitnow.com/api/job-board-api?page=1'),
    fetchJson('https://www.arbeitnow.com/api/job-board-api?page=2')
  ]);
  const rows = [
    ...(p1.status === 'fulfilled' && Array.isArray(p1.value?.data) ? p1.value.data : []),
    ...(p2.status === 'fulfilled' && Array.isArray(p2.value?.data) ? p2.value.data : [])
  ];
  return rows.slice(0, 140).map((j) => {
    const rawDesc = String(j.description || '');
    const applyUrl = j.url || 'https://www.arbeitnow.com';
    return {
      id: `abn:${j.slug}`,
      source: 'arbeitnow',
      boardToken: 'arbeitnow',
      externalId: String(j.slug),
      company: String(j.company_name || 'Company').trim(),
      title: String(j.title || 'Open Role').trim(),
      location: String(j.location || (j.remote ? 'Remote' : 'Global')).trim(),
      remote: Boolean(j.remote),
      applyUrl,
      applyEmail: extractDirectApplyEmail(rawDesc, applyUrl),
      description: stripHtml(rawDesc).slice(0, 900),
      tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
      updatedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : '',
      isLive: true
    };
  });
}

async function fetchRemoteOkJobs() {
  const data = await fetchJson('https://remoteok.com/api', 5200);
  if (!Array.isArray(data)) return [];
  return data
    .filter((j) => j && j.position && (j.apply_url || j.url))
    .slice(0, 90)
    .map((j) => {
      const rawDesc = String(j.description || '');
      const applyUrl = j.apply_url || j.url || 'https://remoteok.com';
      return {
        id: `rok:${j.id || j.slug}`,
        source: 'remoteok',
        boardToken: 'remoteok',
        externalId: String(j.id || j.slug),
        company: String(j.company || 'Company').trim(),
        title: String(j.position || 'Remote Role').trim(),
        location: String(j.location || 'Worldwide / Remote').trim(),
        remote: true,
        applyUrl,
        applyEmail: extractDirectApplyEmail(rawDesc, applyUrl),
        description: stripHtml(rawDesc).slice(0, 900),
        tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : inferTagsFromTitle(j.position || ''),
        updatedAt: j.date || '',
        isLive: true
      };
    });
}

async function fetchWorkableBoard(slug, companyName) {
  const data = await fetchJson(`https://apply.workable.com/api/v1/widget/accounts/${slug}`, 4800);
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => {
    const loc = [j.city, j.state, j.country].filter(Boolean).join(', ') || (j.telecommuting ? 'Remote' : 'Global');
    return {
      id: `wrk:${slug}:${j.shortcode || j.id}`,
      source: 'workable',
      boardToken: slug,
      externalId: String(j.shortcode || j.id || ''),
      company: companyName || slug,
      title: j.title || 'Open Role',
      location: loc,
      remote: Boolean(j.telecommuting || /remote/i.test(loc)),
      applyUrl: j.url || `https://apply.workable.com/${slug}/j/${j.shortcode}/`,
      description: stripHtml(j.description || '').slice(0, 900),
      tags: inferTagsFromTitle(j.title || '', j.department || ''),
      updatedAt: j.published_on || '',
      isLive: true
    };
  });
}

function decodeBasicEntities(s = '') {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function fetchHnWhoIsHiringJobs() {
  const story = await fetchJson('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=1', 4200);
  const sid = story?.hits?.[0]?.objectID;
  if (!sid) return [];
  const pages = await Promise.allSettled([
    fetchJson(`https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${sid}&hitsPerPage=100&page=0`, 4800),
    fetchJson(`https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${sid}&hitsPerPage=100&page=1`, 4800)
  ]);
  const out = [];
  for (const p of pages) {
    if (p.status !== 'fulfilled' || !Array.isArray(p.value?.hits)) continue;
    for (const h of p.value.hits) {
      if (Number(h.parent_id) !== Number(sid) || !h.comment_text) continue;
      const rawHtml = decodeBasicEntities(h.comment_text);
      const links = [...rawHtml.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]);
      const plain = rawHtml.replace(/<p>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
      const applyEmail = extractDirectApplyEmail(plain, '');
      const firstLine = (plain.split('\n')[0] || '').trim();
      if (!applyEmail && !firstLine.includes('|') && !links.length) continue;

      const pipeParts = firstLine.split('|').map((x) => x.trim()).filter(Boolean);
      const company = (pipeParts[0] || firstLine.split(/\s+[—-]\s+/)[0] || h.author || 'YC Startup').slice(0, 52);
      const title = pipeParts[1] || (/engineer|developer|designer|product|ai|ml|lead|founder/i.test(firstLine) ? firstLine.slice(0, 72) : 'Software / AI Role');
      const locPart = pipeParts.find((x) => /remote|hybrid|onsite|san francisco|new york|london|berlin|india|us|eu|global|austin|boston|seattle/i.test(x))
        || (plain.slice(0, 260).match(/\b(?:Remote[^,\n.]*|San Francisco|New York|London|Berlin|Bengaluru|Hyderabad|Worldwide Remote)\b/i)?.[0] || 'Remote / Hybrid');
      const atsLink = links.find((u) => !/ycombinator\.com/i.test(u)) || `https://news.ycombinator.com/item?id=${h.objectID}`;

      out.push({
        id: `hn:${h.objectID}`,
        source: 'hn_hiring',
        boardToken: String(sid),
        externalId: String(h.objectID),
        company,
        title: title.slice(0, 90),
        location: locPart.slice(0, 65),
        remote: /remote|anywhere|worldwide|global/i.test(`${locPart} ${plain.slice(0, 350)}`),
        applyUrl: atsLink,
        applyEmail,
        description: plain.slice(0, 900),
        tags: inferTagsFromTitle(title, plain.slice(0, 400)),
        updatedAt: h.created_at || '',
        isLive: true
      });
    }
  }
  return out;
}

async function fetchWeWorkRemotelyJobs() {
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    const res = await fetch('https://weworkremotely.com/remote-jobs.rss', { signal: ctrl?.signal });
    if (t) clearTimeout(t);
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.split('<item>').slice(1, 101);
    return items.map((chunk, i) => {
      const tag = (name) => {
        const m = chunk.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'));
        return decodeBasicEntities((m?.[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, '').trim());
      };
      const rawTitle = tag('title');
      const colonIdx = rawTitle.indexOf(':');
      const company = colonIdx > 0 ? rawTitle.slice(0, colonIdx).trim() : 'Remote Company';
      const title = colonIdx > 0 ? rawTitle.slice(colonIdx + 1).trim() : (rawTitle || 'Remote Role');
      const link = tag('link') || 'https://weworkremotely.com';
      const region = tag('region') || 'Worldwide Remote';
      const rawDesc = tag('description');
      const applyEmail = extractDirectApplyEmail(rawDesc, link);
      const pubDate = tag('pubDate');
      const guid = tag('guid') || `${i}`;
      return {
        id: `wwr:${guid.split('/').pop() || i}`,
        source: 'weworkremotely',
        boardToken: 'wwr',
        externalId: String(guid),
        company,
        title,
        location: region,
        remote: true,
        applyUrl: link,
        applyEmail,
        description: stripHtml(rawDesc).slice(0, 900),
        tags: inferTagsFromTitle(title, tag('category')),
        updatedAt: pubDate ? new Date(pubDate).toISOString() : '',
        isLive: true
      };
    });
  } catch {
    return [];
  }
}

async function fetchJobicyJobs() {
  const data = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=40');
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => {
    const rawDesc = String(j.jobExcerpt || j.jobDescription || '');
    const applyUrl = j.url || 'https://jobicy.com';
    return {
      id: `jcy:${j.id}`,
      source: 'jobicy',
      boardToken: 'jobicy',
      externalId: String(j.id),
      company: String(j.companyName || 'Company').trim(),
      title: String(j.jobTitle || 'Remote Role').trim(),
      location: String(j.jobGeo || 'Anywhere / Remote').trim(),
      remote: true,
      applyUrl,
      applyEmail: extractDirectApplyEmail(rawDesc, applyUrl),
      description: stripHtml(rawDesc).slice(0, 900),
      tags: inferTagsFromTitle(j.jobTitle || '', (j.jobIndustry || []).join(' ')),
      updatedAt: j.pubDate || '',
      isLive: true
    };
  });
}

export { FALLBACK_SNAPSHOT };

/**
 * Returns the configured Cloudflare Worker base URL (e.g. https://api.furrypals.xyz)
 * if set via global, query param (?worker=...), or localStorage.
 */
export function getConfiguredWorkerUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const qp = new URLSearchParams(window.location.search).get('worker');
    if (qp && /^https?:\/\//i.test(qp)) {
      try { localStorage.setItem('pawplyWorkerUrl', qp.replace(/\/+$/, '')); } catch {}
      return qp.replace(/\/+$/, '');
    }
    const isProd = /(?:^|\.)furrypals\.xyz$/i.test(window.location.hostname || '');
    const prodDefault = isProd ? 'https://api.furrypals.xyz' : '';
    return String(window.__PAWPLY_WORKER_URL__ || localStorage.getItem('pawplyWorkerUrl') || prodDefault).replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getConfiguredRunnerPool() {
  if (typeof window === 'undefined') return [];
  try {
    const qp = new URLSearchParams(window.location.search).get('runner');
    if (qp) {
      const cleaned = qp.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter((s) => /^wss?:\/\//i.test(s));
      if (cleaned.length) {
        try { localStorage.setItem('pawplyRunnerUrl', cleaned.join(',')); } catch {}
        return cleaned;
      }
    }
    const isProd = /(?:^|\.)furrypals\.xyz$/i.test(window.location.hostname || '');
    const prodDefault = isProd ? ['wss://runner.furrypals.xyz'] : [];
    const raw = window.__PAWPLY_RUNNER_POOL__ || window.__PAWPLY_RUNNER_URL__ || localStorage.getItem('pawplyRunnerUrl') || prodDefault;
    const list = Array.isArray(raw) ? raw : String(raw).split(',');
    return list.map((s) => String(s || '').trim().replace(/\/+$/, '')).filter((s) => /^wss?:\/\//i.test(s));
  } catch {
    return [];
  }
}

export function getConfiguredRunnerUrl() {
  return getConfiguredRunnerPool()[0] || '';
}

export async function selectBestRunnerUrl() {
  const pool = getConfiguredRunnerPool();
  if (pool.length <= 1) return pool[0] || '';

  const ranked = await Promise.all(pool.map(async (wsUrl) => {
    const httpUrl = wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:') + '/health';
    const data = await fetchJson(httpUrl, 1200);
    if (!data?.ok) return { wsUrl, loadScore: 9999 };
    const cap = Math.max(1, Number(data.maxConcurrent || 12));
    const used = Number(data.activeSessions || 0) + Number(data.queuedSessions || 0);
    return { wsUrl, loadScore: used / cap };
  }));
  ranked.sort((a, b) => a.loadScore - b.loadScore);
  return ranked[0]?.wsUrl || pool[0];
}

export function resolveAdzunaCountryCode(countryOrLocation = '') {
  const raw = String(countryOrLocation || '').toLowerCase();
  if (/\b(australia|melbourne|sydney|victoria|brisbane|perth)\b/.test(raw)) return 'au';
  if (/\b(united kingdom|uk|london|manchester|england|scotland)\b/.test(raw)) return 'gb';
  if (/\b(canada|toronto|vancouver|ontario|montreal)\b/.test(raw)) return 'ca';
  if (/\b(united states|usa|us|san francisco|new york|austin|seattle|california)\b/.test(raw)) return 'us';
  if (/\b(germany|berlin|munich|deutschland)\b/.test(raw)) return 'de';
  if (/\b(france|paris)\b/.test(raw)) return 'fr';
  if (/\b(netherlands|amsterdam|holland)\b/.test(raw)) return 'nl';
  if (/\b(singapore)\b/.test(raw)) return 'sg';
  if (/\b(new zealand|auckland|wellington)\b/.test(raw)) return 'nz';
  if (/\b(brazil|sao paulo)\b/.test(raw)) return 'br';
  if (/\b(poland|warsaw)\b/.test(raw)) return 'pl';
  if (/\b(italy|milan|rome)\b/.test(raw)) return 'it';
  if (/\b(spain|madrid|barcelona)\b/.test(raw)) return 'es';
  if (/\b(switzerland|zurich)\b/.test(raw)) return 'ch';
  if (/\b(austria|vienna)\b/.test(raw)) return 'at';
  if (/\b(south africa|cape town)\b/.test(raw)) return 'za';
  if (/\b(mexico)\b/.test(raw)) return 'mx';
  return 'in';
}

export async function fetchWorkerJobs({ query = '', location = '', country = '', workerUrl = getConfiguredWorkerUrl() } = {}) {
  if (!workerUrl) return [];
  const u = new URL(`${workerUrl}/api/jobs`);
  if (query) u.searchParams.set('q', query);
  if (location) u.searchParams.set('location', location);
  const cc = resolveAdzunaCountryCode(`${country} ${location}`);
  u.searchParams.set('country', cc);
  const data = await fetchJson(u.toString(), 4800);
  return Array.isArray(data?.jobs) ? data.jobs : [];
}

async function postJsonWithTimeout(url, body, timeoutMs = 9500) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: ctrl?.signal,
      body: JSON.stringify(body)
    });
    const payload = await res.json().catch(() => ({}));
    return { httpOk: res.ok, ...payload };
  } catch (err) {
    return { httpOk: false, ok: false, error: String(err?.message || err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function serializeSavedPdf(resumePdf) {
  if (!(resumePdf?.base64 || resumePdf?.dataUrl)) return null;
  return {
    fileName: resumePdf.fileName || 'resume.pdf',
    mimeType: resumePdf.mimeType || 'application/pdf',
    base64: resumePdf.base64 || String(resumePdf.dataUrl).split(',')[1] || ''
  };
}

export async function dispatchResendEmailApply({
  workerUrl = getConfiguredWorkerUrl(),
  toEmail,
  candidateName,
  candidateEmail,
  candidatePhone,
  jobTitle,
  company,
  jobId,
  coverNote,
  resumePdf
} = {}) {
  if (!workerUrl || !toEmail) {
    return { ok: false, skipped: true, reason: !workerUrl ? 'NO_WORKER_URL' : 'NO_RECRUITER_EMAIL' };
  }
  const res = await postJsonWithTimeout(`${workerUrl}/api/apply-email`, {
    toEmail,
    candidateName,
    candidateEmail,
    candidatePhone,
    jobTitle,
    company,
    jobId,
    coverNote,
    resumePdf: serializeSavedPdf(resumePdf)
  }, 9000);
  return { ...res, ok: Boolean(res.httpOk && res.ok) };
}

export async function dispatchHttpApply({
  endpointUrl,
  applyUrl,
  company,
  title,
  profile,
  prefs,
  savedPdf,
  coverPitch,
  mappedAnswers
} = {}) {
  if (!endpointUrl || !applyUrl || applyUrl === '#') {
    return { supported: false, ok: false, reason: 'NO_ENDPOINT_OR_URL' };
  }
  const res = await postJsonWithTimeout(endpointUrl, {
    applyUrl,
    company,
    title,
    profile,
    prefs,
    savedPdf: serializeSavedPdf(savedPdf),
    coverPitch,
    mappedAnswers
  }, 11000);
  return { ...res, ok: Boolean(res.httpOk && res.ok && res.verifiedSubmitted) };
}

export async function fetchDynamicQueryJobs({ query = '', location = '', country = '', workerUrl = getConfiguredWorkerUrl() } = {}) {
  const cleanQuery = String(query || '').trim().split(/\s+/).slice(0, 3).join(' ');
  const tasks = [];
  if (cleanQuery) {
    tasks.push(
      fetchJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(cleanQuery)}`, 4500)
        .then((d) => Array.isArray(d?.jobs) ? d.jobs.slice(0, 35).map((j) => ({
          id: `rem:${j.id}`,
          source: 'remotive',
          boardToken: 'remotive',
          externalId: String(j.id),
          company: String(j.company_name || 'Company').trim(),
          title: String(j.title || 'Remote Role').trim(),
          location: String(j.candidate_required_location || 'Worldwide / Remote').trim(),
          remote: true,
          applyUrl: j.url || 'https://remotive.com',
          description: stripHtml(j.description || '').slice(0, 900),
          tags: inferTagsFromTitle(j.title || '', j.category || ''),
          updatedAt: j.publication_date || '',
          isLive: true
        })) : [])
    );
  }
  if (workerUrl) {
    tasks.push(fetchWorkerJobs({ query: cleanQuery, location, country, workerUrl }));
  }
  if (!tasks.length) return [];
  const settled = await Promise.allSettled(tasks);
  const out = [];
  for (const s of settled) {
    if (s.status === 'fulfilled' && Array.isArray(s.value)) out.push(...s.value);
  }
  return out;
}

export async function fetchLiveAtsJobs(options = {}) {
  const workerUrl = options.workerUrl || getConfiguredWorkerUrl();
  // Concurrent public API fetch across 80+ Greenhouse/Lever/Ashby/SmartRecruiters/Workable boards + Remotive + Arbeitnow + Jobicy + RemoteOK
  const tasks = [
    ...GREENHOUSE_BOARDS.map(fetchGreenhouseBoard),
    ...LEVER_BOARDS.map(fetchLeverBoard),
    ...ASHBY_BOARDS.map(fetchAshbyBoard),
    ...SMARTRECRUITERS_BOARDS.map(fetchSmartRecruitersBoard),
    fetchWorkableBoard('huggingface', 'Hugging Face'),
    fetchRemotiveJobs(),
    fetchArbeitnowJobs(),
    fetchJobicyJobs(),
    fetchRemoteOkJobs(),
    fetchHnWhoIsHiringJobs(),
    fetchWeWorkRemotelyJobs(),
    ...(workerUrl ? [fetchWorkerJobs({ ...options, workerUrl })] : []),
    fetchJson('/data/jobs.json', 1800).then((d) => (Array.isArray(d?.jobs) ? d.jobs : []))
  ];

  const settled = await Promise.allSettled(tasks);
  const all = [];
  const seen = new Set();
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value)) continue;
    for (const job of s.value) {
      const key = `${String(job.company || '').toLowerCase()}::${String(job.title || '').toLowerCase()}::${String(job.location || '').toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(job);
    }
  }

  if (all.length === 0) {
    return { jobs: FALLBACK_SNAPSHOT, liveCount: 0, sourceMode: 'offline_cache' };
  }
  return { jobs: all, liveCount: all.length, sourceMode: 'live_api' };
}

const NON_TECH_TITLE_RE = /\b(account executive|sales development|sdr|bdr|recruiter|talent acquisition|payroll|accountant|legal counsel|paralegal|office manager|executive assistant|customer support|support specialist|customer success|hr business|solutions consultant|account manager)\b/i;

function normalizeGeoStr(s = '') {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function searchPlacesAutocomplete(query = '') {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const data = await fetchJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`, 3800);
  if (!Array.isArray(data?.features)) return [];
  const out = [];
  const seen = new Set();
  for (const f of data.features) {
    const p = f?.properties || {};
    const name = p.name || p.city || p.state || p.country || '';
    if (!name) continue;
    const isState = p.type === 'state' || p.osm_value === 'state';
    const city = isState ? '' : (p.city || (p.type === 'city' ? p.name : '') || '');
    const state = isState ? p.name : (p.state || '');
    const country = p.country || '';
    const countryCode = String(p.countrycode || '').toUpperCase();
    const parts = [...new Set([name, state && state !== name ? state : '', country && country !== name ? country : ''].filter(Boolean))];
    const label = parts.join(', ');
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    out.push({ label, name, city, state, country, countryCode, isState });
  }
  return out;
}

export async function reverseGeocodeCoords(lat, lon) {
  const data = await fetchJson(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`,
    4500
  );
  if (!data) return null;
  const city = data.city || data.locality || '';
  const state = data.principalSubdivision || '';
  const country = data.countryName || '';
  const countryCode = String(data.countryCode || '').toUpperCase();
  const label = [city, state, country].filter(Boolean).join(', ') || 'Current Location';
  return { label, name: city || state || country, city, state, country, countryCode, isState: false };
}

const stateCityCache = new Map();
export async function fetchCitiesForState(country, state) {
  if (!country || !state) return [];
  const key = `${normalizeGeoStr(country)}::${normalizeGeoStr(state)}`;
  if (stateCityCache.has(key)) return stateCityCache.get(key);
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), 4500);
    const res = await fetch('https://countriesnow.space/api/v0.1/countries/state/cities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ country, state }),
      signal: ctrl?.signal
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const cleaned = [...new Set((data?.data || [])
      .map((c) => normalizeGeoStr(c))
      .filter((c) => c.length >= 4))];
    stateCityCache.set(key, cleaned);
    return cleaned;
  } catch (_) {
    return [];
  }
}

function hasWordPhrase(haystack = '', phrase = '') {
  const clean = normalizeGeoStr(phrase);
  if (!clean || clean.length < 3) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(haystack);
}

function detectCountryGroup(locStr = '') {
  const s = normalizeGeoStr(locStr);
  if (/\b(india|hyderabad|bengaluru|bangalore|mumbai|pune|chennai|kolkata|calcutta|noida|gurgaon|gurugram|delhi|ahmedabad|tamil nadu|west bengal|karnataka|telangana|maharashtra)\b/i.test(s)) return 'in';
  if (/\b(us|usa|u\.s\.|united states|san francisco|new york|nyc|seattle|austin|boston|chicago|los angeles|denver|atlanta|miami|california|texas|north carolina|south carolina|washington|d\.c\.|pennsylvania|colorado|virginia|georgia|florida|massachusetts|illinois|oregon|arizona|ohio|michigan|tennessee|utah|minnesota|maryland|connecticut|west coast|east coast|midwest|us-remote)\b/i.test(s) || /remote\s*[-\u2013(,]\s*us\b|remote in us|us only/i.test(s)) return 'us';
  if (/\b(uk|united kingdom|london|manchester|edinburgh|dublin|ireland|germany|berlin|munich|france|paris|amsterdam|netherlands|spain|madrid|barcelona|poland|warsaw|sweden|stockholm|norway|denmark|finland|switzerland|zurich|austria|belgium|portugal|italy|serbia|belgrade|czech|romania|emea|europe)\b/i.test(s)) return 'eu';
  if (/\b(canada|toronto|vancouver|montreal|ontario|ottawa|calgary)\b/i.test(s)) return 'ca';
  if (/\b(singapore|japan|tokyo|australia|sydney|melbourne|brisbane|korea|seoul|apac)\b/i.test(s)) return 'apac';
  return 'global';
}

const PURE_GLOBAL_REMOTE_RE = /^(remote|fully\s*remote|100%\s*remote|work\s*from\s*anywhere|anywhere|worldwide|global)$/i;

export function doesJobMatchLocation(job, locationOrGeo = '') {
  const geo = (locationOrGeo && typeof locationOrGeo === 'object')
    ? locationOrGeo
    : { label: String(locationOrGeo || ''), stateCities: [] };
  const pref = normalizeGeoStr(geo.label || '');
  if (!pref || pref.includes('anywhere') || pref.includes('worldwide')) {
    return { exact: true, country: true, globalRemote: true, foreignLocked: false };
  }

  const jobLoc = normalizeGeoStr(job.location || '');

  // Match WHOLE city/state phrases (never split "West Bengal" -> "west"/"bengal"!)
  const phraseCandidates = [];
  if (geo.city) phraseCandidates.push(geo.city);
  if (geo.state) phraseCandidates.push(geo.state);
  if (geo.name && geo.name !== geo.country) phraseCandidates.push(geo.name);
  // Also parse comma-separated segments from typed string (ignoring country name)
  for (const seg of pref.split(/[,/|]+/).map((x) => x.trim()).filter(Boolean)) {
    if (seg !== normalizeGeoStr(geo.country || '') && !['india', 'usa', 'united states', 'uk', 'remote'].includes(seg)) {
      phraseCandidates.push(seg);
    }
  }
  const expanded = [...new Set(phraseCandidates.map((p) => normalizeGeoStr(p)).filter((p) => p.length >= 3))];
  if (expanded.includes('bengaluru')) expanded.push('bangalore');
  if (expanded.includes('bangalore')) expanded.push('bengaluru');
  if (expanded.includes('kolkata')) expanded.push('calcutta');
  if (expanded.includes('calcutta')) expanded.push('kolkata');
  if (expanded.includes('gurgaon')) expanded.push('gurugram');
  if (expanded.includes('gurugram')) expanded.push('gurgaon');

  let exactCityHit = expanded.some((phrase) => hasWordPhrase(jobLoc, phrase));
  if (!exactCityHit && Array.isArray(geo.stateCities) && geo.stateCities.length) {
    const jobCityTokens = jobLoc.split(/[,/|();]+/).map((p) => p.trim()).filter((p) => p.length >= 4);
    exactCityHit = jobCityTokens.some((jt) => geo.stateCities.includes(jt));
  }

  const cc = String(geo.countryCode || '').toUpperCase();
  const userGroup = cc === 'IN' ? 'in'
    : (cc === 'US' ? 'us' : (cc === 'CA' ? 'ca' : (/^(GB|IE|DE|FR|NL|ES|PL|IT|SE)$/.test(cc) ? 'eu' : detectCountryGroup(`${pref} ${geo.country || ''} ${geo.state || ''}`))));
  const jobGroup = detectCountryGroup(jobLoc);
  const sameCountry = userGroup !== 'global' && userGroup === jobGroup;
  const isUnrestrictedRemote = Boolean(job.remote) && (/worldwide|anywhere|global|all regions/i.test(jobLoc) || PURE_GLOBAL_REMOTE_RE.test(jobLoc));
  const openGlobalRemote = isUnrestrictedRemote && (jobGroup === 'global' || sameCountry);

  const foreignLocked = userGroup !== 'global' && !exactCityHit && !sameCountry && !isUnrestrictedRemote && (jobGroup !== 'global' || /remote\s*[-\u2013(,]/i.test(jobLoc));

  return {
    exact: exactCityHit,
    country: sameCountry,
    globalRemote: openGlobalRemote,
    foreignLocked
  };
}

export function scoreMobileJobPriority(job, profile, prefs = {}) {
  const titleLower = String(job.title || '').toLowerCase();
  const hay = `${titleLower} ${job.description || ''} ${(job.tags || []).join(' ')}`.toLowerCase();
  const base = profile
    ? scoreJobMatchFast(profile, `${job.description || ''} ${(job.tags || []).join(' ')}`, job.title)
    : { score: 45, matchedSkills: [], missingSkills: [] };

  const hitCount = base.matchedSkills?.length || 0;
  let score = hitCount === 1 ? Math.min(base.score, 62) : (base.score || 0);
  score += Math.min(16, hitCount * 3);
  const reasons = [];

  if (hitCount) {
    reasons.push(`${base.matchedSkills.slice(0, 3).join(', ')}`);
  }

  // Geo-aware location scoring
  const geo = doesJobMatchLocation(job, prefs.geo || prefs.location || '');
  if (geo.exact) {
    score += 32;
    reasons.push('Exact location');
  } else if (geo.country) {
    score += 20;
    reasons.push('Same country');
  } else if (geo.globalRemote) {
    score += 12;
    reasons.push('Worldwide remote');
  } else if (geo.foreignLocked) {
    score -= 34;
  }

  // Work mode preference
  const workMode = String(prefs.workMode || 'any').toLowerCase();
  const looksHybrid = /hybrid/i.test(job.location || '') || /hybrid/i.test(hay);
  if (workMode === 'remote') {
    if (job.remote && !geo.foreignLocked) {
      score += 14;
      if (!reasons.some((r) => /remote/i.test(r))) reasons.push('Remote');
    } else if (!job.remote) {
      score -= 22;
    }
  } else if (workMode === 'hybrid') {
    if (looksHybrid) {
      score += 14;
      reasons.push('Hybrid');
    } else if (!job.remote && geo.exact) {
      score += 6;
    }
  } else if (workMode === 'onsite') {
    if (!job.remote) {
      score += 14;
      reasons.push('On-site');
    } else {
      score -= 10;
    }
  }

  // Role focus & custom keywords
  const focusList = Array.isArray(prefs.roleFocus) ? prefs.roleFocus : [];
  const customTerms = String(prefs.customKeywords || '')
    .split(/[,/|]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2);
  const allPrefTerms = [...focusList, ...customTerms];
  let titlePrefHits = 0;
  let bodyPrefHits = 0;
  for (const term of allPrefTerms) {
    const subTokens = String(term).toLowerCase().split(/[\s/-]+/).filter((w) => w.length >= 2);
    if (subTokens.some((w) => titleLower.includes(w))) titlePrefHits++;
    else if (subTokens.some((w) => hay.includes(w))) bodyPrefHits++;
  }
  if (titlePrefHits > 0) {
    score += Math.min(24, titlePrefHits * 12);
    reasons.push('Role match');
  } else if (bodyPrefHits > 0) {
    score += Math.min(10, bodyPrefHits * 5);
  }

  // Penalize department mismatches only if candidate is strictly technical AND lacks marketing/growth/sales terms
  const skillsLow = (profile?.skills || []).map((s) => s.toLowerCase());
  const resumeHasBizOrGrowth = skillsLow.some((s) => /marketing|growth|sales|seo|copywriting|crm|hubspot|ads|partnerships|business/i.test(s));
  const resumeIsPureTech = !resumeHasBizOrGrowth && skillsLow.some((s) =>
    ['javascript', 'typescript', 'python', 'react', 'node.js', 'java', 'go', 'c++', 'sql', 'aws', 'docker', 'kubernetes'].includes(s)
  );
  const wantsBusinessRole = allPrefTerms.some((t) => /sales|support|growth|marketing|hr|recruit|finance/i.test(String(t)));
  if (resumeIsPureTech && !wantsBusinessRole && NON_TECH_TITLE_RE.test(job.title || '')) {
    score -= 52;
  }

  // Tier 1 Fast-Path preference: jobs with a direct application email submit in <400ms with 0 CAPTCHA
  const hasDirectMail = Boolean(job.applyEmail) || /^mailto:/i.test(String(job.applyUrl || '')) ||
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(String(job.description || ''));
  if (hasDirectMail && !geo.foreignLocked) {
    score += 12;
    if (!reasons.includes('Direct email')) reasons.push('Direct email');
  }

  // Freshness boost & stale role decay (keeps newly posted <24h and <7d jobs ahead of month-old postings)
  let stalePenalty = 0;
  if (job.updatedAt) {
    const ts = Date.parse(job.updatedAt);
    if (Number.isFinite(ts)) {
      const ageDays = (Date.now() - ts) / 86400000;
      if (ageDays <= 1.2) {
        score += 10;
        if (reasons.length < 3) reasons.push('New (24h)');
      } else if (ageDays <= 7) {
        score += 5;
      } else if (ageDays > 45) {
        stalePenalty = 16;
      }
    }
  }

  const maxCap = geo.exact ? 99 : (geo.country || geo.globalRemote ? 93 : 78);
  const capped = Math.min(maxCap, Math.round(score)) - stalePenalty;
  const finalScore = Math.max(12, capped);
  return {
    ...base,
    score: finalScore,
    locationMatched: geo.exact || geo.country,
    exactCityMatch: geo.exact,
    globalRemoteMatch: geo.globalRemote,
    foreignLocked: geo.foreignLocked,
    reasons: reasons.slice(0, 3)
  };
}

export function canEmbedInIframe(applyUrl = '') {
  try {
    const host = new URL(applyUrl).hostname.toLowerCase();
    // Verified live HEAD headers: job-boards.greenhouse.io and jobs.lever.co return no X-Frame-Options/CSP block.
    // boards.greenhouse.io, jobs.ashbyhq.com, jobs.smartrecruiters.com, and workday return SAMEORIGIN/DENY.
    return host === 'job-boards.greenhouse.io' || host.endsWith('.job-boards.greenhouse.io') || host === 'jobs.lever.co';
  } catch {
    return false;
  }
}

export function buildPrefilledApplyUrl(job, profile = {}) {
  try {
    const u = new URL(job.applyUrl);
    if (profile?.firstName) u.searchParams.set('first_name', profile.firstName);
    if (profile?.lastName) u.searchParams.set('last_name', profile.lastName);
    if (profile?.email) u.searchParams.set('email', profile.email);
    if (profile?.phone) u.searchParams.set('phone', profile.phone);
    u.searchParams.set('gh_src', 'furrypals');
    return u.toString();
  } catch (_) {
    return job.applyUrl || '#';
  }
}

export async function inspectAndPrepareAtsPayload(job, profile = {}, prefs = {}) {
  let questions = [];
  let supportsDirectApiPost = false;
  let requiresHumanVerify = true;
  let atsNotes = '';

  if (job.source === 'greenhouse' && job.boardToken && job.externalId && !job.externalId.startsWith('fallback')) {
    const detail = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${job.boardToken}/jobs/${job.externalId}?questions=true`, 4200);
    if (Array.isArray(detail?.questions)) {
      questions = detail.questions;
      atsNotes = `Fetched ${questions.length} live Greenhouse schema field(s).`;
    }
  }

  if (!questions.length) {
    questions = [
      { id: 'full_name', label: 'Full Name', required: true },
      { id: 'email', label: 'Email Address', required: true },
      { id: 'phone', label: 'Phone Number', required: false },
      { id: 'linkedin', label: 'LinkedIn Profile', required: false },
      { id: 'years_exp', label: 'Years of Experience', required: true },
      { id: 'work_auth', label: 'Work Authorization', required: true }
    ];
    if (!atsNotes) atsNotes = 'Mapped standard ATS application profile fields cleanly.';
  }

  const mappedAnswers = mapProfileToAtsQuestions(profile, questions, prefs);
  const mailFromUrl = /^mailto:([^\s?]+)/i.exec(String(job.applyUrl || '').trim())?.[1] || null;
  const mailMatch = String(job.description || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const applyEmail = job.applyEmail || mailFromUrl || (mailMatch ? mailMatch[0] : null);

  if (applyEmail) {
    requiresHumanVerify = false;
    atsNotes = `Direct recruiter email spotted (${applyEmail}) + pre-filled cover note ready.`;
  } else {
    requiresHumanVerify = true;
    atsNotes = `${atsNotes} Hosted ${job.source} form requires quick user submit confirmation.`;
  }

  const coverPitch = `Hi ${job.company} team — I'm ${profile?.name || 'an experienced builder'} (${(profile?.skills || []).slice(0, 4).join(', ') || 'full-stack engineering'}). Excited about ${job.title} and ready to contribute immediately.`;

  return {
    jobId: job.id,
    mappedAnswers,
    fieldCount: mappedAnswers.length,
    applyEmail,
    supportsDirectApiPost,
    requiresHumanVerify,
    coverPitch,
    atsNotes
  };
}

export async function tailorPdfForJobApplication(profile = {}, job = {}, fallbackPdf = null) {
  if (!profile || (!profile.skills?.length && !profile.experienceList?.length && !profile.summary)) {
    return { pdf: fallbackPdf, tailored: false, matchedKeywords: [] };
  }
  const { blob, fileName, matchedKeywords } = tailorResumeForJob(profile, job, job.match || null);
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const base64 = btoa(bin);
    return {
      tailored: true,
      matchedKeywords,
      pdf: {
        fileName,
        mimeType: 'application/pdf',
        sizeKb: Math.max(1, Math.round(blob.size / 1024)),
        base64,
        dataUrl: `data:application/pdf;base64,${base64}`
      }
    };
  } catch {
    return { pdf: fallbackPdf, tailored: false, matchedKeywords: [] };
  }
}
