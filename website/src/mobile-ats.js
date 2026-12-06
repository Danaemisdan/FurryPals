// Live Free Multi-Source ATS Job Fetcher & Algorithmic Form-Question Mapper
// Uses unauthenticated public GET JSON feeds from Greenhouse, Lever, Remotive & Arbeitnow.

import { mapProfileToAtsQuestions, scoreJobMatchFast } from '../../src/resume/profile-engine.js';

export const GREENHOUSE_BOARDS = [
  { token: 'stripe', company: 'Stripe' },
  { token: 'figma', company: 'Figma' },
  { token: 'discord', company: 'Discord' },
  { token: 'anthropic', company: 'Anthropic' },
  { token: 'vercel', company: 'Vercel' },
  { token: 'databricks', company: 'Databricks' },
  { token: 'airtable', company: 'Airtable' },
  { token: 'scaleai', company: 'Scale AI' },
  { token: 'coinbase', company: 'Coinbase' },
  { token: 'brex', company: 'Brex' },
  { token: 'reddit', company: 'Reddit' },
  { token: 'dropbox', company: 'Dropbox' },
  { token: 'linear', company: 'Linear' },
  { token: 'ramp', company: 'Ramp' }
];

export const LEVER_BOARDS = [
  { slug: 'netflix', company: 'Netflix' },
  { slug: 'plaid', company: 'Plaid' },
  { slug: 'spotify', company: 'Spotify' }
];

const FALLBACK_SNAPSHOT = [
  {
    id: 'gh:stripe:fallback1',
    source: 'greenhouse',
    boardToken: 'stripe',
    externalId: 'fallback1',
    company: 'Stripe',
    title: 'Software Engineer, Frontend & Product',
    location: 'Remote / Bangalore / San Francisco',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/stripe',
    description: 'Build fast user-facing interfaces with TypeScript, React, Next.js, REST APIs, and GraphQL.',
    tags: ['react', 'typescript', 'javascript', 'graphql'],
    isLive: false
  },
  {
    id: 'gh:vercel:fallback2',
    source: 'greenhouse',
    boardToken: 'vercel',
    externalId: 'fallback2',
    company: 'Vercel',
    title: 'Full-Stack Software Engineer',
    location: 'Remote (Global)',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/vercel',
    description: 'Work on Next.js, TypeScript, Node.js, edge runtime, CI/CD, and cloud developer tools.',
    tags: ['next.js', 'typescript', 'react', 'node.js'],
    isLive: false
  },
  {
    id: 'gh:figma:fallback3',
    source: 'greenhouse',
    boardToken: 'figma',
    externalId: 'fallback3',
    company: 'Figma',
    title: 'Software Engineer, WebGL & Canvas Platform',
    location: 'San Francisco / Remote US',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/figma',
    description: 'Scale collaborative canvas performance using TypeScript, WebGL, C++, React, and CSS.',
    tags: ['typescript', 'webgl', 'c++', 'react'],
    isLive: false
  },
  {
    id: 'gh:anthropic:fallback4',
    source: 'greenhouse',
    boardToken: 'anthropic',
    externalId: 'fallback4',
    company: 'Anthropic',
    title: 'Full-Stack Product Engineer — AI Interfaces',
    location: 'San Francisco / Hybrid',
    remote: false,
    applyUrl: 'https://boards.greenhouse.io/anthropic',
    description: 'Build reliable product interfaces with Python, TypeScript, React, LLM workflows, and PostgreSQL.',
    tags: ['python', 'typescript', 'react', 'llm', 'postgresql'],
    isLive: false
  },
  {
    id: 'lv:plaid:fallback5',
    source: 'lever',
    boardToken: 'plaid',
    externalId: 'fallback5',
    company: 'Plaid',
    title: 'Backend Engineer, Core API Infrastructure',
    location: 'Remote / New York',
    remote: true,
    applyUrl: 'https://jobs.lever.co/plaid',
    description: 'Design resilient microservices in Go, Python, PostgreSQL, AWS, Docker, and Kubernetes.',
    tags: ['go', 'python', 'postgresql', 'aws', 'kubernetes'],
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
  },
  {
    id: 'gh:razorpay:fallback7',
    source: 'greenhouse',
    boardToken: 'stripe',
    externalId: 'fallback7',
    company: 'Razorpay / Fintech Partner',
    title: 'Frontend Engineer, React & TypeScript',
    location: 'Bengaluru, India · Hybrid / Remote',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/stripe',
    description: 'Build high-conversion checkout experiences with React, TypeScript, Next.js, Node.js, and REST APIs.',
    tags: ['react', 'typescript', 'next.js', 'javascript', 'frontend'],
    isLive: false
  },
  {
    id: 'lv:postman:fallback8',
    source: 'lever',
    boardToken: 'plaid',
    externalId: 'fallback8',
    company: 'Postman',
    title: 'Full-Stack Software Engineer — API Platform',
    location: 'Bengaluru, India / Remote',
    remote: true,
    applyUrl: 'https://jobs.lever.co/plaid',
    description: 'Scale developer workflows using JavaScript, TypeScript, Node.js, React, Docker, and AWS.',
    tags: ['javascript', 'typescript', 'node.js', 'react', 'aws'],
    isLive: false
  },
  {
    id: 'remotive:fallback9',
    source: 'remotive',
    boardToken: 'remotive',
    externalId: 'fallback9',
    company: 'Atlassian Cloud Team',
    title: 'Backend Software Engineer (Python / Node.js)',
    location: 'India · Remote / Hybrid',
    remote: true,
    applyUrl: 'https://remotive.com',
    description: 'Build distributed services in Python, Node.js, PostgreSQL, Docker, Kubernetes, and AWS.',
    tags: ['python', 'node.js', 'postgresql', 'docker', 'aws'],
    isLive: false
  },
  {
    id: 'gh:notion:fallback10',
    source: 'greenhouse',
    boardToken: 'figma',
    externalId: 'fallback10',
    company: 'Notion Labs',
    title: 'Product Engineer, AI Workflows',
    location: 'San Francisco / London / Remote',
    remote: true,
    applyUrl: 'https://boards.greenhouse.io/figma',
    description: 'Create collaborative AI tools with TypeScript, React, Python, LLM APIs, and PostgreSQL.',
    tags: ['typescript', 'react', 'python', 'llm', 'product'],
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

async function fetchJson(url, timeoutMs = 4800) {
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

async function fetchGreenhouseBoard(board) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs?content=true`);
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.slice(0, 12).map((j) => ({
    id: `gh:${board.token}:${j.id}`,
    source: 'greenhouse',
    boardToken: board.token,
    externalId: String(j.id),
    company: board.company,
    title: String(j.title || 'Open Role').trim(),
    location: String(j.location?.name || 'Remote / Hybrid').trim(),
    remote: /remote|anywhere|worldwide/i.test(j.location?.name || ''),
    applyUrl: j.absolute_url || `https://boards.greenhouse.io/${board.token}/jobs/${j.id}`,
    description: stripHtml(j.content || '').slice(0, 1600),
    tags: [],
    updatedAt: j.updated_at || '',
    isLive: true
  }));
}

async function fetchLeverBoard(board) {
  const list = await fetchJson(`https://api.lever.co/v0/postings/${board.slug}?mode=json`);
  if (!Array.isArray(list)) return [];
  return list.slice(0, 10).map((j) => ({
    id: `lv:${board.slug}:${j.id}`,
    source: 'lever',
    boardToken: board.slug,
    externalId: String(j.id),
    company: board.company,
    title: String(j.text || 'Open Role').trim(),
    location: String(j.categories?.location || 'Remote').trim(),
    remote: /remote|anywhere/i.test(j.categories?.location || j.workplaceType || ''),
    applyUrl: j.applyUrl || j.hostedUrl || `https://jobs.lever.co/${board.slug}/${j.id}/apply`,
    description: stripHtml(j.descriptionPlain || j.description || '').slice(0, 1600),
    tags: [j.categories?.team, j.categories?.department].filter(Boolean),
    updatedAt: j.createdAt ? new Date(j.createdAt).toISOString() : '',
    isLive: true
  }));
}

async function fetchRemotiveJobs() {
  const data = await fetchJson('https://remotive.com/api/remote-jobs?limit=30');
  if (!Array.isArray(data?.jobs)) return [];
  return data.jobs.slice(0, 24).map((j) => ({
    id: `rem:${j.id}`,
    source: 'remotive',
    boardToken: 'remotive',
    externalId: String(j.id),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || 'Remote Role').trim(),
    location: String(j.candidate_required_location || 'Worldwide Remote').trim(),
    remote: true,
    applyUrl: j.url || 'https://remotive.com',
    description: stripHtml(j.description || '').slice(0, 1600),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: j.publication_date || '',
    isLive: true
  }));
}

async function fetchArbeitnowJobs() {
  const data = await fetchJson('https://www.arbeitnow.com/api/job-board-api');
  if (!Array.isArray(data?.data)) return [];
  return data.data.slice(0, 24).map((j) => ({
    id: `abn:${j.slug}`,
    source: 'arbeitnow',
    boardToken: 'arbeitnow',
    externalId: String(j.slug),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || 'Open Role').trim(),
    location: String(j.location || (j.remote ? 'Remote' : 'Global')).trim(),
    remote: Boolean(j.remote),
    applyUrl: j.url || 'https://www.arbeitnow.com',
    description: stripHtml(j.description || '').slice(0, 1600),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: '',
    isLive: true
  }));
}

export { FALLBACK_SNAPSHOT };

const NON_TECH_TITLE_RE = /\b(account executive|sales development|sdr|bdr|recruiter|talent acquisition|payroll|accountant|legal counsel|paralegal|office manager|executive assistant|customer support|support specialist|customer success|hr business|solutions consultant|account manager)\b/i;

export function scoreMobileJobPriority(job, profile, prefs = {}) {
  const titleLower = String(job.title || '').toLowerCase();
  const hay = `${titleLower} ${job.description || ''} ${(job.tags || []).join(' ')}`.toLowerCase();
  const base = profile
    ? scoreJobMatchFast(profile, `${job.description || ''} ${(job.tags || []).join(' ')}`, job.title)
    : { score: 45, matchedSkills: [], missingSkills: [] };

  // Dampen inflated 1-skill matches so rich multi-skill role matches always win
  const hitCount = base.matchedSkills?.length || 0;
  let score = hitCount === 1 ? Math.min(base.score, 62) : (base.score || 0);
  score += Math.min(16, hitCount * 3);
  const reasons = [];

  if (hitCount) {
    reasons.push(`${base.matchedSkills.slice(0, 3).join(', ')}`);
  }

  // Location matching
  const locPrefRaw = String(prefs.location || '').trim().toLowerCase();
  const jobLocRaw = String(job.location || '').toLowerCase();
  const locTokens = locPrefRaw
    .split(/[\s,/|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !['any', 'anywhere', 'or', 'and', 'region'].includes(t));

  const isWorldwide = /worldwide|anywhere|global|all regions/i.test(jobLocRaw);
  let locationMatched = false;
  if (!locPrefRaw || locPrefRaw.includes('anywhere') || locPrefRaw.includes('worldwide')) {
    locationMatched = true;
    score += 10;
  } else {
    const tokenHit = locTokens.some((t) => jobLocRaw.includes(t));
    if (tokenHit) {
      locationMatched = true;
      score += 22;
      reasons.push('Matches location');
    } else if (job.remote && (locPrefRaw.includes('remote') || isWorldwide)) {
      locationMatched = true;
      score += 14;
      reasons.push('Worldwide remote');
    } else if (!job.remote) {
      score -= 22;
    }
  }

  // Work mode preference
  const workMode = String(prefs.workMode || 'any').toLowerCase();
  const looksHybrid = /hybrid/i.test(jobLocRaw) || /hybrid/i.test(hay);
  if (workMode === 'remote') {
    if (job.remote) {
      score += 18;
      if (!reasons.some((r) => /remote/i.test(r))) reasons.push('Remote');
    } else {
      score -= 34;
    }
  } else if (workMode === 'hybrid') {
    if (looksHybrid) {
      score += 16;
      reasons.push('Hybrid');
    } else if (job.remote) {
      score += 4;
    } else {
      score -= 14;
    }
  } else if (workMode === 'onsite') {
    if (!job.remote) {
      score += 16;
      reasons.push('On-site');
    } else {
      score -= 14;
    }
  }

  // Role focus & custom keywords (stronger boost for title hits!)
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

  // Penalize clear department mismatches unless the user or resume explicitly asks for them
  const resumeIsTech = (profile?.skills || []).some((s) =>
    ['javascript', 'typescript', 'python', 'react', 'node.js', 'java', 'go', 'c++', 'sql', 'aws', 'docker', 'figma', 'pytorch', 'llm'].includes(s.toLowerCase())
  );
  const wantsBusinessRole = allPrefTerms.some((t) => /sales|support|growth|marketing|hr|recruit|finance/i.test(String(t)));
  if (resumeIsTech && !wantsBusinessRole && NON_TECH_TITLE_RE.test(job.title || '')) {
    score -= 52;
  }

  const finalScore = Math.max(12, Math.min(98, Math.round(score)));
  return {
    ...base,
    score: finalScore,
    locationMatched,
    reasons: reasons.slice(0, 3)
  };
}

export async function fetchLiveAtsJobs() {
  // 1. Check optional static daily index file (generated via scripts/index_ats_jobs.mjs)
  const staticIndex = await fetchJson('./data/jobs.json', 2200);
  if (Array.isArray(staticIndex?.jobs) && staticIndex.jobs.length > 0) {
    return { jobs: staticIndex.jobs, liveCount: staticIndex.jobs.length, sourceMode: 'static_index' };
  }

  // 2. Concurrent public API fetch across Greenhouse + Lever + Remotive + Arbeitnow
  const tasks = [
    ...GREENHOUSE_BOARDS.slice(0, 8).map(fetchGreenhouseBoard),
    ...LEVER_BOARDS.slice(0, 2).map(fetchLeverBoard),
    fetchRemotiveJobs(),
    fetchArbeitnowJobs()
  ];

  const settled = await Promise.allSettled(tasks);
  const all = [];
  const seen = new Set();
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value)) continue;
    for (const job of s.value) {
      const key = `${job.company.toLowerCase()}::${job.title.toLowerCase()}`;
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
