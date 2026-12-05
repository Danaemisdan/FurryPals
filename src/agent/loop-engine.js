// Autonomous Agent Loop Engine (Sense -> Think -> Act -> Verify) & Passive Page Watchers

import {
  findAdSkipTarget,
  detectShortVideoEnded,
  detectBlockingPopup,
  scanIncomingMessages,
  buildSmartReply
} from './site-knowledge.js';
import { waitForPageReady } from './agent-skills.js';
import { awardQuestXP, upsertJobRecord } from './story-quest-engine.js';

export class AgentLoopController {
  constructor({ overlay, runner, onStatusChange = null } = {}) {
    this.overlay = overlay;
    this.runner = runner;
    this.onStatusChange = onStatusChange;

    this.activeLoop = null; // { id, label, startedAt, cycles, count, stateText, token }
    this.repliedFingerprints = new Set();
    this._shortTracker = new WeakMap();
    this._watcherBusy = false;
    this._lastWatcherActionAt = 0;
    this._handledPopups = new WeakSet();
    this._tokenSeq = 0;
  }

  getStatus() {
    if (!this.activeLoop) {
      return { running: false, id: null, label: '', count: 0, cycles: 0, stateText: '' };
    }
    return {
      running: true,
      id: this.activeLoop.id,
      label: this.activeLoop.label,
      count: this.activeLoop.count,
      cycles: this.activeLoop.cycles,
      stateText: this.activeLoop.stateText
    };
  }

  _emit() {
    this.onStatusChange?.(this.getStatus());
  }

  _setLoopState(stateText, extra = {}) {
    if (!this.activeLoop) return;
    Object.assign(this.activeLoop, extra, { stateText });
    this._emit();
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

  /**
   * Lightweight periodic passive watcher (called every ~850ms by content.js).
   * Handles YouTube Ad Skip, Shorts/Reels Auto-Scroll, and safe Popup Dismissal.
   */
  async tickWatchers(settings = {}, isDnd = false) {
    if (isDnd || settings?.enabled === false) return null;
    if (this._watcherBusy || this.overlay?.busyScripted || this.overlay?.dragging) return null;
    if (document.visibilityState !== 'visible') return null;

    const now = Date.now();
    if (now - this._lastWatcherActionAt < 1200) return null;
    const host = this.overlay?.host || null;

    this._watcherBusy = true;
    try {
      // 1. Auto-Skip YouTube / Video Ads as soon as Skip button is clickable
      if (settings.autoSkipAds !== false) {
        const adHit = findAdSkipTarget(document, host);
        if (adHit?.el) {
          this._lastWatcherActionAt = Date.now();
          if (this.overlay?.jumpToElement) {
            await this.overlay.jumpToElement(adHit.el, {
              clickOnLand: true,
              allowScroll: false,
              bubble: 'skipped ad!'
            });
          } else {
            adHit.el.click();
          }
          await awardQuestXP(5, 'actionsCount', 'Auto-skipped ad').catch(() => {});
          return { action: 'skipped_ad', label: adHit.label };
        }
      }

      // 2. Auto-Scroll YouTube Shorts / Instagram Reels / TikTok on clip completion
      if (settings.autoScrollShorts) {
        const shortHit = detectShortVideoEnded(document, window.location.href, this._shortTracker, host);
        if (shortHit) {
          this._lastWatcherActionAt = Date.now();
          if (shortHit.nextEl && this.overlay?.jumpToElement) {
            await this.overlay.jumpToElement(shortHit.nextEl, {
              clickOnLand: true,
              allowScroll: false,
              bubble: 'next short!'
            });
          } else {
            shortHit.nextEl?.click?.();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true }));
            window.scrollBy({ top: Math.round(window.innerHeight * 0.9), behavior: 'smooth' });
            this.overlay?.spawnBubble?.('next short!', { duration: 1500 });
          }
          return { action: 'scrolled_short' };
        }
      }

      // 3. Auto-Clear Safe Blocking Popups (Cookies, "Not a fit" modals, Nag banners)
      if (settings.autoClearPopups) {
        const pop = detectBlockingPopup(document, host);
        if (pop?.kind === 'dismissible_popup' && pop.actionEl && !this._handledPopups.has(pop.actionEl)) {
          this._handledPopups.add(pop.actionEl);
          this._lastWatcherActionAt = Date.now();
          if (this.overlay?.jumpToElement) {
            await this.overlay.jumpToElement(pop.actionEl, {
              clickOnLand: true,
              allowScroll: false,
              bubble: pop.label || 'cleared popup!'
            });
          } else {
            pop.actionEl.click();
          }
          await awardQuestXP(5, 'actionsCount', 'Cleared popup').catch(() => {});
          return { action: 'cleared_popup', label: pop.label };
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
      if (this.overlay?.jumpToElement) {
        await this.overlay.jumpToElement(sendEl, { clickOnLand: true, allowScroll: true, bubble: 'replied ✓' });
      } else {
        sendEl.click();
      }
      return true;
    }
    return false;
  }

  /**
   * One iteration of Watch & Reply: handles active thread or opens first unread thread,
   * crafts a smart LLM/context reply (asking for a meeting when relevant), and sends cleanly.
   */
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

    // Check unread thread list to switch into next unread conversation
    if (scan.unreadThreads.length > 0) {
      const nextThread = scan.unreadThreads[0];
      if (nextThread?.el) {
        if (this.overlay?.jumpToElement) {
          await this.overlay.jumpToElement(nextThread.el, {
            clickOnLand: true,
            allowScroll: true,
            bubble: `opening ${nextThread.sender}...`
          });
        } else {
          nextThread.el.click();
        }
        await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2200 });
        return { openedUnread: true, sender: nextThread.sender };
      }
    }

    return { idle: true };
  }

  /**
   * Starts a continuous autonomous loop ("watch_reply_loop", "auto_apply_loop", or "youtube_chill_loop").
   */
  async startLoop(loopId, profile = null) {
    if (this.activeLoop) {
      const same = this.activeLoop.id === loopId;
      this.stopLoop();
      if (same) return `Stopped ${loopId.replace(/_/g, ' ')}.`;
    }

    const token = ++this._tokenSeq;
    const labels = {
      watch_reply_loop: 'Watching & Replying DMs',
      auto_apply_loop: 'Auto-Applying Jobs',
      youtube_chill_loop: 'Auto-Skip Ads & Shorts'
    };

    this.activeLoop = {
      id: loopId,
      label: labels[loopId] || 'Autonomous Loop',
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
        const settings = this.overlay?.settings || {};

        if (loopId === 'watch_reply_loop') {
          this._setLoopState(`Scanning inbox (${this.activeLoop.count} replied)...`);
          const res = await this.runSingleReplyPass(profile, settings).catch(() => ({ idle: true }));
          if (res?.replied) {
            this.activeLoop.count += 1;
            this._setLoopState(`Replied to ${res.sender} (${this.activeLoop.count} total) — watching...`);
            this.overlay?.spawnBubble?.(`replied to ${res.sender}! watching for more...`, { duration: 2400 });
          } else if (res?.openedUnread) {
            this._setLoopState(`Opened unread chat with ${res.sender}...`);
          } else {
            this._setLoopState(`Watching for new incoming messages (${this.activeLoop.count} replied)...`);
          }
          const ok = await this._interruptibleSleep(res?.openedUnread ? 700 : 2400, token);
          if (!ok) break;
        } else if (loopId === 'auto_apply_loop') {
          this._setLoopState(`Step ${this.activeLoop.cycles}: inspecting page (${this.activeLoop.count} done)...`);
          const pop = detectBlockingPopup(document, this.overlay?.host);
          if (pop?.kind === 'human_gate') {
            this._setLoopState('Paused — verification / CAPTCHA check needed.');
            this.overlay?.spawnBubble?.('Verification check — solve once then resume!', { duration: 4000 });
            this.stopLoop();
            break;
          }
          if (pop?.kind === 'dismissible_popup' && pop.actionEl && !this._handledPopups.has(pop.actionEl)) {
            this._handledPopups.add(pop.actionEl);
            await this.overlay?.jumpToElement?.(pop.actionEl, { clickOnLand: true, bubble: pop.label || 'clearing popup!' });
            await waitForPageReady({ minQuietMs: 360, maxWaitMs: 2000 });
            continue;
          }

          this.runner?.getWorld?.(true);
          const cp = this.runner?.getCheckpoints?.().cp;
          if (!cp || cp.stage === 'auth_gate' || cp.stage === 'login_form') {
            const loginMsg = await this.runner?.executeLoginStep?.(profile, { resumeApplyAfter: true });
            this._setLoopState(loginMsg || 'Sign-in wall — paused loop.');
            this.overlay?.spawnBubble?.('Sign in required — loop paused.', { duration: 3500 });
            this.stopLoop();
            break;
          }

          if (cp.stage === 'submitted' || cp.stage === 'browsing') {
            // Advance to next job card cleanly
            const cards = (this.runner.getMap?.() || []).filter((n) => n.kind === 'link' && /job|engineer|developer|designer|product|apply/i.test(n.label));
            const nextCard = cards[this.activeLoop.count % Math.max(1, cards.length)];
            if (nextCard?.el && this.activeLoop.cycles <= 18) {
              await this.overlay?.jumpToElement?.(nextCard.el, { clickOnLand: true, allowScroll: true, bubble: 'next role!' });
              await waitForPageReady({ minQuietMs: 420, maxWaitMs: 2400 });
            } else {
              this._setLoopState(`Finished ${this.activeLoop.count} application action(s).`);
              this.stopLoop();
              break;
            }
          } else {
            const stepMsg = await this.runner.executeCheckpointStep(profile, { autoSubmit: true });
            if (/submitted|\+50 XP/i.test(stepMsg)) {
              this.activeLoop.count += 1;
            }
            this._setLoopState(stepMsg.slice(0, 72));
          }

          const ok = await this._interruptibleSleep(1300, token);
          if (!ok) break;
        } else if (loopId === 'youtube_chill_loop') {
          this.overlay?.updateSettings?.({ autoSkipAds: true, autoScrollShorts: true });
          const tickRes = await this.tickWatchers({ ...settings, autoSkipAds: true, autoScrollShorts: true }, false);
          if (tickRes?.action) this.activeLoop.count += 1;
          this._setLoopState(`Watching YouTube · ${this.activeLoop.count} ads/shorts handled`);
          const ok = await this._interruptibleSleep(850, token);
          if (!ok) break;
        } else {
          this.stopLoop();
          break;
        }
      }
    };

    // Launch non-blocking background loop on current tab
    run().catch(() => {
      if (this.activeLoop?.token === token) this.stopLoop();
    });

    return `Started ${this.activeLoop.label} loop — tap Stop anytime!`;
  }
}
