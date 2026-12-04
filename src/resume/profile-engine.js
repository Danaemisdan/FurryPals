import { runLocalTextPrompt } from '../ai/ai-brain.js';

const SKILL_BANK = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'go', 'rust', 'sql',
  'react', 'next.js', 'vue', 'svelte', 'node.js', 'express', 'fastapi', 'django',
  'html', 'css', 'tailwind', 'three.js', 'webgl', 'graphql', 'rest',
  'postgres', 'postgresql', 'mongodb', 'redis', 'mysql', 'firebase', 'supabase',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'git',
  'pytorch', 'tensorflow', 'llm', 'rag', 'langchain', 'machine learning', 'nlp',
  'figma', 'product management', 'analytics', 'amplitude', 'mixpanel', 'excel',
  'seo', 'growth', 'marketing', 'sales', 'financial modeling', 'valuation', 'equity'
];

function extractLinks(text) {
  const matches = text.match(/https?:\/\/[^\s)]+|(?:github\.com|linkedin\.com)\/[^\s)]+/gi) || [];
  return [...new Set(matches.map((m) => m.replace(/[.,;]+$/, '')))].slice(0, 6);
}

function extractSkills(text) {
  const lower = text.toLowerCase();
  const found = [];
  for (const skill of SKILL_BANK) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) found.push(skill);
  }
  return found;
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

  // Instant structured parse (< 4ms); full AI insight runs right afterward in analyzeUploadedDocument
  return {
    schemaVersion: 1,
    name,
    email,
    phone,
    links,
    headline: skills.length ? `Builder skilled in ${skills.slice(0, 4).join(', ')}` : 'Candidate Profile',
    skills,
    bullets,
    rawText: rawText.slice(0, 12000),
    updatedAt: new Date().toISOString()
  };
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
