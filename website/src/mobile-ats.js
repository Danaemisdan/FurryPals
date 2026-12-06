// Live Free Multi-Source ATS Job Fetcher & Algorithmic Form-Question Mapper
// Uses unauthenticated public GET JSON feeds from Greenhouse, Lever, Remotive & Arbeitnow.

import { mapProfileToAtsQuestions } from '../../src/resume/profile-engine.js';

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
