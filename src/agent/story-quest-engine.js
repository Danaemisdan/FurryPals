// Gamified Story-Mode Quest Engine: turns live screen state + job checkpoints + small automations
// into dynamic 1-click Story Choices with RPG XP, Levels, and Applied Counters.

import { inspectDomCheckpoints } from './dom-checkpoints.js';
import { classifyWebsiteKnowledge } from './site-knowledge.js';

const LEVEL_TITLES = [
  'Intern Pup',
  'Hustle Bunny',
  'Resume Ninja',
  'Offer Hunter',
  'Staff Legend',
  'Principal Mythic'
];

export const DEFAULT_QUEST_STATS = {
  xp: 0,
  appliedCount: 0,
  filledCount: 0,
  actionsCount: 0,
  lastAction: ''
};

export const PIPELINE_STAGES = {
  applying: 'Applying',
  awaiting_reply: 'Waiting Reply',
  interview: 'Interview',
  needs_action: 'Needs Action'
};

export const DEFAULT_PIPELINE_COUNTS = {
  applying: 0,
  awaiting_reply: 0,
  interview: 0,
  needs_action: 0,
  total: 0
};

export async function loadJobPipeline() {
  try {
    const res = await chrome.storage.local.get('pawplyJobPipeline');
    const raw = res?.pawplyJobPipeline;
    if (raw && typeof raw.records === 'object' && raw.records !== null) {
      return raw;
    }
  } catch (_) {}
  return { records: {} };
}

export function getPipelineCounts(pipeline) {
  const counts = { ...DEFAULT_PIPELINE_COUNTS };
  const records = pipeline?.records || {};
  for (const rec of Object.values(records)) {
    const st = rec?.stage;
    if (st && st in counts) counts[st] += 1;
    counts.total += 1;
  }
  return counts;
}

export async function upsertJobRecord({ key, title, platform, url, stage, note = '' }) {
  const cur = await loadJobPipeline();
  const records = { ...(cur.records || {}) };
  const normalizedUrl = String(url || '').split('#')[0].split('?')[0].slice(0, 180);
  const safeKey = String(key || normalizedUrl || `${platform || 'web'}:${title || 'job'}`)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 140);
  const prev = records[safeKey] || {};
  const validStage = stage in PIPELINE_STAGES ? stage : (prev.stage || 'applying');

  records[safeKey] = {
    key: safeKey,
    title: (title || prev.title || 'Job Application').slice(0, 80),
    platform: platform || prev.platform || 'Web',
    url: url || prev.url || '',
    stage: validStage,
    note: note || prev.note || '',
    updatedAt: Date.now()
  };

  // Cap stored entries to the 100 most recently updated items
  const entries = Object.entries(records);
  if (entries.length > 100) {
    entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    for (const [oldKey] of entries.slice(100)) delete records[oldKey];
  }

  const next = { records };
  try {
    await chrome.storage.local.set({ pawplyJobPipeline: next });
  } catch (_) {}
  return { pipeline: next, counts: getPipelineCounts(next), record: records[safeKey] };
}

export function getLevelInfo(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  // 100 XP per level for snappy progression feel
  const level = Math.floor(safeXp / 100) + 1;
  const intoLevel = safeXp % 100;
  const title = LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, level - 1)];
  return { level, title, xp: safeXp, intoLevel, nextLevelXp: 100, progressPct: intoLevel };
}

export async function loadQuestStats() {
  try {
    const res = await chrome.storage.local.get('pawplyQuestStats');
    return { ...DEFAULT_QUEST_STATS, ...(res?.pawplyQuestStats || {}) };
  } catch (_) {
    return { ...DEFAULT_QUEST_STATS };
  }
}

export async function awardQuestXP(deltaXp, statKey = 'actionsCount', lastAction = '') {
  const cur = await loadQuestStats();
  const prevLv = getLevelInfo(cur.xp).level;
  const next = {
    ...cur,
    xp: cur.xp + Math.max(0, deltaXp),
    [statKey]: (cur[statKey] || 0) + 1,
    lastAction: lastAction || cur.lastAction
  };
  try {
    await chrome.storage.local.set({ pawplyQuestStats: next });
  } catch (_) {}
  const nextLv = getLevelInfo(next.xp).level;
  return { stats: next, leveledUp: nextLv > prevLv, newLevel: nextLv };
}

/**
 * Computes current Story Scene: narrator quest line + 3-4 contextual 1-click choice buttons.
 */
export function buildStoryScene(world, profile, activeDocument, stats = DEFAULT_QUEST_STATS, opts = {}) {
  const map = world?.intentMap || [];
  const screen = world?.screen || { where: 'this page', siteCategory: 'Web Application', headings: [] };
  const siteKnow = classifyWebsiteKnowledge(typeof window !== 'undefined' ? window.location.href : '', typeof document !== 'undefined' ? document : null);
  const cp = inspectDomCheckpoints(map, screen);
  const hasResume = Boolean(profile || activeDocument?.profile);
  const lv = getLevelInfo(stats.xp);
  const dnd = Boolean(opts?.dnd);
  const careerMode = Boolean(opts?.careerMode);
  const quotaSummary = opts?.quotaSummary || null;
  const loopStatus = opts?.loopStatus || null;
  const counts = opts?.pipelineCounts || DEFAULT_PIPELINE_COUNTS;

  const stageTitle = (screen.headings?.[0] || screen.where || 'this page').slice(0, 34);
  const choices = [];
  let stageBadge = dnd ? 'DND QUIET' : (careerMode ? 'CAREER MODE' : 'ROAM');
  let questLine = dnd
    ? `DND active on ${screen.where} — runs in background tabs without stealing focus.`
    : careerMode
      ? `Career Mode ON${quotaSummary ? ` (${quotaSummary.remaining} apps left)` : ''} — ready on ${screen.where}!`
      : `${screen.where} — Pick an action or open Automations!`;

  if (loopStatus?.running) {
    stageBadge = 'LOOP ACTIVE';
    questLine = loopStatus.stateText || `${loopStatus.label} (${loopStatus.count || 0})...`;
    choices.push({ id: 'stop_loop', label: 'Stop Loop', primary: true, xp: 0 });
    choices.push({ id: 'quests_menu', label: 'Automations', xp: 0 });
    choices.push({ id: 'clear_popup_now', label: 'Clear Popup', xp: 5 });
    return { stageBadge, questLine, choices: choices.slice(0, 4), cp, hasResume, lv, siteKnow };
  }

  if (careerMode && quotaSummary && !quotaSummary.canApply) {
    stageBadge = '10/10 USED';
    questLine = 'Trial finished (10/10 free apps used) — Unlock 100 Applications for Rs. 20!';
    choices.push({ id: 'open_plan_panel', label: 'Rs. 20 / 100 Apps', primary: true, xp: 0 });
    choices.push({ id: 'toggle_career_mode', label: 'Exit Career Mode', xp: 0 });
    choices.push({ id: 'quests_menu', label: 'Menu', xp: 0 });
    return { stageBadge, questLine, choices: choices.slice(0, 4), cp, hasResume, lv, siteKnow };
  }

  // Priority 1: Auth / Login Gates (auto-fills email, handles Chrome Autofill or Google Sign-In)
  if (cp.stage === 'login_form' || cp.stage === 'auth_gate') {
    stageBadge = 'AUTH QUEST';
    const hasGoogle = cp.nodes.googleAuthNodes?.length > 0;
    questLine = cp.stage === 'login_form'
      ? `Sign in on ${screen.where} to continue your quest!`
      : `Sign-in wall blocking action on ${screen.where} — Log in to unlock!`;
    choices.push({ id: 'smart_login', label: 'Smart Login', primary: true, xp: 15 });
    if (hasGoogle) choices.push({ id: 'google_signin', label: 'Google Sign-In', xp: 10 });
    else choices.push({ id: 'click_auth', label: 'Click Sign In', xp: 5 });
    choices.push({ id: 'open_tabs_panel', label: 'Tabs', xp: 0 });
  } else if (cp.stage === 'submitted') {
    stageBadge = 'WAITING REPLY';
    questLine = `Application sent! (${counts.awaiting_reply || stats.appliedCount} awaiting reply).`;
    choices.push({ id: 'next_job', label: 'Next Job', primary: true, xp: 10 });
    choices.push({ id: 'check_replies', label: 'Check Replies', xp: 12 });
    choices.push({ id: 'open_tabs_panel', label: 'Tabs', xp: 0 });
  } else if (cp.stage === 'submit_ready') {
    stageBadge = 'FINAL BLOW';
    questLine = `Form ready on "${stageTitle}" — Submit to claim +50 XP!`;
    choices.push({ id: 'step_apply', label: 'Submit (+50 XP)', primary: true, xp: 50 });
    choices.push({ id: 'fill_form', label: 'Re-check Fields', xp: 10 });
    choices.push({ id: 'draft_pitch', label: 'Tailor Pitch', xp: 10 });
  } else if (cp.stage === 'form_open') {
    stageBadge = 'FORM QUEST';
    const n = cp.nodes.unfilledModalInputs.length;
    questLine = `${n} empty field${n > 1 ? 's' : ''} ready — Auto-fill with your CV & advance!`;
    if (!hasResume) {
      choices.push({ id: 'upload_cv', label: 'Equip CV First', primary: true });
      choices.push({ id: 'fill_form', label: `Fill (${n})`, xp: 15 });
    } else {
      choices.push({ id: 'auto_apply', label: 'Auto-Fill & Next', primary: true, xp: 25 });
      choices.push({ id: 'fill_form', label: `Fill (${n}) Only`, xp: 15 });
    }
    choices.push({ id: 'draft_pitch', label: 'Tailor Pitch', xp: 10 });
  } else if (cp.stage === 'next_step') {
    stageBadge = 'NEXT STAGE';
    questLine = `Checkpoint ready on "${stageTitle}" — Advance to next step!`;
    choices.push({ id: 'step_apply', label: 'Next Step', primary: true, xp: 15 });
    choices.push({ id: 'auto_apply', label: 'Auto-Finish', xp: 30 });
  } else if (cp.stage === 'apply_available') {
    stageBadge = 'JOB QUEST';
    questLine = `Ready to apply on "${stageTitle}" — Strike now!`;
    choices.push({ id: 'start_applying', label: 'Start Applying', primary: true, xp: 25 });
    choices.push({ id: hasResume ? 'score_match' : 'upload_cv', label: hasResume ? 'Match CV' : 'Equip CV', xp: 10 });
    choices.push({ id: 'draft_pitch', label: 'Tailor Pitch', xp: 10 });
    choices.push({ id: 'next_job', label: 'Skip / Next', xp: 5 });
  } else if (screen.siteCategory === 'Job / Career Portal') {
    stageBadge = dnd ? 'JOB · DND' : 'JOB HUNT';
    questLine = dnd
      ? `DND Mode · Applying in background (${counts.awaiting_reply} waiting reply · ${counts.needs_action} action)`
      : (hasResume
        ? `On ${screen.where} · ${counts.awaiting_reply} waiting reply — Launch sprint!`
        : `On ${screen.where} — Equip Resume CV to unlock tailored Auto-Apply!`);
    if (!hasResume) choices.push({ id: 'upload_cv', label: 'Equip CV', primary: true });
    choices.push({ id: 'start_applying', label: dnd ? 'Apply in BG' : 'Start Applying', primary: hasResume, xp: 25 });
    choices.push({ id: 'check_replies', label: 'Check Replies', xp: 12 });
    choices.push({ id: 'next_job', label: 'Next Job', xp: 10 });
  } else if (siteKnow.siteId === 'youtube_shorts' || siteKnow.siteId === 'instagram_reels' || siteKnow.siteId === 'tiktok') {
    stageBadge = 'SHORTS / REELS';
    questLine = `${siteKnow.label} — Auto-scroll when clip finishes & auto-skip ads!`;
    choices.push({ id: 'youtube_chill_loop', label: 'Auto-Scroll Loop', primary: true, xp: 10 });
    choices.push({ id: 'toggle_shorts_loop', label: 'Toggle Shorts', xp: 0 });
    choices.push({ id: 'clear_popup_now', label: 'Clear Popup', xp: 5 });
    choices.push({ id: 'media_toggle', label: 'Play / Pause', xp: 5 });
  } else if (siteKnow.siteId === 'youtube') {
    stageBadge = 'YOUTUBE';
    questLine = `On YouTube — Watching for Skip Ad & clearing promo popups automatically!`;
    choices.push({ id: 'skip_ad_now', label: 'Skip Ad Now', primary: true, xp: 5 });
    choices.push({ id: 'youtube_chill_loop', label: 'Ad + Scroll Loop', xp: 10 });
    choices.push({ id: 'clear_popup_now', label: 'Clear Popup', xp: 5 });
    choices.push({ id: 'media_toggle', label: 'Play / Pause', xp: 5 });
  } else if (
    world?.videos?.length > 0
    && (screen.siteCategory === 'Video / Media Player'
      || (!['Social Feed / Community', 'Job / Career Portal', 'Messaging / Chat App'].includes(screen.siteCategory)
        && world.videos.some((v) => !v.muted && !v.paused && (v.rect?.width || 0) >= 380)))
  ) {
    stageBadge = 'MEDIA';
    const v = world.videos[0];
    questLine = `${v.paused ? 'Paused' : 'Playing'}${v.title ? ` "${v.title.slice(0, 26)}"` : ' video'} — Control or Apply!`;
    choices.push({ id: 'media_toggle', label: v.paused ? 'Play Video' : 'Pause Video', primary: true, xp: 8 });
    choices.push({ id: 'skip_ad_now', label: 'Skip Ad', xp: 5 });
    choices.push({ id: 'clear_popup_now', label: 'Clear Popup', xp: 5 });
    choices.push({ id: 'open_tabs_panel', label: 'Tabs', xp: 0 });
  } else if (siteKnow.supportsReplies || screen.siteCategory === 'Messaging / Chat App' || (world?.chatMessages?.length > 0 && screen.siteCategory !== 'Social Feed / Community')) {
    stageBadge = 'INBOX / REPLY';
    questLine = `${screen.where} — Watch incoming replies & propose meetings in a loop!`;
    choices.push({ id: 'watch_reply_loop', label: 'Watch & Reply (Loop)', primary: true, xp: 15 });
    choices.push({ id: 'reply_all_now', label: 'Reply Once', xp: 12 });
    choices.push({ id: 'check_replies', label: 'Scan Signals', xp: 10 });
    choices.push({ id: 'open_tabs_panel', label: 'Tabs', xp: 0 });
  } else if (careerMode) {
    stageBadge = 'CAREER MODE';
    questLine = `Career Mode ON${quotaSummary ? ` · ${quotaSummary.remaining} apps left` : ''} — Find Careers link or Auto-Apply on ${screen.where}!`;
    choices.push({ id: 'auto_apply_loop', label: 'Auto-Apply Loop', primary: true, xp: 20 });
    choices.push({ id: 'find_careers_here', label: 'Find Careers Here', xp: 10 });
    choices.push({ id: 'fill_form', label: 'Fill Form', xp: 15 });
    choices.push({ id: 'toggle_career_mode', label: 'Exit Career', xp: 0 });
  } else {
    stageBadge = dnd ? 'DND QUIET' : 'READY';
    questLine = dnd
      ? `DND active · ${counts.applying} applying · ${counts.awaiting_reply} waiting reply`
      : (hasResume
        ? `Lv.${lv.level} ${lv.title} · ${counts.awaiting_reply} waiting reply — Ready!`
        : `On ${screen.where} — Equip CV or Launch Automations!`);
    choices.push({ id: hasResume ? 'auto_apply_loop' : 'upload_cv', label: hasResume ? 'Auto-Apply Loop' : 'Equip CV', primary: true, xp: 20 });
    choices.push({ id: 'watch_reply_loop', label: 'Reply Loop', xp: 15 });
    choices.push({ id: 'clear_popup_now', label: 'Clear Popup', xp: 5 });
    choices.push({ id: 'open_tabs_panel', label: 'Tabs', xp: 0 });
  }

  return { stageBadge, questLine, choices: choices.slice(0, 4), cp, hasResume, lv, siteKnow };
}

export const AUTOMATIONS_REGISTRY = [
  // Continuous Autonomous Loops
  { id: 'watch_reply_loop', category: 'loops', label: 'Watch & Reply DMs (Loop)', supportsDnd: false },
  { id: 'auto_apply_loop', category: 'loops', label: 'Auto-Apply Jobs (Loop)', supportsDnd: true },
  { id: 'youtube_chill_loop', category: 'loops', label: 'Ad Skip + Shorts Loop', supportsDnd: false },
  { id: 'reply_all_now', category: 'loops', label: 'Reply Unread + Ask Meeting', supportsDnd: false },
  // Job Applying & Platform Reply States
  { id: 'start_applying', category: 'job_applying', label: 'Start Applying (1-Click)', supportsDnd: true },
  { id: 'next_job', category: 'job_applying', label: 'Next Unapplied Job', supportsDnd: false },
  { id: 'check_replies', category: 'job_applying', label: 'Scan Platform Replies', supportsDnd: true },
  { id: 'mark_waiting', category: 'job_applying', label: 'Mark Waiting Reply', supportsDnd: false },
  { id: 'fill_form', category: 'job_applying', label: 'Fill Form w/ CV', supportsDnd: false },
  { id: 'draft_pitch', category: 'job_applying', label: 'Tailor Pitch (Copy)', supportsDnd: false },
  { id: 'score_match', category: 'job_applying', label: 'Score Job Match %', supportsDnd: false },
  { id: 'roast_cv', category: 'job_applying', label: 'Roast My Resume', supportsDnd: false },
  // Tabs & Accounts
  { id: 'open_tabs_panel', category: 'account_tabs', label: 'Switch Open Tab', supportsDnd: false },
  { id: 'cycle_job_tab', category: 'account_tabs', label: 'Jump to Job Tab', supportsDnd: false },
  { id: 'smart_login', category: 'account_tabs', label: 'Smart Login / Google', supportsDnd: false },
  { id: 'open_playground', category: 'account_tabs', label: 'Open Job Playground', supportsDnd: false },
  // Screen & Small Automations
  { id: 'skip_ad_now', category: 'screen_tools', label: 'Skip Video Ad Now', supportsDnd: false },
  { id: 'clear_popup_now', category: 'screen_tools', label: 'Clear Blocking Popup', supportsDnd: false },
  { id: 'save_image', category: 'screen_tools', label: 'Save This Pic', supportsDnd: false },
  { id: 'scroll_up', category: 'screen_tools', label: 'Scroll Up', supportsDnd: false },
  { id: 'scroll_down', category: 'screen_tools', label: 'Scroll Down', supportsDnd: false },
  { id: 'extract_contacts', category: 'screen_tools', label: 'Extract Emails & Links', supportsDnd: false },
  { id: 'read_screen', category: 'screen_tools', label: 'Summarize Page', supportsDnd: false },
  { id: 'media_toggle', category: 'screen_tools', label: 'Play / Pause Media', supportsDnd: false },
  { id: 'media_mute', category: 'screen_tools', label: 'Mute / Unmute Media', supportsDnd: false },
  { id: 'engage_cta', category: 'screen_tools', label: 'Connect / Follow CTA', supportsDnd: false }
];

export function registerAutomation(entry) {
  if (!entry?.id || !entry?.label) return AUTOMATIONS_REGISTRY;
  const idx = AUTOMATIONS_REGISTRY.findIndex((a) => a.id === entry.id);
  const item = { category: 'screen_tools', supportsDnd: false, ...entry };
  if (idx >= 0) AUTOMATIONS_REGISTRY[idx] = item;
  else AUTOMATIONS_REGISTRY.push(item);
  return AUTOMATIONS_REGISTRY;
}

export function getAutomationCatalog() {
  const byCategory = (cat) => AUTOMATIONS_REGISTRY.filter((a) => a.category === cat);
  return {
    sections: [
      { id: 'loops', title: 'Autonomous Loops (Run Continuously)', items: byCategory('loops') },
      { id: 'job_applying', title: 'Job Pipeline & Replies', items: byCategory('job_applying') },
      { id: 'account_tabs', title: 'Tabs & Auth', items: byCategory('account_tabs') },
      { id: 'screen_tools', title: 'Screen & Site Smartness', items: byCategory('screen_tools') }
    ],
    jobQuests: byCategory('job_applying'),
    smallAutomations: [...byCategory('account_tabs'), ...byCategory('screen_tools')]
  };
}
