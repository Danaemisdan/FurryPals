import { runLocalTextPrompt } from '../ai/ai-brain.js';

const SKILL_BANK = [
  // Software & Web
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'sql', 'ruby', 'php', 'swift', 'kotlin',
  'react', 'next.js', 'vue', 'svelte', 'angular', 'react native', 'flutter', 'node.js', 'express', 'fastapi', 'django',
  'spring boot', 'graphql', 'rest api', 'html', 'css', 'tailwind', 'three.js', 'webgl', 'playwright', 'puppeteer',
  // Data & Cloud
  'postgres', 'postgresql', 'mongodb', 'redis', 'mysql', 'firebase', 'supabase', 'dynamodb', 'snowflake', 'bigquery',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'git', 'linux', 'vercel',
  // AI / LLM / Agents
  'pytorch', 'tensorflow', 'llm', 'rag', 'langchain', 'langgraph', 'machine learning', 'deep learning', 'nlp',
  'data science', 'spark', 'prompt engineering', 'generative ai', 'openai', 'claude', 'gemini', 'hugging face',
  'fine-tuning', 'ai agents', 'computer vision', 'midjourney', 'elevenlabs', 'runway', 'n8n', 'zapier', 'make.com',
  // Product, Design & Creative
  'figma', 'canva', 'webflow', 'framer', 'photoshop', 'illustrator', 'premiere pro', 'after effects', 'video editing',
  'product management', 'product strategy', 'ui/ux', 'wireframing', 'prototyping', 'user research', 'a/b testing',
  // Growth, Marketing, Analytics & Business
  'analytics', 'google analytics', 'amplitude', 'mixpanel', 'hubspot', 'salesforce', 'notion', 'airtable', 'excel',
  'tableau', 'power bi', 'seo', 'sem', 'meta ads', 'google ads', 'performance marketing', 'growth', 'marketing',
  'content marketing', 'copywriting', 'social media', 'community management', 'email marketing', 'cold email',
  'lead generation', 'funnel optimization', 'cro', 'saas', 'b2b', 'b2c', 'sales', 'business development',
  'partnerships', 'operations', 'shopify', 'stripe', 'financial modeling', 'valuation', 'equity', 'market research'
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
  ai: 'generative ai',
  genai: 'generative ai',
  vuejs: 'vue',
  'vue.js': 'vue',
  ga4: 'google analytics',
  ux: 'ui/ux'
};

const SECTION_HEADER_RE = /^(skills|technical skills|core competencies|competencies|tools|technologies|tech stack|expertise|experience|work experience|employment|projects|education|certifications|summary|profile|about|languages|spoken languages|awards|honors|achievements|interests|hobbies|publications|references|volunteer|extracurricular)\b[:\s-]*$/i;

function extractNamedSection(text = '', namesRe) {
  const lines = String(text || '').split('\n');
  let capturing = false;
  const out = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (capturing && out.length > 0) out.push('');
      continue;
    }
    const cleanHead = line.replace(/[:\-–—]+$/, '').trim();
    if (cleanHead.length < 38 && namesRe.test(cleanHead)) {
      capturing = true;
      continue;
    }
    if (capturing && cleanHead.length < 38 && SECTION_HEADER_RE.test(cleanHead)) {
      break;
    }
    if (capturing) out.push(line);
  }
  return out.join('\n').trim();
}

export function extractPhone(text = '') {
  const candidates = String(text || '').match(/(?:\+?\d{1,3}[\s.\-]?)?(?:\(?\d{2,5}\)?[\s.\-]?){2,4}\d{2,5}/g) || [];
  for (const raw of candidates) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15 && !/^(19|20)\d{2}(19|20)\d{2}/.test(digits)) {
      return raw.trim();
    }
  }
  return '';
}

export function extractExperienceYears(text = '') {
  const expSection = extractNamedSection(text, /^(?:work\s+)?experience|employment|career history$/i);
  const scanTarget = expSection || (String(text).split(/\n(?:education|academic|qualifications)\b/i)[0] || String(text));

  const explicit = [...scanTarget.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)]
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n > 0 && n <= 30);
  if (explicit.length) return Math.max(...explicit);

  // Strip education lines cleanly before scanning work date ranges
  const workScope = expSection || scanTarget;
  const rangeRe = /\b(20\d{2}|19\d{2})\s*(?:[-–—to]+)\s*(present|current|now|20\d{2}|19\d{2})\b/gi;
  const spans = [];
  const curYear = new Date().getFullYear();
  let minStart = curYear;
  let maxEnd = 0;
  for (const m of workScope.matchAll(rangeRe)) {
    const start = parseInt(m[1], 10);
    const end = /present|current|now/i.test(m[2]) ? curYear : parseInt(m[2], 10);
    if (start >= 1995 && end >= start && end <= curYear + 1) {
      spans.push(Math.max(1, end - start));
      if (start < minStart) minStart = start;
      if (end > maxEnd) maxEnd = end;
    }
  }
  if (spans.length && maxEnd >= minStart) {
    return Math.max(1, Math.min(25, maxEnd - minStart));
  }

  // Only inspect explicit Experience section standalone years so graduation years never leak in
  if (expSection) {
    const years = [...expSection.matchAll(/\b(20\d{2})\b/g)]
      .map((m) => parseInt(m[1], 10))
      .filter((y) => y >= 2010 && y <= curYear + 1);
    if (years.length >= 2) {
      const span = Math.min(...years);
      const top = /\bpresent|current|now\b/i.test(expSection) ? curYear : Math.max(...years);
      return Math.max(1, Math.min(20, top - span));
    }
  }
  return 2;
}

export function extractRoleTitles(text = '') {
  const roles = [];
  const expText = extractNamedSection(text, /^(?:work\s+)?experience|employment|summary|profile$/i) || String(text);
  const roleRe = /\b(?:senior|staff|lead|principal|junior|associate|founding|head of|vp of|chief)?\s*(?:software|frontend|front-end|backend|back-end|full[\s-]?stack|mobile|ios|android|ml|ai|prompt|nlp|data|product|growth|marketing|content|creative|devops|cloud|systems|ui\/ux|brand|social media|automation)?\s*(?:engineer|developer|architect|designer|manager|scientist|analyst|intern|strategist|lead|specialist|marketer|founder|creator|consultant|executive)\b/gi;
  const matches = `${String(text).slice(0, 450)}\n${expText}`.match(roleRe) || [];
  for (const m of matches) {
    const clean = m.replace(/\s+/g, ' ').trim();
    if (clean && clean.split(' ').length >= 2 && !roles.some((r) => r.toLowerCase() === clean.toLowerCase())) {
      roles.push(clean);
    }
    if (roles.length >= 5) break;
  }
  return roles;
}

function extractLinks(text) {
  const matches = text.match(/https?:\/\/[^\s)]+|(?:github\.com|linkedin\.com|x\.com|twitter\.com)\/[^\s)]+/gi) || [];
  return [...new Set(matches.map((m) => m.replace(/[.,;]+$/, '')))].slice(0, 8);
}

const KNOWN_LANG_SET = new Set([
  'english', 'hindi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'marathi',
  'gujarati', 'punjabi', 'urdu', 'spanish', 'portuguese', 'french', 'german', 'japanese', 'mandarin', 'chinese', 'arabic', 'korean'
]);

function splitSkillTextSafely(line = '') {
  // Replace parenthetical sublists like "Multimodal agent design (voice, text, vision)" cleanly without tearing open parens
  const cleanLine = line
    .replace(/^[•\-*\u2022\s]+/, '')
    .replace(/^[^:]{2,28}:\s*/, '')
    .replace(/\([^)]*\)/g, (grp) => grp.replace(/,/g, ' · '))
    .trim();
  if (!cleanLine) return [];
  return cleanLine
    .split(/[,|;]+/)
    .map((p) => p.replace(/\([^)]*$/, '').replace(/^[^(]*\)/, '').replace(/^and\s+/i, '').replace(/[.]+$/, '').trim())
    .filter((p) => p.length >= 2 && p.length <= 42 && p.split(/\s+/).length <= 5 && !/\d{4}|^languages?$/i.test(p));
}

function extractSectionSkills(rawText = '') {
  const block = extractNamedSection(
    rawText,
    /^(?:technical\s+skills|core\s+competencies|skills\s*&?\s*tools|skills|tools|technologies|tech\s+stack|areas\s+of\s+expertise|expertise|proficiencies)$/i
  );
  if (!block) return [];
  const tokens = [];
  for (const line of block.split('\n')) {
    for (const part of splitSkillTextSafely(line)) {
      if (!KNOWN_LANG_SET.has(part.toLowerCase())) tokens.push(part);
    }
  }
  return tokens;
}

function extractLanguages(rawText = '') {
  const block = extractNamedSection(rawText, /^(?:spoken\s+)?languages$/i);
  const found = new Set();
  if (block) {
    for (const line of block.split('\n')) {
      for (const p of line.split(/[,|•·;/]+/)) {
        const w = p.trim();
        if (w.length >= 3 && w.length <= 24) found.add(w);
      }
    }
  }
  const low = String(rawText || '').toLowerCase();
  for (const lang of KNOWN_LANG_SET) {
    if (new RegExp(`(^|[^a-z])${lang}([^a-z]|$)`, 'i').test(low)) {
      found.add(lang.charAt(0).toUpperCase() + lang.slice(1));
    }
  }
  return [...found].slice(0, 10);
}

function extractSkills(text) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const seenLower = new Set();
  const ordered = [];

  const addSkill = (s) => {
    const trimmed = String(s || '').trim();
    const k = trimmed.toLowerCase();
    if (!k || k.length < 2 || seenLower.has(k) || KNOWN_LANG_SET.has(k)) return;
    seenLower.add(k);
    ordered.push(trimmed);
  };

  for (const secSkill of extractSectionSkills(raw)) addSkill(secSkill);
  for (const skill of SKILL_BANK) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) addSkill(skill);
  }
  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) addSkill(canonical);
  }
  return ordered.slice(0, 26);
}

function guessName(text) {
  const lines = String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 5)) {
    const chunk = line.split(/[|•]/)[0]?.trim() || '';
    const words = chunk.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 4 && !/@|http|\d{4}/.test(chunk) && chunk.length >= 3 && chunk.length <= 38) {
      return chunk;
    }
  }
  return 'Candidate';
}

function extractHeadline(rawText, name, roles) {
  if (roles?.length) return roles[0];
  const lines = String(rawText || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(1, 6)) {
    if (line.length >= 8 && line.length <= 80 && line !== name && !/@|https?:|\+?\d[\d\s-]{6,}/.test(line)) {
      return line;
    }
  }
  const summary = extractNamedSection(rawText, /^(?:summary|profile|about)$/i);
  if (summary) return summary.split(/[.!\n]/)[0].trim().slice(0, 90);
  return 'Resume parsed & ready';
}

function extractSampleBullets(text) {
  return String(text || '')
    .split(/(?:\n|•|- |\* )/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && s.length <= 220)
    .slice(0, 6);
}

export async function parseResumeToProfile(rawText) {
  const text = String(rawText || '');
  const email = (text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || '';
  const phone = extractPhone(text);
  const links = extractLinks(text);
  const skills = extractSkills(text);
  const languages = extractLanguages(text);
  const bullets = extractSampleBullets(text);
  const name = guessName(text);
  const parts = name.split(/\s+/).filter(Boolean);
  const yearsExp = extractExperienceYears(text);
  const roles = extractRoleTitles(text);
  const headline = extractHeadline(text, name, roles);
  const eduSection = extractNamedSection(text, /^(?:education|academic|qualifications)$/i);
  const education = eduSection ? eduSection.split('\n')[0].trim().slice(0, 90) : '';
  const linkedin = links.find((l) => /linkedin\.com/i.test(l)) || '';
  const github = links.find((l) => /github\.com/i.test(l)) || '';
  const portfolio = links.find((l) => !/linkedin\.com|github\.com/i.test(l)) || github || '';

  return {
    schemaVersion: 4,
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
    headline,
    education,
    languages,
    skills,
    bullets,
    rawText: text.slice(0, 12000),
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
