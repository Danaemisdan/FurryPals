import { runLocalTextPrompt } from '../ai/ai-brain.js';

const SKILL_BANK = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'go', 'rust', 'sql', 'ruby', 'php', 'swift', 'kotlin',
  'react', 'next.js', 'vue', 'svelte', 'angular', 'react native', 'flutter',
  'node.js', 'express', 'fastapi', 'django', 'spring boot', 'graphql', 'rest',
  'html', 'css', 'tailwind', 'three.js', 'webgl',
  'postgres', 'postgresql', 'mongodb', 'redis', 'mysql', 'firebase', 'supabase', 'dynamodb',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'git', 'linux',
  'pytorch', 'tensorflow', 'llm', 'rag', 'langchain', 'machine learning', 'nlp', 'data science', 'spark',
  'figma', 'product management', 'analytics', 'amplitude', 'mixpanel', 'excel',
  'seo', 'growth', 'marketing', 'sales', 'financial modeling', 'valuation', 'equity'
];

const SKILL_ALIASES = {
  reactjs: 'react',
  'react.js': 'react',
  nextjs: 'next.js',
  nodejs: 'node.js',
  ts: 'typescript',
  js: 'javascript',
  k8s: 'kubernetes',
  py: 'python',
  ml: 'machine learning',
  ai: 'llm',
  vuejs: 'vue',
  'vue.js': 'vue',
  gcp: 'gcp',
  aws: 'aws',
  ui: 'figma',
  ux: 'figma'
};

export function extractExperienceYears(text = '') {
  const explicit = [...String(text).matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)]
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n > 0 && n <= 35);
  if (explicit.length) return Math.max(...explicit);

  const years = [...String(text).matchAll(/\b(20\d{2}|19\d{2})\b/g)]
    .map((m) => parseInt(m[1], 10))
    .filter((y) => y >= 1995 && y <= new Date().getFullYear() + 1);
  if (years.length >= 2) {
    const span = Math.min(...years);
    const maxY = /\bpresent|current|now\b/i.test(text) ? new Date().getFullYear() : Math.max(...years);
    return Math.max(0, Math.min(25, maxY - span));
  }
  return 2;
}

export function extractRoleTitles(text = '') {
  const roles = [];
  const matches = String(text).match(/\b(?:senior|staff|lead|junior|associate)?\s*(?:software|frontend|front-end|backend|back-end|full[\s-]?stack|mobile|ios|android|ml|ai|data|product|devops|cloud|systems|ui\/ux)\s*(?:engineer|developer|architect|designer|manager|scientist|analyst|intern)\b/gi) || [];
  for (const m of matches) {
    const clean = m.replace(/\s+/g, ' ').trim();
    if (clean && !roles.some((r) => r.toLowerCase() === clean.toLowerCase())) roles.push(clean);
    if (roles.length >= 4) break;
  }
  return roles;
}

function extractLinks(text) {
  const matches = text.match(/https?:\/\/[^\s)]+|(?:github\.com|linkedin\.com)\/[^\s)]+/gi) || [];
  return [...new Set(matches.map((m) => m.replace(/[.,;]+$/, '')))].slice(0, 6);
}

function extractSkills(text) {
  const lower = String(text || '').toLowerCase();
  const found = new Set();
  for (const skill of SKILL_BANK) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) found.add(skill);
  }
  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) found.add(canonical);
  }
  return [...found];
}

function guessName(text) {
  const firstChunk = text.split(/[\n|•]/)[0]?.trim() || '';
  const words = firstChunk.split(/\s+/).filter(Boolean).slice(0, 3);
  if (words.length >= 1 && words.length <= 3 && !/@/.test(firstChunk) && firstChunk.length < 40) {
    return words.join(' ');
  }
  return 'Job Seeker';
}

function extractSampleBullets(text) {
  return text
    .split(/(?:\n|•|- |\* )/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && s.length <= 220)
    .slice(0, 6);
}

export async function parseResumeToProfile(rawText) {
  const email = (rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || '';
  const phone = (rawText.match(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s-]?\d{3,5}[\s-]?\d{4}/) || [])[0] || '';
  const links = extractLinks(rawText);
  const skills = extractSkills(rawText);
  const bullets = extractSampleBullets(rawText);
  const name = guessName(rawText);
  const parts = name.split(/\s+/).filter(Boolean);
  const yearsExp = extractExperienceYears(rawText);
  const roles = extractRoleTitles(rawText);
  const linkedin = links.find((l) => /linkedin\.com/i.test(l)) || '';
  const github = links.find((l) => /github\.com/i.test(l)) || '';
  const portfolio = links.find((l) => !/linkedin\.com|github\.com/i.test(l)) || github || '';

  return {
    schemaVersion: 2,
    name,
    firstName: parts[0] || 'Candidate',
    lastName: parts.slice(1).join(' ') || 'Applicant',
    email,
    phone,
    links,
    linkedin,
    github,
    portfolio,
    yearsExp,
    roles,
    headline: roles[0] || (skills.length ? `Builder skilled in ${skills.slice(0, 4).join(', ')}` : 'Candidate Profile'),
    skills,
    bullets,
    rawText: rawText.slice(0, 12000),
    updatedAt: new Date().toISOString()
  };
}

export function scoreJobMatchFast(profile, jdText = '', jobTitle = '') {
  const combined = `${jobTitle} ${jdText}`.trim();
  if (!combined) return { score: 0, matchedSkills: [], missingSkills: [] };
  const jdSkills = extractSkills(combined);
  const profileSet = new Set((profile?.skills || []).map((s) => s.toLowerCase()));
  const rawLower = (profile?.rawText || '').toLowerCase();

  const matchedSkills = [];
  const missingSkills = [];
  for (const s of jdSkills) {
    if (profileSet.has(s) || rawLower.includes(s)) matchedSkills.push(s);
    else missingSkills.push(s);
  }

  let score;
  if (jdSkills.length > 0) {
    score = Math.round((matchedSkills.length / jdSkills.length) * 100);
  } else {
    const jdWords = new Set(combined.toLowerCase().match(/[a-z]{4,}/g) || []);
    const cvWords = new Set(rawLower.match(/[a-z]{4,}/g) || []);
    let hits = 0;
    for (const w of jdWords) if (cvWords.has(w)) hits++;
    score = Math.min(92, Math.max(28, Math.round((hits / Math.max(10, jdWords.size * 0.35)) * 100)));
  }

  // Title relevance bonus when candidate's role matches job title tokens
  const titleLow = jobTitle.toLowerCase();
  const roleBonus = (profile?.roles || []).some((r) => titleLow.includes(r.split(' ').pop().toLowerCase())) ? 8 : 0;
  score = Math.min(99, Math.max(12, score + roleBonus));
  return { score, matchedSkills, missingSkills };
}

export function mapProfileToAtsQuestions(profile = {}, questions = [], prefs = {}) {
  const p = profile || {};
  const mapped = [];
  for (const q of (questions || [])) {
    const label = String(q.label || q.text || q.name || '').trim();
    const low = label.toLowerCase();
    const firstField = q.fields?.[0] || q;
    const fieldName = firstField?.name || q.id || low.replace(/[^a-z0-9]+/g, '_');
    const values = firstField?.values || q.values || [];
    let answer = '';

    if (/\bfirst\s*name\b/.test(low)) answer = p.firstName || 'Candidate';
    else if (/\blast\s*name\b/.test(low)) answer = p.lastName || 'Applicant';
    else if (/\bfull\s*name\b|^name$/i.test(low)) answer = p.name || 'Candidate Applicant';
    else if (/\bemail\b/.test(low)) answer = p.email || prefs.email || '';
    else if (/\bphone|mobile\b/.test(low)) answer = p.phone || prefs.phone || '';
    else if (/\blinkedin\b/.test(low)) answer = p.linkedin || prefs.linkedin || '';
    else if (/\bgithub|gitlab\b/.test(low)) answer = p.github || prefs.github || '';
    else if (/\bportfolio|website|personal\s+site|url\b/.test(low)) answer = p.portfolio || p.github || '';
    else if (/\byears?\s+of\s+experience|how\s+many\s+years\b/.test(low)) answer = String(p.yearsExp ?? prefs.yearsExp ?? 2);
    else if (/\blocation|city|where\s+are\s+you\s+based|country\b/.test(low)) answer = prefs.location || 'Remote / Open to relocate';
    else if (/\bnotice\s*period|when\s+can\s+you\s+start|availability\b/.test(low)) answer = prefs.noticePeriod || 'Immediate / 2 weeks';
    else if (/\bauthori[sz]ed|legally\s+permitted|eligible\s+to\s+work\b/.test(low)) answer = prefs.workAuth || 'Yes';
    else if (/\bsponsor|visa\b/.test(low)) answer = prefs.visaSponsorship || 'No';
    else if (/\bsalary|compensation|ctc|expected\b/.test(low)) answer = prefs.expectedComp || 'Competitive / Market';
    else if (/\bwhy\b|\bcover\s+letter\b|\btell\s+us\b|\badditional\b/.test(low)) {
      answer = `Excited to contribute hands-on experience in ${(p.skills || []).slice(0, 4).join(', ') || 'product engineering'}.`;
    } else if (Array.isArray(values) && values.length > 0) {
      const noOpt = values.find((v) => /^no\b/i.test(String(v.label || v)));
      const yesOpt = values.find((v) => /^yes\b/i.test(String(v.label || v)));
      answer = String(((/\bvisa|sponsor|relocat|conflict|former\b/.test(low) ? noOpt : yesOpt) || values[0]).value ?? (values[0].label || values[0]));
    } else {
      answer = 'Yes';
    }

    mapped.push({
      name: fieldName,
      label: label || fieldName,
      required: Boolean(q.required),
      answer
    });
  }
  return mapped;
}

export async function scoreJobMatch(profile, jdText) {
  const cleanJd = String(jdText || '').trim();
  if (!cleanJd) {
    return {
      score: 0,
      matchedSkills: [],
      missingSkills: [],
      verdict: 'Open a job posting or paste a JD first!',
      suggestions: [],
      source: 'heuristic'
    };
  }

  const jdSkills = extractSkills(cleanJd);
  const profileSkillSet = new Set((profile?.skills || []).map((s) => s.toLowerCase()));
  const rawLower = (profile?.rawText || '').toLowerCase();

  const matchedSkills = [];
  const missingSkills = [];

  for (const s of jdSkills) {
    if (profileSkillSet.has(s) || rawLower.includes(s)) matchedSkills.push(s);
    else missingSkills.push(s);
  }

  let score;
  if (jdSkills.length > 0) {
    score = Math.round((matchedSkills.length / jdSkills.length) * 100);
  } else {
    // Word overlap fallback for non-tech JDs
    const jdWords = new Set(cleanJd.toLowerCase().match(/[a-z]{4,}/g) || []);
    const cvWords = new Set(rawLower.match(/[a-z]{4,}/g) || []);
    let hits = 0;
    for (const w of jdWords) if (cvWords.has(w)) hits++;
    score = Math.min(92, Math.max(25, Math.round((hits / Math.max(12, jdWords.size * 0.35)) * 100)));
  }

  const suggestions = [];
  if (missingSkills.length > 0) {
    suggestions.push(`Add genuine projects/context for: ${missingSkills.slice(0, 4).join(', ')}`);
  }
  if (!(profile?.bullets || []).some((b) => /\d+%|\d+x|\$\d+|₹\d+|\d+\+/.test(b))) {
    suggestions.push('Add measurable numbers (%, users, latency, revenue) to your top 2 bullets.');
  }

  let aiSuggestion = null;
  const aiRes = await runLocalTextPrompt({
    systemPrompt: 'Give 1 sharp resume tailoring tip (max 20 words) to match this candidate to the JD. Never invent fake skills.',
    userPrompt: `Candidate skills: ${(profile?.skills || []).join(', ')}. Missing JD keywords: ${missingSkills.join(', ')}. JD snippet: ${cleanJd.slice(0, 800)}`,
    maxTokens: 60,
    preferLLM: true
  });
  if (aiRes.text) {
    aiSuggestion = aiRes.text.split('\n')[0].trim();
    suggestions.unshift(aiSuggestion);
  }

  const verdict = score >= 75
    ? 'Strong match — send the pet in!'
    : score >= 50
      ? 'Decent shot — tweak 1–2 bullets first.'
      : 'Tough stretch — tailor resume before applying.';

  return {
    score,
    matchedSkills,
    missingSkills,
    verdict,
    suggestions,
    source: aiRes.source
  };
}

export async function roastAndImproveResume(profile) {
  const raw = profile?.rawText || '';
  const issues = [];
  const quips = [];

  const metricCount = (raw.match(/\b\d+(?:\.\d+)?%|\b\d+x\b|\$\d+|₹\d+/gi) || []).length;
  if (metricCount < 2) {
    quips.push('zero numbers on your impact?? recruiters love % and $$');
    issues.push('Quantify at least 2–3 achievements (e.g., "Cut API latency by 38%" or "Grew signups 2.4x").');
  }
  if (/hardworking|team player|passionate|self-motivated|detail-oriented/i.test(raw)) {
    quips.push('bro "hardworking team player" is NPC filler');
    issues.push('Replace buzzwords ("hardworking", "team player") with concrete shipped work.');
  }
  if ((profile?.links || []).length === 0) {
    quips.push('no github or linkedin link? how do they stalk u?');
    issues.push('Put clickable GitHub / Portfolio / LinkedIn URLs at the very top.');
  }
  if ((profile?.skills || []).length < 4) {
    quips.push('skills section looking skinny ngl');
    issues.push('Add a clean, scannable Skills line matching ATS keywords for your target role.');
  }
  if (issues.length === 0) {
    quips.push('wait this resume actually cooks?? clean af');
    issues.push('Solid foundation—now tailor the top 2 bullets per JD before hitting Submit.');
  }

  let improvedBullet = null;
  const sampleBullet = (profile?.bullets || [])[0];
  if (sampleBullet) {
    const aiRes = await runLocalTextPrompt({
      systemPrompt: 'Rewrite this resume bullet to start with a strong action verb and crisp impact phrasing (1 line, under 24 words). Do not invent numbers.',
      userPrompt: sampleBullet,
      maxTokens: 60,
      preferLLM: true
    });
    if (aiRes.text) {
      improvedBullet = { original: sampleBullet, rewritten: aiRes.text.split('\n')[0].trim(), source: aiRes.source };
    }
  }

  return { quips, issues, improvedBullet };
}
