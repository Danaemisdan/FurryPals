// Agent Skills, Real Page-Load/DOM Settlement Waiter, and Hybrid Skills + AI Planner

import { findBestIntentTarget, analyzeScreenContext, cleanActionQuery } from './dom-intent-map.js';
import { inspectDomCheckpoints } from './dom-checkpoints.js';
import { resolveWebsiteTarget, parseAndBifurcateTask } from './task-parser.js';
import { upsertJobRecord } from './story-quest-engine.js';

const CONVERSATIONAL_NOISE_RE = /^(?:me|us|some|a\s+few|any|a\s+bunch\s+of|good|nice|relevant|matching|available|open|for\s+me)\b\s*/gi;

export function extractCleanSearchQuery(rawText, { stripJobWords = false } = {}) {
  let q = String(rawText || '').trim();
  q = q
    .replace(/^(?:please\s+|can\s+you\s+|could\s+you\s+)?(?:search|find|look\s*for|get|show|browse|fetch|pull\s+up)\s+/i, '')
    .replace(/\b(?:on|in)\s+(?:linkedin|indeed|glassdoor|naukri|wellfound|github|youtube|google|this\s+(?:site|page))\b/gi, ' ')
    .replace(/\b(?:for\s+me|right\s+now|please|pls)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip repeated conversational prefixes like "me some good ..."
  for (let i = 0; i < 4; i++) {
    const next = q.replace(CONVERSATIONAL_NOISE_RE, '').trim();
    if (next === q) break;
    q = next;
  }

  if (stripJobWords) {
    q = q
      .replace(/\b(?:jobs?|openings?|positions?|roles?|vacancies|opportunities|listings?|careers?)\b/gi, ' ')
      .replace(/^(?:of|in|for|as|related\s+to)\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // If after stripping noise nothing meaningful remains, return empty string rather than junk words
  if (/^(?:me|some|it|them|those|this|that|here|stuff|things?)$/i.test(q)) return '';
  return q;
}

/**
 * Waits for document.readyState === 'complete' AND SPA DOM mutations to settle.
 * Ensures dynamic frameworks (LinkedIn, Discord, Indeed) finish hydrating before acting.
 */
export async function waitForPageReady({ minQuietMs = 420, maxWaitMs = 4200 } = {}) {
  const start = Date.now();

  if (document.readyState !== 'complete') {
    await new Promise((resolve) => {
      const done = () => resolve();
      window.addEventListener('load', done, { once: true });
      setTimeout(done, Math.min(2500, maxWaitMs));
    });
  }

  const remaining = Math.max(400, maxWaitMs - (Date.now() - start));
  if (typeof MutationObserver === 'undefined' || !document.body) {
    await new Promise((r) => setTimeout(r, Math.min(minQuietMs, remaining)));
    return true;
  }

  await new Promise((resolve) => {
    let settled = false;
    let quietTimer = null;
    let hardTimer = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(quietTimer);
      clearTimeout(hardTimer);
      observer.disconnect();
      resolve();
    };

    const bump = () => {
      clearTimeout(quietTimer);
      // Only consider settled once body has non-empty rendered layout or interactive nodes
      const hasContent = (document.body.innerText || '').trim().length > 20
        || document.querySelectorAll('a, button, input, [role="button"], main').length > 2;
      quietTimer = setTimeout(finish, hasContent ? minQuietMs : Math.min(900, minQuietMs * 2));
    };

    const observer = new MutationObserver(bump);
    observer.observe(document.body, { childList: true, subtree: true, attributes: false });
    bump();
    hardTimer = setTimeout(finish, remaining);
  });

  return true;
}

function collectVisibleJobHighlights(intentMap, host) {
  const noise = /^(home|my network|jobs|messaging|notifications|me|for business|post a job|skip to|sign in|join now|search|all filters|easy apply|save|apply|share|show all)$/i;
  const candidates = [];
  const els = document.querySelectorAll('a[href*="/jobs/view/"], [class*="job-card" i] a, [class*="jobTitle" i], main h2, main h3, [data-job-id] a');
  for (const el of els) {
    if (host && host.contains(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 12 || rect.bottom < 0 || rect.top > window.innerHeight * 1.4) continue;
    const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (txt.length >= 6 && txt.length <= 84 && !noise.test(txt) && !candidates.includes(txt)) {
      candidates.push(txt);
      if (candidates.length >= 4) break;
    }
  }
  if (candidates.length > 0) return candidates;

  return intentMap
    .filter((n) => n.label && n.label.length >= 8 && n.label.length <= 70 && !noise.test(n.label) && n.region === 'main')
    .map((n) => n.label)
    .slice(0, 4);
}

function detectRequestedJobSite(rawText, currentHost) {
  const lower = String(rawText || '').toLowerCase();
  if (/\blinkedin\b/.test(lower)) return { name: 'LinkedIn Jobs', hostKey: 'linkedin', url: 'https://www.linkedin.com/jobs/' };
  if (/\bindeed\b/.test(lower)) return { name: 'Indeed', hostKey: 'indeed', url: 'https://www.indeed.com/jobs' };
  if (/\bwellfound|angellist\b/.test(lower)) return { name: 'Wellfound Jobs', hostKey: 'wellfound', url: 'https://wellfound.com/jobs' };
  if (/\bnaukri\b/.test(lower)) return { name: 'Naukri', hostKey: 'naukri', url: 'https://www.naukri.com/' };
  if (/\bglassdoor\b/.test(lower)) return { name: 'Glassdoor Jobs', hostKey: 'glassdoor', url: 'https://www.glassdoor.com/Job/index.htm' };

  if (/linkedin\.com/i.test(currentHost)) return { name: 'LinkedIn Jobs', hostKey: 'linkedin', url: 'https://www.linkedin.com/jobs/' };
  if (/indeed\.com/i.test(currentHost)) return { name: 'Indeed', hostKey: 'indeed', url: 'https://www.indeed.com/jobs' };
  if (/wellfound\.com/i.test(currentHost)) return { name: 'Wellfound Jobs', hostKey: 'wellfound', url: 'https://wellfound.com/jobs' };
  if (/naukri\.com/i.test(currentHost)) return { name: 'Naukri', hostKey: 'naukri', url: 'https://www.naukri.com/' };
  return null;
}

export function matchAgentSkill(rawText, { currentHostname = '', profile = null } = {}) {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  // Skill 1: Goal-oriented Job Discovery ("go to linkedin find me some jobs", "find react jobs", "look for roles for me")
  const wantsJobs = /\b(?:find|search|look\s*for|get|show|browse|pull\s+up|fetch|explore)\b.*\b(?:jobs?|roles?|openings?|internships?|positions?|careers?)\b/i.test(lower)
    || /\b(?:jobs?|roles?|openings?)\b.*\b(?:for\s+me|matching|near|in|at|on)\b/i.test(lower);

  if (wantsJobs) {
    const targetSite = detectRequestedJobSite(text, currentHostname) || { name: 'LinkedIn Jobs', hostKey: 'linkedin', url: 'https://www.linkedin.com/jobs/' };
    const newTab = /\bnew\s+tab\b/i.test(lower);

    // Extract clean role keywords ONLY if user actually specified a role (NOT "me some jobs")
    const strippedNav = text.replace(/^(?:(?:can\s+you|please|pls)\s+)?(?:open|go\s+to|visit|launch|take\s+me\s+to)\s+[a-z0-9.-]+(?:\s*(?:,|and|then)\s*)?/i, '').trim();
    let roleQuery = extractCleanSearchQuery(strippedNav || text, { stripJobWords: true });
    if (!roleQuery && profile?.skills?.length) {
      roleQuery = profile.skills.slice(0, 2).join(' ');
    }

    const curHost = (currentHostname || '').toLowerCase();
    const alreadyOnSite = curHost.includes(targetSite.hostKey);
    const alreadyOnJobsPath = alreadyOnSite && /\/jobs/i.test(window.location?.pathname || '');
    const steps = [];

    if (!alreadyOnJobsPath) {
      if (!alreadyOnSite || newTab) {
        steps.push({
          kind: 'open_url',
          raw: `open ${targetSite.name}`,
          name: targetSite.name,
          url: targetSite.url,
          newTab
        });
      } else {
        // Already on site root (e.g. LinkedIn feed) -> click Jobs or navigate directly to /jobs/
        steps.push({
          kind: 'open_url',
          raw: `open ${targetSite.name}`,
          name: targetSite.name,
          url: targetSite.url,
          newTab: false
        });
      }
    }

    steps.push({
      kind: 'skill',
      skillId: 'find_jobs',
      raw: roleQuery ? `find "${roleQuery}" jobs` : `browse jobs on ${targetSite.name}`,
      roleQuery,
      siteName: targetSite.name
    });

    return { skillId: 'find_jobs', steps };
  }

  return null;
}

export function findUnappliedJobCards(ignoreHost) {
  const selectors = [
    '.jobs-search-results__list-item',
    '.job-card-container',
    '[data-occludable-job-id]',
    'a[href*="/jobs/view/"]',
    '.job_seen_beacon',
    'a[data-jk]',
    '[class*="job-card" i]',
    '[data-job-id]'
  ].join(',');

  const out = [];
  const seen = new Set();
  for (const el of document.querySelectorAll(selectors)) {
    if (ignoreHost && ignoreHost.contains(el)) continue;
    if (el.dataset?.pawplyJobDone === '1') continue;
    const clickTarget = el.querySelector?.('a[href*="/jobs/view/"], a[data-jk], a, [role="button"]') || el;
    if (seen.has(clickTarget)) continue;
    const r = clickTarget.getBoundingClientRect();
    if (r.width < 32 || r.height < 16) continue;
    const label = (clickTarget.innerText || el.innerText || '').replace(/\s+/g, ' ').trim().split('\n')[0].slice(0, 56);
    if (!label || label.length < 4) continue;
    seen.add(clickTarget);
    out.push({ cardEl: el, clickEl: clickTarget, label });
    if (out.length >= 16) break;
  }
  return out;
}

export async function executeSkillStep(step, runner) {
  const profile = runner.overlay?.dock?.profile || runner.activeDocument?.profile || null;

  if (step.skillId === 'start_applying' || step.skillId === 'next_job') {
    await waitForPageReady({ minQuietMs: 420, maxWaitMs: 4200 });
    runner.getWorld(true);
    let { cp, map } = runner.getCheckpoints();

    // 1. Handle login gate automatically before applying
    if (cp.stage === 'login_form' || cp.stage === 'auth_gate') {
      return { ok: true, msg: await runner.executeLoginStep(profile, { resumeApplyAfter: true }) };
    }

    // 2. If already viewing an Apply CTA or form on start_applying, execute apply flow directly
    if (step.skillId === 'start_applying' && ['apply_available', 'form_open', 'next_step', 'submit_ready'].includes(cp.stage)) {
      const msg = await runner.executeStoryAction('auto_apply', profile);
      return { ok: true, msg };
    }

    // 3. Otherwise locate the next unapplied job card on this job board & open it
    const cards = findUnappliedJobCards(runner.overlay.host);
    if (cards.length > 0) {
      const pick = cards[0];
      const screen = analyzeScreenContext(map);
      pick.cardEl.dataset.pawplyJobDone = '1';
      runner.overlay.spawnBubble?.(`opening "${pick.label.slice(0, 26)}"...`, { duration: 1800 });
      await runner.overlay.jumpToElement(pick.clickEl, { clickOnLand: true, allowScroll: true, bubble: 'opening!' });
      await waitForPageReady({ minQuietMs: 520, maxWaitMs: 3600 });

      await upsertJobRecord({
        title: pick.label,
        platform: screen.where || 'Job Portal',
        url: window.location.href,
        stage: 'applying',
        note: 'Opened listing'
      });

      runner.getWorld(true);
      cp = runner.getCheckpoints().cp;
      if (step.skillId === 'start_applying' && cp.stage === 'apply_available') {
        const msg = await runner.executeStoryAction('auto_apply', profile);
        return { ok: true, msg };
      }
      if (cp.stage === 'login_form' || cp.stage === 'auth_gate') {
        await upsertJobRecord({
          title: pick.label,
          platform: screen.where || 'Job Portal',
          url: window.location.href,
          stage: 'needs_action',
          note: 'Login required'
        });
        return { ok: true, msg: await runner.executeLoginStep(profile, { resumeApplyAfter: true }) };
      }
      return {
        ok: true,
        msg: cp.stage === 'apply_available'
          ? `Opened "${pick.label}" — Apply button ready!`
          : `Opened "${pick.label}" — inspect or hit Auto-Apply!`
      };
    }

    return {
      ok: true,
      msg: cp.isJobOrFormContext
        ? 'No more unapplied job cards visible — adjust search filters or scroll when ready.'
        : 'Switch to a job listing or tap Start Applying to jump to Easy Apply roles!'
    };
  }

  if (step.skillId === 'check_replies') {
    await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2800 });
    const world = runner.getWorld(true);
    const screen = world.screen || analyzeScreenContext(world.intentMap || []);
    const map = world.intentMap || [];
    const lines = [
      ...(world.chatMessages || []).map((m) => m.text || ''),
      ...map.filter((n) => n.kind === 'link' || n.kind === 'button').slice(0, 25).map((n) => n.label || ''),
      ...(document.body?.innerText || '').split('\n').slice(0, 60)
    ].map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 6);

    const interviewHits = [];
    const replyHits = [];
    const rejectHits = [];
    for (const line of lines) {
      if (/\b(interview|schedule\s+a\s+call|calendly|next\s+round|technical\s+screen|assessment|offer)\b/i.test(line)) {
        interviewHits.push(line.slice(0, 72));
      } else if (/\b(unfortunately|not\s+moving\s+forward|other\s+candidates|regret\s+to\s+inform)\b/i.test(line)) {
        rejectHits.push(line.slice(0, 72));
      } else if (/\b(recruiter|hiring\s+manager|talent\s+acquisition|application\s+viewed|replied|thank\s+you\s+for\s+applying|in\s+review|shortlisted)\b/i.test(line)) {
        replyHits.push(line.slice(0, 72));
      }
    }

    if (interviewHits.length > 0) {
      await upsertJobRecord({
        title: interviewHits[0].slice(0, 56),
        platform: screen.where || 'Platform',
        url: window.location.href,
        stage: 'interview',
        note: 'Interview / next-round invite spotted'
      });
      return { ok: true, msg: `Interview / screen signal on ${screen.where}: "${interviewHits[0]}"` };
    }
    if (replyHits.length > 0) {
      await upsertJobRecord({
        title: screen.headings?.[0] || screen.where,
        platform: screen.where || 'Platform',
        url: window.location.href,
        stage: 'awaiting_reply',
        note: replyHits[0].slice(0, 64)
      });
      return { ok: true, msg: `Updated Waiting Reply status on ${screen.where}: "${replyHits[0]}"` };
    }
    if (rejectHits.length > 0) {
      return { ok: true, msg: `Spotted closure notice on ${screen.where}: "${rejectHits[0]}"` };
    }
    return {
      ok: true,
      msg: `Checked ${screen.where} — no new recruiter interview or reply alerts visible yet.`
    };
  }

  if (step.skillId === 'find_jobs') {
    runner.overlay.spawnBubble?.('waiting for jobs to load...', { duration: 2200 });
    await waitForPageReady({ minQuietMs: 460, maxWaitMs: 4200 });

    let map = runner.getMap();
    const screen = analyzeScreenContext(map);

    // Check auth wall first so agent reports clearly instead of failing on missing search bar
    if (screen.siteCategory === 'Authentication / Sign-In' && !map.some((n) => n.intent === 'search_input')) {
      return {
        ok: true,
        msg: `${screen.where} needs you to sign in first — log in and tell me "find jobs" again!`
      };
    }

    // If user specified a role (e.g., "AI engineer") OR has profile skills, search cleanly on the job board
    if (step.roleQuery) {
      const searchInput = map.find((n) => n.intent === 'search_input' && /title|skill|company|search|job|keyword/i.test(`${n.label} ${n.contextLabel}`))
        || map.find((n) => n.intent === 'search_input')
        || map.find((n) => n.kind === 'input');

      if (searchInput) {
        runner.overlay.spawnBubble?.(`searching "${step.roleQuery}"...`, { duration: 2200 });
        await runner.overlay.barkTypeInto(searchInput.el, step.roleQuery, `searching ${step.roleQuery}`, { pressEnter: true });
        await waitForPageReady({ minQuietMs: 520, maxWaitMs: 3600 });
        map = runner.getMap();
      }
    }

    const jobs = collectVisibleJobHighlights(map, runner.overlay.host);
    if (jobs.length > 0) {
      return {
        ok: true,
        msg: `${step.roleQuery ? `Searched "${step.roleQuery}" on ` : 'Opened '}${screen.where}. Top visible roles: ${jobs.join(' | ')}`
      };
    }
    return {
      ok: true,
      msg: step.roleQuery
        ? `Searched "${step.roleQuery}" on ${screen.where} — scroll or click a role card to inspect!`
        : `Ready on ${screen.where} — tell me a role (e.g. "find frontend jobs") or drop your resume PDF to match!`
    };
  }

  return { ok: false, msg: `Unknown skill "${step.skillId}".` };
}

/**
 * Hybrid Planner:
 * 1. Checks structured goal-aware Skills (< 2ms).
 * 2. Parses deterministic multi-step chains & site navigation.
 * 3. For complex novel goals (> 4 words, no clean single deterministic skill), asks local AI Planner
 *    with current screen context, user resume skills, and visible UI controls to synthesize a plan.
 */
export async function planGoalWithSkillsAndAI(rawText, { currentHostname = '', profile = null, activeDocument = null, intentMap = [], sendRuntime = null } = {}) {
  const skillMatch = matchAgentSkill(rawText, { currentHostname, profile });
  if (skillMatch) return skillMatch;

  const parsed = parseAndBifurcateTask(rawText, currentHostname);

  // Use local AI planner ONLY when neither Skills nor direct DOM element matching resolved it
  const directHit = findBestIntentTarget(intentMap, rawText, { allowClose: /\b(close|dismiss|cancel|minimize)\b/i.test(rawText) });
  const hasWeakFallback = !parsed.isMultiStep
    && parsed.steps.length === 1
    && parsed.steps[0].kind === 'click'
    && (!directHit || (directHit._score || 0) < 32)
    && rawText.split(/\s+/).length >= 5;

  if (hasWeakFallback && typeof sendRuntime === 'function') {
    const screen = analyzeScreenContext(intentMap);
    const controls = intentMap
      .filter((n) => n.label && n.intent !== 'close')
      .slice(0, 14)
      .map((n) => `${n.kind}:${n.label}`)
      .join(', ');
    const profSummary = profile?.skills?.length ? `User skills: ${profile.skills.slice(0, 6).join(', ')}.` : '';

    const res = await sendRuntime({
      type: 'PAWPLY_RUN_CHAT_PROMPT',
      payload: {
        systemPrompt: 'Break a browser user goal into 1-3 short executable steps. Return ONLY a JSON array of plain action strings using: "open <site>", "search <clean keywords>", "click <element>", "wait 2s", "scroll down". Never include filler like "me some".',
        userPrompt: `Current site: ${screen.where} (${screen.siteCategory}). ${profSummary} Visible controls: ${controls}.\nGoal: "${rawText}"`,
        maxTokens: 96,
        preferLLM: true
      }
    }, 1700);

    if (res?.text) {
      try {
        const arrMatch = res.text.match(/\[[\s\S]*\]/);
        if (arrMatch) {
          const items = JSON.parse(arrMatch[0]);
          if (Array.isArray(items) && items.length > 0 && items.every((x) => typeof x === 'string')) {
            const synthesized = items.slice(0, 4).join(' then ');
            const reParsed = parseAndBifurcateTask(synthesized, currentHostname);
            if (reParsed.steps.length > 0) return { skillId: 'ai_plan', ...reParsed };
          }
        }
      } catch (_) {}
    }
  }

  // Also ensure plain search steps strip conversational filler ("find me react jobs" / "search for cat videos")
  for (const step of parsed.steps) {
    if (step.kind === 'type' && step.wantsSearch && !step.searchQueryOverride) {
      const cleanedQ = extractCleanSearchQuery(step.raw);
      if (cleanedQ) step.searchQueryOverride = cleanedQ;
    }
  }

  return parsed;
}
