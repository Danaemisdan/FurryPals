import * as THREE from 'three';
import { DEFAULT_SETTINGS, PERSONALITY_LINES, sanitizeCustomizationForSpecies } from './config.js';
import { PetRig, configurePetStage } from './pet-rig.js';
import { scanDomPlatforms, findSupportingPlatform, squishElement, measureTightRect, isStagnantElement, getElementViewportOffset, findVisiblePopups, MODAL_SELECTOR } from './terrain.js';
import { PORTAL_CSS, spawnPortalEffect, spawnSaberScan } from './portal.js';
import { DOCK_CSS, BottomDock, detectLightPage } from './dock.js';
import { unlockAudio, playPetVoice } from './sound.js';
import { analyzeScreenContext } from './agent/dom-intent-map.js';
import { LiveWorldObserver, triggerHoverOnElement } from './agent/world-model.js';
import { classifyWebsiteKnowledge } from './agent/site-knowledge.js';

if (!window.__PAWPLY_INSTANCE__) {
  class PawplyOverlay {
    constructor() {
      this.settings = { ...DEFAULT_SETTINGS };
      this.platforms = [];
      this.lastScanTime = 0;

      // Screen-space physics coordinates (x = center px, y = feet px, z = virtual depth px)
      this.pos = {
        x: Math.max(120, window.innerWidth * 0.5),
        y: window.innerHeight - 64,
        z: 18
      };
      this.vel = { x: 0, y: 0, z: 0 };
      this.grounded = true;
      this.currentPlatform = null;
      this.yaw = -0.35;
      this.targetYaw = -0.35;
      this.fallStartY = this.pos.y;
      this.didBigFallQuip = false;

      // Choreography / AI / Portal state
      this.busyScripted = false;
      this.parkourTimer = 1.1;
      this.walkTargetX = null;
      this.jumpFlight = null;
      this.pawStepTimer = 0;
      this.lastTypingReactTime = 0;
      this.aiQuipTimer = 5.0;
      this.portalScale = 1.0;
      this.targetPortalScale = 1.0;
      this.lastPortalAt = 0;
      this.isScrolling = false;
      this.scrollEndTimer = null;
      this.studioMode = false;
      this.studioScaleBoost = 1.0;
      this.studioSpinYaw = -0.25;
      this.studioDragging = false;
      this.studioDragX = 0;
      this.petActivity = null;
      this.docMode = false;
      this.portalPassActive = false;
      this.portalPassTimer = null;
      this.lastBonkAt = 0;
      this.myTabId = null;
      this.lastTopPopupEl = null;

      // Pointer & non-distracting dodge state
      this.mouse = { x: -9999, y: -9999 };
      this.dragging = false;
      this.dragMoved = false;
      this.dragStart = { x: 0, y: 0 };
      this.dragLast = { x: 0, y: 0, t: 0 };
      this.ghostAlpha = 1;

      this._initDom();
      this._initThree();
      this.worldObserver = new LiveWorldObserver(this.host);
      this.dock = new BottomDock(this.shadow, this);
      this.worldObserver.onUpdate = () => {
        if (!this.settings.enabled || this.isTabDnd()) return;
        if (this.hasSpawnedInitial) {
          this._refreshPlatformsAndPopups();
        }
        if (this.dock?.zone?.classList?.contains('open') && !this.dock?.runningChoice) {
          this.dock.renderStoryHud?.();
        }
      };
      this.worldObserver.start();
      this.platforms = scanDomPlatforms(this.host);
      this._bindEvents();

      this._loadSettings().then(() => {
        this._syncAppearance();
        this._animate();

        // Allow background DND worker tabs to resume queued workflows even when unfocused
        let resumedWorkflow = false;
        const triggerWorkflowResume = () => {
          if (resumedWorkflow) return;
          resumedWorkflow = true;
          setTimeout(() => this.dock?.agent?.resumePendingWorkflow?.(), 240);
        };

        const triggerInitialBottomPortal = () => {
          triggerWorkflowResume();
          if (this.hasSpawnedInitial) return;
          if (!this.settings.enabled || this.isTabDnd()) return;
          if (document.visibilityState !== 'visible') return;
          this.hasSpawnedInitial = true;
          this._ensureTopLayer();
          requestAnimationFrame(() => {
            setTimeout(() => {
              this.platforms = scanDomPlatforms(this.host);
              this.dock?.revealBriefly?.();
              const site = classifyWebsiteKnowledge(window.location.href, document);
              const enterText = site.siteId === 'youtube'
                ? 'YouTube ready — ad skip active!'
                : site.siteId === 'youtube_shorts'
                  ? 'Shorts ready — tap menu for auto-scroll!'
                  : site.domainId === 'linkedin'
                    ? 'LinkedIn ready — DMs & Apply menu!'
                    : 'hi';
              this.spawnFromPortal({ fromDock: true, force: true, text: enterText });
            }, 180);
          });
        };

        if (document.readyState === 'complete') {
          triggerInitialBottomPortal();
        } else {
          window.addEventListener('load', triggerInitialBottomPortal, { once: true });
          setTimeout(triggerInitialBottomPortal, 900);
        }

        document.addEventListener('visibilitychange', () => {
          if (!this.hasSpawnedInitial && document.visibilityState === 'visible') {
            triggerInitialBottomPortal();
          }
        });
      });
    }

    _initDom() {
      this.host = document.createElement('div');
      this.host.id = 'pawply-root';
      Object.assign(this.host.style, {
        position: 'fixed',
        inset: '0',
        margin: '0',
        padding: '0',
        border: 'none',
        background: 'transparent',
        maxWidth: 'none',
        maxHeight: 'none',
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: '2147483647',
        overflow: 'hidden'
      });

      this.shadow = this.host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = `
        :host { all: initial; }
        .pawply-stage {
          position: fixed;
          inset: 0;
          pointer-events: none;
          transition: opacity 220ms ease;
        }
        canvas.pawply-canvas {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          display: block;
          z-index: 1;
        }
        .pawply-hitbox {
          position: fixed;
          pointer-events: auto;
          cursor: grab;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          z-index: 2147483646;
          transform: translate(-50%, -100%);
          border-radius: 50%;
        }
        .pawply-hitbox.grabbing {
          cursor: grabbing;
        }
        .pawply-fx {
          position: fixed;
          inset: 0;
          z-index: 2;
          pointer-events: none;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .pawply-bubble {
          position: fixed;
          transform: translate(-50%, -100%);
          max-width: 240px;
          background: linear-gradient(145deg, rgba(24, 26, 36, 0.62) 0%, rgba(24, 26, 36, 0.42) 100%);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          color: #ffffff;
          border: 1px solid rgba(255, 255, 255, 0.34);
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.42);
          border-radius: 14px;
          padding: 6px 11px;
          font-size: 11.5px;
          font-weight: 600;
          line-height: 1.38;
          letter-spacing: 0.01em;
          white-space: pre-wrap;
          text-align: center;
          pointer-events: none;
          animation: pawply-pop var(--bubble-ms, 1450ms) cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .pawply-particle {
          position: fixed;
          transform: translate(-50%, -50%);
          font-size: 13px;
          pointer-events: none;
          animation: pawply-float 850ms ease-out forwards;
        }
        .pawply-pawprint {
          position: fixed;
          width: 6px;
          height: 6px;
          border-radius: 50%;
          transform: translate(-50%, -50%);
          background: rgba(45, 48, 66, 0.25);
          pointer-events: none;
          animation: pawply-pawfade 1600ms ease-out forwards;
        }
        .pawply-intent-layer {
          position: fixed;
          inset: 0;
          pointer-events: none;
        }
        .pawply-intent-box {
          position: fixed;
          border: 1px dashed rgba(168, 85, 247, 0.65);
          background: rgba(168, 85, 247, 0.06);
          border-radius: 6px;
          pointer-events: none;
        }
        .pawply-intent-tag {
          position: absolute;
          top: -15px;
          left: 0;
          background: rgba(20, 22, 30, 0.86);
          color: #e9d5ff;
          font-size: 9.5px;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          white-space: nowrap;
        }
        .pawply-perch {
          position: fixed;
          width: 94px;
          height: 8px;
          transform: translateX(-50%);
          border-radius: 999px;
          background: linear-gradient(145deg, rgba(255,255,255,0.45), rgba(255,255,255,0.14));
          border: 1px solid rgba(255,255,255,0.52);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255,255,255,0.7);
          backdrop-filter: blur(18px);
          pointer-events: none;
          opacity: 0;
          transition: opacity 200ms ease, left 180ms ease, top 180ms ease;
        }
        .pawply-perch.visible {
          opacity: 1;
        }
        .pawply-studio-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1;
          background: rgba(10, 12, 20, 0.34);
          backdrop-filter: blur(18px) saturate(140%);
          -webkit-backdrop-filter: blur(18px) saturate(140%);
          opacity: 0;
          pointer-events: none;
          transition: opacity 260ms ease;
          cursor: grab;
        }
        .pawply-studio-backdrop.open {
          opacity: 1;
          pointer-events: auto;
        }
        .pawply-studio-backdrop.grabbing {
          cursor: grabbing;
        }
        .pawply-stage {
          z-index: 4;
        }
        @keyframes pawply-pawfade {
          0% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.95); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(0.75); }
        }
        @keyframes pawply-pop {
          0% { opacity: 0; transform: translate(-50%, -70%) scale(0.75); }
          14% { opacity: 1; transform: translate(-50%, -105%) scale(1.04); }
          26% { transform: translate(-50%, -100%) scale(1); }
          84% { opacity: 1; transform: translate(-50%, -112%) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -126%) scale(0.95); }
        }
        @keyframes pawply-float {
          0% { opacity: 0; transform: translate(-50%, -40%) scale(0.6); }
          20% { opacity: 1; transform: translate(-50%, -70%) scale(1.05); }
          100% { opacity: 0; transform: translate(-50%, -170%) scale(0.85); }
        }
        ${PORTAL_CSS}
        ${DOCK_CSS}
      `;
      this.shadow.appendChild(style);

      this.stageEl = document.createElement('div');
      this.stageEl.className = 'pawply-stage';

      this.fxLayer = document.createElement('div');
      this.fxLayer.className = 'pawply-fx';

      this.intentLayer = document.createElement('div');
      this.intentLayer.className = 'pawply-intent-layer';

      this.perchEl = document.createElement('div');
      this.perchEl.className = 'pawply-perch';

      this.studioBackdrop = document.createElement('div');
      this.studioBackdrop.className = 'pawply-studio-backdrop';

      this.studioPortalEl = document.createElement('div');
      this.studioPortalEl.className = 'pawply-studio-portal';

      // Document Scan Studio Card (centered over blurred background with Saber beam)
      this.docCard = document.createElement('div');
      this.docCard.className = 'pawply-doc-card';

      const docHead = document.createElement('div');
      docHead.className = 'pawply-doc-head';
      const docMeta = document.createElement('div');
      docMeta.className = 'pawply-doc-meta';
      this.docTitleEl = document.createElement('span');
      this.docTitleEl.className = 'pawply-doc-title';
      docMeta.appendChild(this.docTitleEl);

      const xpControls = document.createElement('div');
      xpControls.className = 'pawply-xp-controls';

      const docMinBtn = document.createElement('button');
      docMinBtn.className = 'pawply-xp-btn pawply-xp-min';
      docMinBtn.title = 'Minimize';
      docMinBtn.innerHTML = `<svg width="10" height="10" viewBox="0 0 12 12"><rect x="2" y="8.5" width="8" height="2" rx="0.5" fill="currentColor"/></svg>`;
      docMinBtn.onclick = () => this.exitDocumentScanMode();

      const docCloseBtn = document.createElement('button');
      docCloseBtn.className = 'pawply-xp-btn pawply-xp-close';
      docCloseBtn.title = 'Close';
      docCloseBtn.innerHTML = `<svg width="10" height="10" viewBox="0 0 12 12"><path d="M2.4 2.4L9.6 9.6M9.6 2.4L2.4 9.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
      docCloseBtn.onclick = () => this.exitDocumentScanMode();

      xpControls.append(docMinBtn, docCloseBtn);
      docHead.append(docMeta, xpControls);

      this.docStageEl = document.createElement('div');
      this.docStageEl.className = 'pawply-doc-stage';
      this.docSaberEl = document.createElement('div');
      this.docSaberEl.className = 'pawply-doc-saber';

      this.docCard.append(docHead, this.docStageEl, this.docSaberEl);

      // Dedicated Shadow DOM hitbox ensures drag-and-drop works reliably on Gmail, Discord, etc.
      this.hitbox = document.createElement('div');
      this.hitbox.className = 'pawply-hitbox';
      this.hitbox.draggable = false;

      this.shadow.appendChild(this.studioBackdrop);
      this.shadow.appendChild(this.docCard);
      this.shadow.appendChild(this.stageEl);
      this.stageEl.appendChild(this.studioPortalEl);
      this.stageEl.appendChild(this.perchEl);
      this.stageEl.appendChild(this.intentLayer);
      this.stageEl.appendChild(this.fxLayer);
      this.shadow.appendChild(this.hitbox);
      (document.body || document.documentElement).appendChild(this.host);
    }

    _initThree() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      this.fovDeg = 16;
      this.fovRad = (this.fovDeg * Math.PI) / 180;

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(this.fovDeg, vw / vh, 10, 8000);
      this._updateCamera();

      this.renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(vw, vh);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.domElement.className = 'pawply-canvas';
      this.stageEl.prepend(this.renderer.domElement);

      configurePetStage(this.renderer, this.scene);

      this.rig = new PetRig();
      this.scene.add(this.rig.root);
      this.scene.add(this.rig.shadowMesh);
    }

    _updateCamera() {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      this.camZ = (vh / 2) / Math.tan(this.fovRad / 2);
      this.camera.aspect = vw / vh;
      this.camera.position.set(0, 0, this.camZ);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateProjectionMatrix();
    }

    _screenToWorld(px, py, z) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scaleAtZ = (this.camZ - z) / this.camZ;
      return {
        x: (px - vw / 2) * scaleAtZ,
        y: (vh / 2 - py) * scaleAtZ,
        z,
        scaleAtZ
      };
    }

    isTabDnd() {
      if (this.settings?.dnd) return true;
      return Boolean(this.myTabId && Array.isArray(this.settings?.dndTabIds) && this.settings.dndTabIds.includes(this.myTabId));
    }

    _ensureTopLayer() {
      if (!this.host || !document.documentElement) return;
      try {
        if (document.documentElement.lastElementChild !== this.host) {
          document.documentElement.appendChild(this.host);
        }
        const topDialog = [...document.querySelectorAll('dialog[open], [popover]:popover-open')]
          .find((el) => el !== this.host && !this.host.contains(el));
        if (topDialog && typeof this.host.showPopover === 'function') {
          if (this.host.getAttribute('popover') !== 'manual') {
            this.host.setAttribute('popover', 'manual');
          }
          if (this.host.matches(':popover-open')) {
            this.host.hidePopover();
          }
          this.host.showPopover();
        } else if (!topDialog && this.host.hasAttribute('popover') && this.host.matches(':popover-open')) {
          this.host.hidePopover();
        }
      } catch (_) {}
    }

    async _loadSettings() {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        try {
          const res = await chrome.storage.local.get('pawplySettings');
          if (res?.pawplySettings && res.pawplySettings.settingsVersion === DEFAULT_SETTINGS.settingsVersion) {
            this.settings = { ...DEFAULT_SETTINGS, ...res.pawplySettings };
          } else {
            this.settings = { ...DEFAULT_SETTINGS };
            chrome.storage.local.set({ pawplySettings: this.settings }).catch(() => {});
          }
        } catch (_) {}
      }
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        try {
          const tabInfo = await chrome.runtime.sendMessage({ type: 'PAWPLY_GET_MY_TAB' }).catch(() => null);
          if (tabInfo?.tabId) this.myTabId = tabInfo.tabId;
        } catch (_) {}
      }
    }

    _syncAppearance() {
      const clean = sanitizeCustomizationForSpecies(this.settings);
      Object.assign(this.settings, clean);
      const tabDnd = this.isTabDnd();
      const petActive = Boolean(this.settings.enabled && !tabDnd);
      this.host.style.display = '';
      this.stageEl.style.display = petActive ? 'block' : 'none';
      this.hitbox.style.display = petActive ? 'block' : 'none';
      if (this.dock) {
        this.dock.setVisible(this.settings.dockOpen !== false);
        this.dock.syncTheme();
        this.dock.renderStoryHud?.();
      }
      this._ensureTopLayer();
      this.rig.setAppearance(clean.species, clean.coat, clean.hat, {
        eyeColor: clean.eyeColor
      });
    }

    _bindEvents() {
      const unlock = () => unlockAudio();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });

      window.addEventListener('resize', () => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        this._updateCamera();
        this.renderer.setSize(vw, vh);
        this.pos.x = Math.min(vw - 24, Math.max(24, this.pos.x));
        this.pos.y = Math.min(vh - 64, this.pos.y);
        this.platforms = scanDomPlatforms(this.host);
      });

      window.addEventListener('scroll', (e) => {
        if (this.host && (e.target === this.host || this.host.contains(e.target))) return;
        this.isScrolling = true;
        clearTimeout(this.scrollEndTimer);
        this.scrollEndTimer = setTimeout(() => {
          this.isScrolling = false;
          this.platforms = scanDomPlatforms(this.host);
        }, 520);

        if (this.grounded && !this.dragging && !this.jumpFlight && !this.busyScripted) {
          const cur = this.currentPlatform;
          if (cur && !cur.isStagnant && !cur.isPerch) {
            this.walkTargetX = null;
            this.platforms = scanDomPlatforms(this.host);
            const stagnant = this.platforms.find((p) => p.isStagnant && p.el);
            if (stagnant) {
              this.jumpToElement(stagnant.el);
            } else {
              this.jumpToPerch();
            }
          }
        }
      }, { capture: true, passive: true });

      let suppressPageClickUntil = 0;

      // Block underlying page mouse/drag/click events whenever interacting with the pet hitbox
      for (const evtName of ['mousedown', 'mouseup', 'click', 'auxclick', 'dragstart', 'selectstart']) {
        this.hitbox.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }, true);
      }

      // Also swallow stray click right after releasing a pet drag anywhere on the page
      window.addEventListener('click', (e) => {
        if (this.dragging || performance.now() < suppressPageClickUntil) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      }, true);

      // Interactive Shadow DOM Hitbox Drag & Toss
      this.hitbox.addEventListener('pointerdown', (e) => {
        if (!this.settings.enabled || e.button !== 0) return;
        unlockAudio();
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        try { this.hitbox.setPointerCapture(e.pointerId); } catch (_) {}

        this.dragging = true;
        this.dragMoved = false;
        this.jumpFlight = null;
        this.walkTargetX = null;
        this.grounded = false;
        this.host.style.pointerEvents = 'auto';
        this.stageEl.style.pointerEvents = 'auto';
        this.hitbox.classList.add('grabbing');
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.vel = { x: 0, y: 0, z: 0 };
      });

      const onPointerMove = (e) => {
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
        if (!this.dragging) return;
        e.preventDefault();
        e.stopPropagation();
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 5) this.dragMoved = true;

        const now = performance.now();
        const dt = Math.max(8, now - this.dragLast.t) / 1000;
        this.vel.x = (e.clientX - this.dragLast.x) / dt;
        this.vel.y = (e.clientY - this.dragLast.y) / dt;
        this.pos.x = e.clientX;
        this.pos.y = e.clientY + 24;
        this.fallStartY = this.pos.y;
        this.dragLast = { x: e.clientX, y: e.clientY, t: now };
      };

      const onPointerUp = (e) => {
        if (!this.dragging) return;
        e.preventDefault();
        e.stopPropagation();
        suppressPageClickUntil = performance.now() + 260;
        this.dragging = false;
        this.host.style.pointerEvents = 'none';
        this.stageEl.style.pointerEvents = 'none';
        this.hitbox.classList.remove('grabbing');
        try { this.hitbox.releasePointerCapture(e.pointerId); } catch (_) {}

        if (!this.dragMoved) {
          this.vel.y = -270;
          this.grounded = false;
          this.fallStartY = this.pos.y;
          this.rig.triggerSquash(0.82, 1.24, 0.82);
          this.rig.triggerBark(0.45);
          this.rig.triggerSpin(0.55);
          this.spawnParticle('♥', '#ff6b93');
          this.spawnBubble(this._randomLine('pat'), { speak: true, forceVoice: true, doubleVoice: true });
        } else {
          this.vel.x = Math.max(-850, Math.min(850, this.vel.x * 0.55));
          this.vel.y = Math.max(-720, Math.min(420, this.vel.y * 0.55));
          this.fallStartY = this.pos.y;
          this.didBigFallQuip = false;
          if (Math.hypot(this.vel.x, this.vel.y) > 160) {
            this.rig.triggerBark(0.35);
            this.spawnBubble(this._randomLine('toss'), { speak: true, forceVoice: true });
          }
        }
      };

      this.hitbox.addEventListener('pointermove', onPointerMove);
      this.hitbox.addEventListener('pointerup', onPointerUp);
      this.hitbox.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('pointermove', onPointerMove, { capture: true });
      window.addEventListener('pointerup', onPointerUp, { capture: true });
      window.addEventListener('blur', () => {
        if (this.dragging) {
          this.dragging = false;
          this.host.style.pointerEvents = 'none';
          this.stageEl.style.pointerEvents = 'none';
          this.hitbox.classList.remove('grabbing');
        }
      });

      // 360-degree drag rotation on blurred Studio backdrop
      this.studioBackdrop.addEventListener('pointerdown', (e) => {
        if (!this.studioMode || e.button !== 0) return;
        this.studioDragging = true;
        this.studioDragX = e.clientX;
        this.studioBackdrop.classList.add('grabbing');
        try { this.studioBackdrop.setPointerCapture(e.pointerId); } catch (_) {}
      });
      this.studioBackdrop.addEventListener('pointermove', (e) => {
        if (!this.studioDragging) return;
        const dx = e.clientX - this.studioDragX;
        this.studioDragX = e.clientX;
        this.studioSpinYaw += dx * 0.014;
      });
      const stopStudioDrag = (e) => {
        if (!this.studioDragging) return;
        this.studioDragging = false;
        this.studioBackdrop.classList.remove('grabbing');
        try { this.studioBackdrop.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      this.studioBackdrop.addEventListener('pointerup', stopStudioDrag);
      this.studioBackdrop.addEventListener('pointercancel', stopStudioDrag);

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.studioMode) this.dock?.closeStudio?.();
          else if (this.docMode) this.exitDocumentScanMode();
        }
      });

      this.hitbox.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextMode = this.settings.mode === 'chill' ? 'parkour' : 'chill';
        this.updateSettings({ mode: nextMode });
        this.spawnBubble(nextMode === 'parkour' ? 'parkour!' : 'chill mode~', { speak: true, forceVoice: true });
      });

      // Cheer when user focuses an input box
      window.addEventListener('focusin', (e) => {
        if (!this.settings.enabled || this.isTabDnd() || this.settings.mode !== 'parkour' || this.busyScripted) return;
        const target = e.target;
        if (!target || (this.host && this.host.contains(target))) return;
        const tag = target.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') return;
        const now = performance.now();
        if (now - this.lastTypingReactTime < 6000) return;
        this.lastTypingReactTime = now;
        this.walkTargetX = null;
        this.parkourTimer = 2.6;
        this.jumpToElement(target, { edge: 'left', bubble: this._randomLine('typing') });
      });

      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && changes.pawplySettings?.newValue) {
            this.settings = { ...DEFAULT_SETTINGS, ...changes.pawplySettings.newValue };
            this._syncAppearance();
          }
        });
      }

      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
          if (msg?.type === 'PAWPLY_UPDATE_SETTINGS') {
            this.settings = { ...this.settings, ...msg.payload };
            this._syncAppearance();
            sendResponse({ ok: true });
          } else if (msg?.type === 'PAWPLY_ACTION') {
            this.handleExternalCommand(msg.action, msg.payload);
            sendResponse({ ok: true });
          } else if (msg?.type === 'PAWPLY_PORTAL_ENTER') {
            if (this.isTabDnd()) { sendResponse({ ok: false, dnd: true }); return; }
            this.hasSpawnedInitial = true;
            this._ensureTopLayer();
            if (msg.payload?.fromDock) this.dock?.revealBriefly();
            this.spawnFromPortal(msg.payload || {});
            sendResponse({ ok: true });
          } else if (msg?.type === 'PAWPLY_PORTAL_EXIT') {
            this.exitIntoPortal(msg.payload || {});
            sendResponse({ ok: true, yRatio: this.pos.y / Math.max(1, window.innerHeight) });
          } else if (msg?.type === 'PAWPLY_EXTRACT_PAGE_TEXT') {
            const raw = (document.body?.innerText || '').replace(/\s+/g, ' ').trim();
            sendResponse({
              ok: true,
              title: document.title || '',
              url: window.location.href,
              text: raw.slice(0, 7000)
            });
          } else if (msg?.type === 'PAWPLY_PING') {
            sendResponse({ alive: true, settings: this.settings });
          }
        });
      }

      window.addEventListener('message', (event) => {
        if (event.source !== window || !event.data?.pawplyCmd) return;
        this.handleExternalCommand(event.data.pawplyCmd, event.data.payload);
      });
    }

    updateSettings(patch) {
      const merged = { ...this.settings, ...patch };
      this.settings = { ...merged, ...sanitizeCustomizationForSpecies(merged) };
      this._syncAppearance();
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ pawplySettings: this.settings }).catch(() => {});
      }
    }

    _randomLine(category = 'roam') {
      const bank = PERSONALITY_LINES[this.settings.species] || PERSONALITY_LINES.cat;
      const lines = bank[category] || bank.roam;
      return lines[Math.floor(Math.random() * lines.length)];
    }

    spawnPawPrint() {
      const div = document.createElement('div');
      div.className = 'pawply-pawprint';
      div.style.left = `${this.pos.x + (Math.random() * 10 - 5)}px`;
      div.style.top = `${this.pos.y - 2}px`;
      this.fxLayer.appendChild(div);
      setTimeout(() => div.remove(), 1600);
    }

    renderIntentBoxes(intentMap) {
      this.intentLayer.textContent = '';
      for (const n of intentMap) {
        const box = document.createElement('div');
        box.className = 'pawply-intent-box';
        box.style.left = `${n.rect.left}px`;
        box.style.top = `${n.rect.top}px`;
        box.style.width = `${Math.max(12, n.rect.width)}px`;
        box.style.height = `${Math.max(12, n.rect.height)}px`;
        const tag = document.createElement('span');
        tag.className = 'pawply-intent-tag';
        tag.textContent = n.label ? `${n.intent}: ${n.label.slice(0, 18)}` : n.intent;
        box.appendChild(tag);
        this.intentLayer.appendChild(box);
      }
    }

    spawnBubble(text, { speak = true, forceVoice = false, doubleVoice = false, duration = 1460 } = {}) {
      if (!text) return;
      this.fxLayer.querySelectorAll('.pawply-bubble').forEach((b) => b.remove());
      const div = document.createElement('div');
      div.className = 'pawply-bubble';
      div.textContent = text;
      div.style.setProperty('--bubble-ms', `${duration}ms`);
      div.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, this.pos.x))}px`;
      const effScale = (this.settings.size || 1.65) * (this.studioMode ? this.studioScaleBoost : 1);
      div.style.top = `${Math.max(48, this.pos.y - 46 * effScale)}px`;
      this.fxLayer.appendChild(div);
      setTimeout(() => div.remove(), duration + 40);

      if (speak && this.settings.soundEnabled) {
        playPetVoice(this.settings.species, { force: forceVoice, double: doubleVoice });
      }
    }

    spawnParticle(char, color = '#ff85a1') {
      const div = document.createElement('div');
      div.className = 'pawply-particle';
      div.textContent = char;
      div.style.color = color;
      div.style.left = `${this.pos.x + (Math.random() * 24 - 12)}px`;
      div.style.top = `${this.pos.y - 36}px`;
      this.fxLayer.appendChild(div);
      setTimeout(() => div.remove(), 860);
    }

    getPerchPlatform(xHint = null) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const px = Math.max(70, Math.min(vw - 70, xHint ?? (vw - 110)));
      const py = vh - 68;
      return {
        el: null,
        kind: 'perch',
        isPerch: true,
        isStagnant: true,
        xMin: px - 42,
        xMax: px + 42,
        centerX: px,
        y: py,
        z: 18
      };
    }

    _updatePerchVisual(platform) {
      if (platform?.isPerch && this.grounded && !this.dragging && !this.jumpFlight) {
        this.perchEl.style.left = `${platform.centerX}px`;
        this.perchEl.style.top = `${platform.y}px`;
        this.perchEl.classList.add('visible');
      } else {
        this.perchEl.classList.remove('visible');
      }
    }

    enterStudioMode() {
      this.studioMode = true;
      this.jumpFlight = null;
      this.walkTargetX = null;
      this.grounded = true;
      this.studioSpinYaw = -0.22;
      this._updatePerchVisual(null);
      this.studioBackdrop.classList.add('open');

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dockRect = this.dock?.zone?.getBoundingClientRect?.();
      const validTop = dockRect && dockRect.height > 10 && dockRect.top > 140 ? dockRect.top : (vh - 126);
      this.studioPortalEl.style.left = `${vw * 0.5}px`;
      this.studioPortalEl.style.top = `${Math.max(140, Math.min(vh - 178, validTop - 44))}px`;
      this.studioPortalEl.classList.remove('closed');
      this.studioPortalEl.classList.add('open');

      this.rig.triggerSquash(0.84, 1.2, 0.84);
      this.spawnBubble('studio ready', { speak: true });
    }

    setPetActivity(mode) {
      this.petActivity = mode || null;
    }

    _getStrictBounds(scaleOverride = null) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const effScale = scaleOverride ?? ((this.settings.size || 1.65) * this.portalScale * (this.studioMode ? this.studioScaleBoost : 1.0));
      const minFeetY = Math.min(vh - 90, Math.round(52 * effScale) + 10);
      const halfW = Math.round(22 * effScale) + 8;
      return {
        minX: Math.min(vw * 0.45, halfW),
        maxX: Math.max(vw * 0.55, vw - halfW),
        minFeetY,
        maxFeetY: Math.max(minFeetY + 20, vh - 14)
      };
    }

    _triggerHeadBonk(minFeetY) {
      this.pos.y = minFeetY;
      this.grounded = false;
      this.jumpFlight = null;
      this.walkTargetX = null;
      this.vel.y = Math.max(195, Math.abs(this.vel.y) * 0.48 + 145);
      this.vel.x = Math.abs(this.vel.x) > 25 ? this.vel.x * 0.85 : (Math.random() < 0.5 ? -130 : 130);
      this.fallStartY = this.pos.y;
      this.rig.triggerSquash(1.38, 0.56, 1.32);
      this.rig.triggerBonk(0.95);
      const now = performance.now();
      if (now - this.lastBonkAt > 900) {
        this.lastBonkAt = now;
        this.spawnParticle('✦', '#fbbf24');
        this.spawnBubble('bonk!', { speak: true });
      }
    }

    async enterDocumentScanMode(doc, { scanning = true } = {}) {
      if (this.studioMode) this.dock?.closeStudio?.();
      this.docMode = true;
      this.docScanning = Boolean(scanning);
      this.docInside = !scanning;
      this.docPetRel = { x: 0.78, y: 0.88 };
      this.jumpFlight = null;
      this.walkTargetX = null;
      this.studioBackdrop.classList.add('open');
      this.docCard.classList.add('open');
      this.updateDocumentScanCard(doc, { scanning, skipJump: true });
      this._updatePerchVisual(null);
      this.rig.triggerSquash(0.86, 1.18, 0.86);
      this.spawnParticle('✦', '#67e8f9');
    }

    jumpInsideDocument(xRatio = 0.76, yRatio = 0.88, bubbleText = null) {
      if (!this.docMode) return Promise.resolve();
      const stageRect = (this.docStageEl?.querySelector('.pawply-doc-page') || this.docStageEl)?.getBoundingClientRect?.();
      const bounds = this._getStrictBounds();
      const clampedX = Math.max(0.12, Math.min(0.88, Number(xRatio) || 0.76));
      const clampedY = Math.max(0.22, Math.min(0.92, Number(yRatio) || 0.88));
      this.docInside = true;
      this.docPetRel = { x: clampedX, y: clampedY };

      const targetX = stageRect && stageRect.width > 40
        ? Math.max(bounds.minX, Math.min(bounds.maxX, stageRect.left + stageRect.width * clampedX))
        : this.pos.x;
      const targetY = stageRect && stageRect.height > 40
        ? Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, stageRect.top + stageRect.height * clampedY))
        : this.pos.y;

      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          this.pos.x = targetX;
          this.pos.y = targetY;
          this.pos.z = 72;
          this.grounded = true;
          this.targetYaw = targetX > window.innerWidth * 0.52 ? -0.24 : 0.24;
          this.rig.triggerSquash(1.22, 0.78, 1.22);
          this.spawnParticle('✦', '#67e8f9');
          if (bubbleText) this.spawnBubble(bubbleText, { duration: 1500 });
          resolve();
        };
        this.jumpFlight = {
          startX: this.pos.x,
          startY: this.pos.y,
          startZ: this.pos.z,
          endX: targetX,
          endY: targetY,
          endZ: 72,
          elapsed: 0,
          duration: 0.44,
          arcHeight: 74,
          onLand: finish
        };
        setTimeout(() => {
          if (!done) {
            this.jumpFlight = null;
            finish();
          }
        }, 850);
      });
    }

    updateDocumentScanCard(doc, { scanning = false, skipJump = false } = {}) {
      if (!doc || !this.docCard) return;
      const wasScanning = this.docScanning;
      this.docScanning = Boolean(scanning);

      const isSinglePage = doc.kind === 'image' || (doc.kind === 'pdf' && (doc.previewPages?.length === 1 || doc.pageCount === 1));
      this.docCard.classList.toggle('single-page', Boolean(isSinglePage));

      const meta = doc.kind === 'pdf'
        ? `PDF · ${doc.pageCount || 1} page${(doc.pageCount || 1) > 1 ? 's' : ''}`
        : doc.kind === 'image'
          ? `Image${doc.width ? ` · ${doc.width}x${doc.height}` : ''}`
          : 'Document';
      this.docTitleEl.textContent = `${doc.fileName} · ${meta}`;
      this.docSaberEl.classList.toggle('scanning', Boolean(scanning));

      // Render pages/image once cleanly without re-decoding flicker on state updates
      const renderKey = `${doc.fileName}:${doc.previewPages?.length || 0}:${Boolean(doc.imageUrl)}:${doc.text?.length || 0}`;
      if (this._docRenderKey !== renderKey) {
        this._docRenderKey = renderKey;
        while (this.docStageEl.firstChild) this.docStageEl.removeChild(this.docStageEl.firstChild);

        if (doc.kind === 'pdf' && doc.previewPages?.length) {
          for (const src of doc.previewPages) {
            const img = document.createElement('img');
            img.className = 'pawply-doc-page';
            img.src = src;
            img.alt = doc.fileName;
            this.docStageEl.appendChild(img);
          }
        } else if (doc.kind === 'image' && doc.imageUrl) {
          const img = document.createElement('img');
          img.className = 'pawply-doc-page';
          img.src = doc.imageUrl;
          img.alt = doc.fileName;
          this.docStageEl.appendChild(img);
        } else if (doc.text) {
          const pre = document.createElement('div');
          pre.className = 'pawply-doc-text';
          pre.textContent = doc.text.slice(0, 6000);
          this.docStageEl.appendChild(pre);
        }
      }

      if (wasScanning && !scanning && !skipJump && this.docMode) {
        this.jumpInsideDocument(0.78, 0.88);
      }
    }

    exitDocumentScanMode() {
      if (!this.docMode) return;
      this.docMode = false;
      this.docScanning = false;
      this.docInside = false;
      this.docSaberEl.classList.remove('scanning');
      this.docCard.classList.remove('open');
      if (!this.studioMode) {
        this.studioBackdrop.classList.remove('open', 'grabbing');
      }
      this.grounded = false;
      this.vel = { x: (Math.random() - 0.5) * 90, y: -150, z: 0 };
      this.pos.z = 22;
      this.fallStartY = this.pos.y;
    }

    exitStudioMode() {
      if (!this.studioMode) return;
      this.studioMode = false;
      this.studioDragging = false;
      this.studioBackdrop.classList.remove('open', 'grabbing');
      this.studioPortalEl.classList.remove('open', 'closed');
      this.studioScaleBoost = 1.0;
      this.portalScale = 1.0;
      this.targetPortalScale = 1.0;
      this.targetYaw = -0.25;
      this.yaw = -0.25;
      this.rig.root.rotation.x = 0;
      this.grounded = false;
      this.vel = { x: 0, y: -180, z: 0 };
      this.pos.z = 24;
      this.fallStartY = this.pos.y;
    }

    applyCustomWithTransition(patch, { kind = 'saber' } = {}) {
      if (!this.studioMode) {
        this.updateSettings(patch);
        return;
      }

      if (kind === 'portal') {
        // Close portal briefly as old pet drops in -> reopen & pop new species up!
        this.targetPortalScale = 0.06;
        this.studioPortalEl.classList.remove('open');
        this.studioPortalEl.classList.add('closed');
        this.rig.triggerSquash(1.22, 0.72, 1.22);

        setTimeout(() => {
          this.updateSettings(patch);
          this.studioPortalEl.classList.remove('closed');
          this.studioPortalEl.classList.add('open');
          this.targetPortalScale = 1.0;
          this.rig.triggerSquash(0.78, 1.28, 0.78);
          this.rig.triggerBark(0.45);
          this.spawnParticle('✦', '#c084fc');
          this.spawnParticle('✦', '#67e8f9');
          this.spawnBubble(this._randomLine('roam'), { speak: true, forceVoice: true });
        }, 210);
      } else {
        // Saber laser scan sweep across the pet!
        spawnSaberScan(this.fxLayer, this.pos.x, this.pos.y);
        this.rig.triggerSpin(0.45);
        setTimeout(() => {
          this.updateSettings(patch);
          this.rig.triggerSquash(1.18, 0.84, 1.18);
          this.spawnParticle('✦', '#67e8f9');
        }, 160);
      }
    }

    jumpToPerch() {
      const perch = this.getPerchPlatform();
      return new Promise((resolve) => {
        let done = false;
        const dx = perch.centerX - this.pos.x;
        const dist = Math.hypot(dx, perch.y - this.pos.y) || 0;
        const duration = Math.max(0.28, Math.min(0.62, 0.25 + dist / 1500));
        this.targetYaw = dx >= 0 ? 0.45 : -0.45;
        this.rig.triggerSquash(1.14, 0.84, 1.14);

        const finish = () => {
          if (done) return;
          done = true;
          this.currentPlatform = perch;
          this.grounded = true;
          this.targetYaw = -0.25;
          this.rig.triggerSquash(1.2, 0.8, 1.18);
          this._updatePerchVisual(perch);
          resolve();
        };

        this.jumpFlight = {
          startX: this.pos.x,
          startY: this.pos.y,
          startZ: this.pos.z,
          endX: perch.centerX,
          endY: perch.y,
          endZ: perch.z,
          arcHeight: Math.min(115, Math.max(40, dist * 0.18)),
          elapsed: 0,
          duration,
          onLand: finish
        };
        this.grounded = false;
        setTimeout(() => {
          if (!done) {
            this.pos.x = perch.centerX;
            this.pos.y = perch.y;
            this.pos.z = perch.z;
            this.jumpFlight = null;
            finish();
          }
        }, Math.round(duration * 1000) + 420);
      });
    }

    spawnFromPortal(opts = {}) {
      if (this.isTabDnd()) return;
      const now = performance.now();
      if (!opts.force && now - this.lastPortalAt < 950) return;
      this.lastPortalAt = now;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isDockFloor = Boolean(opts.fromDock);

      clearTimeout(this.portalPassTimer);
      this.portalPassActive = true;
      this.portalPassTimer = setTimeout(() => { this.portalPassActive = false; }, 680);

      if (isDockFloor) {
        // Large horizontal main portal cleanly above the bottom dock (guaranteed on-screen even when dock is peeking)
        const dockRect = this.dock?.zone?.getBoundingClientRect?.();
        const dockOpenTop = dockRect && dockRect.height > 10 && dockRect.top > 140 && dockRect.top < vh - 24
          ? dockRect.top
          : (vh - 76);
        const portalX = vw * 0.5;
        const portalY = Math.max(120, Math.min(vh - 108, dockOpenTop - 36));
        spawnPortalEffect(this.fxLayer, portalX, portalY, 'floor');
        this.spawnParticle('✦', '#c084fc');
        this.spawnParticle('✦', '#ff6b93');

        this.jumpFlight = null;
        this.walkTargetX = null;
        this._updatePerchVisual(null);
        this.pos = { x: portalX, y: portalY + 6, z: 42 };
        this.vel = { x: opts.vx ?? (Math.random() - 0.5) * 140, y: opts.vy ?? -420, z: 0 };
      } else {
        // Page-change or roaming portal: strictly left-most or right-most edge of the screen
        const side = opts.side === 'right' ? 'right' : 'left';
        const bounds = this._getStrictBounds();
        const portalX = side === 'right' ? vw - 12 : 12;
        const portalY = Math.max(bounds.minFeetY + 12, Math.min(vh - 95, vh * (opts.yRatio ?? 0.5)));
        spawnPortalEffect(this.fxLayer, portalX, portalY, 'vertical');
        this.spawnParticle('✦', '#c084fc');
        this.spawnParticle('✦', '#ff6b93');

        this.jumpFlight = null;
        this.walkTargetX = null;
        this._updatePerchVisual(null);
        this.pos = { x: portalX, y: portalY + 12, z: 36 };
        this.vel = {
          x: side === 'right' ? -250 : 250,
          y: opts.vy ?? -260,
          z: 0
        };
      }

      this.grounded = false;
      this.fallStartY = this.pos.y;
      this.didBigFallQuip = false;
      this.targetYaw = this.vel.x >= 0 ? 0.55 : -0.55;
      this.portalScale = 0.22;
      this.targetPortalScale = 1.0;
      this.rig.triggerSquash(0.8, 1.24, 0.8);

      if (opts.text) {
        setTimeout(() => {
          this.rig.triggerBark(0.42);
          this.spawnBubble(opts.text, { speak: true });
        }, 280);
      }
    }

    exitIntoPortal(opts = {}) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const side = opts.side === 'left' ? 'left' : 'right';
      const bounds = this._getStrictBounds();
      const portalX = side === 'right' ? vw - 12 : 12;
      const portalY = Math.max(bounds.minFeetY + 12, Math.min(vh - 95, this.pos.y - 16));
      spawnPortalEffect(this.fxLayer, portalX, portalY, 'vertical');
      clearTimeout(this.portalPassTimer);
      this.portalPassActive = true;
      this.portalPassTimer = setTimeout(() => { this.portalPassActive = false; }, 680);

      this.targetYaw = side === 'right' ? 0.7 : -0.7;
      this.targetPortalScale = 0.15;
      this.vel = { x: (portalX - this.pos.x) * 3.5, y: -120, z: 0 };
      this.grounded = false;
      setTimeout(() => {
        this.portalScale = 1.0;
        this.targetPortalScale = 1.0;
      }, 650);
    }

    walkThroughSidePortal() {
      if (this.studioMode || this.docMode || this.busyScripted) return;
      const exitSide = this.pos.x >= window.innerWidth * 0.5 ? 'right' : 'left';
      const enterSide = exitSide === 'right' ? 'left' : 'right';
      const yRatio = Math.max(0.24, Math.min(0.75, this.pos.y / Math.max(1, window.innerHeight)));
      this.busyScripted = true;
      this.exitIntoPortal({ side: exitSide });
      setTimeout(() => {
        this.spawnFromPortal({ side: enterSide, yRatio, force: true });
        setTimeout(() => { this.busyScripted = false; }, 380);
      }, 520);
    }

    async askAutonomousAIQuip(forceVoice = false) {
      if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
      try {
        const rawElText = (this.currentPlatform?.el?.innerText || this.currentPlatform?.el?.placeholder || this.currentPlatform?.el?.getAttribute?.('aria-label') || '').replace(/\s+/g, ' ').trim();
        const elText = /^\d+\s+notification/i.test(rawElText) ? '' : rawElText;
        const screen = analyzeScreenContext(this.dock?.agent?.getMap?.() || []);

        const res = await chrome.runtime.sendMessage({
          type: 'PAWPLY_ASK_AI_QUIP',
          payload: {
            species: this.settings.species,
            hat: this.settings.hat,
            where: screen.where,
            pageTitle: screen.title,
            headings: screen.headings,
            pageSnippet: screen.mainSnippet.slice(0, 320),
            elementText: elText,
            elementKind: this.currentPlatform?.kind || 'page'
          }
        });
        if (res?.text) {
          this.rig.triggerBark(0.48);
          this.rig.triggerSquash(1.12, 0.9, 1.12);
          this.spawnBubble(res.text, { speak: true, forceVoice, doubleVoice: forceVoice, duration: 2800 });
        }
      } catch (_) {}
    }

    handleExternalCommand(cmd, payload = {}) {
      if (cmd === 'CELEBRATE') {
        this.vel.y = -320;
        this.grounded = false;
        this.rig.triggerSquash(0.8, 1.24, 0.8);
        this.spawnBubble(payload.text || 'applied! ✓', { speak: true, doubleVoice: true });
        for (let i = 0; i < 6; i++) {
          setTimeout(() => this.spawnParticle(['✦', '♥', '★'][i % 3], ['#ff6b93', '#ffb84d', '#58c9b9'][i % 3]), i * 70);
        }
      } else if (cmd === 'SAY_AI_QUIP') {
        this.askAutonomousAIQuip(true);
      } else if (cmd === 'JUMP_TO_SELECTOR') {
        const el = document.querySelector(payload.selector);
        if (el) this.jumpToElement(el, payload);
      } else if (cmd === 'RUN_DEMO_SEQUENCE') {
        this.runAutoApplyDemo();
      }
    }

    jumpToElement(el, opts = {}) {
      if (!el || !el.isConnected) return Promise.resolve();
      this._ensureTopLayer();
      const preRect = el.getBoundingClientRect();
      if (opts.allowScroll && (preRect.top < 32 || preRect.bottom > window.innerHeight - 52)) {
        try { el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' }); } catch (_) {}
      }
      this.platforms = scanDomPlatforms(this.host);
      const rawRect = opts.edge === 'top' ? el.getBoundingClientRect() : measureTightRect(el);
      const { ox, oy } = getElementViewportOffset(el);
      const rect = {
        left: rawRect.left + ox,
        right: rawRect.right + ox,
        top: rawRect.top + oy,
        bottom: rawRect.bottom + oy,
        width: rawRect.width,
        height: rawRect.height
      };
      const isModal = Boolean(el.matches?.(MODAL_SELECTOR) || el.closest(MODAL_SELECTOR));
      const stagnant = isStagnantElement(el);
      const targetZ = opts.edge === 'top' ? 96 : (isModal ? 88 : 22);
      const bounds = this._getStrictBounds();
      const clampedMin = Math.max(bounds.minX, rect.left + 6);
      const clampedMax = Math.min(bounds.maxX, rect.right - 6);
      const rawTargetX = opts.edge === 'left' ? clampedMin + 14 : (clampedMin + clampedMax) / 2;
      const targetX = Math.max(bounds.minX, Math.min(bounds.maxX, rawTargetX));
      const targetY = Math.max(bounds.minFeetY, Math.min(window.innerHeight - 64, rect.top - 1));

      return new Promise((resolve) => {
        let done = false;
        const safeCurX = Number.isFinite(this.pos.x) ? this.pos.x : targetX;
        const safeCurY = Number.isFinite(this.pos.y) ? this.pos.y : targetY;
        const dx = targetX - safeCurX;
        const dist = Math.hypot(dx, targetY - safeCurY) || 0;
        const duration = Math.max(0.32, Math.min(0.75, 0.28 + dist / 1450));
        const safeMaxArc = Math.max(8, Math.min(safeCurY, targetY) - bounds.minFeetY - 4);
        const arcHeight = Math.min(safeMaxArc, Math.min(145, Math.max(24, dist * 0.22)));

        this.targetYaw = dx >= 0 ? 0.55 : -0.55;
        this.rig.triggerSquash(1.18, 0.8, 1.15);
        this._updatePerchVisual(null);

        const finish = () => {
          if (done) return;
          done = true;
          this.currentPlatform = {
            el,
            kind: isModal ? 'modal' : 'dom',
            isModal,
            isStagnant: stagnant,
            y: targetY,
            z: targetZ,
            xMin: clampedMin,
            xMax: Math.max(clampedMin + 14, clampedMax),
            centerX: (clampedMin + Math.max(clampedMin + 14, clampedMax)) * 0.5
          };
          this.grounded = true;
          this.targetYaw = -0.25;
          this.rig.triggerSquash(1.24, 0.76, 1.2);
          squishElement(el);
          this._updatePerchVisual(null);
          if (opts.bubble) {
            this.rig.triggerBark(0.42);
            this.spawnBubble(opts.bubble, { speak: true });
          }
          if (opts.hoverOnly) {
            triggerHoverOnElement(el);
            this.spawnParticle('✦', '#38bdf8');
          } else if (opts.clickOnLand) {
            const clickable = el.closest('a, button, [role="button"], [role="listitem"], [role="treeitem"], [role="tab"], [role="link"], [tabindex="0"]') || el;
            const cx = (clampedMin + clampedMax) / 2;
            const cy = Math.min(window.innerHeight - 10, rect.top + Math.min(18, rect.height / 2));
            const evOpts = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy };
            try {
              clickable.dispatchEvent(new PointerEvent('pointerdown', evOpts));
              clickable.dispatchEvent(new MouseEvent('mousedown', evOpts));
              clickable.dispatchEvent(new PointerEvent('pointerup', evOpts));
              clickable.dispatchEvent(new MouseEvent('mouseup', evOpts));
              clickable.click();
            } catch (_) {
              clickable.click();
            }
            this.spawnParticle('✦', '#67c2ff');
          }
          resolve();
        };

        this.jumpFlight = {
          startX: safeCurX,
          startY: safeCurY,
          startZ: Number.isFinite(this.pos.z) ? this.pos.z : targetZ,
          endX: targetX,
          endY: targetY,
          endZ: targetZ,
          arcHeight,
          elapsed: 0,
          duration,
          onLand: finish
        };
        this.grounded = false;
        setTimeout(() => {
          if (!done) {
            this.pos.x = targetX;
            this.pos.y = targetY;
            this.pos.z = targetZ;
            this.jumpFlight = null;
            finish();
          }
        }, Math.round(duration * 1000) + 450);
      });
    }

    async barkTypeInto(el, text, bubbleText, { pressEnter = false } = {}) {
      if (!el || !el.isConnected) return;
      await this.jumpToElement(el, { edge: 'left', allowScroll: true, bubble: bubbleText || 'typing...' });
      this.targetYaw = 0.22;
      this.setPetActivity('typing');
      this.rig.triggerBark(text.length * 0.045 + 0.35);

      const triggerSubmitEnter = () => {
        if (!pressEnter || !el.isConnected) return;
        const evtOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
        el.dispatchEvent(new KeyboardEvent('keydown', evtOpts));
        el.dispatchEvent(new KeyboardEvent('keypress', evtOpts));
        el.dispatchEvent(new KeyboardEvent('keyup', evtOpts));
        const searchScope = el.closest('form, yt-searchbox, [role="search"]');
        const submitBtn = searchScope?.querySelector?.(
          'button.ytSearchboxComponentSearchButton, button#search-icon-legacy, button[type="submit"], button[aria-label*="Search" i]'
        );
        if (submitBtn) {
          setTimeout(() => {
            try {
              submitBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
              submitBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
              submitBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
              submitBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
              submitBtn.click();
            } catch (_) {}
          }, 70);
        } else if (el.form && (el.type === 'search' || /search/i.test(el.name || el.getAttribute('aria-label') || el.placeholder || ''))) {
          setTimeout(() => {
            try {
              if (typeof el.form.requestSubmit === 'function') el.form.requestSubmit();
              else el.form.submit();
            } catch (_) {}
          }, 90);
        }
      };

      const setNativeInputValue = (node, nextVal) => {
        const proto = node.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
        if (desc?.set) desc.set.call(node, nextVal);
        else node.value = nextVal;
      };

      try {
        el.click?.();
        el.focus();
        if (el.isContentEditable || el.getAttribute('role') === 'textbox' || el.getAttribute('role') === 'combobox') {
          const doc = el.ownerDocument || document;
          try {
            el.click();
            const sel = doc.getSelection();
            const range = doc.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          } catch (_) {}

          for (let i = 0; i < text.length; i++) {
            if (!el.isConnected) break;
            const ch = text[i];
            let inserted = false;
            try {
              el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: ch, inputType: 'insertText' }));
              inserted = doc.execCommand('insertText', false, ch);
            } catch (_) {}
            if (!inserted) {
              el.textContent = (el.textContent || '') + ch;
              el.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' }));
            }
            if (i % 6 === 0) this.spawnParticle(ch === ' ' ? '·' : ch, '#7b84a8');
            await new Promise((r) => setTimeout(r, 24));
          }
          triggerSubmitEnter();
          return;
        }

        setNativeInputValue(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        for (let i = 0; i < text.length; i++) {
          if (!el.isConnected) break;
          setNativeInputValue(el, text.slice(0, i + 1));
          el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text[i], inputType: 'insertText' }));
          if (i % 6 === 0) {
            this.spawnParticle(text[i] === ' ' ? '·' : text[i], '#7b84a8');
          }
          await new Promise((r) => setTimeout(r, 24));
        }
        el.dispatchEvent(new Event('change', { bubbles: true }));
        triggerSubmitEnter();
      } finally {
        if (this.petActivity === 'typing') this.setPetActivity(null);
      }
    }

    async runAutoApplyDemo() {
      if (this.busyScripted) return;
      this.busyScripted = true;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));

      try {
        const applyBtn = document.querySelector('[data-pawply-apply-btn]');
        if (applyBtn) {
          await this.jumpToElement(applyBtn, { clickOnLand: true, bubble: 'ooh job!!' });
          await wait(360);
        }

        const nameInput = document.querySelector('[data-pawply-field="name"]');
        if (nameInput) {
          await this.barkTypeInto(nameInput, 'Alex Verma', this._randomLine('input'));
          await wait(240);
        }

        const emailInput = document.querySelector('[data-pawply-field="email"]');
        if (emailInput) {
          await this.barkTypeInto(emailInput, 'alex.verma@example.com', 'typing~');
          await wait(240);
        }

        const noteInput = document.querySelector('[data-pawply-field="note"]');
        if (noteInput) {
          await this.barkTypeInto(noteInput, 'Shipped 3 full-stack apps & love fast teams!', 'hire pls!');
          await wait(280);
        }

        const submitBtn = document.querySelector('[data-pawply-submit-btn]');
        if (submitBtn) {
          await this.jumpToElement(submitBtn, { clickOnLand: true, bubble: 'boom! applied ✓' });
          this.handleExternalCommand('CELEBRATE', { text: 'submitted ✓' });
          await wait(1100);
        }
      } finally {
        this.busyScripted = false;
      }
    }

    _pickParkourTarget() {
      // When any modal/popup is open, keep roaming confined to the popup & its controls
      const modalCandidates = this.platforms.filter((p) => {
        if (!p.isModal || !p.el) return false;
        const dist = Math.hypot(p.centerX - this.pos.x, p.y - this.pos.y);
        return dist > 36;
      });
      if (modalCandidates.length > 0) {
        return modalCandidates[Math.floor(Math.random() * modalCandidates.length)];
      }
      // Otherwise pick across the ENTIRE viewport (left, center, right) so chat/mail apps never trap pet on one side!
      const candidates = this.platforms.filter((p) => {
        if (!p.el || p.kind === 'floor') return false;
        const dist = Math.hypot(p.centerX - this.pos.x, p.y - this.pos.y);
        return dist > 48;
      });
      if (candidates.length === 0) return null;
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    _refreshPlatformsAndPopups() {
      this._ensureTopLayer();
      this.platforms = scanDomPlatforms(this.host);
      this.lastScanTime = performance.now();

      const topPopup = findVisiblePopups(this.host)[0]?.el || null;
      if (topPopup && topPopup !== this.lastTopPopupEl) {
        this.lastTopPopupEl = topPopup;
        if (!this.studioMode && !this.docMode && !this.dragging && !this.busyScripted) {
          this.jumpToElement(topPopup, { edge: 'top', bubble: 'ooh popup!' });
        }
      } else if (!topPopup) {
        this.lastTopPopupEl = null;
      }
    }

    _animate() {
      let last = performance.now();
      const tick = (now) => {
        requestAnimationFrame(tick);
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;

        if (!this.settings.enabled || this.isTabDnd()) return;

        if (now - this.lastScanTime > 720) {
          this._refreshPlatformsAndPopups();
        }

        const bounds = this._getStrictBounds();
        let animState = 'idle';
        if (this.studioMode) {
          // Hover cleanly above the Studio Dock's large floor portal with clear separation
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const cx = vw * 0.5;
          const dockRect = this.dock?.zone?.getBoundingClientRect?.();
          const validTop = dockRect && dockRect.height > 10 && dockRect.top > 140 ? dockRect.top : (vh - 126);
          const portalY = Math.max(140, Math.min(vh - 178, validTop - 44));
          const petY = Math.max(bounds.minFeetY, portalY - 46 + Math.sin(now * 0.0026) * 4);
          this.pos.x += (cx - this.pos.x) * Math.min(1, dt * 10);
          this.pos.y += (petY - this.pos.y) * Math.min(1, dt * 10);
          this.pos.z += (135 - this.pos.z) * Math.min(1, dt * 10);
          this.studioScaleBoost += (1.58 - this.studioScaleBoost) * Math.min(1, dt * 10);
          this.targetYaw = this.studioSpinYaw;
          this.studioPortalEl.style.left = `${cx}px`;
          this.studioPortalEl.style.top = `${portalY}px`;
          this._updatePerchVisual(null);
          animState = this.petActivity || 'idle';
        } else if (this.jumpFlight) {
          const jf = this.jumpFlight;
          jf.elapsed += dt;
          const p = Math.min(1, jf.elapsed / jf.duration);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          this.pos.x = jf.startX + (jf.endX - jf.startX) * ease;
          const linearY = jf.startY + (jf.endY - jf.startY) * ease;
          this.pos.y = linearY - Math.sin(p * Math.PI) * jf.arcHeight;
          this.pos.z = jf.startZ + (jf.endZ - jf.startZ) * ease;
          if (!this.portalPassActive) {
            this.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.pos.x));
            this.pos.y = Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, this.pos.y));
          }
          animState = 'jump';

          if (p >= 1) {
            this.jumpFlight = null;
            jf.onLand();
          }
        } else if (this.docMode) {
          const cardRect = this.docCard?.getBoundingClientRect?.();
          let targetX = window.innerWidth * 0.5;
          let targetY = bounds.minFeetY;
          let desiredYaw = -0.22;

          if (this.docInside && !this.docScanning) {
            const contentEl = this.docStageEl?.querySelector('.pawply-doc-page') || this.docStageEl;
            const stageRect = contentEl?.getBoundingClientRect?.();
            const rel = this.docPetRel || { x: 0.78, y: 0.88 };
            if (stageRect && stageRect.width > 40) {
              targetX = Math.max(bounds.minX, Math.min(bounds.maxX, stageRect.left + stageRect.width * rel.x));
              targetY = Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, stageRect.top + stageRect.height * rel.y));
              desiredYaw = rel.x > 0.5 ? -0.24 : 0.24;
            }
          } else if (cardRect && cardRect.width > 40) {
            // Stand cleanly on the right or left side outside the glass frame while analyzing
            const roomRight = window.innerWidth - cardRect.right;
            const onRight = roomRight >= 68 || roomRight >= cardRect.left;
            targetX = onRight
              ? Math.min(bounds.maxX, cardRect.right + 34)
              : Math.max(bounds.minX, cardRect.left - 34);
            targetY = Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, cardRect.top + Math.min(cardRect.height * 0.44, 210)));
            desiredYaw = onRight ? -0.62 : 0.62;
          }

          this.pos.x += (targetX - this.pos.x) * Math.min(1, dt * 10);
          this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 10);
          this.pos.z += (72 - this.pos.z) * Math.min(1, dt * 10);
          this.grounded = true;
          this.targetYaw = desiredYaw;
          this._updatePerchVisual(null);
          animState = this.petActivity || (this.docInside ? 'idle' : 'sit');
        } else if (this.dragging) {
          this.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.pos.x));
          this.pos.y = Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, this.pos.y));
          animState = 'fall';
          this.pos.z += (48 - this.pos.z) * Math.min(1, dt * 12);
        } else if (!this.grounded) {
          this.vel.y += 1200 * dt;
          this.pos.x += this.vel.x * dt;
          const prevY = this.pos.y;
          this.pos.y += this.vel.y * dt;
          this.vel.x *= Math.pow(0.86, dt * 10);

          if (!this.portalPassActive) {
            if (this.pos.x < bounds.minX) {
              this.pos.x = bounds.minX;
              this.vel.x = Math.abs(this.vel.x) * 0.65;
            } else if (this.pos.x > bounds.maxX) {
              this.pos.x = bounds.maxX;
              this.vel.x = -Math.abs(this.vel.x) * 0.65;
            }

            if (this.pos.y < bounds.minFeetY) {
              this._triggerHeadBonk(bounds.minFeetY);
            }
          }

          if (this.vel.y > 240 && (this.pos.y - this.fallStartY) > 160 && !this.didBigFallQuip) {
            this.didBigFallQuip = true;
            this.spawnBubble('whoaa!!', { speak: true });
          }

          if (this.vel.y >= 0 && !this.portalPassActive) {
            const support = findSupportingPlatform(this.platforms, this.pos.x, prevY - 6);
            if (support && this.pos.y >= support.y && support.y >= bounds.minFeetY) {
              const bigDrop = (this.pos.y - this.fallStartY) > 150;
              this.pos.y = Math.min(bounds.maxFeetY, support.y);
              this.pos.z = support.z;
              this.vel.y = 0;
              this.vel.x = 0;
              this.grounded = true;
              this.currentPlatform = support;
              this.didBigFallQuip = false;
              this.rig.triggerSquash(bigDrop ? 1.35 : 1.22, bigDrop ? 0.66 : 0.78, bigDrop ? 1.3 : 1.18);
              if (support.el) squishElement(support.el);
              this._updatePerchVisual(support);
            } else if (this.pos.y >= window.innerHeight - 68) {
              // No DOM button/text below -> summon visible frosted glass perch!
              const perch = this.getPerchPlatform(this.pos.x);
              const bigDrop = (this.pos.y - this.fallStartY) > 150;
              this.pos.y = Math.max(bounds.minFeetY, perch.y);
              this.pos.z = perch.z;
              this.vel.y = 0;
              this.vel.x = 0;
              this.grounded = true;
              this.currentPlatform = perch;
              this.didBigFallQuip = false;
              this.rig.triggerSquash(bigDrop ? 1.35 : 1.22, bigDrop ? 0.66 : 0.78, bigDrop ? 1.3 : 1.18);
              this._updatePerchVisual(perch);
            }
          }
          animState = this.vel.y > 110 ? 'fall' : 'jump';
        } else {
          // Verify grounded DOM platform still exists and is on-screen
          if (this.currentPlatform?.el && !this.currentPlatform.isPerch) {
            if (!this.currentPlatform.el.isConnected) {
              this.grounded = false;
              this.fallStartY = this.pos.y;
            }
          }
          this._updatePerchVisual(this.currentPlatform);

          // Grounded behavior
          if (this.petActivity === 'typing' || this.petActivity === 'thinking') {
            this.walkTargetX = null;
            animState = this.petActivity;
          } else if (this.isScrolling) {
            // Wait calmly on stagnant element or glass perch while user scrolls
            this.walkTargetX = null;
            animState = 'sit';
          } else if (this.settings.mode === 'parkour' && !this.isTabDnd() && !this.busyScripted) {
            if (this.walkTargetX !== null) {
              const dx = this.walkTargetX - this.pos.x;
              if (Math.abs(dx) > 4) {
                const walkSpeed = 78;
                this.pos.x += Math.sign(dx) * Math.min(Math.abs(dx), walkSpeed * dt);
                this.targetYaw = dx > 0 ? 0.65 : -0.65;
                animState = 'walk';
                this.pawStepTimer -= dt;
                if (this.pawStepTimer <= 0) {
                  this.pawStepTimer = 0.24;
                  this.spawnPawPrint();
                }

                // Cute edge slip: if it steps past the tight text/card edge, slip & fall!
                if (this.currentPlatform && !this.currentPlatform.isPerch) {
                  if (this.pos.x < this.currentPlatform.xMin - 4 || this.pos.x > this.currentPlatform.xMax + 4) {
                    this.walkTargetX = null;
                    this.grounded = false;
                    this.fallStartY = this.pos.y;
                    this.vel.y = -40;
                    this.vel.x = Math.sign(dx) * 45;
                  }
                }
              } else {
                this.walkTargetX = null;
                this.targetYaw = -0.25;
              }
            }

            this.parkourTimer -= dt;
            if (this.parkourTimer <= 0 && this.grounded) {
              this.walkTargetX = null;
              if ((this.pos.x < 105 || this.pos.x > window.innerWidth - 105) && Math.random() < 0.14) {
                this.parkourTimer = 2.2;
                this.walkThroughSidePortal();
              } else {
                const target = this._pickParkourTarget();
                if (target && target.el && Math.random() < 0.72) {
                  this.parkourTimer = 1.8 + Math.random() * 1.4;
                  const lbl = (target.el.getAttribute?.('aria-label') || target.el.placeholder || target.el.innerText || '')
                    .replace(/\s+/g, ' ').trim().slice(0, 24);
                  const reactLine = (lbl && lbl.length >= 3 && !/^\d+\s+notif|no pending/i.test(lbl) && Math.random() < 0.38)
                    ? (target.kind === 'input' ? `spying "${lbl.toLowerCase()}"` : target.kind === 'button' ? `booping "${lbl.toLowerCase()}"` : `checking "${lbl.toLowerCase()}"`)
                    : null;
                  this.jumpToElement(target.el, {
                    bubble: reactLine
                  });
                } else if (this.currentPlatform && (this.currentPlatform.xMax - this.currentPlatform.xMin) > 55) {
                  // Patrol strictly within actual text/card width (occasionally slips past edge!)
                  const overshot = (!this.currentPlatform.isPerch && Math.random() < 0.2) ? 16 : -8;
                  const minX = this.currentPlatform.xMin - overshot;
                  const maxX = this.currentPlatform.xMax + overshot;
                  this.walkTargetX = Math.max(bounds.minX, Math.min(bounds.maxX, minX + Math.random() * Math.max(12, maxX - minX)));
                  this.parkourTimer = 1.4 + Math.random() * 1.2;
                  if (Math.random() < 0.22) {
                    this.rig.triggerSpin(0.6);
                  }
                } else {
                  this.vel.y = -270;
                  this.grounded = false;
                  this.fallStartY = this.pos.y;
                  this.rig.triggerSquash(0.86, 1.18, 0.86);
                  this.rig.triggerSpin(0.5);
                  this.parkourTimer = 1.5;
                }
              }
            }

            // Autonomous AI contextual meowing
            this.aiQuipTimer -= dt;
            if (this.aiQuipTimer <= 0) {
              this.aiQuipTimer = 11 + Math.random() * 6;
              this.askAutonomousAIQuip(false);
            }
          } else if (this.settings.mode === 'chill' && !this.busyScripted) {
            this.walkTargetX = null;
            animState = 'sit';
          }

          // Always-on Smart Watchers (Fast 280ms cadence when video/Shorts active, 900ms otherwise)
          if (!this.studioMode && !this.docMode && !this.busyScripted) {
            const hasVideo = Boolean(document.querySelector('video'));
            this._watcherTimer = (this._watcherTimer ?? 0.3) - dt;
            if (this._watcherTimer <= 0) {
              this._watcherTimer = hasVideo ? 0.28 : 0.9;
              this.dock?.agent?.loopController?.tickWatchers?.(this.settings, this.isTabDnd())?.catch?.(() => {});
            }
          }
        }

        // Strict final safety clamp unless inside Studio or stepping through a portal
        if (!this.studioMode && !this.docMode && !this.portalPassActive) {
          this.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.pos.x));
          this.pos.y = Math.max(bounds.minFeetY, Math.min(bounds.maxFeetY, this.pos.y));
        }

        // Smooth portal scale + user standard size + studio boost
        this.portalScale += (this.targetPortalScale - this.portalScale) * Math.min(1, dt * 11);
        const boost = this.studioMode ? this.studioScaleBoost : 1.0;
        if (!this.studioMode) {
          this.studioScaleBoost += (1.0 - this.studioScaleBoost) * Math.min(1, dt * 10);
        }
        const effScale = (this.settings.size || 1.65) * this.portalScale * boost;
        this.rig.root.scale.set(effScale, effScale, effScale);

        // Hide regular grab hitbox in studio mode or DND tab so dragging doesn't intercept
        this.hitbox.style.display = (this.settings.enabled && !this.isTabDnd() && !this.studioMode) ? 'block' : 'none';
        this.hitbox.style.left = `${this.pos.x}px`;
        this.hitbox.style.top = `${this.pos.y + 8}px`;
        this.hitbox.style.width = `${Math.round(64 * effScale)}px`;
        this.hitbox.style.height = `${Math.round(70 * effScale)}px`;

        // Non-distracting cursor fade ONLY in chill mode
        const cursorDist = Math.hypot(this.mouse.x - this.pos.x, this.mouse.y - (this.pos.y - 26));
        const shouldFade = this.settings.autoDodge && this.settings.mode === 'chill' && !this.studioMode && !this.dragging && !this.busyScripted && cursorDist < 54;
        const targetAlpha = shouldFade ? 0.34 : 1.0;
        this.ghostAlpha += (targetAlpha - this.ghostAlpha) * Math.min(1, dt * 10);
        this.stageEl.style.opacity = this.ghostAlpha.toFixed(2);

        // Smooth 3D rotation — stay strictly front-facing on screen (never turn past 90 deg!)
        let activeTargetYaw = this.studioMode
          ? this.targetYaw
          : Math.max(-1.25, Math.min(1.25, this.targetYaw));
        let lookYaw = 0;
        let lookPitch = 0;

        if (!this.studioMode && !this.dragging && this.grounded && !this.busyScripted) {
          if (cursorDist < 260) {
            lookYaw = Math.max(-0.55, Math.min(0.55, (this.mouse.x - this.pos.x) / 150));
            lookPitch = Math.max(-0.1, Math.min(0.2, (this.mouse.y - (this.pos.y - 26)) / 210));
            if (cursorDist < 170 && this.walkTargetX === null) {
              activeTargetYaw = Math.max(-0.5, Math.min(0.5, (this.mouse.x - this.pos.x) / 220));
            }
          } else if (this.currentPlatform?.el && this.walkTargetX === null) {
            const platCenter = Number.isFinite(this.currentPlatform.centerX)
              ? this.currentPlatform.centerX
              : ((this.currentPlatform.xMin + this.currentPlatform.xMax) * 0.5 || this.pos.x);
            const centerBias = (platCenter - this.pos.x) / 180;
            const rawYaw = centerBias + Math.sin(now * 0.0014) * 0.22;
            lookYaw = Number.isFinite(rawYaw) ? Math.max(-0.42, Math.min(0.42, rawYaw)) : 0;
            lookPitch = 0.1;
          }
        }

        if (!this.studioMode) {
          this.yaw = Math.max(-1.25, Math.min(1.25, this.yaw));
        }
        this.yaw += (activeTargetYaw - this.yaw) * Math.min(1, dt * 10);
        this.rig.root.rotation.y = this.yaw;
        this.rig.root.rotation.x = 0;

        // Place pet & projected ground shadow
        const worldPos = this._screenToWorld(this.pos.x, this.pos.y, this.pos.z);
        this.rig.root.position.set(worldPos.x, worldPos.y, worldPos.z);

        const groundY = (this.studioMode || this.docMode)
          ? this.pos.y
          : (this.currentPlatform ? this.currentPlatform.y : window.innerHeight - 64);
        const heightAbove = Math.max(0, groundY - this.pos.y);
        const shadowWorld = this._screenToWorld(this.pos.x, (this.studioMode || this.docMode) ? groundY : Math.min(window.innerHeight - 58, groundY), this.pos.z);
        this.rig.shadowMesh.position.set(shadowWorld.x, shadowWorld.y + 1, shadowWorld.z - 2);
        const shadowScale = Math.max(0.38, 1 - heightAbove / 200) * effScale;
        this.rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

        if (!this._lastShadowCheckAt || now - this._lastShadowCheckAt > 180) {
          this._lastShadowCheckAt = now;
          this._shadowIsLightBg = (this.studioMode || this.docMode)
            ? false
            : detectLightPage(this.pos.x, Math.min(window.innerHeight - 6, Math.max(6, groundY + 4)));
        }
        const falloff = Math.max(0, 1 - heightAbove / 210);
        if (this._shadowIsLightBg) {
          this.rig.shadowMesh.material.color.setHex(0x090b14);
          this.rig.shadowMesh.material.opacity = Math.max(0.18, 0.78 * falloff);
        } else {
          this.rig.shadowMesh.material.color.setHex(0xe8eefc);
          this.rig.shadowMesh.material.opacity = Math.max(0.14, 0.52 * falloff);
        }

        this.rig.update(dt, animState, Math.hypot(this.vel.x, this.vel.y), lookYaw, lookPitch);
        this.renderer.render(this.scene, this.camera);
      };
      requestAnimationFrame(tick);
    }
  }

  window.__PAWPLY_INSTANCE__ = new PawplyOverlay();
}
