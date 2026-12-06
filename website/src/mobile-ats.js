// Live Free Multi-Source ATS Job Fetcher & Algorithmic Form-Question Mapper
// Fetches thousands of live unauthenticated JSON jobs across Greenhouse, Lever, Ashby,
// SmartRecruiters, Remotive, Arbeitnow, Jobicy & RemoteOK covering India (Hyderabad,
// Bengaluru, Mumbai, Pune, NCR), US, UK/EU, Singapore/APAC, and Worldwide Remote.

import { mapProfileToAtsQuestions, scoreJobMatchFast } from '../../src/resume/profile-engine.js';

export const GREENHOUSE_BOARDS = [
  // India + Global Mega Hubs (Hyderabad, Bengaluru, Mumbai, US, EU, APAC)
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
  { token: 'anthropic', company: 'Anthropic' }
];

export const LEVER_BOARDS = [
  { slug: 'paytm', company: 'Paytm' },
  { slug: 'meesho', company: 'Meesho' },
  { slug: 'cred', company: 'CRED' },
  { slug: 'spotify', company: 'Spotify' },
  { slug: 'palantir', company: 'Palantir' },
  { slug: 'plaid', company: 'Plaid' }
];

export const ASHBY_BOARDS = [
  { slug: 'notion', company: 'Notion' },
  { slug: 'openai', company: 'OpenAI' },
  { slug: 'ramp', company: 'Ramp' },
  { slug: 'perplexity', company: 'Perplexity' },
  { slug: 'supabase', company: 'Supabase' },
  { slug: 'linear', company: 'Linear' },
  { slug: 'replit', company: 'Replit' }
];

export const SMARTRECRUITERS_BOARDS = [
  { companyId: 'BoschGroup', company: 'Bosch' },
  { companyId: 'Sutherland', company: 'Sutherland' }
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
  const data = await fetchJson(`https://api.smartrecruiters.com/v1/companies/${board.companyId}/postings?limit=100`);
  if (!Array.isArray(data?.content)) return [];
  return data.content.map((j) => {
    const city = j.location?.city || '';
    const country = String(j.location?.country || '').toUpperCase();
    const loc = [city, country === 'IN' ? 'India' : country].filter(Boolean).join(', ') || 'Global';
    const title = String(j.name || 'Open Role').trim();
    const dept = j.department?.label || '';
    return {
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
    };
  });
}

async function fetchRemotiveJobs() {
  const data = await fetchJson('https://remotive.com/api/remote-jobs?limit=60');
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => ({
    id: `rem:${j.id}`,
    source: 'remotive',
    boardToken: 'remotive',
    externalId: String(j.id),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || 'Remote Role').trim(),
    location: String(j.candidate_required_location || 'Worldwide Remote').trim(),
    remote: true,
    applyUrl: j.url || 'https://remotive.com',
    description: stripHtml(j.description || '').slice(0, 900),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: j.publication_date || '',
    isLive: true
  }));
}

async function fetchArbeitnowJobs() {
  const data = await fetchJson('https://www.arbeitnow.com/api/job-board-api');
  if (!Array.isArray(data?.data)) return [];
  return data.data.slice(0, 50).map((j) => ({
    id: `abn:${j.slug}`,
    source: 'arbeitnow',
    boardToken: 'arbeitnow',
    externalId: String(j.slug),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || 'Open Role').trim(),
    location: String(j.location || (j.remote ? 'Remote' : 'Global')).trim(),
    remote: Boolean(j.remote),
    applyUrl: j.url || 'https://www.arbeitnow.com',
    description: stripHtml(j.description || '').slice(0, 900),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: '',
    isLive: true
  }));
}

async function fetchJobicyJobs() {
  const data = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=40');
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.map((j) => ({
    id: `jcy:${j.id}`,
    source: 'jobicy',
    boardToken: 'jobicy',
    externalId: String(j.id),
    company: String(j.companyName || 'Company').trim(),
    title: String(j.jobTitle || 'Remote Role').trim(),
    location: String(j.jobGeo || 'Anywhere / Remote').trim(),
    remote: true,
    applyUrl: j.url || 'https://jobicy.com',
    description: stripHtml(j.jobExcerpt || j.jobDescription || '').slice(0, 900),
    tags: inferTagsFromTitle(j.jobTitle || '', (j.jobIndustry || []).join(' ')),
    updatedAt: j.pubDate || '',
    isLive: true
  }));
}

export { FALLBACK_SNAPSHOT };

export async function fetchLiveAtsJobs() {
  // Concurrent public API fetch across full Greenhouse + Lever + Ashby + SmartRecruiters + Remotive + Arbeitnow + Jobicy
  const tasks = [
    ...GREENHOUSE_BOARDS.map(fetchGreenhouseBoard),
    ...LEVER_BOARDS.map(fetchLeverBoard),
    ...ASHBY_BOARDS.map(fetchAshbyBoard),
    ...SMARTRECRUITERS_BOARDS.map(fetchSmartRecruitersBoard),
    fetchRemotiveJobs(),
    fetchArbeitnowJobs(),
    fetchJobicyJobs(),
    fetchJson('./data/jobs.json', 1800).then((d) => (Array.isArray(d?.jobs) ? d.jobs : []))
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

const INDIA_CITIES = ['india', 'hyderabad', 'bengaluru', 'bangalore', 'mumbai', 'pune', 'chennai', 'noida', 'gurgaon', 'gurugram', 'delhi', 'kolkata', 'ahmedabad'];

function detectCountryGroup(locStr = '') {
  const s = String(locStr || '').toLowerCase();
  if (INDIA_CITIES.some((c) => s.includes(c))) return 'in';
  if (/\b(us|usa|u\.s\.|united states|san francisco|new york|nyc|seattle|austin|boston|chicago|los angeles|denver|atlanta|miami)\b/i.test(s) || /us-remote|remote in us|us only/i.test(s)) return 'us';
  if (/\b(uk|united kingdom|london|manchester|edinburgh|dublin|ireland|germany|berlin|munich|france|paris|amsterdam|netherlands|spain|poland|emea|europe)\b/i.test(s)) return 'eu';
  if (/\b(canada|toronto|vancouver|montreal)\b/i.test(s)) return 'ca';
  if (/\b(singapore|japan|tokyo|australia|sydney|melbourne|apac)\b/i.test(s)) return 'apac';
  return 'global';
}

export function doesJobMatchLocation(job, locationPref = '') {
  const pref = String(locationPref || '').trim().toLowerCase();
  if (!pref || pref.includes('anywhere') || pref.includes('worldwide')) return { exact: true, country: true, globalRemote: true };

  const jobLoc = String(job.location || '').toLowerCase();
  const tokens = pref
    .split(/[\s,/|-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !['any', 'anywhere', 'region', 'remote'].includes(t));

  // Treat Bengaluru and Bangalore interchangeably
  const expandedTokens = [...tokens];
  if (expandedTokens.includes('bengaluru')) expandedTokens.push('bangalore');
  if (expandedTokens.includes('bangalore')) expandedTokens.push('bengaluru');
  if (expandedTokens.includes('gurgaon')) expandedTokens.push('gurugram');
  if (expandedTokens.includes('gurugram')) expandedTokens.push('gurgaon');

  const exactCityHit = expandedTokens.some((t) => jobLoc.includes(t));
  const userGroup = detectCountryGroup(pref);
  const jobGroup = detectCountryGroup(jobLoc);
  const sameCountry = userGroup !== 'global' && userGroup === jobGroup;
  const openGlobalRemote = Boolean(job.remote) && (/worldwide|anywhere|global|all regions/i.test(jobLoc) || jobGroup === 'global');

  return { exact: exactCityHit, country: sameCountry, globalRemote: openGlobalRemote, foreignLocked: userGroup !== 'global' && jobGroup !== 'global' && userGroup !== jobGroup };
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
  const geo = doesJobMatchLocation(job, prefs.location || '');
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

  // Penalize department mismatches
  const resumeIsTech = (profile?.skills || []).some((s) =>
    ['javascript', 'typescript', 'python', 'react', 'node.js', 'java', 'go', 'c++', 'sql', 'aws', 'docker', 'figma', 'pytorch', 'llm'].includes(s.toLowerCase())
  );
  const wantsBusinessRole = allPrefTerms.some((t) => /sales|support|growth|marketing|hr|recruit|finance/i.test(String(t)));
  if (resumeIsTech && !wantsBusinessRole && NON_TECH_TITLE_RE.test(job.title || '')) {
    score -= 52;
  }

  const finalScore = Math.max(12, Math.min(99, Math.round(score)));
  return {
    ...base,
    score: finalScore,
    locationMatched: geo.exact || geo.country,
    exactCityMatch: geo.exact,
    reasons: reasons.slice(0, 3)
  };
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
  const mailMatch = String(job.description || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const applyEmail = mailMatch ? mailMatch[0] : null;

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
