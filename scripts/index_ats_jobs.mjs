#!/usr/bin/env node
// Free Daily Multi-Source ATS Indexer (₹0 backend via GitHub Actions -> static website/data/jobs.json)
// Indexes public Greenhouse + Lever + Ashby + Remotive + Arbeitnow boards.

import fs from 'node:fs';
import path from 'node:path';

const GREENHOUSE_SLUGS = [
  'stripe', 'figma', 'discord', 'anthropic', 'vercel', 'databricks', 'airtable',
  'scaleai', 'coinbase', 'brex', 'reddit', 'dropbox', 'linear', 'ramp',
  'notion', 'retool', 'checkr', 'gusto', 'chime', 'twilio', 'cloudflare', 'datadog',
  'gitlab', 'pinterest', 'lyft', 'instacart', 'doordash', 'robinhood', 'duolingo'
];

const LEVER_SLUGS = [
  'netflix', 'plaid', 'spotify', 'palantir', 'coursera', 'atlassian'
];

function stripHtml(html = '') {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchJson(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

const out = [];
const seen = new Set();

function pushJob(j) {
  const key = `${j.company.toLowerCase()}::${j.title.toLowerCase()}::${j.location.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push(j);
}

for (const token of GREENHOUSE_SLUGS) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`);
  for (const j of (data?.jobs || [])) {
    pushJob({
      id: `gh:${token}:${j.id}`,
      source: 'greenhouse',
      boardToken: token,
      externalId: String(j.id),
      company: token.charAt(0).toUpperCase() + token.slice(1),
      title: String(j.title || '').trim(),
      location: String(j.location?.name || 'Remote').trim(),
      remote: /remote|anywhere|worldwide/i.test(j.location?.name || ''),
      applyUrl: j.absolute_url || `https://boards.greenhouse.io/${token}/jobs/${j.id}`,
      description: stripHtml(j.content || '').slice(0, 1200),
      tags: [],
      updatedAt: j.updated_at || '',
      isLive: true
    });
  }
}

for (const slug of LEVER_SLUGS) {
  const list = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  for (const j of (Array.isArray(list) ? list : [])) {
    pushJob({
      id: `lv:${slug}:${j.id}`,
      source: 'lever',
      boardToken: slug,
      externalId: String(j.id),
      company: slug.charAt(0).toUpperCase() + slug.slice(1),
      title: String(j.text || '').trim(),
      location: String(j.categories?.location || 'Remote').trim(),
      remote: /remote|anywhere/i.test(j.categories?.location || j.workplaceType || ''),
      applyUrl: j.applyUrl || j.hostedUrl || `https://jobs.lever.co/${slug}/${j.id}/apply`,
      description: stripHtml(j.descriptionPlain || j.description || '').slice(0, 1200),
      tags: [j.categories?.team, j.categories?.department].filter(Boolean),
      updatedAt: '',
      isLive: true
    });
  }
}

const rem = await fetchJson('https://remotive.com/api/remote-jobs?limit=80');
for (const j of (rem?.jobs || [])) {
  pushJob({
    id: `rem:${j.id}`,
    source: 'remotive',
    boardToken: 'remotive',
    externalId: String(j.id),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || '').trim(),
    location: String(j.candidate_required_location || 'Worldwide Remote').trim(),
    remote: true,
    applyUrl: j.url || '',
    description: stripHtml(j.description || '').slice(0, 1200),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: j.publication_date || '',
    isLive: true
  });
}

const abn = await fetchJson('https://www.arbeitnow.com/api/job-board-api');
for (const j of (abn?.data || [])) {
  pushJob({
    id: `abn:${j.slug}`,
    source: 'arbeitnow',
    boardToken: 'arbeitnow',
    externalId: String(j.slug),
    company: String(j.company_name || 'Company').trim(),
    title: String(j.title || '').trim(),
    location: String(j.location || 'Remote').trim(),
    remote: Boolean(j.remote),
    applyUrl: j.url || '',
    description: stripHtml(j.description || '').slice(0, 1200),
    tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    updatedAt: '',
    isLive: true
  });
}

const trimmed = out.slice(0, 300);
const outPath = path.resolve('website/data/jobs.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(),
  count: trimmed.length,
  jobs: trimmed
}));
console.log(`Indexed ${trimmed.length} live ATS & remote jobs -> ${outPath}`);
