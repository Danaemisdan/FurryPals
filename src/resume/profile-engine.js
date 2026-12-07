import { runLocalTextPrompt } from '../ai/ai-brain.js';

const SKILL_BANK = [
  // Software & Web
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'sql', 'ruby', 'php', 'swift', 'kotlin',
  'react', 'next.js', 'vue', 'svelte', 'angular', 'react native', 'flutter', 'node.js', 'express', 'fastapi', 'django',
  'spring boot', 'graphql', 'rest api', 'html', 'css', 'tailwind', 'three.js', 'webgl', 'playwright', 'puppeteer',
  // Game Dev, 3D & Creative Tools
  'unity', 'unreal engine', 'godot', 'blender', 'maya', '3ds max', 'zbrush', 'substance painter', 'perforce', 'jira', 'trello',
  'visual studio', 'directx', 'opengl', 'vulkan', 'glsl', 'hlsl', 'sdl',
  // Data & Cloud
  'postgres', 'postgresql', 'mongodb', 'redis', 'mysql', 'firebase', 'supabase', 'dynamodb', 'snowflake', 'bigquery',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'git', 'github', 'gitlab', 'linux', 'vercel',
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

const SECTION_HEADER_RE = /^(skills|technical skills|core competencies|competencies|tools|technologies|tech stack|areas of expertise|expertise|programming languages|languages & tools|game engines|experience|work experience|professional experience|employment|career history|internships|projects|education|academic background|qualifications|certifications|summary|professional summary|profile|about|about me|languages|spoken languages|awards|scholarships and awards|honors|achievements|interests|hobbies|publications|references|volunteer|links|contact)\b[:\s-]*$/i;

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
    const cleanHead = line.replace(/[:\-–—•]+$/, '').trim();
    if (cleanHead.length < 40 && namesRe.test(cleanHead)) {
      capturing = true;
      continue;
    }
    if (capturing && cleanHead.length < 40 && SECTION_HEADER_RE.test(cleanHead)) {
      break;
    }
    if (capturing) out.push(line);
  }
  return out.join('\n').trim();
}

export function extractPhone(text = '') {
  const s = String(text || '').replace(/[\u00A0\u2000-\u200B\u202F]/g, ' ');
  const telMatch = s.match(/tel:([+\d().\-\s]{8,22})/i);
  if (telMatch) return telMatch[1].trim();

  // Require word/space boundary before country code (never swallow trailing digit from postal codes like N5X0A3)
  const patterns = [
    /(?<![A-Za-z0-9])(?:\+\d{1,3}[\s.\-–—]?)?\(\d{3}\)[\s.\-–—]?\d{3}[\s.\-–—]?\d{4}\b/g,
    /(?<![A-Za-z0-9])(?:\+\d{1,3}[\s.\-–—]?|1[\s.\-])\d{3}[\s.\-–—]\d{3}[\s.\-–—]\d{4}\b/g,
    /(?<![A-Za-z0-9])(?:\+91[\s.\-–—]?)[6-9]\d{4}[\s.\-]?\d{5}\b/g,
    /(?<![A-Za-z0-9])(?:\+61[\s.\-–—]?4|04)\d{2}[\s.\-]?\d{3}[\s.\-]?\d{3}\b/g,
    /(?<![A-Za-z0-9])(?:\+44[\s.\-–—]?7|07)\d{3}[\s.\-]?\d{6}\b/g,
    /(?<![A-Za-z0-9])\+\d(?:[\s.\-–—]?\d){8,13}\b/g,
    /(?<![A-Za-z0-9])(?:[6-9]\d{4}[\s.\-]?\d{5}|\d{3}[\s.\-]\d{3}[\s.\-]\d{4}|\d{10})\b/g
  ];
  for (const re of patterns) {
    const matches = s.match(re) || [];
    for (const raw of matches) {
      const digits = raw.replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 15 && !/^(19|20)\d{2}(19|20)\d{2}/.test(digits)) {
        return raw.replace(/[\s]+/g, ' ').trim();
      }
    }
  }
  return '';
}

const MONTH_MAP = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MONTH_NAME_RE = /(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)/i;

function parseDateRangeMonths(str = '') {
  const curYear = new Date().getFullYear();
  const curMonth = new Date().getMonth();
  // Match "Jan 2022 - Present", "November 2022 - April 2023", "2021 - 2024", OR slash dates "01/2022 - 05/2024"
  const m = String(str).match(/\b(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+|(0?[1-9]|1[0-2])\/)?(20\d{2}|19\d{2})\s*(?:[-–—to]+)\s*(?:(present|current|now)|(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+|(0?[1-9]|1[0-2])\/)?(20\d{2}|19\d{2}))\b/i);
  if (!m) return null;
  const sYear = parseInt(m[3], 10);
  const sMonth = m[1]
    ? (MONTH_MAP[m[1].toLowerCase().slice(0, 4)] ?? MONTH_MAP[m[1].toLowerCase().slice(0, 3)] ?? 0)
    : (m[2] ? Math.max(0, parseInt(m[2], 10) - 1) : 0);
  const isNow = Boolean(m[4]);
  const eYear = isNow ? curYear : parseInt(m[7], 10);
  const eMonth = isNow
    ? curMonth
    : (m[5]
      ? (MONTH_MAP[m[5].toLowerCase().slice(0, 4)] ?? MONTH_MAP[m[5].toLowerCase().slice(0, 3)] ?? 11)
      : (m[6] ? Math.max(0, parseInt(m[6], 10) - 1) : 11));
  if (sYear < 1995 || eYear < sYear || eYear > curYear + 1) return null;
  return {
    raw: m[0].trim(),
    months: Math.max(1, (eYear - sYear) * 12 + (eMonth - sMonth) + 1)
  };
}

function isStreetAddressLine(l = '') {
  const clean = String(l || '').trim();
  if (!clean) return false;
  if (/^(?:address|street|residence|location)\s*:/i.test(clean)) return true;
  if (/\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b/.test(clean)) return true;
  if (/^\d{1,5}\s+[A-Za-z0-9\s.'-]+\b(?:avenue|ave|street|st|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct|crescent|cres)\b/i.test(clean)) return true;
  return false;
}

function isNoiseResumeLine(l = '') {
  const clean = String(l || '').trim();
  if (!clean || clean.length < 3) return true;
  if (/^(.)\1{2,}$/i.test(clean.replace(/\s+/g, ''))) return true;
  if (!/[a-z]{2,}/i.test(clean)) return true;
  if (/:$/.test(clean) && clean.split(/\s+/).length <= 4) return true;
  if (isStreetAddressLine(clean)) return true;
  if (SECTION_HEADER_RE.test(clean.replace(/[:\-–—•]+$/, '').trim())) return true;
  return false;
}

function isLocationOnlyLine(l = '') {
  const clean = String(l || '').trim();
  if (!clean || clean.length > 62) return false;
  if (isStreetAddressLine(clean)) return true;
  if (/\b(engineer|developer|manager|lead|director|founder|designer|analyst|strategist|specialist|consultant|architect|intern|tester|programmer|coordinator|associate|officer)\b/i.test(clean)) {
    return false;
  }
  return (/^[A-Za-z\s.'-]+,\s*[A-Za-z\s.'-]+(?:,\s*[A-Za-z0-9\s.'-]+)?$/.test(clean) && clean.split(/\s+/).length <= 6)
    || /^(?:remote|hybrid|on-?site)$/i.test(clean);
}

function isSentenceOrBulletLine(l = '') {
  const clean = String(l || '').trim();
  if (!clean) return true;
  if (/^[•\-*\u2022]/.test(clean)) return true;
  if (/[.!?]$/.test(clean) && !/\b(inc|ltd|llc|corp|pvt)\.?$/i.test(clean)) return true;
  if (clean.split(/\s+/).length > 7 && !/\s+(?:at|@|\||—)\s+/i.test(clean)) return true;
  if (/^(?:built|managed|setting|developed|led|designed|created|collaborated|worked|spearheaded|responsible|driving|helping|maintaining)\b/i.test(clean)) return true;
  return false;
}

function isLikelyCompanyOnly(s = '') {
  const clean = String(s || '').trim();
  if (!clean) return false;
  const hasCompanySuffix = /\b(ltd|llc|inc|corp|pvt|limited|gmbh|studios?|labs?|technologies|solutions|group|systems)\.?$/i.test(clean);
  const hasRoleWord = /\b(engineer|developer|programmer|tester|qa|intern|manager|lead|director|founder|designer|analyst|strategist|specialist|consultant|architect|associate)\b/i.test(clean);
  return hasCompanySuffix && !hasRoleWord;
}

export function extractWorkExperience(text = '') {
  let expBlock = extractNamedSection(text, /^(?:work\s+|professional\s+)?experience|employment|career history|internships$/i);
  if (!expBlock) {
    expBlock = String(text || '').split(/\n(?:education|academic background|qualifications|scholarships|awards)\b/i)[0] || '';
  }
  const lines = expBlock.split('\n').map((l) => l.trim()).filter((l) => l && !isStreetAddressLine(l));
  const entries = [];
  const seenKeys = new Set();
  const usedHeaderIndices = new Set();
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nearbyContext = `${lines[i - 1] || ''} ${line} ${lines[i + 1] || ''}`;
    if (/\b(b\.?tech|b\.?e\.?|b\.?sc|b\.?com|b\.?b\.?a|m\.?tech|mba|bachelor|master|university|college|institute|school|academy|cgpa|gpa|diploma|high school)\b/i.test(nearbyContext)) {
      continue;
    }
    const range = parseDateRangeMonths(line);
    if (range) {
      const strippedLine = line.replace(range.raw, '').replace(/[|•\-–—,]+/g, ' ').replace(/\s+/g, ' ').trim();
      let title = (!isNoiseResumeLine(strippedLine) && !isLocationOnlyLine(strippedLine) && !isSentenceOrBulletLine(strippedLine) && !parseDateRangeMonths(strippedLine))
        ? strippedLine
        : '';
      let company = '';

      if (!title) {
        for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
          const cand = lines[k];
          if (usedHeaderIndices.has(k) || isNoiseResumeLine(cand) || isLocationOnlyLine(cand) || isSentenceOrBulletLine(cand) || parseDateRangeMonths(cand)) continue;
          if (cand.length <= 62) {
            title = cand;
            usedHeaderIndices.add(k);
            break;
          }
        }
      }
      if (!title) continue;

      if (/\s+at\s+|\s+@\s+|\s*\|\s*|\s+—\s+/i.test(title)) {
        const parts = title.split(/\s+(?:at|@|\||—)\s+/i);
        title = parts[0].trim();
        company = parts[1]?.trim() || '';
      }

      if (!company && isLikelyCompanyOnly(title)) {
        for (let k = i + 1; k <= Math.min(lines.length - 1, i + 2); k++) {
          const nxt = lines[k];
          if (isNoiseResumeLine(nxt) || isSentenceOrBulletLine(nxt) || parseDateRangeMonths(nxt) || isLocationOnlyLine(nxt)) continue;
          if (nxt.length <= 58) {
            company = title;
            title = nxt;
            usedHeaderIndices.add(k);
            break;
          }
        }
      } else if (!company) {
        for (let k = i + 1; k <= Math.min(lines.length - 1, i + 2); k++) {
          const nxt = lines[k];
          if (isNoiseResumeLine(nxt) || isSentenceOrBulletLine(nxt) || parseDateRangeMonths(nxt) || /\s+(?:at|@|\|)\s+/i.test(nxt)) continue;
          if (nxt.length < 48 && !isLocationOnlyLine(nxt)) {
            company = nxt;
            usedHeaderIndices.add(k);
            break;
          }
        }
      }

      const dedupeKey = `${title.toLowerCase()}::${range.raw.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      current = {
        role: title,
        company: company || '',
        duration: range.raw,
        months: range.months,
        bullets: []
      };
      entries.push(current);
      continue;
    }
    if (current && !isNoiseResumeLine(line) && !isLocationOnlyLine(line) && (/^[•\-*\u2022]/.test(line) || line.length > 36)) {
      const cleanBullet = line.replace(/^[•\-*\u2022\s]+/, '').trim();
      if (cleanBullet && cleanBullet !== current.company && cleanBullet !== current.role && current.bullets.length < 4) {
        current.bullets.push(cleanBullet);
      }
    }
  }
  return entries.slice(0, 6);
}

export function extractExperienceYears(text = '', workEntries = null) {
  const expSection = extractNamedSection(text, /^(?:work\s+|professional\s+)?experience|employment|career history$/i);
  const entries = Array.isArray(workEntries) ? workEntries : extractWorkExperience(text);

  if (entries.length > 0) {
    const totalMonths = entries.reduce((sum, e) => sum + (e.months || 0), 0);
    return Math.max(1, Math.min(25, Math.round(totalMonths / 12) || 1));
  }

  if (expSection) {
    const explicit = [...expSection.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)]
      .map((m) => parseInt(m[1], 10))
      .filter((n) => n > 0 && n <= 30);
    if (explicit.length) return Math.max(...explicit);
  }

  const headTarget = String(text || '').slice(0, 700);
  const headExp = [...headTarget.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience\b/gi)]
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n > 0 && n <= 30);
  if (headExp.length) return Math.max(...headExp);

  return 1;
}

export function extractRoleTitles(text = '') {
  const roles = [];
  const expText = extractNamedSection(text, /^(?:work\s+|professional\s+)?experience|employment|summary|profile$/i) || String(text);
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
  const matches = text.match(/https?:\/\/[^\s)]+|(?:github\.com|linkedin\.com|x\.com|twitter\.com|behance\.net|dribbble\.com)\/[^\s)]+/gi) || [];
  return [...new Set(matches.map((m) => m.replace(/[.,;]+$/, '')))].slice(0, 10);
}

const KNOWN_LANG_SET = new Set([
  'english', 'hindi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'marathi',
  'gujarati', 'punjabi', 'urdu', 'spanish', 'portuguese', 'french', 'german', 'italian',
  'dutch', 'russian', 'turkish', 'polish', 'vietnamese', 'thai', 'indonesian', 'malay',
  'swedish', 'japanese', 'mandarin', 'cantonese', 'chinese', 'arabic', 'korean'
]);

function splitSkillTextSafely(block = '') {
  const rawLines = String(block || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const unwrappedLines = [];
  for (const l of rawLines) {
    const cleanLine = l.replace(/^[•\-*\u2022\s]+/, '').trim();
    if (!cleanLine) continue;
    const prev = unwrappedLines[unwrappedLines.length - 1];
    if (
      prev
      && (/^[a-z(]/.test(cleanLine) || /^and\s+/i.test(cleanLine) || /[,\-&]$/.test(prev))
      && !/^[^:]{2,26}:/.test(cleanLine)
    ) {
      unwrappedLines[unwrappedLines.length - 1] = prev.endsWith('-')
        ? `${prev}${cleanLine}`
        : `${prev} ${cleanLine}`;
    } else {
      unwrappedLines.push(cleanLine);
    }
  }

  const out = [];
  for (const line of unwrappedLines) {
    if (parseDateRangeMonths(line) || (MONTH_NAME_RE.test(line) && /\b\d{4}\b/.test(line))) continue;
    const normalized = line
      .replace(/^[^:]{2,32}:\s*/, '')
      .replace(/\([^)]*\)/g, (grp) => grp.replace(/,/g, ' · '))
      .trim();
    if (!normalized) continue;
    for (const part of normalized.split(/[,|;]+/)) {
      const clean = part
        .replace(/^and\s+/i, '')
        .replace(/\([^)]*$/, '')
        .replace(/^[^(]*\)/, '')
        .replace(/[:.]+$/, '')
        .trim();
      if (
        clean.length >= 2
        && clean.length <= 44
        && clean.split(/\s+/).length <= 5
        && !/\d{4}|^(?:languages?|soft skills|interpersonal|internal|game engines|repositories|project management|asset creation|scholarships(?: and awards)?)$/i.test(clean)
      ) {
        out.push(clean);
      }
    }
  }
  return out;
}

function extractSectionSkills(rawText = '') {
  const block = extractNamedSection(
    rawText,
    /^(?:technical\s+skills|core\s+competencies|skills\s*&?\s*tools|skills|tools|technologies|tech\s+stack|areas\s+of\s+expertise|expertise|proficiencies|programming\s+languages|languages\s*&\s*tools|game\s+engines)$/i
  );
  if (!block) return [];
  return splitSkillTextSafely(block).filter((part) => !KNOWN_LANG_SET.has(part.toLowerCase()));
}

function extractLanguages(rawText = '') {
  const block = extractNamedSection(rawText, /^(?:spoken\s+)?languages$/i);
  const found = new Map();
  const addIfKnown = (rawToken) => {
    const clean = String(rawToken || '').replace(/[:•]/g, '').trim();
    if (!clean || clean.length > 32) return;
    const base = clean.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
    if (KNOWN_LANG_SET.has(base) && !found.has(base)) {
      found.set(base, base.charAt(0).toUpperCase() + base.slice(1));
    }
  };
  if (block) {
    for (const line of block.split('\n')) {
      for (const p of line.split(/[,|•·;/]+/)) addIfKnown(p);
    }
  }
  const low = String(rawText || '').toLowerCase();
  for (const lang of KNOWN_LANG_SET) {
    if (new RegExp(`(^|[^a-z])${lang}([^a-z]|$)`, 'i').test(low)) addIfKnown(lang);
  }
  return [...found.values()].slice(0, 10);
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

function guessName(text, fileNameHint = '') {
  const nameFromFile = String(fileNameHint || '')
    .replace(/\.pdf$/i, '')
    .replace(/\b(?:resume|cv|curriculum[\s_-]*vitae|updated|final|v\d+)\b/gi, ' ')
    .replace(/^[\s\-–—_:|]+|[\s\-–—_:|]+$/g, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (nameFromFile && nameFromFile.split(/\s+/).length >= 2 && nameFromFile.split(/\s+/).length <= 4) {
    const escaped = nameFromFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(escaped, 'i').test(text)) return nameFromFile;
  }

  const lines = String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const rawLine of lines.slice(0, 14)) {
    const line = rawLine.replace(/^(?:name|candidate)\s*:\s*/i, '').trim();
    if (!line || /:$/.test(line)) continue;
    const chunk = line.split(/[|•]/)[0]?.trim() || '';
    const words = chunk.split(/\s+/).filter(Boolean);
    if (
      words.length >= 2
      && words.length <= 4
      && !/@|https?:|\d/.test(chunk)
      && !isStreetAddressLine(chunk)
      && !isLocationOnlyLine(chunk)
      && !SECTION_HEADER_RE.test(chunk.replace(/[:\-]+$/, '').trim())
      && !/\b(?:resume|curriculum\s+vitae|contact|phone|address|email|linkedin|github|portfolio|remote)\b/i.test(chunk)
      && chunk.length >= 4
      && chunk.length <= 38
    ) {
      return chunk;
    }
  }
  if (nameFromFile && /^[A-Za-z][A-Za-z\s.'-]{2,36}$/.test(nameFromFile)) {
    return nameFromFile;
  }
  return 'Candidate';
}

function extractHeadline(rawText, name, roles, workEntries) {
  if (workEntries?.length && workEntries[0]?.role && !isLikelyCompanyOnly(workEntries[0].role)) {
    return workEntries[0].company ? `${workEntries[0].role} · ${workEntries[0].company}` : workEntries[0].role;
  }
  if (roles?.length) return roles[0];
  const lines = String(rawText || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(1, 8)) {
    if (
      line.length >= 8
      && line.length <= 72
      && line !== name
      && !/:$/.test(line)
      && !SECTION_HEADER_RE.test(line.replace(/[:\-]+$/, '').trim())
      && !isStreetAddressLine(line)
      && !isLocationOnlyLine(line)
      && !/@|https?:|\+?\d[\d\s()-]{6,}/.test(line)
    ) {
      return line;
    }
  }
  const summary = extractNamedSection(rawText, /^(?:summary|professional\s+summary|profile|about)$/i);
  if (summary) return summary.split(/[.!\n]/)[0].trim().slice(0, 90);
  return 'Resume parsed & ready';
}

function extractEducation(text = '') {
  const eduSection = extractNamedSection(text, /^(?:education|academic background|qualifications)$/i);
  if (!eduSection) return '';
  const eduLines = eduSection.split('\n').map((l) => l.trim()).filter((l) => l && !isStreetAddressLine(l));
  if (!eduLines.length) return '';

  const schoolOrDegreeLine = eduLines.find((l) =>
    /\b(university|college|institute|school|academy|b\.?tech|b\.?e\.?|b\.?sc|b\.?com|b\.?a\.?|m\.?tech|m\.?sc|mba|bachelor|master|diploma|degree|honours|honors|engineering|computer|game)\b/i.test(l)
  ) || eduLines.find((l) => !parseDateRangeMonths(l) && l.length >= 4) || eduLines[0];

  const dateLine = eduLines.find((l) => parseDateRangeMonths(l));
  if (dateLine && schoolOrDegreeLine && !schoolOrDegreeLine.includes(dateLine) && schoolOrDegreeLine !== dateLine) {
    return `${schoolOrDegreeLine.replace(/\s*\|\s*$/, '')} (${dateLine})`.slice(0, 110);
  }
  return schoolOrDegreeLine.slice(0, 110);
}

function extractSampleBullets(text) {
  return String(text || '')
    .split(/(?:\n|•|- |\* )/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && s.length <= 220)
    .slice(0, 6);
}

export async function parseResumeToProfile(rawText, fileNameHint = '') {
  const text = String(rawText || '')
    .replace(/([a-zA-Z0-9._%+-])\s*@\s*([a-zA-Z0-9.-]+)\s*\.\s*([a-zA-Z]{2,})/g, '$1@$2.$3')
    .replace(/([a-zA-Z0-9._%+-])\s*@\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1@$2');
  const mailtoMatch = text.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
  const email = (mailtoMatch ? mailtoMatch[1] : '') || (text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || '';
  const phone = extractPhone(text);
  const links = extractLinks(text);
  const skills = extractSkills(text);
  const languages = extractLanguages(text);
  const experienceList = extractWorkExperience(text);
  const bullets = extractSampleBullets(text);
  const name = guessName(text, fileNameHint);
  const parts = name.split(/\s+/).filter(Boolean);
  const yearsExp = extractExperienceYears(text, experienceList);
  const roles = extractRoleTitles(text);
  const headline = extractHeadline(text, name, roles, experienceList);
  const education = extractEducation(text);
  const linkedin = links.find((l) => /linkedin\.com/i.test(l)) || '';
  const github = links.find((l) => /github\.com/i.test(l)) || '';
  const portfolio = links.find((l) => !/linkedin\.com|github\.com/i.test(l)) || github || '';

  return {
    schemaVersion: 5,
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
    experienceList,
    skills,
    bullets,
    rawText: text.slice(0, 12000),
    updatedAt: new Date().toISOString()
  };
}

// Pure Zero-Dependency Client-Side PDF 1.4 Generator for Users Without a Resume!
export function buildResumePdfBlob(p = {}) {
  const wrapLines = (str = '', maxChars = 76) => {
    const words = String(str || '').replace(/[^\x20-\x7E]/g, ' ').split(/\s+/).filter(Boolean);
    const out = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars) {
        if (cur) out.push(cur.trim());
        cur = w;
      } else {
        cur = `${cur} ${w}`.trim();
      }
    }
    if (cur) out.push(cur.trim());
    return out;
  };

  const escapePdf = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = [];
  lines.push({ size: 18, bold: true, text: p.name || 'Candidate Resume' });
  lines.push({ size: 11, bold: false, text: [p.headline, p.email, p.phone].filter(Boolean).join('  |  ') });
  if (p.linkedin || p.portfolio) {
    lines.push({ size: 10, bold: false, text: [p.linkedin, p.portfolio].filter(Boolean).join('  |  ') });
  }
  lines.push({ size: 10, text: '' });

  if (p.summary) {
    lines.push({ size: 12, bold: true, text: 'SUMMARY' });
    for (const wl of wrapLines(p.summary, 84)) lines.push({ size: 10.5, text: wl });
    lines.push({ size: 10, text: '' });
  }

  if (Array.isArray(p.skills) && p.skills.length) {
    lines.push({ size: 12, bold: true, text: 'SKILLS' });
    for (const wl of wrapLines(p.skills.join(', '), 84)) lines.push({ size: 10.5, text: wl });
    lines.push({ size: 10, text: '' });
  }

  if (Array.isArray(p.experienceList) && p.experienceList.length) {
    lines.push({ size: 12, bold: true, text: 'EXPERIENCE' });
    for (const exp of p.experienceList) {
      lines.push({ size: 11, bold: true, text: `${exp.role || ''}${exp.company ? ` — ${exp.company}` : ''}${exp.duration ? ` (${exp.duration})` : ''}` });
      for (const b of (exp.bullets || [])) {
        for (const wl of wrapLines(`- ${b}`, 82)) lines.push({ size: 10, text: wl });
      }
    }
    lines.push({ size: 10, text: '' });
  }

  if (p.education) {
    lines.push({ size: 12, bold: true, text: 'EDUCATION' });
    for (const wl of wrapLines(p.education, 84)) lines.push({ size: 10.5, text: wl });
  }

  let stream = 'BT\n';
  let y = 745;
  for (const row of lines) {
    if (y < 52) break;
    if (!row.text) { y -= 10; continue; }
    const fontRef = row.bold ? '/F2' : '/F1';
    stream += `${fontRef} ${row.size || 10.5} Tf\n1 0 0 1 48 ${y} Tm\n(${escapePdf(row.text)}) Tj\n`;
    y -= Math.round((row.size || 10.5) * 1.42);
  }
  stream += 'ET';

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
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

/**
 * Produces a per-job optimized copy of the candidate's real profile and renders
 * an ATS-friendly PDF blob prioritizing matched skills and relevant bullets
 * without fabricating unverified skills or experience.
 */
export function tailorResumeForJob(profile = {}, job = {}, precomputedMatch = null) {
  const p = profile || {};
  const jdCombined = `${job.title || ''} ${job.description || ''} ${(job.tags || []).join(' ')}`.trim();
  const match = precomputedMatch?.matchedSkills
    ? precomputedMatch
    : scoreJobMatchFast(p, jdCombined, job.title || '');

  const matchedLower = new Set((match.matchedSkills || []).map((s) => String(s).toLowerCase()));
  const jdTokens = new Set((jdCombined.toLowerCase().match(/[a-z0-9+#.]{3,}/g) || []));

  // Move matched candidate skills to the front so ATS keyword scanners score maximum relevance early
  const origSkills = Array.isArray(p.skills) ? [...p.skills] : [];
  const prioritizedSkills = [
    ...origSkills.filter((s) => matchedLower.has(String(s).toLowerCase()) || jdTokens.has(String(s).toLowerCase())),
    ...origSkills.filter((s) => !matchedLower.has(String(s).toLowerCase()) && !jdTokens.has(String(s).toLowerCase()))
  ];

  // Rank bullets inside each experience entry by relevance to this job description
  const tailoredExp = (Array.isArray(p.experienceList) ? p.experienceList : []).map((exp) => {
    const bullets = Array.isArray(exp.bullets) ? [...exp.bullets] : [];
    const scoredBullets = bullets.map((b, idx) => {
      const words = new Set((String(b).toLowerCase().match(/[a-z0-9+#.]{3,}/g) || []));
      let hits = 0;
      for (const w of words) if (jdTokens.has(w)) hits++;
      return { b, hits, idx };
    });
    scoredBullets.sort((a, b) => (b.hits - a.hits) || (a.idx - b.idx));
    return { ...exp, bullets: scoredBullets.map((x) => x.b) };
  });

  const topMatched = (match.matchedSkills || prioritizedSkills).slice(0, 4);
  const tailoredHeadline = job.title && p.headline
    ? `${p.headline} | Target: ${job.title}`
    : (p.headline || job.title || '');
  const tailoredSummary = [
    p.summary || '',
    topMatched.length && job.company
      ? `Core alignment for ${job.company} (${job.title || 'role'}): ${topMatched.join(', ')}.`
      : ''
  ].filter(Boolean).join(' ').trim();

  const tailoredProfile = {
    ...p,
    headline: tailoredHeadline,
    summary: tailoredSummary,
    skills: prioritizedSkills,
    experienceList: tailoredExp
  };

  const cleanPerson = String(p.name || 'Candidate').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const cleanCo = String(job.company || 'Role').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
  const fileName = `${cleanPerson}_${cleanCo}_Resume.pdf`;
  const blob = buildResumePdfBlob(tailoredProfile);

  return {
    tailoredProfile,
    blob,
    fileName,
    matchedKeywords: topMatched
  };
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
    else if (/\bresume|cv\b/.test(low)) answer = p.savedFileName || 'Attached Resume PDF ✓';
    else if (/\blinkedin\b/.test(low)) answer = p.linkedin || prefs.linkedin || '';
    else if (/\bgithub|gitlab\b/.test(low)) answer = p.github || prefs.github || '';
    else if (/\bportfolio|website|personal\s+site|url\b/.test(low)) answer = p.portfolio || p.github || p.linkedin || '';
    else if (/\byears?\s+of\s+experience|how\s+many\s+years\b/.test(low)) answer = String(p.yearsExp ?? prefs.yearsExp ?? 2);
    else if (/\bauthori[sz]ed|legally\s+permitted|eligible\s+to\s+work|right\s+to\s+work\b/.test(low)) answer = prefs.workAuth || 'Yes';
    else if (/\bsponsor|visa\b/.test(low)) answer = prefs.visaSponsorship || 'No';
    else if (/\bpreviously\s+worked|former\s+employee|government\s+official|sanctions|export\s+controls|conflict\s+of\s+interest|following\s+applies\b/.test(low)) {
      const noneOpt = values.find((v) => /\bnone\b/i.test(String(v.label || v)));
      const noOpt = values.find((v) => /^no\b/i.test(String(v.label || v)));
      answer = String((noneOpt || noOpt)?.label || 'No / None of the above');
    }
    else if (/\bhow\s+did\s+you\s+hear|where\s+did\s+you\s+hear\b/.test(low)) answer = 'Company Careers Page / FurryPals';
    else if (/\b(location|city|where\s+are\s+you\s+(located|based)|current\s+country|country\s+of\s+residence)\b/.test(low)) answer = prefs.location || 'Remote / Open to relocate';
    else if (/\bnotice\s*period|when\s+can\s+you\s+start|availability\b/.test(low)) answer = prefs.noticePeriod || 'Immediate / 2 weeks';
    else if (/\bsalary|compensation|ctc|expected\b/.test(low)) answer = prefs.expectedComp || 'Competitive / Market';
    else if (/\bwhy\b|\bcover\s+letter\b|\btell\s+us\b|\badditional\b/.test(low)) {
      answer = `Excited to contribute hands-on experience in ${(p.skills || []).slice(0, 4).join(', ') || 'product engineering'}.`;
    } else if (Array.isArray(values) && values.length > 0) {
      const noOpt = values.find((v) => /^no\b/i.test(String(v.label || v)));
      const yesOpt = values.find((v) => /^yes\b/i.test(String(v.label || v)));
      const noneOpt = values.find((v) => /\bnone\b/i.test(String(v.label || v)));
      const chosen = (/\bvisa|sponsor|relocat|conflict|former|worked\s+for|sanctions|export\b/.test(low) ? (noneOpt || noOpt) : yesOpt) || values[0];
      answer = String(chosen?.label ?? chosen?.text ?? chosen?.value ?? 'Yes');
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
