// Continuous Infinite Perception Loop (LiveWorldObserver)
// Continuously maps screen zones (video players, chat streams, composers, forms, modals)
// and detects hover-revealed / hidden UI controls in real time.

import { buildDomIntentMap, analyzeScreenContext, readAndAnalyzeScreen } from './dom-intent-map.js';

function isElementVisibleBox(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width >= 24 && r.height >= 20 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
}

function formatSec(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function triggerHoverOnElement(el) {
  if (!el || !el.isConnected) return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width * 0.5;
  const cy = r.top + r.height * 0.5;
  const opts = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy };
  try {
    el.dispatchEvent(new PointerEvent('pointerover', opts));
    el.dispatchEvent(new PointerEvent('pointerenter', { ...opts, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mouseover', opts));
    el.dispatchEvent(new MouseEvent('mouseenter', { ...opts, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mousemove', opts));
  } catch (_) {}
}

function scanVideoZones(ignoreHost) {
  const vw = window.innerWidth || 1280;
  const videos = [...document.querySelectorAll('video')].filter((v) => {
    if (ignoreHost && ignoreHost.contains(v)) return false;
    if (!isElementVisibleBox(v)) return false;
    const r = v.getBoundingClientRect();
    // Skip tiny ambient/autoplay feed previews or ad thumbnails
    return r.width >= 260 && r.height >= 150 && (r.width >= vw * 0.32 || !v.muted);
  });
  const zones = [];
  const hiddenControls = [];

  for (const video of videos.slice(0, 3)) {
    const playerContainer = video.closest('.html5-video-player, [class*="player" i], [data-testid*="player" i], [role="region"], figure') || video.parentElement;
    const pr = (playerContainer || video).getBoundingClientRect();
    const titleEl = document.querySelector('h1.ytd-watch-metadata, #title h1, [data-testid="video-title"]');
    const title = (titleEl?.innerText || video.getAttribute('title') || video.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 72);

    let hasHiddenControls = false;
    if (playerContainer) {
      const btns = playerContainer.querySelectorAll('button, [role="button"], [aria-label]');
      for (const b of btns) {
        if (ignoreHost && ignoreHost.contains(b)) continue;
        const st = window.getComputedStyle(b);
        const rawLabel = (b.getAttribute('aria-label') || b.getAttribute('title') || b.innerText || '').replace(/\s+/g, ' ').trim();
        if (!rawLabel || rawLabel.length > 48) continue;

        const isHiddenHover = st.opacity === '0' || parseFloat(st.opacity) < 0.25 || st.visibility === 'hidden' || Boolean(b.closest('.ytp-autohide'));
        if (isHiddenHover) hasHiddenControls = true;

        const br = b.getBoundingClientRect();
        hiddenControls.push({
          id: `hv-${hiddenControls.length + 1}`,
          el: b,
          kind: 'button',
          intent: /\b(play|pause)\b/i.test(rawLabel) ? 'media_play_pause'
            : /\b(mute|unmute|volume)\b/i.test(rawLabel) ? 'media_mute'
            : /\b(full\s*screen|exit full)\b/i.test(rawLabel) ? 'media_fullscreen'
            : 'media_control',
          region: 'video_player',
          purpose: isHiddenHover ? 'hidden until hover — video control' : 'video playback control',
          label: rawLabel,
          contextLabel: title || 'Video player',
          keywords: `${rawLabel} video player media play pause`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2),
          isModal: false,
          hoverReveal: isHiddenHover,
          hoverContainer: playerContainer,
          rect: {
            left: br.width > 4 ? br.left : pr.left + 12,
            right: br.width > 4 ? br.right : pr.left + 80,
            top: br.width > 4 ? br.top : pr.bottom - 44,
            bottom: br.width > 4 ? br.bottom : pr.bottom - 8,
            width: Math.max(24, br.width),
            height: Math.max(24, br.height),
            centerX: br.width > 4 ? (br.left + br.width / 2) : (pr.left + 44),
            centerY: br.width > 4 ? (br.top + br.height / 2) : (pr.bottom - 26)
          },
          z: 30
        });
      }
    }

    zones.push({
      videoEl: video,
      containerEl: playerContainer || video,
      title,
      paused: video.paused,
      muted: video.muted,
      currentTime: formatSec(video.currentTime),
      duration: formatSec(video.duration),
      hasHiddenControls,
      rect: { left: pr.left, top: pr.top, width: pr.width, height: pr.height }
    });
  }

  return { zones, hiddenControls };
}

function scanChatMessageRows(ignoreHost) {
  const rowSelectors = '[id^="chat-messages-"], [data-list-item-id*="chat-messages"], [data-message-id], .msg-s-event-listitem, [class*="message-" i][class*="cozy" i], main [role="listitem"]';
  const rows = [...document.querySelectorAll(rowSelectors)].filter((el) => (!ignoreHost || !ignoreHost.contains(el)) && isElementVisibleBox(el));
  const messages = [];

  for (const row of rows.slice(-8)) {
    const contentEl = row.querySelector('[id^="message-content-"], [class*="messageContent" i], p, span') || row;
    const authorEl = row.querySelector('[class*="username" i], [class*="sender" i], [class*="author" i], strong, h3');
    const text = (contentEl?.innerText || row.innerText || '').replace(/\s+/g, ' ').trim();
    const author = (authorEl?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 32);
    if (!text || text.length < 2) continue;

    // Check if action buttons exist hidden or lazy-mounted on hover
    const hasHoverBar = Boolean(row.querySelector('[class*="buttons-" i], [class*="hover" i], [aria-label*="Reply" i], [aria-label*="React" i]'))
      || /chat-messages|message/i.test(`${row.id} ${row.className}`);

    messages.push({
      el: row,
      author,
      text: text.slice(0, 180),
      hasHoverActions: hasHoverBar
    });
  }

  return messages;
}

export class LiveWorldObserver {
  constructor(ignoreHost = null) {
    this.ignoreHost = ignoreHost;
    this.running = false;
    this.dirty = true;
    this.timer = null;
    this.observer = null;
    this.lastUpdatedAt = 0;
    this.state = {
      screen: null,
      analysis: null,
      intentMap: [],
      videos: [],
      chatMessages: [],
      hoverZones: [],
      zoneDescriptions: []
    };
  }

  start() {
    if (this.running) return;
    this.running = true;

    if (typeof MutationObserver !== 'undefined' && document.body) {
      this.observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (this.ignoreHost && (m.target === this.ignoreHost || this.ignoreHost.contains(m.target))) continue;
          this.dirty = true;
          break;
        }
      });
      this.observer.observe(document.body, { childList: true, subtree: true, attributes: false });
    }

    this.refresh(true);
    // Infinite background perception loop: lightweight refresh (~1.1s cadence when tab is active)
    this.timer = setInterval(() => {
      if (!this.running || document.hidden) return;
      const staleMs = Date.now() - this.lastUpdatedAt;
      if (this.dirty || staleMs > 2400) {
        this.refresh(false);
      }
    }, 1000);
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  refresh(force = false) {
    const now = Date.now();
    if (!force && !this.dirty && now - this.lastUpdatedAt < 650) {
      return this.state;
    }
    this.dirty = false;
    this.lastUpdatedAt = now;

    const baseMap = buildDomIntentMap(this.ignoreHost);
    const { zones: videos, hiddenControls } = scanVideoZones(this.ignoreHost);
    const chatMessages = scanChatMessageRows(this.ignoreHost);

    // Merge visible DOM nodes with detected hover-reveal controls (deduping identical elements)
    const seenEls = new Set(baseMap.map((n) => n.el));
    const intentMap = [...baseMap];
    for (const hc of hiddenControls) {
      if (!seenEls.has(hc.el)) {
        seenEls.add(hc.el);
        intentMap.push(hc);
      }
    }

    const analysis = readAndAnalyzeScreen(intentMap, this.ignoreHost);
    const hoverZones = [];
    for (const v of videos) {
      if (v.hasHiddenControls || v.containerEl) {
        hoverZones.push({ kind: 'video_player', label: 'Video player controls (appear on hover)', el: v.containerEl });
      }
    }
    if (chatMessages.some((m) => m.hasHoverActions)) {
      hoverZones.push({
        kind: 'chat_message',
        label: 'Message hover actions like Reply/React (appear on hovering a message)',
        el: chatMessages[chatMessages.length - 1].el
      });
    }

    const zoneDescriptions = [];
    if (videos.length > 0) {
      const v = videos[0];
      zoneDescriptions.push(
        `Video player (${v.paused ? 'paused' : 'playing'} at ${v.currentTime}${v.duration !== '0:00' ? `/${v.duration}` : ''}${v.title ? `: "${v.title}"` : ''}; controls like Play/Pause/Mute auto-hide until hovered)`
      );
    }
    if (chatMessages.length > 0) {
      const last = chatMessages[chatMessages.length - 1];
      zoneDescriptions.push(
        `Chat thread (${chatMessages.length} recent messages visible; latest${last.author ? ` by ${last.author}` : ''}: "${last.text.slice(0, 75)}" — hover any message to reveal Reply/React)`
      );
    }
    const composers = intentMap.filter((n) => n.intent === 'input_message');
    if (composers.length > 0) {
      zoneDescriptions.push(`Message composer at bottom ("${composers[0].label || 'type box'}")`);
    }
    const navCount = intentMap.filter((n) => n.region === 'nav' || n.region === 'sidebar').length;
    if (navCount > 0) {
      zoneDescriptions.push(`Navigation/sidebar (${navCount} controls)`);
    }
    if (intentMap.some((n) => n.isModal || n.region === 'modal')) {
      zoneDescriptions.push('Open dialog/modal overlay in focus');
    }

    this.state = {
      screen: analysis.screen,
      analysis,
      intentMap,
      videos,
      chatMessages,
      hoverZones,
      zoneDescriptions
    };
    this.onUpdate?.(this.state);
    return this.state;
  }
}
