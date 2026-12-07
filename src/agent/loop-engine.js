// Categorized Autonomous Agent Loop Engine (Sense -> Obstacle Check -> Act -> Verify/Wait)
// & Always-On Passive Page Watchers.

import {
  classifyWebsiteKnowledge,
  findAdSkipTarget,
  executeAdSkipAttempt,
  detectShortVideoEnded,
  advanceShortVideo,
  detectBlockingPopup,
  scanIncomingMessages,
  buildSmartReply,
  findCareerEntryLink,
  dispatchRealClick
} from './site-knowledge.js';
import { loadQuota, summarizeQuota } from './quota-engine.js';
import { waitForPageReady } from './agent-skills.js';
import { awardQuestXP, upsertJobRecord } from './story-quest-engine.js';

export const LOOP_CATEGORIES = {
  communication: { id: 'communication', title: 'Inbox & Messaging Loops' },
  career: { id: 'career', title: 'Career & Form Loops' },
  media: { id: 'media', title: 'Media & Feed Watchers' }
};

export const WATCHER_HANDLERS = [
  {
    id: 'ad_skipper',
    category: 'media',
    settingKey: 'autoSkipAds',
    defaultEnabled: true,
    async run(ctx) {
      const attempt = await executeAdSkipAttempt(document, ctx.host);
      if (!attempt.found || !attempt.skipped || !attempt.target?.el) return null;
      ctx.overlay?.jumpToElement?.(attempt.target.el, { hoverOnly: true, allowScroll: false, bubble: 'skipped ad!' }).catch?.(() => {});
      await awardQuestXP(5, 'actionsCount', 'Auto-skipped ad').catch(() => {});
      return { action: 'skipped_ad', category: 'media', label: attempt.target.label };
    }
  },
  {
    id: 'short_scroller',
    category: 'media',
    settingKey: 'autoScrollShorts',
    defaultEnabled: true,
    async run(ctx) {
      const shortHit = detectShortVideoEnded(document, window.location.href, ctx.shortTracker, ctx.host);
      if (!shortHit) return null;
      advanceShortVideo(shortHit, document);
      if (shortHit.nextEl && ctx.overlay?.jumpToElement) {
        ctx.overlay.jumpToElement(shortHit.nextEl, { hoverOnly: true, allowScroll: false, bubble: 'next short!' }).catch(() => {});
      } else {
        ctx.overlay?.spawnBubble?.('next short!', { duration: 1500 });
      }
      return { action: 'scrolled_short', category: 'media' };
    }
  },
  {
    id: 'popup_guard',
    category: 'career',
    settingKey: 'autoClearPopups',
    defaultEnabled: true,
    async run(ctx) {
      const pop = detectBlockingPopup(document, ctx.host);
      if (!pop || pop.kind !== 'dismissible_popup' || !pop.actionEl || ctx.handledPopups.has(pop.actionEl)) return null;
      ctx.handledPopups.add(pop.actionEl);
      await ctx.clickTarget(pop.actionEl, pop.label || 'cleared popup!');
      await awardQuestXP(5, 'actionsCount', 'Cleared popup').catch(() => {});
      return { action: 'cleared_popup', category: pop.obstacleCategory, label: pop.label };
    }
  }
];

export const LOOP_STRATEGIES = {
  watch_notify_loop: {
    id: 'watch_notify_loop',
    category: 'communication',
    label: 'Watching & Notifying',
    phases: ['scan_inbox', 'notify_new', 'wait_for_new'],
    async runCycle(ctx) {
      ctx.setPhase('scan_inbox', `Watching ${ctx.site.label} for new messages...`);
      const snap = scanIncomingMessages(document, ctx.host);
      const notifySet = ctx.controller.notifiedFingerprints;
      const items = [];
      if (snap.activeIncoming?.text) {
        items.push({
          key: snap.activeIncoming.fingerprint,
          title: `New message from ${snap.activeIncoming.sender}`,
          body: snap.activeIncoming.text.slice(0, 120)
        });
      }
      for (const t of (snap.unreadThreads || [])) {
        const key = `unread::${t.sender}::${(t.preview || '').slice(0, 48)}`.toLowerCase();
        items.push({
          key,
          title: `Unread from ${t.sender}`,
          body: (t.preview || 'Waiting in inbox').slice(0, 120)
        });
      }

      const fresh = items.find((i) => i.key && !notifySet.has(i.key));
      if (fresh) {
        notifySet.add(fresh.key);
        ctx.incrementCount();
        ctx.setPhase('notify_new', `${fresh.title} (${ctx.loop.count} alerts)`);
        ctx.overlay?.spawnBubble?.(`${fresh.title}: "${fresh.body.slice(0, 56)}"`, { speak: true, duration: 3600 });
        try {
          chrome.runtime?.sendMessage?.({ type: 'PAWPLY_NOTIFY', payload: { title: fresh.title, message: fresh.body } }).catch?.(() => {});
        } catch (_) {}
        return { sleepMs: 2400 };
      }

      ctx.setPhase('wait_for_new', `Watching ${ctx.site.label} (${ctx.loop.count} notified)...`);
      return { sleepMs: 2600 };
    }
  },

  watch_reply_loop: {
    id: 'watch_reply_loop',
    category: 'communication',
    label: 'Watching & Replying DMs',
    phases: ['scan_inbox', 'generate_reply', 'send_and_record', 'wait_for_new'],
    async runCycle(ctx) {
      ctx.setPhase('scan_inbox', `Scanning inbox (${ctx.loop.count} replied)...`);
      const res = await ctx.controller.runSingleReplyPass(ctx.profile, ctx.settings).catch(() => ({ idle: true }));
      if (res?.replied) {
        ctx.incrementCount();
        ctx.setPhase('send_and_record', `Replied to ${res.sender} (${ctx.loop.count} total) — watching...`);
        ctx.overlay?.spawnBubble?.(`replied to ${res.sender}! watching for more...`, { duration: 2400 });
        return { sleepMs: 2200 };
      }
      if (res?.openedUnread) {
        ctx.setPhase('scan_inbox', `Opened unread thread (${res.sender})...`);
        return { sleepMs: 700 };
      }
      ctx.setPhase('wait_for_new', `Watching for incoming replies (${ctx.loop.count} replied)...`);
      return { sleepMs: 2400 };
    }
  },

  auto_apply_loop: {
    id: 'auto_apply_loop',
    category: 'career',
    label: 'Auto-Applying Jobs',
    phases: ['obstacle_check', 'sense_checkpoints', 'act_step', 'advance_listing'],
    async runCycle(ctx) {
      ctx.setPhase('obstacle_check', `Step ${ctx.loop.cycles}: inspecting ${ctx.site.label}...`);
      const pop = detectBlockingPopup(document, ctx.host);
      if (pop?.kind === 'human_gate') {
        ctx.setPhase('paused_human', 'Paused — verification / CAPTCHA check needed.');
        ctx.overlay?.spawnBubble?.('Verification check — solve once then resume!', { duration: 4000 });
        return { stop: true };
      }
      if (pop?.kind === 'dismissible_popup' && pop.actionEl && !ctx.handledPopups.has(pop.actionEl)) {
        ctx.handledPopups.add(pop.actionEl);
        await ctx.clickTarget(pop.actionEl, pop.label || 'clearing popup!');
        await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2000 });
        return { sleepMs: 250 };
      }

      const qSum = summarizeQuota(await loadQuota());
      if (!qSum.canApply) {
        ctx.setPhase('quota_paused', 'Free trial ended (10/10 used) — unlock Rs. 20 / 100 apps!');
        ctx.overlay?.spawnBubble?.('10/10 free apps used — Rs. 20 for 100 more!', { duration: 4000 });
        ctx.overlay?.dock?.openPlanPaywall?.();
        return { stop: true };
      }

      ctx.setPhase('sense_checkpoints', `Reading form/apply stage (${qSum.remaining} left)...`);
      ctx.runner?.getWorld?.(true);
      const cp = ctx.runner?.getCheckpoints?.().cp;
      if (!cp || cp.stage === 'auth_gate' || cp.stage === 'login_form') {
        const loginMsg = await ctx.runner?.executeLoginStep?.(ctx.profile, { resumeApplyAfter: true });
        ctx.setPhase('paused_auth', loginMsg || 'Sign-in wall — paused loop.');
        ctx.overlay?.spawnBubble?.('Sign in required — loop paused.', { duration: 3500 });
        return { stop: true };
      }

      if (cp.stage === 'submitted' || cp.stage === 'browsing') {
        ctx.setPhase('advance_listing', `Looking for role (${qSum.remaining} apps left)...`);
        const cards = (ctx.runner.getMap?.() || []).filter((n) => n.kind === 'link' && /job|engineer|developer|designer|product|apply/i.test(n.label));
        const nextCard = cards[ctx.loop.count % Math.max(1, cards.length)];
        if (nextCard?.el && ctx.loop.cycles <= 18) {
          await ctx.clickTarget(nextCard.el, 'next role!', true);
          await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2400 });
          return { sleepMs: 1100 };
        }
        // Universal Career Mode: on arbitrary company homepages, locate "Careers" / "Jobs" link!
        if (!cp.isJobOrFormContext && ctx.settings?.careerMode) {
          const careerLink = findCareerEntryLink(document, ctx.host);
          if (careerLink?.el) {
            await ctx.clickTarget(careerLink.el, 'opening careers!', true);
            await waitForPageReady({ minQuietMs: 460, maxWaitMs: 2800 });
            return { sleepMs: 1100 };
          }
        }
        ctx.setPhase('done', `Finished ${ctx.loop.count} application(s).`);
        return { stop: true };
      }

      ctx.setPhase('act_step', `Filling & advancing step...`);
      const stepMsg = await ctx.runner.executeCheckpointStep(ctx.profile, { autoSubmit: true });
      if (/submitted|\+50 XP/i.test(stepMsg)) ctx.incrementCount();
      ctx.setPhase('verify_step', stepMsg.slice(0, 72));
      return { sleepMs: 1300 };
    }
  },

  youtube_chill_loop: {
    id: 'youtube_chill_loop',
    category: 'media',
    label: 'Ad Skip + Shorts Loop',
    phases: ['ad_check', 'short_end_check', 'popup_check'],
    async runCycle(ctx) {
      ctx.overlay?.updateSettings?.({ autoSkipAds: true, autoScrollShorts: true });
      const res = await ctx.controller.tickWatchers({ ...ctx.settings, autoSkipAds: true, autoScrollShorts: true }, false);
      if (res?.action) ctx.incrementCount();
      ctx.setPhase('watching_media', `${ctx.site.label} · ${ctx.loop.count} ads/shorts handled`);
      return { sleepMs: 850 };
    }
  }
};

export function getLoopRegistryTree() {
  return Object.values(LOOP_CATEGORIES).map((cat) => ({
    ...cat,
    strategies: Object.values(LOOP_STRATEGIES)
      .filter((s) => s.category === cat.id)
      .map((s) => ({ id: s.id, label: s.label, phases: s.phases })),
    watchers: WATCHER_HANDLERS
      .filter((w) => w.category === cat.id)
      .map((w) => ({ id: w.id, settingKey: w.settingKey }))
  }));
}

export class AgentLoopController {
  constructor({ overlay, runner, onStatusChange = null } = {}) {
    this.overlay = overlay;
    this.runner = runner;
    this.onStatusChange = onStatusChange;

    this.activeLoop = null;
    this.repliedFingerprints = new Set();
    this.notifiedFingerprints = new Set();
    this._shortTracker = new WeakMap();
    this._handledPopups = new WeakSet();
    this._watcherBusy = false;
    this._lastWatcherActionAt = 0;
    this._tokenSeq = 0;
  }

  getStatus() {
    if (!this.activeLoop) {
      return { running: false, id: null, category: null, phase: null, label: '', count: 0, cycles: 0, stateText: '' };
    }
    return {
      running: true,
      id: this.activeLoop.id,
      category: this.activeLoop.category,
      phase: this.activeLoop.phase,
      label: this.activeLoop.label,
      count: this.activeLoop.count,
      cycles: this.activeLoop.cycles,
      stateText: this.activeLoop.stateText
    };
  }

  _emit() {
    this.onStatusChange?.(this.getStatus());
  }

  stopLoop(reason = 'Stopped loop.') {
    if (!this.activeLoop) return reason;
    const prevLabel = this.activeLoop.label;
    this.activeLoop.cancelled = true;
    this.activeLoop = null;
    this.overlay?.setPetActivity?.(null);
    this._emit();
    return `Stopped ${prevLabel}.`;
  }

  async _interruptibleSleep(ms, token) {
    const step = 180;
    let elapsed = 0;
    while (elapsed < ms) {
      if (!this.activeLoop || this.activeLoop.token !== token || this.activeLoop.cancelled) return false;
      await new Promise((r) => setTimeout(r, Math.min(step, ms - elapsed)));
      elapsed += step;
    }
    return Boolean(this.activeLoop && this.activeLoop.token === token && !this.activeLoop.cancelled);
  }

  async _clickTarget(el, bubble = '', allowScroll = false) {
    if (!el) return;
    // Dispatch real multi-event click immediately so countdown ads / SPA buttons trigger before animation settles
    dispatchRealClick(el);
    if (this.overlay?.jumpToElement) {
      await this.overlay.jumpToElement(el, { hoverOnly: true, clickOnLand: false, allowScroll, bubble });
    }
  }

  async tickWatchers(settings = {}, isDnd = false) {
    if (isDnd || settings?.enabled === false) return null;
    if (this._watcherBusy || this.overlay?.busyScripted || this.overlay?.dragging) return null;
    if (document.visibilityState !== 'visible') return null;

    const now = Date.now();
    if (now - this._lastWatcherActionAt < 1200) return null;

    const watcherCtx = {
      host: this.overlay?.host || null,
      overlay: this.overlay,
      shortTracker: this._shortTracker,
      handledPopups: this._handledPopups,
      clickTarget: (el, bubble, allowScroll = false) => this._clickTarget(el, bubble, allowScroll)
    };

    this._watcherBusy = true;
    try {
      for (const w of WATCHER_HANDLERS) {
        const enabled = w.defaultEnabled ? settings[w.settingKey] !== false : Boolean(settings[w.settingKey]);
        if (!enabled) continue;
        const result = await w.run(watcherCtx);
        if (result) {
          this._lastWatcherActionAt = Date.now();
          return result;
        }
      }
      return null;
    } finally {
      this._watcherBusy = false;
    }
  }

  async _typeAndSendReply(replyEl, sendEl, replyText) {
    if (!replyEl || !replyEl.isConnected) return false;
    if (this.overlay?.barkTypeInto) {
      await this.overlay.barkTypeInto(replyEl, replyText, 'drafting reply...');
    } else if ('value' in replyEl) {
      replyEl.value = replyText;
      replyEl.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      replyEl.textContent = replyText;
      replyEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: replyText }));
    }

    await new Promise((r) => setTimeout(r, 260));
    if (sendEl && sendEl.isConnected && !sendEl.disabled) {
      await this._clickTarget(sendEl, 'replied ✓', true);
      return true;
    }
    return false;
  }

  async runSingleReplyPass(profile = null, settings = {}) {
    const host = this.overlay?.host || null;
    const scan = scanIncomingMessages(document, host);

    if (scan.activeIncoming) {
      const msg = scan.activeIncoming;
      if (!this.repliedFingerprints.has(msg.fingerprint) && msg.replyEl) {
        this.repliedFingerprints.add(msg.fingerprint);
        this.overlay?.setPetActivity?.('thinking');
        const reply = await buildSmartReply({
          sender: msg.sender,
          incomingText: msg.text,
          profile,
          autoProposeMeeting: settings.autoProposeMeeting !== false,
          tone: settings.replyTone || 'friendly',
          sendRuntime: this.runner?._sendRuntime?.bind(this.runner)
        });
        this.overlay?.setPetActivity?.(null);

        if (reply?.text) {
          const sent = await this._typeAndSendReply(msg.replyEl, msg.sendEl, reply.text);
          if (sent) {
            await upsertJobRecord({
              title: `Reply to ${msg.sender}`,
              platform: window.location.hostname || 'Inbox',
              url: window.location.href,
              stage: /meeting|call|thursday|friday|interview/i.test(reply.text) ? 'interview' : 'awaiting_reply',
              note: reply.text.slice(0, 72)
            }).catch(() => {});
            await awardQuestXP(15, 'actionsCount', `Replied to ${msg.sender}`).catch(() => {});
            return { replied: true, sender: msg.sender, replyText: reply.text, source: reply.source };
          }
        }
      }
    }

    if (scan.unreadThreads.length > 0) {
      const nextThread = scan.unreadThreads[0];
      if (nextThread?.el) {
        await this._clickTarget(nextThread.el, `opening ${nextThread.sender}...`, true);
        await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2200 });
        return { openedUnread: true, sender: nextThread.sender };
      }
    }

    return { idle: true };
  }

  async startLoop(loopId, profile = null) {
    const strategy = LOOP_STRATEGIES[loopId];
    if (!strategy) return `Unknown loop strategy "${loopId}".`;

    if (this.activeLoop) {
      const same = this.activeLoop.id === loopId;
      this.stopLoop();
      if (same) return `Stopped ${strategy.label}.`;
    }

    const token = ++this._tokenSeq;
    this.activeLoop = {
      id: strategy.id,
      category: strategy.category,
      label: strategy.label,
      phase: strategy.phases[0] || 'init',
      startedAt: Date.now(),
      cycles: 0,
      count: 0,
      stateText: 'Starting loop...',
      cancelled: false,
      token
    };
    this._emit();

    const run = async () => {
      while (this.activeLoop && this.activeLoop.token === token && !this.activeLoop.cancelled) {
        this.activeLoop.cycles += 1;
        const ctx = {
          controller: this,
          runner: this.runner,
          overlay: this.overlay,
          host: this.overlay?.host || null,
          profile,
          settings: this.overlay?.settings || {},
          site: classifyWebsiteKnowledge(window.location.href, document),
          handledPopups: this._handledPopups,
          loop: this.activeLoop,
          incrementCount: () => {
            if (this.activeLoop && this.activeLoop.token === token) this.activeLoop.count += 1;
          },
          setPhase: (phase, stateText) => {
            if (!this.activeLoop || this.activeLoop.token !== token) return;
            this.activeLoop.phase = phase;
            this.activeLoop.stateText = stateText;
            this._emit();
          },
          clickTarget: (el, bubble, allowScroll = false) => this._clickTarget(el, bubble, allowScroll)
        };

        const outcome = await strategy.runCycle(ctx);
        if (outcome?.stop) {
          this.stopLoop();
          break;
        }
        const ok = await this._interruptibleSleep(outcome?.sleepMs || 1500, token);
        if (!ok) break;
      }
    };

    run().catch(() => {
      if (this.activeLoop?.token === token) this.stopLoop();
    });

    return `Started [${LOOP_CATEGORIES[strategy.category]?.title || strategy.category}] -> ${strategy.label}`;
  }
}
