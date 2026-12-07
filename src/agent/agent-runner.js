import { buildDomIntentMap, findBestIntentTarget, analyzeScreenContext, readAndAnalyzeScreen, describeSiteMap, summarizeVisibleContext, cleanActionQuery } from './dom-intent-map.js';
import { sanitizeLLMResponse } from '../ai/ai-brain.js';
import { inspectDomCheckpoints, markCheckpointDone, clearDomCheckpoints } from './dom-checkpoints.js';
import { scoreJobMatch, roastAndImproveResume } from '../resume/profile-engine.js';
import { parseAndBifurcateTask, classifyStep } from './task-parser.js';
import { planGoalWithSkillsAndAI, executeSkillStep, waitForPageReady, extractCleanSearchQuery } from './agent-skills.js';
import { triggerHoverOnElement } from './world-model.js';
import { awardQuestXP, upsertJobRecord } from './story-quest-engine.js';
import { AgentLoopController } from './loop-engine.js';
import { findAdSkipTarget, executeAdSkipAttempt, detectBlockingPopup, findProminentImageTarget, findCareerEntryLink, advanceShortVideo, dispatchRealClick, getContextualImageOptions, getContextualSubscribeOptions, scanIncomingMessages } from './site-knowledge.js';
import { loadQuota, summarizeQuota, consumeApplicationCredit } from './quota-engine.js';

export class PetAgentRunner {
  constructor(overlay) {
    this.overlay = overlay;
    this.showBoxes = false;
    this.activeDocument = null;
    this.pendingClarification = null;
    this.loopListeners = new Set();
    this.loopController = new AgentLoopController({
      overlay,
      runner: this,
      onStatusChange: (status) => {
        for (const fn of this.loopListeners) {
          try { fn(status); } catch (_) {}
        }
      }
    });
  }

  onLoopStatusChange(cb) {
    if (typeof cb === 'function') this.loopListeners.add(cb);
    return () => this.loopListeners.delete(cb);
  }

  setActiveDocument(doc) {
    this.activeDocument = doc || null;
  }

  _sendRuntime(msg, timeoutMs = 1200) {
    try {
      const send = chrome.runtime.sendMessage(msg).catch(() => null);
      const timer = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
      return Promise.race([send, timer]);
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  getWorld(force = false) {
    if (this.overlay.worldObserver) {
      return this.overlay.worldObserver.refresh(force);
    }
    const map = buildDomIntentMap(this.overlay.host);
    const analysis = readAndAnalyzeScreen(map, this.overlay.host);
    return { screen: analysis.screen, analysis, intentMap: map, videos: [], chatMessages: [], hoverZones: [], zoneDescriptions: [] };
  }

  getMap() {
    return this.getWorld(false).intentMap;
  }

  getCheckpoints() {
    const world = this.getWorld(false);
    const map = world.intentMap || [];
    return { map, cp: inspectDomCheckpoints(map, world.screen) };
  }

  _pickFieldValue(node, profile) {
    const label = `${node.label || ''} ${node.contextLabel || ''}`.toLowerCase();
    if (node.intent === 'input_email') return profile?.email || 'alex.verma@example.com';
    if (node.intent === 'input_phone') return profile?.phone || '+1 555 014 8820';
    if (node.intent === 'input_link') {
      const links = profile?.links || [];
      if (label.includes('github')) return links.find((l) => /github/i.test(l)) || links[0] || 'https://github.com/candidate';
      return links.find((l) => /linkedin/i.test(l)) || links[0] || 'https://linkedin.com/in/candidate';
    }
    if (node.intent === 'input_name') return profile?.name || 'Alex Verma';
    if (node.intent === 'input_message' || /\b(summary|note|why|cover|about)\b/.test(label)) {
      return profile?.headline
        ? `Excited to apply — ${profile.headline}.`
        : 'Excited about this role and ready to ship fast.';
    }
    if (/\b(city|location|address)\b/.test(label)) return 'Remote / San Francisco';
    if (/\b(year|exp|experience)\b/.test(label)) return '3';
    return profile?.phone || 'Available immediately';
  }

  async _fillCheckpointInputs(nodes, profile) {
    let filled = 0;
    for (const node of nodes) {
      if (!node?.el?.isConnected || node.intent === 'search_input') continue;
      const value = this._pickFieldValue(node, profile);
      await this.overlay.barkTypeInto(node.el, value, 'filling...');
      markCheckpointDone(node.el, 'filled');
      filled++;
      await new Promise((r) => setTimeout(r, 140));
    }
    return filled;
  }

  async executeCheckpointStep(profile, { autoSubmit = true } = {}) {
    this.getWorld(true);
    const { cp } = this.getCheckpoints();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    if (cp.stage === 'submitted') {
      this.overlay.handleExternalCommand('CELEBRATE', { text: 'already submitted' });
      return 'Application already submitted on this page!';
    }

    if (cp.stage === 'auth_gate' || cp.stage === 'login_form') {
      return this.executeLoginStep(profile, { resumeApplyAfter: cp.isJobOrFormContext });
    }

    const world = this.getWorld(false);
    const jobTitle = world?.screen?.headings?.[0] || document.title || 'Job Application';
    const platform = world?.screen?.where || 'Job Portal';

    if (cp.stage === 'apply_available') {
      const target = cp.nodes.applyNodes[0];
      markCheckpointDone(target.el, 'opened');
      await upsertJobRecord({ title: jobTitle, platform, url: window.location.href, stage: 'applying', note: 'Started apply flow' });
      await this.overlay.jumpToElement(target.el, { clickOnLand: true, allowScroll: true, bubble: 'applying!' });
      await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2600 });
      this.getWorld(true);
      return this._thinkAboutCurrentPage(target.label || 'Apply');
    }

    if (cp.stage === 'form_open') {
      const filled = await this._fillCheckpointInputs(cp.nodes.unfilledModalInputs, profile);
      this.getWorld(true);
      const after = this.getCheckpoints().cp;
      if (autoSubmit && after.nodes.submitNodes.length > 0) {
        const quotaRes = await consumeApplicationCredit();
        if (!quotaRes.allowed) {
          this.overlay.dock?.openPlanPaywall?.();
          return 'Free trial ended (10/10 used) — unlock 100 Applications for Rs. 20 in Plans!';
        }
        const sub = after.nodes.submitNodes[0];
        await this.overlay.jumpToElement(sub.el, { clickOnLand: true, allowScroll: true, bubble: 'sent!' });
        markCheckpointDone(sub.el, 'done');
        this.overlay.handleExternalCommand('CELEBRATE', { text: 'applied!' });
        this.overlay.dock?.refreshQuota?.();
        await upsertJobRecord({ title: jobTitle, platform, url: window.location.href, stage: 'awaiting_reply', note: 'Submitted application' });
        await awardQuestXP(50, 'appliedCount', `Applied via ${sub.label || 'Submit'}`);
        return `+50 XP! Submitted via "${sub.label || 'Submit'}" (${quotaRes.summary.remaining} apps left).`;
      }
      await upsertJobRecord({ title: jobTitle, platform, url: window.location.href, stage: 'applying', note: `Filled ${filled} fields` });
      await awardQuestXP(20, 'filledCount', `Filled ${filled} field(s)`);
      return `+20 XP! Filled ${filled} field(s) — ready for Next / Submit.`;
    }

    if (cp.stage === 'submit_ready') {
      const quotaRes = await consumeApplicationCredit();
      if (!quotaRes.allowed) {
        this.overlay.dock?.openPlanPaywall?.();
        return 'Free trial ended (10/10 used) — unlock 100 Applications for Rs. 20 in Plans!';
      }
      const sub = cp.nodes.submitNodes[0];
      await this.overlay.jumpToElement(sub.el, { clickOnLand: true, allowScroll: true, bubble: 'submitted!' });
      markCheckpointDone(sub.el, 'done');
      this.overlay.handleExternalCommand('CELEBRATE', { text: 'submitted!' });
      this.overlay.dock?.refreshQuota?.();
      await upsertJobRecord({ title: jobTitle, platform, url: window.location.href, stage: 'awaiting_reply', note: 'Submitted application' });
      await awardQuestXP(50, 'appliedCount', `Submitted ${sub.label || 'Application'}`);
      return `+50 XP! Submitted via "${sub.label || 'Submit'}" (${quotaRes.summary.remaining} apps left).`;
    }

    if (cp.stage === 'next_step') {
      const nxt = cp.nodes.nextNodes[0];
      markCheckpointDone(nxt.el, 'done');
      await upsertJobRecord({ title: jobTitle, platform, url: window.location.href, stage: 'applying', note: `Step: ${nxt.label || 'Next'}` });
      await this.overlay.jumpToElement(nxt.el, { clickOnLand: true, allowScroll: true, bubble: 'next!' });
      await waitForPageReady({ minQuietMs: 380, maxWaitMs: 2200 });
      await awardQuestXP(15, 'actionsCount', `Advanced via ${nxt.label || 'Next'}`);
      return `+15 XP! Advanced via "${nxt.label || 'Next'}".`;
    }

    return this._thinkAboutCurrentPage(null);
  }

  async executeLoginStep(profile, { resumeApplyAfter = true } = {}) {
    const world = this.getWorld(true);
    const cp = inspectDomCheckpoints(world.intentMap || [], world.screen);
    const pageText = (document.body?.innerText || '').slice(0, 1800);

    // Respect security verification/OTP/CAPTCHA gates cleanly
    if (/\b(one-time|verification code|enter code|2fa|two-factor|verify it'?s you|security check)\b/i.test(pageText)
      || document.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"]')) {
      await upsertJobRecord({
        title: world.screen?.headings?.[0] || document.title || 'Login Check',
        platform: world.screen?.where || 'Auth',
        url: window.location.href,
        stage: 'needs_action',
        note: '2FA / verification needed'
      });
      return 'Verification / 2FA challenge detected — complete it once in the browser, then tap Auto-Apply!';
    }

    // Save pending apply continuation if we're in an application auth flow so OAuth/redirect resumes smoothly
    if (resumeApplyAfter) {
      await this._sendRuntime({
        type: 'PAWPLY_SAVE_WORKFLOW',
        payload: {
          pendingSteps: [{ kind: 'wait', ms: 1200, waitForQuery: null, raw: 'wait for post-login load' }, { kind: 'skill', skillId: 'find_jobs', roleQuery: '', raw: 'resume jobs quest' }],
          priorResults: ['Completed Login'],
          totalSteps: 2
        }
      }, 650);
    }

    // 1. Fill email/username if empty & we have an email on profile
    const emailNode = cp.nodes.emailNodes?.[0];
    if (emailNode?.el?.isConnected && !(emailNode.el.value || '').trim() && profile?.email) {
      await this.overlay.barkTypeInto(emailNode.el, profile.email, 'filling email...');
      await new Promise((r) => setTimeout(r, 180));
    }

    // 2. If Chrome Password Manager / user already populated password, submit directly
    const pwNode = cp.nodes.passwordNodes?.[0];
    const pwHasValue = pwNode?.el && (pwNode.el.value || '').length > 0;
    const submitBtn = cp.nodes.authNodes?.find((n) => !n.intent.startsWith('oauth_')) || cp.nodes.submitNodes?.[0];

    if (pwHasValue && submitBtn?.el) {
      await this.overlay.jumpToElement(submitBtn.el, { clickOnLand: true, bubble: 'signing in!' });
      await waitForPageReady({ minQuietMs: 420, maxWaitMs: 3200 });
      await awardQuestXP(15, 'actionsCount', 'Signed in cleanly');
      return `+15 XP! Submitted login via "${submitBtn.label || 'Sign in'}".`;
    }

    // 3. Click "Continue with Google" / OAuth button when available
    const googleBtn = cp.nodes.googleAuthNodes?.[0];
    if (googleBtn?.el && !pwNode) {
      await this.overlay.jumpToElement(googleBtn.el, { clickOnLand: true, bubble: 'google sign-in!' });
      await awardQuestXP(10, 'actionsCount', 'Google Sign-In');
      return `+10 XP! Triggered "${googleBtn.label || 'Google Sign-In'}" — pick your Google account to continue!`;
    }

    // 4. If a clickable "Sign in" button opens the login modal (auth_gate)
    if (cp.stage === 'auth_gate' && submitBtn?.el && !pwNode) {
      await this.overlay.jumpToElement(submitBtn.el, { clickOnLand: true, bubble: 'opening sign in...' });
      await waitForPageReady({ minQuietMs: 380, maxWaitMs: 2200 });
      return `Opened Sign-In prompt via "${submitBtn.label || 'Sign in'}" — enter/autofill password, then hit Smart Login!`;
    }

    // 5. Email was filled (or present) & awaiting Chrome Autofill / password entry
    if (pwNode?.el) {
      pwNode.el.focus();
      await this.overlay.jumpToElement(pwNode.el, { bubble: 'password pls!' });
      return emailNode && !(emailNode.el.value || '').trim()
        ? 'Focused login form — pick your saved Chrome account/password, then tap Smart Login!'
        : 'Email ready! Let Chrome Autofill or type password once, then tap Smart Login (or Google Sign-In)!';
    }

    if (googleBtn?.el) {
      await this.overlay.jumpToElement(googleBtn.el, { clickOnLand: true, bubble: 'google sign-in!' });
      return `Triggered "${googleBtn.label || 'Continue with Google'}".`;
    }

    return 'No active login form detected on this screen.';
  }

  async executeStoryAction(actionId, profile, { targetName = '' } = {}) {
    const activeProf = profile || this.activeDocument?.profile || null;
    const isDnd = Boolean(this.overlay.settings?.dnd);

    if (actionId === 'watch_notify_loop' || actionId === 'watch_reply_loop' || actionId === 'auto_apply_loop' || actionId === 'youtube_chill_loop') {
      return this.loopController.startLoop(actionId, activeProf);
    }

    if (actionId === 'view_unread') {
      const snap = scanIncomingMessages(document, this.overlay?.host);
      const unread = snap.unreadThreads || [];
      if (unread.length > 0) {
        const lines = unread.slice(0, 6).map((u, idx) => `${idx + 1}. ${u.sender}: ${u.preview || '(no preview)'}`);
        await awardQuestXP(8, 'actionsCount', 'Viewed unread messages');
        return `Unread (${unread.length}):\n${lines.join('\n')}`;
      }
      if (snap.activeIncoming?.text) {
        return `Latest from ${snap.activeIncoming.sender}:\n"${snap.activeIncoming.text}"`;
      }
      return 'No unread emails or messages spotted on this view.';
    }

    if (actionId === 'stop_loop') {
      return this.loopController.stopLoop();
    }

    if (actionId === 'quests_menu') {
      this.overlay.dock?.togglePanel?.('quests');
      return '';
    }

    if (actionId === 'open_job_panel') {
      this.overlay.dock?.togglePanel?.('job');
      return '';
    }

    if (actionId === 'reply_all_now') {
      const res = await this.loopController.runSingleReplyPass(activeProf, this.overlay?.settings || {});
      if (res?.replied) return `+15 XP! Replied to ${res.sender}: "${res.replyText}"`;
      if (res?.openedUnread) return `Opened unread conversation with ${res.sender} — tap Reply Again or start Watch & Reply Loop!`;
      return 'No new unread or incoming messages spotted on this page right now.';
    }

    if (actionId === 'skip_ad_now') {
      const attempt = await executeAdSkipAttempt(document, this.overlay?.host);
      if (attempt.found && attempt.skipped && attempt.target?.el) {
        await this.overlay.jumpToElement(attempt.target.el, { clickOnLand: false, allowScroll: false, bubble: 'skipped ad!' });
        await awardQuestXP(5, 'actionsCount', 'Skipped video ad');
        return `+5 XP! Skipped ad via "${attempt.target.label}".`;
      }
      if (attempt.found && !attempt.skipped) {
        return 'Ad skip clicked — waiting for YouTube player confirmation.';
      }
      return 'No skippable ad visible right now (Auto-Skip Ads watcher is already active!).';
    }

    if (actionId === 'clear_popup_now') {
      const pop = detectBlockingPopup(document, this.overlay?.host);
      if (!pop) return 'No blocking popups spotted on this screen.';
      if (pop.kind === 'human_gate') {
        return 'Verification / 2FA / CAPTCHA modal detected — solve this step manually once.';
      }
      if (pop.actionEl) {
        dispatchRealClick(pop.actionEl);
        await this.overlay.jumpToElement(pop.actionEl, { clickOnLand: false, allowScroll: false, bubble: pop.label || 'cleared popup!' });
        await awardQuestXP(5, 'actionsCount', `Dismissed ${pop.label}`);
        return `+5 XP! Cleared popup via "${pop.label}".`;
      }
      return 'Popup detected, no safe dismiss button found.';
    }

    if (actionId === 'next_short_now') {
      const nextEl = document.querySelector('#navigation-button-down button, ytd-shorts [aria-label*="Next" i], [aria-label*="Next video" i]');
      const moved = advanceShortVideo({ nextEl }, document);
      await awardQuestXP(5, 'actionsCount', 'Next Short');
      return moved ? `Skipped to next Short/Reel (${nextEl ? 'next button' : 'scroll'}).` : 'Scrolled down to next video.';
    }

    if (actionId === 'toggle_skip_ads') {
      const next = !(this.overlay.settings?.autoSkipAds !== false);
      this.overlay.updateSettings({ autoSkipAds: next });
      return `Auto-Skip Ads is now ${next ? 'ON' : 'OFF'}.`;
    }

    if (actionId === 'toggle_shorts_loop') {
      const next = !this.overlay.settings?.autoScrollShorts;
      this.overlay.updateSettings({ autoScrollShorts: next });
      return `Auto-Scroll Shorts & Reels is now ${next ? 'ON' : 'OFF'}.`;
    }

    if (actionId === 'start_applying') {
      this.getWorld(true);
      const { cp } = this.getCheckpoints();
      if (cp.isJobOrFormContext || cp.stage === 'login_form' || cp.stage === 'auth_gate') {
        const res = await executeSkillStep({ kind: 'skill', skillId: 'start_applying' }, this);
        return res.msg;
      }

      const keywords = activeProf?.skills?.length ? activeProf.skills.slice(0, 2).join(' ') : 'software engineer';
      const targetUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&f_AL=true`;
      await awardQuestXP(15, 'actionsCount', 'Launched Apply Quest');

      // In DND mode, run job applications in a quiet background tab without disturbing current tab focus
      if (isDnd) {
        const bgRes = await this._sendRuntime({
          type: 'PAWPLY_LAUNCH_DND_AUTOMATION',
          payload: {
            url: targetUrl,
            pendingSteps: [
              { kind: 'wait', ms: 1200, raw: 'wait for jobs' },
              { kind: 'skill', skillId: 'start_applying', raw: 'start applying in background' }
            ],
            priorResults: [`DND: Opened LinkedIn Easy Apply (${keywords})`],
            totalSteps: 2
          }
        }, 1400);
        if (bgRes?.ok) {
          await upsertJobRecord({
            title: `${keywords} sprint`,
            platform: 'LinkedIn Jobs',
            url: targetUrl,
            stage: 'applying',
            note: 'Running in DND background tab'
          });
          return `DND Mode: Applying in a background tab for "${keywords}" — your current tab stays undisturbed.`;
        }
      }

      // Check if user already has a non-DND Job tab open -> switch to it, otherwise launch LinkedIn Easy Apply search w/ CV skills!
      const tabsRes = await this._sendRuntime({ type: 'PAWPLY_LIST_TABS' }, 800);
      const existingJobTab = (tabsRes?.tabs || []).find((t) => t.isJobTab && !t.active && !t.isDnd);
      if (existingJobTab?.id) {
        await this._sendRuntime({ type: 'PAWPLY_SWITCH_TAB', payload: { tabId: existingJobTab.id } }, 800);
        return `Switched to "${existingJobTab.title}" — hit Start Applying there!`;
      }

      this.overlay.spawnBubble?.(`launching ${keywords} jobs...`, { duration: 2200 });
      const navRes = await this._sendRuntime({
        type: 'PAWPLY_OPEN_URL',
        payload: {
          url: targetUrl,
          newTab: false,
          pendingSteps: [{ kind: 'skill', skillId: 'start_applying', raw: 'start applying' }],
          priorResults: [`Opened LinkedIn Easy Apply (${keywords})`],
          totalSteps: 2
        }
      }, 1400);
      if (!navRes?.ok) window.location.href = targetUrl;
      return `Opening Easy Apply jobs for "${keywords}"...`;
    }

    if (actionId === 'check_replies') {
      const world = this.getWorld(true);
      const screen = world.screen || analyzeScreenContext(world.intentMap || []);
      const onPlatform = /Job \/ Career Portal|Messaging \/ Chat App/i.test(screen.siteCategory || '')
        || /linkedin\.com\/messaging|mail\.google\.com|indeed\.com|naukri\.com|wellfound\.com/i.test(window.location.href);

      if (onPlatform) {
        await awardQuestXP(12, 'actionsCount', 'Checked replies');
        const res = await executeSkillStep({ kind: 'skill', skillId: 'check_replies' }, this);
        return res.msg;
      }

      const inboxUrl = 'https://www.linkedin.com/messaging/';
      if (isDnd) {
        const bgRes = await this._sendRuntime({
          type: 'PAWPLY_LAUNCH_DND_AUTOMATION',
          payload: {
            url: inboxUrl,
            pendingSteps: [
              { kind: 'wait', ms: 1400, raw: 'wait for inbox' },
              { kind: 'skill', skillId: 'check_replies', raw: 'scan replies in DND' }
            ],
            priorResults: ['DND: Checked Inbox Replies'],
            totalSteps: 2
          }
        }, 1400);
        if (bgRes?.ok) {
          await awardQuestXP(10, 'actionsCount', 'Checked replies (DND)');
          return 'DND Mode: Scanning recruiter replies in a background tab without disturbing you.';
        }
      }

      await awardQuestXP(10, 'actionsCount', 'Opened Messaging');
      const navRes = await this._sendRuntime({
        type: 'PAWPLY_OPEN_URL',
        payload: {
          url: inboxUrl,
          newTab: false,
          pendingSteps: [{ kind: 'skill', skillId: 'check_replies', raw: 'scan replies' }],
          priorResults: ['Opened LinkedIn Messaging'],
          totalSteps: 2
        }
      }, 1400);
      if (!navRes?.ok) window.location.href = inboxUrl;
      return 'Opening platform inbox to scan recruiter replies...';
    }

    if (actionId === 'mark_waiting') {
      const world = this.getWorld(true);
      const title = world?.screen?.headings?.[0] || document.title || 'Current Role';
      const platform = world?.screen?.where || 'Platform';
      const { counts } = await upsertJobRecord({
        title,
        platform,
        url: window.location.href,
        stage: 'awaiting_reply',
        note: 'Marked Waiting Reply'
      });
      await awardQuestXP(8, 'actionsCount', 'Marked Waiting Reply');
      return `Saved "${title.slice(0, 36)}" as Waiting Reply (${counts.awaiting_reply} waiting total).`;
    }

    if (actionId === 'next_job') {
      await awardQuestXP(8, 'actionsCount', 'Next job');
      const res = await executeSkillStep({ kind: 'skill', skillId: 'next_job' }, this);
      return res.msg;
    }

    if (actionId === 'draft_pitch') {
      const world = this.getWorld(true);
      const screen = world.screen || analyzeScreenContext(world.intentMap || []);
      const jdHeadline = screen.headings?.[0] || screen.where;
      const skills = (activeProf?.skills || []).slice(0, 4).join(', ');
      const pitch = activeProf
        ? `Hi team — I'm ${activeProf.name}${skills ? ` (${skills})` : ''}. Excited about ${jdHeadline}; I've shipped production systems end-to-end and can contribute from day one.`
        : `Hi team — really excited about ${jdHeadline} and would love to bring my hands-on engineering & product execution experience to the team.`;
      try { await navigator.clipboard?.writeText(pitch); } catch (_) {}
      const msgBox = (world.intentMap || []).find((n) => n.intent === 'input_message');
      if (msgBox?.el) {
        await this.overlay.barkTypeInto(msgBox.el, pitch, 'tailoring pitch...');
        await awardQuestXP(15, 'actionsCount', 'Typed tailored pitch');
        return '+15 XP! Typed tailored pitch into box & copied to clipboard.';
      }
      await awardQuestXP(10, 'actionsCount', 'Drafted pitch');
      return `+10 XP! Copied pitch to clipboard:\n"${pitch}"`;
    }

    if (actionId === 'extract_contacts') {
      const bodyText = (document.body?.innerText || '').slice(0, 12000);
      const emails = [...new Set(bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])].slice(0, 4);
      const profileLinks = [...document.querySelectorAll('a[href]')]
        .map((a) => a.href)
        .filter((u) => /linkedin\.com\/in\/|github\.com\/|mailto:/i.test(u))
        .slice(0, 4);
      const items = [...new Set([...emails, ...profileLinks])];
      if (items.length === 0) return 'No emails or LinkedIn/GitHub contact links found on this view.';
      try { await navigator.clipboard?.writeText(items.join('\n')); } catch (_) {}
      await awardQuestXP(10, 'actionsCount', 'Extracted contacts');
      return `+10 XP! Copied ${items.length} contact(s):\n${items.join(' | ')}`;
    }

    const findActionBtn = (selectors = [], fallbackQuery = '', { rejectLinkNav = true } = {}) => {
      const isBadNavTarget = (el) => {
        if (!el || !el.isConnected) return true;
        if (this.overlay?.host && (el === this.overlay.host || this.overlay.host.contains(el))) return true;
        if (el.closest?.('ytd-guide-renderer, ytd-mini-guide-renderer, nav[aria-label*="sidebar" i], [role="navigation"]')) return true;
        if (rejectLinkNav && el.tagName === 'A') {
          const href = (el.getAttribute('href') || '').toLowerCase();
          if (href && /^\/?(?:feed|playlist|subscriptions|history|library|@|\?|http)/i.test(href)) return true;
        }
        try {
          const st = window.getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.04) return true;
          const r = el.getBoundingClientRect();
          return r.width < 10 || r.height < 10 || r.bottom <= 0 || r.top >= window.innerHeight;
        } catch (_) {
          return true;
        }
      };
      for (const sel of selectors) {
        const list = document.querySelectorAll(sel);
        for (const el of list) {
          if (!isBadNavTarget(el)) {
            const label = (el.getAttribute('aria-label') || el.innerText || el.title || '').replace(/\s+/g, ' ').trim();
            return { el, label };
          }
        }
      }
      if (!fallbackQuery) return null;
      const buttonsOnly = (this.getMap() || []).filter((n) => !isBadNavTarget(n.el) && (n.kind === 'button' || n.el?.tagName === 'BUTTON' || n.el?.getAttribute?.('role') === 'button'));
      return findBestIntentTarget(buttonsOnly, fallbackQuery, { ignoreHost: this.overlay.host });
    };

    if (actionId === 'search_prompt') {
      this.pendingClarification = {
        kind: 'search_prompt',
        prompt: 'What video or topic should I search for? Tell me by voice or type/pick below:',
        options: [],
        createdAt: Date.now()
      };
      this.overlay.dock?.openClarificationPanel?.(this.pendingClarification);
      return this.pendingClarification.prompt;
    }

    if (actionId === 'engage_cta') {
      const pick = getContextualSubscribeOptions(document, window.location.href, targetName, this.overlay?.host);
      if (pick.exact?.el) {
        dispatchRealClick(pick.exact.el);
        await this.overlay.jumpToElement(pick.exact.el, { clickOnLand: false, bubble: 'subscribed!' });
        await awardQuestXP(10, 'actionsCount', `Subscribed ${pick.exact.label}`);
        return `+10 XP! Clicked Subscribe (${pick.exact.label}).`;
      }
      if (pick.openUrl) {
        await this._sendRuntime({
          type: 'PAWPLY_OPEN_URL',
          payload: {
            url: pick.openUrl,
            newTab: false,
            pendingSteps: [{ kind: 'wait', ms: 1200 }, { kind: 'skill_trigger', actionId: 'engage_cta' }],
            priorResults: [`Opening ${pick.label} to subscribe`],
            totalSteps: 2
          }
        }, 1200);
        return `Opening ${pick.label}'s channel to subscribe...`;
      }
      if (pick.openSearchChannel) {
        return this._executeTypeIntent(`search ${pick.openSearchChannel}`, this.getMap(), pick.openSearchChannel, { pressEnter: true });
      }
      if (pick.ambiguous) {
        this.pendingClarification = { ...pick, createdAt: Date.now() };
        this.overlay.dock?.openClarificationPanel?.(this.pendingClarification);
        return pick.prompt;
      }
      return 'No Subscribe / Follow button found here — say who to subscribe to (e.g. "subscribe to Fireship") or open a video!';
    }

    if (actionId === 'like_target' || actionId === 'upvote_target') {
      const isUpvote = actionId === 'upvote_target';
      const btn = findActionBtn(
        isUpvote
          ? ['button[aria-label*="upvote" i]', 'shreddit-post button[upvote]', '[data-click-id="upvote"]']
          : ['#segmented-like-button button', 'like-button-view-model button', 'ytd-toggle-button-renderer#like-button button', 'button[aria-label*="like this video" i]', 'button[aria-label^="Like" i]', '[data-testid="like"]'],
        isUpvote ? 'upvote vote up' : 'like favorite heart'
      );
      if (!btn?.el) return `No ${isUpvote ? 'Upvote' : 'Like'} button found here (open a video or post first).`;
      dispatchRealClick(btn.el);
      await this.overlay.jumpToElement(btn.el, { clickOnLand: false, allowScroll: false, bubble: 'liked!' });
      await awardQuestXP(5, 'actionsCount', btn.label || 'Liked');
      return `+5 XP! Clicked "${btn.label || 'Like'}".`;
    }

    if (actionId === 'open_comments') {
      const btn = findBestIntentTarget(this.getMap(), 'comments comment reply thread view replies', { ignoreHost: this.overlay.host });
      if (!btn?.el) return 'No comments or thread button found here.';
      dispatchRealClick(btn.el);
      await this.overlay.jumpToElement(btn.el, { clickOnLand: false, allowScroll: true, bubble: 'comments!' });
      await awardQuestXP(5, 'actionsCount', 'Opened comments');
      return `+5 XP! Opened "${btn.label || 'comments'}".`;
    }

    if (actionId === 'canva_present' || actionId === 'canva_share' || actionId === 'canva_zoom_fit' || actionId === 'canva_undo') {
      const queries = {
        canva_present: 'present slideshow preview play',
        canva_share: 'share export download publish',
        canva_zoom_fit: 'fit zoom percentage canvas',
        canva_undo: 'undo revert step back'
      };
      const btn = findBestIntentTarget(this.getMap(), queries[actionId], { ignoreHost: this.overlay.host });
      if (btn?.el) {
        dispatchRealClick(btn.el);
        await this.overlay.jumpToElement(btn.el, { clickOnLand: false, allowScroll: false, bubble: btn.label || 'done!' });
        await awardQuestXP(8, 'actionsCount', btn.label || actionId);
        return `+8 XP! Triggered "${btn.label || actionId}".`;
      }
      if (actionId === 'canva_undo') {
        const isMac = /mac/i.test(navigator.platform || '');
        document.activeElement?.dispatchEvent?.(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: isMac, ctrlKey: !isMac, bubbles: true, cancelable: true }));
        return 'Sent Undo shortcut (Cmd/Ctrl+Z).';
      }
      return `Couldn't spot the "${queries[actionId].split(' ')[0]}" button on screen right now.`;
    }

    if (actionId === 'star_follow_repo') {
      const btn = findBestIntentTarget(this.getMap(), 'star follow bookmark watch repo', { ignoreHost: this.overlay.host });
      if (!btn?.el) return 'No Star or Follow button found here.';
      dispatchRealClick(btn.el);
      await this.overlay.jumpToElement(btn.el, { clickOnLand: false, allowScroll: false, bubble: 'starred!' });
      await awardQuestXP(8, 'actionsCount', btn.label || 'Starred');
      return `+8 XP! Clicked "${btn.label || 'Star / Follow'}".`;
    }

    if (actionId === 'open_issues_prs') {
      const tab = findBestIntentTarget(this.getMap(), 'issues pull requests pull-requests discussions', { ignoreHost: this.overlay.host });
      if (!tab?.el) return 'No Issues or Pull Requests tab found here.';
      dispatchRealClick(tab.el);
      await this.overlay.jumpToElement(tab.el, { clickOnLand: false, allowScroll: false, bubble: 'opening!' });
      await awardQuestXP(8, 'actionsCount', tab.label || 'Opened Issues/PRs');
      return `+8 XP! Opened "${tab.label || 'Issues / PRs'}".`;
    }

    if (actionId === 'copy_code_block') {
      const codeEl = document.querySelector('pre code, .highlight pre, article pre, pre');
      const txt = (codeEl?.innerText || codeEl?.textContent || '').trim();
      if (!txt) return 'No code block spotted on this screen.';
      try { await navigator.clipboard?.writeText(txt.slice(0, 12000)); } catch (_) {}
      await this.overlay.jumpToElement(codeEl, { clickOnLand: false, allowScroll: true, bubble: 'copied code!' });
      await awardQuestXP(8, 'actionsCount', 'Copied code snippet');
      return `+8 XP! Copied code block (${txt.split('\n').length} lines) to clipboard.`;
    }

    if (actionId === 'open_linkedin_jobs') {
      await awardQuestXP(10, 'actionsCount', 'Opened LinkedIn Jobs');
      return this.handleCommand('open linkedin jobs', activeProf);
    }

    if (actionId === 'find_jobs') {
      await awardQuestXP(10, 'actionsCount', 'Scouted roles');
      const roleQuery = activeProf?.skills?.length ? activeProf.skills.slice(0, 2).join(' ') : '';
      const res = await executeSkillStep({ kind: 'skill', skillId: 'find_jobs', roleQuery }, this);
      return res.msg;
    }

    if (actionId === 'auto_apply') {
      const log = [];
      for (let step = 0; step < 4; step++) {
        this.getWorld(true);
        const { cp } = this.getCheckpoints();
        if (cp.stage === 'browsing' || cp.stage === 'submitted' || cp.stage === 'auth_gate') {
          if (step === 0) return await this.executeCheckpointStep(activeProf);
          if (cp.stage === 'submitted') {
            this.overlay.handleExternalCommand('CELEBRATE', { text: '+50 XP!' });
          }
          break;
        }
        const msg = await this.executeCheckpointStep(activeProf, { autoSubmit: true });
        log.push(msg);
        if (/submitted/i.test(msg) || /paused/i.test(msg)) break;
        await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2000 });
      }
      return log.length ? log[log.length - 1] : 'No active Apply button or form found on this screen yet.';
    }

    if (actionId === 'step_apply') {
      const msg = await this.executeCheckpointStep(activeProf, { autoSubmit: true });
      return msg;
    }

    if (actionId === 'fill_form') {
      const world = this.getWorld(true);
      const { cp } = this.getCheckpoints();
      const targets = cp.nodes.unfilledModalInputs.length
        ? cp.nodes.unfilledModalInputs
        : cp.nodes.unfilledInputs.filter((n) => n.intent !== 'search_input');
      if (!targets.length) return 'No empty form fields detected on this view.';
      const filled = await this._fillCheckpointInputs(targets, activeProf);
      const res = await awardQuestXP(20, 'filledCount', `Filled ${filled} fields`);
      return `+20 XP! Filled ${filled} form field(s)${res.leveledUp ? ` — LEVEL ${res.newLevel}!` : '.'}`;
    }

    if (actionId === 'score_match') {
      if (!activeProf) return 'Equip your Resume PDF first (click 📄) so I can score your job match!';
      const pageText = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 6000);
      const res = await scoreJobMatch(activeProf, pageText);
      await awardQuestXP(10, 'actionsCount', `Scored ${res.score}% match`);
      const parts = [`+10 XP! Match: ${res.score}% — ${res.verdict}`];
      if (res.matchedSkills.length) parts.push(`Matched: ${res.matchedSkills.slice(0, 5).join(', ')}`);
      if (res.missingSkills.length) parts.push(`Missing: ${res.missingSkills.slice(0, 4).join(', ')}`);
      return parts.join('\n');
    }

    if (actionId === 'roast_cv') {
      if (!activeProf) return 'Equip your Resume PDF first (click 📄) so I can review it!';
      const r = await roastAndImproveResume(activeProf);
      await awardQuestXP(10, 'actionsCount', 'Reviewed Resume');
      return [`"${r.quips[0]}"`, ...r.issues.map((i) => `- ${i}`)].join('\n');
    }

    if (actionId === 'smart_login') {
      return this.executeLoginStep(activeProf, { resumeApplyAfter: true });
    }

    if (actionId === 'google_signin') {
      const { cp } = this.getCheckpoints();
      const gBtn = cp.nodes.googleAuthNodes?.[0] || findBestIntentTarget(this.getMap(), 'continue with google', { ignoreHost: this.overlay.host });
      if (gBtn?.el) {
        await this.overlay.jumpToElement(gBtn.el, { clickOnLand: true, bubble: 'google sign-in!' });
        await awardQuestXP(10, 'actionsCount', 'Google Sign-In');
        return `+10 XP! Clicked "${gBtn.label || 'Sign in with Google'}".`;
      }
      return 'No Google Sign-In button found on this screen.';
    }

    if (actionId === 'open_tabs_panel') {
      this.overlay.dock?.togglePanel?.('tabs');
      return '';
    }

    if (actionId === 'cycle_tab' || actionId === 'cycle_job_tab') {
      const res = await this._sendRuntime({
        type: 'PAWPLY_CYCLE_TAB',
        payload: { dir: actionId === 'cycle_job_tab' ? 'job' : 'next' }
      }, 1000);
      if (res?.ok) {
        await awardQuestXP(5, 'actionsCount', 'Switched tab');
        return `Switched to "${(res.title || 'next tab').slice(0, 40)}".`;
      }
      return 'No other tab to switch to.';
    }

    if (actionId === 'click_auth') {
      const { cp } = this.getCheckpoints();
      const auth = this.getMap().find((n) => n.intent === 'auth') || cp.nodes.submitNodes?.[0];
      if (auth?.el) {
        await this.overlay.jumpToElement(auth.el, { clickOnLand: true, bubble: 'sign in!' });
        return `Clicked "${auth.label || 'Sign In'}".`;
      }
      return 'No Sign-In button found.';
    }

    if (actionId === 'open_playground') {
      window.open(chrome.runtime.getURL('demo.html'), '_blank');
      return 'Opened Job Quest Playground!';
    }

    if (actionId === 'read_screen') {
      await awardQuestXP(8, 'actionsCount', 'Scanned screen');
      return this._answerChatOrPage('analyze this screen', this.getMap(), { wantsPageRead: true });
    }

    if (actionId === 'scroll_up') {
      await awardQuestXP(5, 'actionsCount', 'Scrolled up');
      return this._executeScrollCommand('scroll up', this.getMap());
    }

    if (actionId === 'save_image') {
      return this.saveProminentImage();
    }

    if (actionId === 'toggle_career_mode') {
      const next = !this.overlay.settings?.careerMode;
      this.overlay.updateSettings({ careerMode: next });
      const sum = summarizeQuota(await loadQuota());
      if (next && !sum.canApply) {
        this.overlay.dock?.openPlanPaywall?.();
        return 'Career Mode ON — free 10 applications used! Unlock 100 applications for Rs. 20.';
      }
      if (next) {
        return this.loopController.startLoop('auto_apply_loop', activeProf);
      }
      this.loopController.stopLoop();
      return 'Career Mode OFF.';
    }

    if (actionId === 'find_careers_here') {
      const link = findCareerEntryLink(document, this.overlay?.host);
      if (link?.el) {
        await this.overlay.jumpToElement(link.el, { clickOnLand: true, allowScroll: true, bubble: 'careers!' });
        return `Opening "${link.label}" for Career Mode...`;
      }
      return 'No Careers/Jobs link spotted here — click Auto-Apply Loop or open a job board!';
    }

    if (actionId === 'scroll_down') {
      await awardQuestXP(5, 'actionsCount', 'Scrolled down');
      return this._executeScrollCommand('scroll down', this.getMap());
    }

    if (actionId === 'scroll_top') {
      await awardQuestXP(5, 'actionsCount', 'Scrolled top');
      return this._executeScrollCommand('scroll top', this.getMap());
    }

    if (actionId === 'media_toggle') {
      const world = this.getWorld(true);
      const vZone = world.videos?.[0];
      if (!vZone?.videoEl) return 'No video player detected on screen.';
      triggerHoverOnElement(vZone.containerEl);
      await this.overlay.jumpToElement(vZone.containerEl, { hoverOnly: true, bubble: vZone.videoEl.paused ? 'play!' : 'pause!' });
      if (vZone.videoEl.paused) await vZone.videoEl.play().catch(() => {});
      else vZone.videoEl.pause();
      await awardQuestXP(8, 'actionsCount', 'Toggled video');
      return `${vZone.videoEl.paused ? 'Paused' : 'Playing'} "${vZone.title || 'video'}".`;
    }

    if (actionId === 'media_mute') {
      const world = this.getWorld(true);
      const vZone = world.videos?.[0];
      if (!vZone?.videoEl) return 'No video player detected on screen.';
      vZone.videoEl.muted = !vZone.videoEl.muted;
      await awardQuestXP(5, 'actionsCount', 'Muted/unmuted video');
      return vZone.videoEl.muted ? 'Muted video.' : 'Unmuted video.';
    }

    if (actionId === 'media_forward' || actionId === 'media_rewind') {
      const world = this.getWorld(true);
      const vZone = world.videos?.[0];
      if (!vZone?.videoEl) return 'No video player detected on screen.';
      const delta = actionId === 'media_forward' ? 10 : -10;
      const dur = Number.isFinite(vZone.videoEl.duration) ? vZone.videoEl.duration : (vZone.videoEl.currentTime + 120);
      vZone.videoEl.currentTime = Math.max(0, Math.min(dur, (vZone.videoEl.currentTime || 0) + delta));
      await awardQuestXP(5, 'actionsCount', delta > 0 ? 'Skipped +10s' : 'Rewound -10s');
      return `${delta > 0 ? 'Skipped forward +10s' : 'Rewound -10s'} (${Math.round(vZone.videoEl.currentTime)}s).`;
    }

    if (actionId === 'hover_reveal') {
      const res = await this._executeSingleTaskStep({ kind: 'hover', target: 'video' }, activeProf);
      await awardQuestXP(8, 'actionsCount', 'Hovered zone');
      return res.msg;
    }

    if (actionId === 'quick_reply') {
      const msg = await this._executeTypeIntent('type hey', this.getMap(), 'hey');
      if (!msg.startsWith('Couldn\'t')) await awardQuestXP(10, 'actionsCount', 'Typed quick reply');
      return msg;
    }

    if (actionId === 'go_back') {
      window.history.back();
      return 'Went back.';
    }

    if (actionId === 'pet_flip') {
      this.overlay.rig.triggerSpin(1.0);
      this.overlay.handleExternalCommand?.('CELEBRATE', { text: '+5 XP!' });
      await awardQuestXP(5, 'actionsCount', 'Did a flip');
      return '+5 XP! Wheee!';
    }

    if (actionId === 'toggle_mode') {
      const next = this.overlay.settings.mode === 'parkour' ? 'chill' : 'parkour';
      this.overlay.updateSettings({ mode: next });
      return `Switched to ${next} mode!`;
    }

    return 'Quest action complete!';
  }

  async _planActionWithLLM(userText, map) {
    // Always prioritize visible input elements so bottom message composers (Discord, LinkedIn, Gmail) are never cut off
    const inputs = map.filter((n) => n.kind === 'input' || n.intent.startsWith('input_') || n.intent === 'search_input');
    const others = map.filter((n) => !inputs.includes(n) && (n.kind === 'button' || n.label.length >= 2) && n.intent !== 'read');
    const actionable = [...inputs.slice(0, 10), ...others].slice(0, 28);

    const catalog = actionable.map((n, idx) =>
      `[${idx}] ${n.intent} (${n.kind}) "${n.label}"${n.contextLabel ? ` in "${n.contextLabel}"` : ''}`
    ).join('\n');

    try {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2400));
      const ask = chrome.runtime.sendMessage({
        type: 'PAWPLY_RUN_CHAT_PROMPT',
        payload: {
          systemPrompt: 'Map user command to a UI element index. Return ONLY JSON: {"action":"click"|"type"|"reply","index":number|null,"text":string|null,"reply":string}. Pick input_message (not search_input) for typing/chat messages unless user asks to search. Never pick close unless user asks to close.',
          userPrompt: `User command: "${userText}"\nPage: "${document.title}"\nElements:\n${catalog}`,
          maxTokens: 96,
          preferLLM: true
        }
      }).catch(() => null);

      const res = await Promise.race([ask, timeout]);
      if (!res?.text) return null;
      const jsonMatch = res.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return null;
      const plan = JSON.parse(jsonMatch[0]);
      if (!plan || typeof plan !== 'object') return null;

      const node = typeof plan.index === 'number' ? actionable[plan.index] || null : null;
      return { ...plan, node };
    } catch (_) {
      return null;
    }
  }

  _extractMessageAndTarget(text) {
    const trimmed = String(text || '').trim();
    const wantsSearch = /\b(search|find|lookup|query)\b/i.test(trimmed);

    // 1. Quoted string: e.g. type "I love you" in discord / text harshit "hey"
    const quoted = trimmed.match(/["']([^"']+)["']/);
    let message = quoted ? quoted[1].trim() : null;
    let remainder = quoted ? trimmed.replace(quoted[0], ' ').trim() : '';

    // 2. "... saying <msg>" / "... that says <msg>"
    if (!message) {
      const sayingMatch = trimmed.match(/\b(?:that\s+says|saying|with\s+message)\s+(.+)$/i);
      if (sayingMatch) {
        message = sayingMatch[1].trim();
        remainder = trimmed.slice(0, sayingMatch.index).trim();
      }
    }

    // 3. "type/text/send <msg> in/into/on/to <target>'s chat"
    if (!message) {
      const inMatch = trimmed.match(/^(?:please\s+)?(?:type|write|enter|send|reply|comment|post|text|say)\s+(.+?)\s+(?:in|into|on|to)\s+(?:the\s+)?(.+)$/i);
      if (inMatch) {
        message = inMatch[1].trim();
        remainder = inMatch[2].trim();
      }
    }

    // 3b. "text on/in <recipient>'s chat <msg>" or "text on <recipient> <msg>"
    if (!message) {
      const onChatMatch = trimmed.match(/^(?:please\s+)?(?:text|type|write|message|dm|chat|reply)\s+(?:on|in)\s+([a-z0-9_.'\s-]{2,28}?)(?:'s)?\s+(?:chat|dm|channel|thread|inbox)(?:\s*(?:saying|that|:|-))?\s*(.*)$/i);
      if (onChatMatch) {
        remainder = onChatMatch[1].trim();
        message = (onChatMatch[2] || '').trim() || 'hey';
      }
    }

    // 3c. "tell/dm/message/send/text <recipient> <msg>" (when not "tell me ...")
    if (!message) {
      const recipMatch = trimmed.match(/^(?:please\s+)?(?:tell|dm|message|send|text)\s+(?!me\b|the\b|a\b|an\b|here\b|on\b|in\b)([a-z0-9_.-]{2,24})(?:'s)?(?:\s+(?:chat|dm|channel))?(?:\s+(?:that|to|saying))?(?:\s+(.+))?$/i);
      if (recipMatch) {
        remainder = recipMatch[1].trim();
        message = (recipMatch[2] || '').trim() || 'hey';
      }
    }

    // 4. Direct "type <msg>" / "write <msg>" / "search <msg>" with NO target specified
    if (!message) {
      const directMatch = trimmed.match(/^(?:please\s+)?(?:type|write|enter|send|reply|say|text|comment|post|search|find)(?:\s+here)?\s+(.+)$/i);
      if (directMatch) {
        message = directMatch[1].replace(/\s+here$/i, '').trim();
        remainder = wantsSearch ? 'search' : '';
      }
    }

    const targetQuery = cleanActionQuery(
      remainder
        .replace(/'s\b/gi, '')
        .replace(/\b(type|write|enter|send|reply|say|text|tell|dm|chat|dm|channel|thread|conversation|box|field|input|message|here|someone|discord|linkedin|slack|gmail|on|in|to)\b/gi, ' ')
    );

    return { message, targetQuery, wantsSearch };
  }

  _verifyActiveChatTarget(targetQuery, world) {
    const qWords = cleanActionQuery(targetQuery).split(/\s+/).filter((w) => w.length >= 2);
    if (qWords.length === 0) return null;
    const screen = world.screen || analyzeScreenContext(world.intentMap || []);
    const allInputs = (world.intentMap || []).filter((n) => (n.kind === 'input' || n.intent.startsWith('input_')) && n.intent !== 'search_input');

    // Check active input labels/placeholders ("Message @harshit", "Message #general", etc.)
    const matchingInput = allInputs.find((n) => {
      const blob = `${n.label} ${n.contextLabel}`.toLowerCase();
      return qWords.every((w) => blob.includes(w));
    });
    if (matchingInput) return matchingInput;

    // Check active chat header / section title (Discord h1/channel title, LinkedIn msg header)
    const headerCandidates = [
      screen.section,
      ...(screen.headings || []),
      document.querySelector('main header, [class*="titleWrapper" i] h1, [aria-label*="channel" i], .msg-overlay-bubble-header')?.innerText
    ].filter(Boolean).join(' ').toLowerCase();

    if (headerCandidates && qWords.every((w) => headerCandidates.includes(w))) {
      return allInputs.find((n) => n.intent === 'input_message') || allInputs[allInputs.length - 1] || null;
    }
    return null;
  }

  async _openAndVerifyChatRecipient(targetQuery) {
    let world = this.getWorld(true);
    let verifiedInput = this._verifyActiveChatTarget(targetQuery, world);
    if (verifiedInput) return { ok: true, inputNode: verifiedInput, world };

    this.overlay.spawnBubble?.(`looking for "${targetQuery}"...`, { duration: 1800 });

    // Step A: Look in navigation/sidebar/DM list items FIRST (ignore body/message text mentions)
    const navMap = (world.intentMap || []).filter((n) =>
      n.intent !== 'close'
      && n.kind !== 'input'
      && (n.region === 'sidebar' || n.region === 'nav' || n.el.closest?.('nav, [role="navigation"], [aria-label*="Direct Messages" i], [aria-label*="Channels" i], [class*="sidebar" i], [class*="privateChannels" i], .msg-conversations-container'))
    );
    const navTarget = findBestIntentTarget(navMap, targetQuery, { ignoreHost: this.overlay.host, allowClose: false });

    if (navTarget && (navTarget._score || 0) >= 34) {
      await this.overlay.jumpToElement(navTarget.el, { clickOnLand: true, bubble: `opening ${targetQuery}...` });
      await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2200 });
      world = this.getWorld(true);
      verifiedInput = this._verifyActiveChatTarget(targetQuery, world);
      if (verifiedInput) return { ok: true, inputNode: verifiedInput, world };
    }

    // Step B: Not visible in sidebar (or failed to switch yet) -> Search via "Find or start a conversation" / Quick Switcher / Search bar
    const searchTrigger = (world.intentMap || []).find((n) =>
      n.intent === 'search_input'
      || /find or start|search.*conversation|search messages|new message|quick switcher|^search$/i.test(`${n.label} ${n.contextLabel}`)
    );

    if (searchTrigger) {
      this.overlay.spawnBubble?.(`searching for "${targetQuery}"...`, { duration: 1800 });
      if (searchTrigger.kind === 'input' || searchTrigger.intent === 'search_input') {
        await this.overlay.barkTypeInto(searchTrigger.el, targetQuery, `searching ${targetQuery}...`, { pressEnter: false });
      } else {
        await this.overlay.jumpToElement(searchTrigger.el, { clickOnLand: true, bubble: 'searching...' });
        await new Promise((r) => setTimeout(r, 340));
        const modalWorld = this.getWorld(true);
        const searchBox = (modalWorld.intentMap || []).find((n) => (n.isModal || n.region === 'modal') && (n.kind === 'input' || n.intent === 'search_input'))
          || (modalWorld.intentMap || []).find((n) => n.intent === 'search_input' || n.kind === 'input');
        if (searchBox) {
          await this.overlay.barkTypeInto(searchBox.el, targetQuery, `finding ${targetQuery}...`, { pressEnter: false });
        }
      }

      await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2200 });
      world = this.getWorld(true);
      const resultCandidates = (world.intentMap || []).filter((n) =>
        n.intent !== 'close'
        && n.intent !== 'search_input'
        && n.kind !== 'input'
      );
      const resultTarget = findBestIntentTarget(resultCandidates, targetQuery, { ignoreHost: this.overlay.host, allowClose: false });
      if (resultTarget && (resultTarget._score || 0) >= 24) {
        await this.overlay.jumpToElement(resultTarget.el, { clickOnLand: true, bubble: `opening ${targetQuery}...` });
        await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2400 });
        world = this.getWorld(true);
        verifiedInput = this._verifyActiveChatTarget(targetQuery, world);
        if (verifiedInput) return { ok: true, inputNode: verifiedInput, world };
      }
    }

    return { ok: false, inputNode: null, world };
  }

  async _executeTypeIntent(text, map, overrideMessage = null, { pressEnter = false } = {}) {
    const parsed = this._extractMessageAndTarget(text);
    const wantsSearch = parsed.wantsSearch || pressEnter;
    const rawMsg = overrideMessage || parsed.message;
    const message = (wantsSearch && !overrideMessage)
      ? (extractCleanSearchQuery(rawMsg || text) || rawMsg)
      : rawMsg;
    const targetQuery = parsed.targetQuery;
    const msgToType = message || 'hey';

    // Explicit recipient chat flow ("text on harshit's chat", "dm sarah hey"):
    // Search -> Open -> Verify destination chat BEFORE ever typing! Never type into the wrong person's chat.
    if (targetQuery && !parsed.wantsSearch) {
      const chatRes = await this._openAndVerifyChatRecipient(targetQuery);
      if (chatRes.ok && chatRes.inputNode) {
        await this.overlay.barkTypeInto(chatRes.inputNode.el, msgToType, 'typing...', { pressEnter });
        return `Sent "${msgToType}" to verified chat "${targetQuery}".`;
      }
      return `Couldn't find or verify "${targetQuery}"'s chat on screen — searched first and skipped typing so I wouldn't message the wrong chat.`;
    }

    // Standard current-input / search-input typing (no specific named chat person)
    const allInputs = map.filter((n) => n.kind === 'input' || n.intent.startsWith('input_') || n.intent === 'search_input');
    const nonSearchInputs = allInputs.filter((n) => n.intent !== 'search_input');
    const inputs = wantsSearch
      ? allInputs
      : (nonSearchInputs.length > 0 ? nonSearchInputs : allInputs);

    let inputNode = null;
    if (targetQuery) {
      inputNode = findBestIntentTarget(inputs, targetQuery, { preferredKind: 'input', ignoreHost: this.overlay.host });
    }

    if (!inputNode) {
      const msgInputs = inputs.filter((n) => n.intent === 'input_message');
      if (wantsSearch) {
        const directSearch = document.querySelector(
          'input[name="search_query"], input.yt-searchbox-input, input.ytSearchboxComponentInput, input#search, input[type="search"], [role="search"] input'
        );
        inputNode = allInputs.find((n) => n.intent === 'search_input')
          || (directSearch ? { el: directSearch, label: 'Search', contextLabel: 'Search box', intent: 'search_input' } : inputs[0]);
      } else if (msgInputs.length > 0) {
        inputNode = msgInputs.slice().sort((a, b) => {
          const modalDiff = (b.isModal ? 1 : 0) - (a.isModal ? 1 : 0);
          if (modalDiff !== 0) return modalDiff;
          return (b.rect?.top || 0) - (a.rect?.top || 0);
        })[0];
      } else {
        inputNode = inputs[0];
      }
    }

    const urlBefore = typeof window !== 'undefined' ? window.location.href : '';
    if (!inputNode) {
      if (wantsSearch && /youtube\.com$/i.test(window.location?.hostname?.replace(/^www\./, '') || '')) {
        const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(msgToType)}`;
        const r = await this._sendRuntime({ type: 'PAWPLY_OPEN_URL', payload: { url: searchUrl, newTab: false } }, 1200);
        if (!r?.ok) window.location.href = searchUrl;
        return `Searching YouTube for "${msgToType}"...`;
      }
      return targetQuery
        ? `Couldn't find an input box for "${targetQuery}".`
        : 'Couldn\'t find an open message or text box to type into.';
    }

    await this.overlay.barkTypeInto(inputNode.el, msgToType, wantsSearch ? 'searching...' : 'typing...', { pressEnter });
    if (wantsSearch && /youtube\.com$/i.test(window.location?.hostname?.replace(/^www\./, '') || '')) {
      await new Promise((r) => setTimeout(r, 480));
      if (window.location.href === urlBefore) {
        const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(msgToType)}`;
        const r = await this._sendRuntime({ type: 'PAWPLY_OPEN_URL', payload: { url: searchUrl, newTab: false } }, 1200);
        if (!r?.ok) window.location.href = searchUrl;
      }
    }
    return `${wantsSearch ? 'Searched' : 'Typed'} "${msgToType}"${inputNode.contextLabel || inputNode.label ? ` into ${inputNode.contextLabel || inputNode.label}` : ''}.`;
  }

  async analyzeUploadedDocument(doc) {
    if (!doc) return 'No document loaded.';
    const textSample = (doc.text || '').replace(/\s+/g, ' ').trim().slice(0, 3200);
    const wordCount = textSample ? textSample.split(/\s+/).length : 0;
    const kindDesc = doc.kind === 'image'
      ? `image "${doc.fileName}" (${doc.width || '?'}x${doc.height || '?'}px)`
      : `${doc.kind || 'document'} "${doc.fileName}" (${doc.pageCount || 1} page(s), ${wordCount} words)`;

    if (doc.kind === 'image') {
      const summary = doc.preSummary
        || (textSample
          ? `• ${doc.visualDesc || kindDesc}\n• Text in image: "${textSample.slice(0, 180)}"`
          : `• ${doc.visualDesc || kindDesc}\n• Ask me to read text, describe details, or jump inside.`);
      doc.aiEngine = doc.text ? 'Vision + OCR' : 'Visual Scan';
      doc.summary = summary;
      this.activeDocument = doc;
      return summary;
    }

    let summary = '';
    let sourceTag = '';
    try {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 1300));
      const ask = chrome.runtime.sendMessage({
        type: 'PAWPLY_RUN_CHAT_PROMPT',
        payload: {
          systemPrompt: 'Summarize this uploaded file concisely in 2 short plain bullet points (no emojis). State who/what it is about and key skills or topics.',
          userPrompt: textSample
            ? `File: ${kindDesc}\nContent:\n${textSample}`
            : `File: ${kindDesc}.`,
          maxTokens: 110,
          preferLLM: true
        }
      }).catch(() => null);
      const res = await Promise.race([ask, timeout]);
      if (res?.text && !/^(system|user|summarize this)/i.test(res.text.trim())) {
        summary = res.text.trim();
      }
      if (res?.source === 'gemini-nano') sourceTag = 'Gemini Nano AI';
      else if (res?.source === 'tiny-llm') sourceTag = 'SmolLM2 AI';
      else sourceTag = 'Fast Scan';
    } catch (_) {
      sourceTag = 'Fast Scan';
    }

    if (!summary) {
      if (doc.profile) {
        const skills = (doc.profile.skills || []).slice(0, 8).join(', ') || 'none listed';
        const lines = (doc.text || '').split('\n').map((l) => l.trim()).filter((l) => l.length > 18);
        const topHighlight = lines.find((l) => /\d|%|\$|built|led|developed|designed|managed|engineer/i.test(l)) || lines[1] || '';
        summary = `• Candidate: ${doc.profile.name}${doc.profile.email ? ` (${doc.profile.email})` : ''} — ${doc.profile.headline}\n• Skills (${doc.profile.skills.length}): ${skills}${topHighlight ? `\n• Highlight: ${topHighlight.slice(0, 120)}` : ''}`;
      } else if (textSample) {
        const sentences = textSample.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 3);
        summary = `• ${kindDesc}\n• ${sentences.join(' ').slice(0, 220)}`;
      } else {
        summary = `• ${kindDesc} ready in view.\n• Ask me to summarize or point inside it.`;
      }
    }

    doc.aiEngine = sourceTag;
    doc.summary = summary;
    this.activeDocument = doc;
    return summary;
  }

  _findDocumentFocusPoint(doc, query) {
    const q = cleanActionQuery(query);
    if (!q || !doc) return null;

    if (Array.isArray(doc.regions) && doc.regions.length) {
      const matched = doc.regions.find((r) => (r.label || '').toLowerCase().includes(q));
      if (matched) return { xRatio: matched.xRatio, yRatio: matched.yRatio, label: matched.label };
    }
    if (doc.text) {
      const idx = doc.text.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const ratio = Math.max(0.15, Math.min(0.88, idx / Math.max(1, doc.text.length)));
        return { xRatio: 0.5, yRatio: ratio, label: doc.text.slice(idx, idx + 36).split('\n')[0] };
      }
    }
    return null;
  }

  async _handleDocumentCommand(text, profile) {
    const doc = this.activeDocument;
    if (!doc) return null;
    const lower = text.toLowerCase();

    const wantsTypeFromDoc = /\b(type|write|draft|reply|send|fill)\b/i.test(lower) && /\b(pdf|doc|document|file|image|photo|resume|this|it|summary)\b/i.test(lower);
    const wantsJumpInside = this.overlay.docMode && /\b(jump|hop|point|find|look\s+at)\b/i.test(lower);
    const mentionsDoc = /\b(pdf|doc|document|file|image|photo|pic|attachment|resume|ocr|caption)\b/i.test(lower);
    const isDocQuestion = /\b(summariz|summary|explain|extract|analy[sz]e|bullet|highlights|what'?s in|what does it say|read(?:\s+text)?|key points|takeaway|skills|experience|rewrite|describe|wearing|color)\b/i.test(lower);

    if (!mentionsDoc && !isDocQuestion && !wantsJumpInside) return null;

    // Jump/point inside the open image or PDF if user targets text or a focus region
    if (this.overlay.docMode && wantsJumpInside && !wantsTypeFromDoc) {
      const spot = this._findDocumentFocusPoint(doc, text);
      if (spot) {
        await this.overlay.jumpInsideDocument?.(spot.xRatio, spot.yRatio, spot.label.slice(0, 28));
        return `Found "${spot.label}" inside ${doc.fileName}.`;
      }
      await this.overlay.jumpInsideDocument?.(0.5, 0.52, 'checking!');
      if (/\b(jump|hop)\b/i.test(lower)) {
        return `Hopped onto ${doc.fileName}.`;
      }
    }

    // If user wants to fill the current page form using the uploaded PDF profile
    if (/\bfill\b/i.test(lower) && (profile || doc.profile)) {
      return this.executeCheckpointStep(doc.profile || profile);
    }

    const excerpt = (doc.text || '').replace(/\s+/g, ' ').trim().slice(0, 3500);

    // Multimodal vision answer for image uploads
    if (doc.kind === 'image' && (doc.compactDataUrl || doc.imageUrl) && !wantsTypeFromDoc) {
      if (this.overlay.docMode) {
        await this.overlay.jumpInsideDocument?.(0.68, 0.72);
      }
      try {
        const vRes = await Promise.race([
          chrome.runtime.sendMessage({
            type: 'PAWPLY_ANALYZE_IMAGE_AI',
            payload: {
              imageDataUrl: doc.compactDataUrl || doc.imageUrl,
              prompt: `Answer concisely based on this image (transcribe text verbatim if asked for text): ${text}`
            }
          }).catch(() => null),
          new Promise((r) => setTimeout(() => r(null), 2600))
        ]);
        if (vRes?.text) return vRes.text.trim();
      } catch (_) {}

      if (/\b(read|text|ocr|words|say|extract)\b/i.test(lower)) {
        return doc.text
          ? `Text spotted in ${doc.fileName}: "${doc.text.slice(0, 320)}"`
          : `No readable text blocks detected on "${doc.fileName}" (${doc.visualDesc || 'photo/graphic'}). Enable Chrome Prompt AI Vision for full scene reading.`;
      }
      if (doc.visualDesc) {
        return `${doc.visualDesc}${doc.text ? `\nText: "${doc.text.slice(0, 180)}"` : ''}`;
      }
    }

    // Ask local LLM to answer or generate text from the uploaded document
    let aiResult = null;
    try {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2600));
      const ask = chrome.runtime.sendMessage({
        type: 'PAWPLY_RUN_CHAT_PROMPT',
        payload: {
          systemPrompt: wantsTypeFromDoc
            ? 'Write a concise ready-to-send message/reply based on the user request and document. Return ONLY the text to type, nothing else.'
            : 'Answer the user clearly in 2-3 short lines based strictly on the uploaded document/image context (plain text, no emojis).',
          userPrompt: `File: ${doc.fileName}\nSummary: ${doc.summary || ''}\nVisual: ${doc.visualDesc || ''}\nContent:\n${excerpt || '(no embedded text)'}\n\nRequest: ${text}`,
          maxTokens: 140,
          preferLLM: true
        }
      }).catch(() => null);
      const res = await Promise.race([ask, timeout]);
      if (res?.text) aiResult = res.text.trim();
    } catch (_) {}

    if (wantsTypeFromDoc) {
      const draft = aiResult || (doc.profile
        ? `Hi! Sharing ${doc.fileName}: ${doc.profile.headline} (${(doc.profile.skills || []).slice(0, 5).join(', ')}).`
        : (excerpt ? excerpt.slice(0, 140) : `Sharing ${doc.fileName}${doc.visualDesc ? ` — ${doc.visualDesc}` : ''}`));
      return this._executeTypeIntent(text, this.getMap(), draft);
    }

    if (this.overlay.docMode && !this.overlay.docScanning) {
      await this.overlay.jumpInsideDocument?.(0.65, 0.78);
    }

    if (aiResult) return aiResult;
    if (doc.profile && /\b(skill|profile|name|experience|who)\b/i.test(lower)) {
      return `${doc.profile.name} — ${doc.profile.headline}\nSkills: ${(doc.profile.skills || []).join(', ') || 'none listed'}`;
    }
    if (excerpt) {
      const sentences = excerpt.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ');
      return `From ${doc.fileName}: ${sentences.slice(0, 260)}`;
    }
    return doc.summary || `Active file: ${doc.fileName}.`;
  }

  _findScrollTarget() {
    if (this.overlay.docMode && this.overlay.docStageEl) {
      const ds = this.overlay.docStageEl;
      if (ds.scrollHeight - ds.clientHeight > 16) return ds;
    }

    const candidates = [
      document.querySelector('[data-list-id="chat-messages"]')?.parentElement,
      document.querySelector('[class*="messagesWrapper" i] [class*="scroller" i]'),
      document.querySelector('main [class*="scroller" i]'),
      document.querySelector('main'),
      document.querySelector('[role="main"]'),
      document.scrollingElement || document.documentElement
    ].filter(Boolean);

    let best = document.scrollingElement || document.documentElement;
    let maxRoom = 0;
    for (const el of candidates) {
      const style = window.getComputedStyle(el);
      const canScrollY = (el === document.scrollingElement || el === document.documentElement || el === document.body)
        ? true
        : (style.overflowY === 'auto' || style.overflowY === 'scroll');
      if (!canScrollY) continue;
      const room = el.scrollHeight - el.clientHeight;
      if (room > maxRoom + 40) {
        maxRoom = room;
        best = el;
      }
    }
    return best;
  }

  async _downloadImageTarget(pick) {
    if (!pick?.src) return 'No downloadable picture visible right here.';
    if (pick.el) {
      await this.overlay.jumpToElement(pick.el, { hoverOnly: true, allowScroll: false, bubble: 'saving pic!' });
    }
    const extMatch = pick.src.match(/\.(png|jpe?g|webp|gif)(?:[?#]|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const rawName = (pick.alt || pick.label || 'furrypals-pic').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'furrypals-pic';
    const filename = `${rawName}.${ext}`;

    let res = await this._sendRuntime({
      type: 'PAWPLY_DOWNLOAD_IMAGE',
      payload: { url: pick.src, filename }
    }, 1500);
    if (!res?.ok && pick.fallbackSrc) {
      res = await this._sendRuntime({
        type: 'PAWPLY_DOWNLOAD_IMAGE',
        payload: { url: pick.fallbackSrc, filename }
      }, 1500);
    }
    if (res?.ok) {
      await awardQuestXP(8, 'actionsCount', 'Saved image');
      return `+8 XP! Saved "${filename}" cleanly!`;
    }

    try {
      const a = document.createElement('a');
      a.href = pick.src;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return `Triggered save for "${filename}".`;
    } catch (_) {
      return 'Could not download this protected image URL directly.';
    }
  }

  async saveProminentImage() {
    const res = getContextualImageOptions(document, window.location.href, this.overlay?.mouse, this.overlay?.host);
    if (res.exact) return this._downloadImageTarget(res.exact);
    if (res.ambiguous) {
      this.pendingClarification = { ...res, createdAt: Date.now() };
      this.overlay.dock?.openClarificationPanel?.(this.pendingClarification);
      return res.prompt;
    }
    return 'No downloadable thumbnail or picture visible right here.';
  }

  async resolveClarificationChoice(inputOrIndex) {
    const pending = this.pendingClarification;
    if (!pending) return '';
    this.pendingClarification = null;

    if (typeof inputOrIndex === 'number') {
      const opt = pending.options?.[inputOrIndex];
      if (!opt) return 'Invalid option.';
      if (pending.kind === 'save_image') return this._downloadImageTarget(opt);
      if (pending.kind === 'subscribe' && opt.href) {
        await this._sendRuntime({
          type: 'PAWPLY_OPEN_URL',
          payload: {
            url: opt.href,
            newTab: false,
            pendingSteps: [{ kind: 'wait', ms: 1200 }, { kind: 'skill_trigger', actionId: 'engage_cta' }],
            priorResults: [`Opening ${opt.label} to subscribe`],
            totalSteps: 2
          }
        }, 1200);
        return `Opening ${opt.label}'s channel to subscribe...`;
      }
      if (opt.el) dispatchRealClick(opt.el);
      return `Selected "${opt.label}".`;
    }

    const raw = String(inputOrIndex || '').trim();
    const lower = raw.toLowerCase();
    if (/^(?:cancel|nevermind|never mind|stop|forget it|none)$/i.test(lower)) {
      return 'Cancelled.';
    }
    if (pending.kind === 'search_prompt') {
      return this._executeTypeIntent(`search ${raw}`, this.getMap(), raw, { pressEnter: true });
    }

    // Parse ordinal or number ("1", "number 2", "second one", "third")
    const ordMap = { first: 0, one: 0, second: 1, two: 1, third: 2, three: 2, fourth: 3, four: 3 };
    let idx = -1;
    const numM = lower.match(/\b([1-4])\b/);
    if (numM) idx = parseInt(numM[1], 10) - 1;
    else {
      for (const [k, v] of Object.entries(ordMap)) {
        if (new RegExp(`\\b${k}\\b`).test(lower)) { idx = v; break; }
      }
    }
    if (idx < 0 && pending.options?.length) {
      idx = pending.options.findIndex((o) => o.label.toLowerCase().includes(lower) || lower.includes(o.label.toLowerCase().split(' ')[0]));
    }
    if (idx >= 0 && pending.options?.[idx]) {
      return this.resolveClarificationChoiceFromOption(pending, pending.options[idx]);
    }
    if (pending.kind === 'subscribe') {
      return this.executeStoryAction('engage_cta', null, { targetName: raw });
    }
    return `Could not match "${raw}" — try picking 1–${pending.options?.length || 4} or repeating cleanly.`;
  }

  async resolveClarificationChoiceFromOption(pending, opt) {
    if (pending.kind === 'save_image') return this._downloadImageTarget(opt);
    if (pending.kind === 'subscribe' && opt.href) {
      await this._sendRuntime({
        type: 'PAWPLY_OPEN_URL',
        payload: {
          url: opt.href,
          newTab: false,
          pendingSteps: [{ kind: 'wait', ms: 1200 }, { kind: 'skill_trigger', actionId: 'engage_cta' }],
          priorResults: [`Opening ${opt.label} to subscribe`],
          totalSteps: 2
        }
      }, 1200);
      return `Opening ${opt.label}'s channel to subscribe...`;
    }
    if (opt.el) dispatchRealClick(opt.el);
    return `Selected "${opt.label}".`;
  }

  async _executeScrollCommand(text, map) {
    const lower = text.toLowerCase();
    const scroller = this._findScrollTarget();
    const step = Math.round((window.innerHeight || 800) * 0.65);

    if (/\b(top|start|beginning)\b/.test(lower)) {
      scroller.scrollTo?.({ top: 0, behavior: 'smooth' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      this.overlay.spawnParticle?.('✦', '#38bdf8');
      return 'Scrolled to the top.';
    }
    if (/\b(bottom|end)\b/.test(lower)) {
      const targetY = scroller.scrollHeight || document.body.scrollHeight;
      scroller.scrollTo?.({ top: targetY, behavior: 'smooth' });
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      this.overlay.spawnParticle?.('✦', '#38bdf8');
      return 'Scrolled to the bottom.';
    }
    if (/\b(up|above|higher)\b/.test(lower)) {
      if (scroller === document.scrollingElement || scroller === document.documentElement) {
        window.scrollBy({ top: -step, behavior: 'smooth' });
      } else {
        scroller.scrollBy({ top: -step, behavior: 'smooth' });
      }
      this.overlay.spawnParticle?.('✦', '#38bdf8');
      return 'Scrolled up.';
    }

    // "scroll to <section>"
    const toMatch = lower.match(/\bscroll\s+(?:to|down\s+to|over\s+to)\s+(.+)$/i);
    if (toMatch) {
      const query = toMatch[1].trim();
      const target = findBestIntentTarget(map, query, { ignoreHost: this.overlay.host });
      if (target?.el) {
        target.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await new Promise((r) => setTimeout(r, 360));
        await this.overlay.jumpToElement(target.el, { bubble: 'here!' });
        return `Scrolled to "${target.label || query}".`;
      }
    }

    // Default: "scroll" or "scroll down" / "page down"
    if (scroller === document.scrollingElement || scroller === document.documentElement) {
      window.scrollBy({ top: step, behavior: 'smooth' });
    } else {
      scroller.scrollBy({ top: step, behavior: 'smooth' });
    }
    this.overlay.spawnParticle?.('✦', '#38bdf8');
    return 'Scrolled down.';
  }

  async _answerChatOrPage(text, map, { wantsPageRead = false } = {}) {
    const world = this.getWorld(true);
    const analysis = world.analysis || readAndAnalyzeScreen(map, this.overlay.host);
    const { screen, latestMessages, rankedPoints, primaryActions, analysisText } = analysis;
    const zonesText = world.zoneDescriptions?.length ? world.zoneDescriptions.join(' | ') : '';
    const docNote = this.activeDocument ? ` Uploaded file: "${this.activeDocument.fileName}".` : '';
    const highlights = [...screen.headings, ...screen.visibleTopics].filter(Boolean).slice(0, 5);
    const lower = text.toLowerCase().trim();
    const nearby = highlights.slice(0, 3).join(', ');

    // 1. Instant grounded responses for greetings & UI exploration
    if (/^(hi|hey|hello|yo|sup|hola|hiya|heya|good\s+(morning|afternoon|evening)|how\s+are\s+you|what'?s\s+up)[!?.~\s]*$/i.test(lower)) {
      if (world.videos?.length) {
        const v = world.videos[0];
        return `Hey! On ${screen.where} — watching "${v.title || 'video'}" (${v.paused ? 'paused' : 'playing'}).`;
      }
      if (latestMessages.length > 0) {
        return `Hey! On ${screen.where} — last message says: "${latestMessages[latestMessages.length - 1].slice(0, 90)}"`;
      }
      return nearby
        ? `Hey! Hanging out on ${screen.where} [${screen.siteCategory}] — seeing ${nearby}.`
        : `Hey! Hanging out on ${screen.where} [${screen.siteCategory}].`;
    }

    if (/\b(what\s+(?:buttons|elements|controls|inputs|fields|links)|what\s+can\s+i\s+(?:click|do|press)|list\s+(?:buttons|elements|inputs)|elements\s+here)\b/i.test(lower)) {
      const siteMap = describeSiteMap(world.intentMap || map, screen);
      const summary = siteMap.regionSummaries.slice(0, 3).join(' | ');
      const hoverHint = world.hoverZones?.length ? ` Hover areas: ${world.hoverZones.map((h) => h.label).join('; ')}.` : '';
      return `${summary || `${screen.where} (${screen.siteCategory}): ${screen.purposeSummary}.`}${hoverHint}`;
    }

    if (wantsPageRead || /\b(where am i|where are we|what\s+(?:site|website|app|page)\s+is\s+this|what'?s\s+(?:this|going\s+on)|what\s+does\s+this\s+(?:site|page)\s+do|read\s+(?:this|screen|chat|messages)|what\s+(?:did|are)\s+they\s+say|analy[sz]e\s+(?:this|screen|page)|explain\s+layout)\b/i.test(lower)) {
      return zonesText ? `${screen.where} (${screen.siteCategory}) — ${zonesText}` : analysisText;
    }

    // 2. Local AI conversational/analytical answer (strictly stripped of any system-prompt echoes)
    const contextFact = zonesText
      || (latestMessages.length
        ? `Messages: ${latestMessages.slice(-3).join(' | ')}`
        : (rankedPoints.length ? `Key text: ${rankedPoints.slice(0, 2).join(' | ')}` : screen.mainSnippet.slice(0, 220)));

    let aiNote = null;
    try {
      const sysPrompt = `Answer briefly in 1-2 natural sentences as the user's on-screen ${this.overlay.settings.species} assistant.`;
      const usrPrompt = `App: ${screen.where} (${screen.siteCategory}). ${contextFact}${docNote}\nQuestion: "${text}"`;
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 1600));
      const ask = this._sendRuntime({
        type: 'PAWPLY_RUN_CHAT_PROMPT',
        payload: {
          systemPrompt: sysPrompt,
          userPrompt: usrPrompt,
          maxTokens: 90,
          preferLLM: true
        }
      }, 1600);
      const res = await Promise.race([ask, timeout]);
      aiNote = sanitizeLLMResponse(res?.text, sysPrompt, usrPrompt);
    } catch (_) {}

    if (aiNote) return aiNote;

    if (zonesText) {
      return `${screen.where}: ${zonesText}`;
    }
    if (latestMessages.length > 0) {
      return `On ${screen.where}, the latest chat says: "${latestMessages[latestMessages.length - 1].slice(0, 120)}".${primaryActions.length ? ` (Actions: ${primaryActions.slice(0, 3).join(', ')})` : ''}`;
    }
    return analysisText;
  }

  _splitSteps(rawText) {
    return parseAndBifurcateTask(rawText, window.location?.hostname || '').steps;
  }

  _classifyTurn(text, map) {
    const lower = String(text || '').toLowerCase().trim();
    const ACTION_VERB_RE = /\b(click|tap|press|hover|open|go\s+to|goto|visit|launch|navigate|browse|hit|select|choose|pick|jump\s+to|hop\s+to|type|write|enter|say|reply|send|text|dm|tell|search|find|google|scroll|page\s+(?:down|up)|close|dismiss|cancel|minimize|apply|fill|submit|go\s+back|go\s+forward|refresh|reload|wait|like|upvote|heart|react|follow|subscribe|connect|accept|decline|bookmark|save|star|share|repost|retweet|play|pause|mute|unmute|fullscreen|stop|resume|skip|rewind|download|upload|attach|copy|toggle|switch|enable|disable|sign\s*(?:in|up|out)|log\s*(?:in|out)|register|create|compose|message|comment|post|tweet|reset|clear|delete|remove|filter|sort|expand|collapse|spin|flip|dance|portal|teleport|sit\s+on\s+dock|come\s+here|show\s+boxes|hide\s+boxes|reset\s+checkpoints|chill|parkour|match|score|roast)\b/i;

    if (/^(hi|hey|hello|yo|sup|hola|hiya|heya|thanks|thank\s+you|ty|thx|lol|haha|nice|cool|awesome|great|how\s+are\s+you|what'?s\s+up|who\s+are\s+you|help|what\s+can\s+you\s+do)[!?.~\s]*$/i.test(lower)) {
      return 'chat';
    }

    const parsed = parseAndBifurcateTask(text, window.location?.hostname || '');
    if (parsed.isMultiStep) return 'task';

    const onlyStep = parsed.steps[0];
    if (onlyStep && ['open_url', 'web_search', 'wait', 'history', 'scroll', 'hover', 'doc_viewer', 'builtin', 'type', 'skill', 'save_image', 'career_mode', 'voice_control', 'skill_trigger'].includes(onlyStep.kind)) {
      return 'task';
    }
    if (ACTION_VERB_RE.test(lower) || /\bsaying\b/i.test(lower)) return 'task';

    if (!/\?$/.test(lower) && onlyStep?.kind !== 'question') {
      const matched = findBestIntentTarget(map, text, { ignoreHost: this.overlay.host });
      if (matched && (matched._score || 0) >= 48) {
        return 'task';
      }
    }
    return 'chat';
  }

  async _waitForTarget(query, { timeoutMs = 2400, allowClose = false, preferredKind = null, minScore = 16 } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() <= deadline) {
      const map = this.getMap();
      const target = findBestIntentTarget(map, query, { ignoreHost: this.overlay.host, allowClose, preferredKind });
      if (target && (target._score || 0) >= minScore) {
        return { map, target };
      }
      await new Promise((r) => setTimeout(r, 240));
    }
    return { map: this.getMap(), target: null };
  }

  async _executeSingleTaskStep(stepInput, profile, context = {}) {
    const step = (stepInput && typeof stepInput === 'object' && stepInput.kind)
      ? stepInput
      : classifyStep(String(stepInput || ''), window.location?.hostname || '');
    const text = step.raw || '';
    const lower = text.toLowerCase().trim();
    if (!lower) return { ok: true, msg: '' };

    // Optional conditional branch evaluation ("if <cond> then <action>")
    if (step.condition) {
      const condMap = this.getMap();
      const condNode = findBestIntentTarget(condMap, step.condition, { ignoreHost: this.overlay.host, allowClose: true });
      const bodyMatch = (document.body?.innerText || '').toLowerCase().includes(step.condition.toLowerCase());
      if (!condNode && !bodyMatch) {
        return { ok: true, skipped: true, msg: `Skipped (no "${step.condition}" found)` };
      }
    }

    const wrapOptional = (res) => {
      if (!res.ok && step.optional) {
        return { ok: true, skipped: true, msg: `Skipped optional "${step.raw}"` };
      }
      return res;
    };

    // 1. Goal-oriented Procedural Skills (e.g. find_jobs)
    if (step.kind === 'skill') {
      return executeSkillStep(step, this);
    }

    // 2. Wait steps ("wait 2s", "wait for apply button")
    if (step.kind === 'wait') {
      if (step.waitForQuery) {
        this.overlay.spawnBubble?.(`waiting for ${step.waitForQuery}...`, { duration: 1800 });
        const { target } = await this._waitForTarget(step.waitForQuery, { timeoutMs: step.ms || 3500, allowClose: true });
        if (!target) return wrapOptional({ ok: false, msg: `Timed out waiting for "${step.waitForQuery}".` });
        return { ok: true, msg: `Found "${target.label || step.waitForQuery}".` };
      }
      await new Promise((r) => setTimeout(r, step.ms || 1000));
      return { ok: true, msg: `Waited ${Math.round((step.ms || 1000) / 100) / 10}s.` };
    }

    // 2. External Website Opening & Direct Web Searches
    if (step.kind === 'open_url' || step.kind === 'web_search') {
      if (step.alreadyHere && !step.newTab) {
        return { ok: true, msg: `Already on ${step.name}.` };
      }
      const label = step.kind === 'web_search' ? `Searching ${step.engine}` : `Opening ${step.name}`;
      this.overlay.spawnBubble?.(`${label}...`, { duration: 2200 });
      const res = await this._sendRuntime({
        type: 'PAWPLY_OPEN_URL',
        payload: {
          url: step.url,
          newTab: !!step.newTab,
          pendingSteps: context.remainingSteps || [],
          priorResults: [...(context.priorResults || []), label],
          totalSteps: context.totalSteps || 1
        }
      }, 1400);

      if (!res?.ok) {
        // Direct fallback if background tab update failed
        if (step.newTab) window.open(step.url, '_blank', 'noopener');
        else window.location.href = step.url;
      }
      return {
        ok: true,
        navigated: true,
        msg: step.kind === 'web_search'
          ? `Searching ${step.engine} for "${step.query}"${step.newTab ? ' in new tab' : ''}...`
          : `Opened ${step.name}${step.newTab ? ' in a new tab' : ''}...`
      };
    }

    // 3. Question / inspection inside a multi-step flow
    if (step.kind === 'question') {
      const ans = await this._answerChatOrPage(text, this.getMap(), { wantsPageRead: true });
      return { ok: true, msg: ans };
    }

    // 4. Document preview, browser history, scroll
    if (step.kind === 'doc_viewer') {
      if (step.action === 'close') {
        this.overlay.exitDocumentScanMode?.();
        return { ok: true, msg: 'Closed the document preview.' };
      }
      if (!this.activeDocument) return wrapOptional({ ok: false, msg: 'Drop a PDF, image, or document onto the bar first.' });
      await this.overlay.enterDocumentScanMode?.(this.activeDocument, { scanning: false });
      return { ok: true, msg: `Opened ${this.activeDocument.fileName}.` };
    }

    if (step.kind === 'hover') {
      const world = this.getWorld(true);
      const q = (step.target || '').toLowerCase();
      let hoverEl = null;
      let hoverDesc = step.target || 'element';
      if (/\b(video|player|controls)\b/.test(q) && world.videos?.length) {
        hoverEl = world.videos[0].containerEl;
        hoverDesc = 'video player';
      } else if (/\b(message|chat|last)\b/.test(q) && world.chatMessages?.length) {
        const msgRow = world.chatMessages[world.chatMessages.length - 1];
        hoverEl = msgRow.el;
        hoverDesc = msgRow.author ? `${msgRow.author}'s message` : 'latest message';
      } else {
        const match = findBestIntentTarget(world.intentMap, step.target || text, { ignoreHost: this.overlay.host, allowClose: true });
        hoverEl = match?.hoverContainer || match?.el || world.hoverZones?.[0]?.el || null;
        if (match?.label) hoverDesc = match.label;
      }
      if (!hoverEl) return wrapOptional({ ok: false, msg: `Couldn't find "${hoverDesc}" to hover.` });
      await this.overlay.jumpToElement(hoverEl, { hoverOnly: true, bubble: 'peeking' });
      triggerHoverOnElement(hoverEl);
      await new Promise((r) => setTimeout(r, 150));
      return { ok: true, msg: `Hovered "${hoverDesc}" — revealed controls.` };
    }

    // Video player awareness & hover-to-reveal playback controls
    if (/^(?:play|pause|resume|mute|unmute|fullscreen|skip|rewind)(?:\s+(?:the\s+)?(?:video|player|media|sound|audio))?$/i.test(lower)) {
      const world = this.getWorld(true);
      const vZone = world.videos?.[0];
      if (vZone?.videoEl) {
        triggerHoverOnElement(vZone.containerEl);
        await this.overlay.jumpToElement(vZone.containerEl, { hoverOnly: true, bubble: lower.split(' ')[0] });
        await new Promise((r) => setTimeout(r, 120));
        const vid = vZone.videoEl;
        if (/\bmute\b/.test(lower)) { vid.muted = true; return { ok: true, msg: 'Muted video.' }; }
        if (/\bunmute\b/.test(lower)) { vid.muted = false; return { ok: true, msg: 'Unmuted video.' }; }
        if (/\bfullscreen\b/.test(lower)) { vid.requestFullscreen?.().catch(() => {}); return { ok: true, msg: 'Toggled fullscreen.' }; }
        if (/\bskip\b/.test(lower)) { vid.currentTime += 10; return { ok: true, msg: 'Skipped forward 10s.' }; }
        if (/\brewind\b/.test(lower)) { vid.currentTime = Math.max(0, vid.currentTime - 10); return { ok: true, msg: 'Rewound 10s.' }; }
        if (/\bpause\b/.test(lower) || (!/\b(play|resume)\b/.test(lower) && !vid.paused)) {
          vid.pause();
          return { ok: true, msg: `Paused "${vZone.title || 'video'}".` };
        }
        await vid.play().catch(() => {});
        return { ok: true, msg: `Playing "${vZone.title || 'video'}".` };
      }
    }

    if (step.kind === 'save_image') {
      const msg = await this.saveProminentImage();
      return { ok: true, msg };
    }
    if (step.kind === 'career_mode') {
      const cur = Boolean(this.overlay.settings?.careerMode);
      if (cur !== step.enable) {
        const msg = await this.executeStoryAction('toggle_career_mode', profile);
        return { ok: true, msg };
      }
      return { ok: true, msg: `Career Mode is already ${step.enable ? 'ON' : 'OFF'}.` };
    }
    if (step.kind === 'voice_control') {
      if (!step.enable) this.overlay.dock?.stopVoiceCommands?.();
      return { ok: true, msg: 'Voice commands paused.' };
    }
    if (step.kind === 'skill_trigger') {
      const msg = await this.executeStoryAction(step.actionId, profile, { targetName: step.targetName || '' });
      return { ok: true, msg };
    }
    if (step.kind === 'scroll') {
      const msg = await this._executeScrollCommand(text, this.getMap());
      return { ok: true, msg };
    }
    if (step.kind === 'history') {
      if (step.dir === 'back') { window.history.back(); return { ok: true, msg: 'Went back.' }; }
      if (step.dir === 'forward') { window.history.forward(); return { ok: true, msg: 'Went forward.' }; }
      setTimeout(() => window.location.reload(), 250);
      return { ok: true, navigated: true, msg: 'Refreshing page...' };
    }

    // 5. Pet animations, debug tools, resume & checkpoints
    if (/^(spin|do a flip|flip|dance|celebrate)[!.\s]*$/i.test(lower)) {
      this.overlay.rig.triggerSpin(1.0);
      this.overlay.handleExternalCommand?.('CELEBRATE', { text: 'wheee!' });
      return { ok: true, msg: 'Wheee!' };
    }
    if (/^(portal|teleport|walk through portal|hop portal)$/i.test(lower)) {
      this.overlay.walkThroughSidePortal?.();
      return { ok: true, msg: 'Hopped through a portal!' };
    }
    if (/^(come here|sit on dock|dock|rest)$/i.test(lower)) {
      await this.overlay.jumpToPerch();
      return { ok: true, msg: 'Right here!' };
    }
    if (/^(show|debug)\s*(boxes|bounds|intents|map)/.test(lower) || lower === 'boxes on') {
      this.showBoxes = true;
      this.overlay.renderIntentBoxes(this.getMap());
      return { ok: true, msg: `Showing ${this.getMap().length} DOM intent boxes.` };
    }
    if (/^(hide|clear)\s*(boxes|bounds|intents|map)/.test(lower) || lower === 'boxes off') {
      this.showBoxes = false;
      this.overlay.renderIntentBoxes([]);
      return { ok: true, msg: 'Hidden DOM intent boxes.' };
    }
    if (lower === 'reset checkpoints' || lower === 'clear checkpoints') {
      clearDomCheckpoints();
      return { ok: true, msg: 'Cleared DOM checkpoints.' };
    }
    if (lower === 'chill' || lower.includes('chill mode') || lower.includes('sit down')) {
      this.overlay.updateSettings({ mode: 'chill' });
      return { ok: true, msg: 'Switched to chill mode.' };
    }
    if (lower === 'parkour' || lower.includes('parkour mode') || lower.includes('jump around')) {
      this.overlay.updateSettings({ mode: 'parkour' });
      return { ok: true, msg: 'Switched to parkour mode.' };
    }

    if (/\b(match|score|jd|fit)\b/.test(lower)) {
      const activeProf = profile || this.activeDocument?.profile;
      if (!activeProf) return wrapOptional({ ok: false, msg: 'Drop a PDF resume onto the bar first so I can score your match.' });
      const pageText = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 6000);
      const res = await scoreJobMatch(activeProf, pageText);
      const parts = [`Match: ${res.score}% — ${res.verdict}`];
      if (res.matchedSkills.length) parts.push(`Matched: ${res.matchedSkills.slice(0, 6).join(', ')}`);
      if (res.missingSkills.length) parts.push(`Missing: ${res.missingSkills.slice(0, 5).join(', ')}`);
      return { ok: true, msg: parts.join('\n') };
    }
    if (/\b(roast|improve|better|fix resume|review resume)\b/.test(lower)) {
      const activeProf = profile || this.activeDocument?.profile;
      if (!activeProf) return wrapOptional({ ok: false, msg: 'Drop a PDF resume onto the bar first.' });
      const r = await roastAndImproveResume(activeProf);
      return { ok: true, msg: [`"${r.quips[0]}"`, ...r.issues.map((i) => `- ${i}`)].join('\n') };
    }

    if (/\b(checkpoint|checkpoints|status|scan dom)\b/.test(lower)) {
      const { cp } = this.getCheckpoints();
      return { ok: true, msg: `Stage: ${cp.stage} | Next: ${cp.nextActionLabel} (${cp.counts.buttons} buttons, ${cp.counts.inputs} inputs).` };
    }
    if (/^(apply|auto apply|fill form|submit|next step|run)$/i.test(lower) || /\b(apply to this|fill form)\b/i.test(lower)) {
      const msg = await this.executeCheckpointStep(profile || this.activeDocument?.profile);
      return { ok: true, msg };
    }

    if (this.overlay.docMode && /^(?:close|minimize|dismiss|exit|hide)(?:\s+(?:this|viewer|preview|window))?$/i.test(lower)) {
      this.overlay.exitDocumentScanMode?.();
      return { ok: true, msg: 'Closed the viewer.' };
    }

    if (this.activeDocument && (this.overlay.docMode || /\b(pdf|doc|document|resume|file|image)\b/i.test(lower))) {
      const docReply = await this._handleDocumentCommand(text, profile);
      if (docReply) return { ok: true, msg: docReply };
    }

    let map = this.getMap();
    const wantsSearch = !!step.wantsSearch || /\b(search|find|lookup|query)\b/i.test(lower);
    const wantsType = step.kind === 'type' || /\b(type|write|enter|say|reply|send|fill)\b/i.test(lower) || /\bsaying\b/i.test(lower) || wantsSearch;
    const isJumpOnly = !!step.jumpOnly || /\b(jump to|hop to)\b/i.test(lower);
    const allowClose = !!step.allowClose || /\b(close|cancel|dismiss|exit|minimize)\b/i.test(lower);
    const pressEnter = !!step.pressEnter || wantsSearch;

    // Wait briefly if running in a resumed/multi-step sequence and inputs/targets are still hydrating
    if (context.waitForHydrate) {
      if (wantsType) {
        const deadline = Date.now() + 2600;
        while (Date.now() < deadline && !map.some((n) => n.kind === 'input' || n.intent.startsWith('input_') || n.intent === 'search_input')) {
          await new Promise((r) => setTimeout(r, 250));
          map = this.getMap();
        }
      } else {
        const waited = await this._waitForTarget(text, { timeoutMs: 2400, allowClose, minScore: 20 });
        if (waited.map) map = waited.map;
      }
    }

    // 6. Instant algorithmic UI action (< 5ms)
    if (wantsType) {
      const msg = await this._executeTypeIntent(text, map, step.searchQueryOverride || null, { pressEnter });
      if (!msg.startsWith('Couldn\'t')) return { ok: true, msg };
    }

    const target = findBestIntentTarget(map, text, { ignoreHost: this.overlay.host, allowClose });
    if (target && (target._score || 0) >= 28) {
      return this._clickNode(target, text, context, isJumpOnly);
    }

    // 7. LLM semantic fallback only when algorithmic confidence is low or ambiguous
    const llmPlan = await this._planActionWithLLM(text, map);
    if (llmPlan && llmPlan.node && (llmPlan.node.intent !== 'close' || allowClose)) {
      if (llmPlan.action === 'type' || wantsType) {
        const parsed = this._extractMessageAndTarget(text);
        const safeText = step.searchQueryOverride || parsed.message || llmPlan.text || 'hey';
        if ((llmPlan.node.kind === 'input' || llmPlan.node.intent.startsWith('input_')) && (wantsSearch || llmPlan.node.intent !== 'search_input')) {
          await this.overlay.barkTypeInto(llmPlan.node.el, safeText, 'typing...', { pressEnter });
          return { ok: true, msg: `Typed "${safeText}" into ${llmPlan.node.contextLabel || llmPlan.node.label || 'box'}` };
        }
        const msg = await this._executeTypeIntent(text, map, safeText, { pressEnter });
        return wrapOptional({ ok: !msg.startsWith('Couldn\'t'), msg });
      }
      if (llmPlan.action === 'click') {
        return this._clickNode(llmPlan.node, text, context, false);
      }
    }

    if (target) {
      return this._clickNode(target, text, context, isJumpOnly);
    }
    return wrapOptional({ ok: false, msg: `Couldn't find "${cleanActionQuery(text) || text}" visible here.` });
  }

  async _clickNode(target, rawText, context = {}, jumpOnly = false) {
    const label = target.label || cleanActionQuery(rawText);
    if (target.hoverReveal && target.hoverContainer) {
      triggerHoverOnElement(target.hoverContainer);
      await new Promise((r) => setTimeout(r, 140));
    }
    if (context.remainingSteps?.length && !jumpOnly) {
      await this._sendRuntime({
        type: 'PAWPLY_SAVE_WORKFLOW',
        payload: {
          pendingSteps: context.remainingSteps,
          priorResults: [...(context.priorResults || []), `Clicked "${label}"`],
          totalSteps: context.totalSteps || 1
        }
      }, 650);
    }
    await this.overlay.jumpToElement(target.el, {
      clickOnLand: false,
      allowScroll: true,
      bubble: jumpOnly ? 'landed' : 'boop'
    });
    if (!jumpOnly && document.contains(target.el)) {
      dispatchRealClick(target.el);
    }
    const purposeNote = !jumpOnly && target.purpose && target.purpose !== 'trigger action' ? ` (${target.purpose})` : '';
    return {
      ok: true,
      msg: jumpOnly ? `Jumped onto "${target.label}"` : `Clicked "${label}"${purposeNote}`
    };
  }

  async executeWorkflowSteps(steps, profile, { priorResults = [], totalSteps = null, waitForHydrate = false } = {}) {
    const total = totalSteps || (priorResults.length + steps.length);
    const results = [...priorResults];

    for (let i = 0; i < steps.length; i++) {
      const remainingSteps = steps.slice(i + 1);
      const stepNum = priorResults.length + i + 1;
      if (total > 1) {
        this.overlay.spawnBubble?.(`Step ${stepNum}/${total}: ${steps[i].raw || steps[i]}`, { duration: 1600 });
      }

      const res = await this._executeSingleTaskStep(steps[i], profile, {
        remainingSteps,
        priorResults: results,
        totalSteps: total,
        waitForHydrate: waitForHydrate || i > 0
      });

      if (res.msg) results.push(res.msg);
      if (res.navigated) {
        // Navigation or new-tab workflow handoff occurred; destination page/tab continues remaining steps
        return res.msg || results.join(' -> ');
      }
      if (!res.ok) {
        await this._sendRuntime({ type: 'PAWPLY_CLEAR_WORKFLOW' }, 600);
        return `Stopped at step ${stepNum}/${total}: ${res.msg}`;
      }
      if (i < steps.length - 1) {
        await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2200 });
      }
    }

    await this._sendRuntime({ type: 'PAWPLY_CLEAR_WORKFLOW' }, 600);
    return results.filter(Boolean).join(' -> ');
  }

  async resumePendingWorkflow() {
    try {
      const res = await this._sendRuntime({ type: 'PAWPLY_CONSUME_WORKFLOW' }, 1200);
      const wf = res?.workflow;
      if (!wf || !Array.isArray(wf.steps) || wf.steps.length === 0) return;

      this.overlay.spawnBubble?.('waiting for page to load...', { duration: 2000 });
      await waitForPageReady({ minQuietMs: 420, maxWaitMs: 4200 });
      const profRes = await chrome.storage.local.get('pawplyProfile').catch(() => ({}));
      const reply = await this.executeWorkflowSteps(wf.steps, profRes?.pawplyProfile || null, {
        priorResults: wf.priorResults || [],
        totalSteps: wf.totalSteps || ((wf.priorResults?.length || 0) + wf.steps.length),
        waitForHydrate: true
      });
      if (reply) {
        this.overlay.dock?.pushChat?.('pet', reply);
        const bubbleText = reply.length > 160 ? `${reply.slice(0, 157)}...` : reply;
        this.overlay.spawnBubble?.(bubbleText, { speak: true, forceVoice: true, duration: 3800 });
      }
    } catch (_) {}
  }

  async handleCommand(rawText, profile) {
    const text = String(rawText || '').trim();
    if (!text) return '';

    if (this.pendingClarification && (Date.now() - (this.pendingClarification.createdAt || 0)) < 120000) {
      const pending = this.pendingClarification;
      const lowerAns = text.toLowerCase();
      const looksLikeNewCommand = /^(?:open|go to|scroll|skip|clear|pause|play|mute|turn\s+(?:on|off))\b/i.test(lowerAns);
      if (!looksLikeNewCommand) {
        return this.resolveClarificationChoice(text);
      }
      this.pendingClarification = null;
    }

    const lower = text.toLowerCase();
    const map = this.getMap();

    // 1. Strict Chat vs. Task routing
    const turnKind = this._classifyTurn(text, map);
    if (turnKind === 'chat') {
      if (/^(thanks|thank you|ty|thx|nice|cool|good job|awesome|great|love it)[!?.~\s]*$/i.test(lower)) {
        this.overlay.handleExternalCommand?.('CELEBRATE', { text: 'yay!' });
        return 'Anytime!';
      }
      if (/^(help|what can you do|commands)[!?.?\s]*$/i.test(lower)) {
        const screen = analyzeScreenContext(map);
        return `On ${screen.where} [${screen.siteCategory}], ask me to open any website ("open linkedin"), search the web ("search youtube for lofi"), find jobs ("go to linkedin and find jobs"), run multi-step flows, or drop a PDF/image.`;
      }
      if (this.activeDocument && (/\b(pdf|doc|document|resume|file|image|summariz|explain|extract)\b/i.test(lower) || this.overlay.docMode)) {
        const docReply = await this._handleDocumentCommand(text, profile);
        if (docReply) return docReply;
      }
      const wantsPageRead = /\b(what'?s on|what is on|what'?s here|what do you see|summariz|summary of|scan page|read page|about this|explain this|where am i|where are we)\b/i.test(lower);
      return this._answerChatOrPage(text, map, { wantsPageRead });
    }

    // 2. Hybrid Skills + AI + Multi-Step Bifurcation Planner
    const plan = await planGoalWithSkillsAndAI(text, {
      currentHostname: window.location?.hostname || '',
      profile: profile || this.activeDocument?.profile || null,
      activeDocument: this.activeDocument,
      intentMap: map,
      sendRuntime: (m, ms) => this._sendRuntime(m, ms)
    });
    const steps = plan?.steps || [];
    if (steps.length > 1) {
      return this.executeWorkflowSteps(steps, profile, { totalSteps: steps.length });
    }

    const single = await this._executeSingleTaskStep(steps[0] || text, profile);
    return single.msg;
  }

  async _thinkAboutCurrentPage(justClickedLabel = null) {
    await new Promise((r) => setTimeout(r, 480));
    const map = this.getMap();
    const screen = analyzeScreenContext(map);
    const cp = inspectDomCheckpoints(map, screen);

    if (cp.stage === 'form_open') {
      return `Opened "${justClickedLabel || screen.where}" — ${cp.nodes.unfilledModalInputs.length} form field(s) ready.`;
    }
    if (cp.stage === 'apply_available') {
      return `On ${screen.where} — Apply button ready.`;
    }
    return justClickedLabel
      ? `Opened "${justClickedLabel}" on ${screen.where}.`
      : `On ${screen.where}.`;
  }
}
