import * as THREE from 'three';
import { PetRig, configurePetStage } from '../../src/pet-rig.js';
import {
  SPECIES_OPTIONS,
  getCoatsForSpecies,
  getEyeColorsForSpecies,
  getHatsForSpecies,
  sanitizeCustomizationForSpecies,
  PERSONALITY_LINES
} from '../../src/config.js';
import { extractPdfWithPreviews } from '../../src/resume/pdf-parser.js';
import { parseResumeToProfile, buildResumePdfBlob } from '../../src/resume/profile-engine.js';
import {
  loadMobileQuota,
  summarizeMobileQuota,
  consumeMobileCredit,
  activateMobilePack25,
  hydrateQuotaFromPersistentLayers,
  syncQuotaWithWorker,
  consumeServerCredit
} from './mobile-quota.js';
import {
  fetchLiveAtsJobs,
  fetchDynamicQueryJobs,
  getConfiguredWorkerUrl,
  getConfiguredRunnerUrl,
  selectBestRunnerUrl,
  dispatchResendEmailApply,
  dispatchHttpApply,
  inspectAndPrepareAtsPayload,
  tailorPdfForJobApplication,
  scoreMobileJobPriority,
  doesJobMatchLocation,
  searchPlacesAutocomplete,
  reverseGeocodeCoords,
  fetchCitiesForState,
  buildPrefilledApplyUrl,
  canEmbedInIframe,
  FALLBACK_SNAPSHOT
} from './mobile-ats.js';

const STORAGE_PROFILE_KEY = 'pawplyMobileProfileV4';
const STORAGE_PREFS_KEY = 'pawplyMobilePrefsV4';
const STORAGE_APPLIED_KEY = 'pawplyMobileAppliedV4';
const STORAGE_PET_KEY = 'pawplyMobilePetCfgV1';
const STORAGE_SAVED_PDF_KEY = 'pawplyMobileSavedPdfV1';

const DEFAULT_PREFS = {
  location: '',
  geo: null,
  workMode: 'any',
  roleFocus: [],
  customKeywords: '',
  onboardingDone: false
};

function safeGetJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSetJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (_) {}
}

function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    } catch (_) {
      resolve('');
    }
  });
}

function suggestFocusFromProfile(profile) {
  const skills = new Set((profile?.skills || []).map((s) => s.toLowerCase()));
  const picked = [];
  if (skills.has('growth') || skills.has('marketing') || skills.has('seo') || skills.has('copywriting') || skills.has('meta ads') || skills.has('content marketing')) {
    picked.push('growth marketing seo content');
  }
  if (skills.has('llm') || skills.has('nlp') || skills.has('generative ai') || skills.has('prompt engineering') || skills.has('ai agents') || skills.has('machine learning')) {
    picked.push('ai machine learning llm prompt');
  }
  if (skills.has('figma') || skills.has('ui/ux') || skills.has('product management') || skills.has('product strategy')) {
    picked.push('product design figma manager');
  }
  if (skills.has('analytics') || skills.has('google analytics') || skills.has('mixpanel') || skills.has('sql')) {
    picked.push('data analytics sql');
  }
  if (skills.has('react') || skills.has('next.js') || skills.has('vue') || skills.has('angular')) {
    picked.push('frontend react typescript');
  }
  if (skills.has('node.js') || skills.has('python') || skills.has('go') || skills.has('java')) {
    picked.push('backend api python node');
  }
  if (skills.has('sales') || skills.has('operations') || skills.has('business development') || skills.has('partnerships')) {
    picked.push('operations strategy sales');
  }
  if (picked.length === 0) picked.push('full-stack software engineer');
  return [...new Set(picked)].slice(0, 4);
}

// 1. Scroll-Following, Drag & Throwable 3D Screen Pet (Zero Lag!)
class FloatingScreenPet {
  constructor(initialCfg) {
    this.canvas = document.getElementById('mobile-pet-canvas');
    this.hitbox = document.getElementById('pet-hitbox');
    this.bubble = document.getElementById('pet-bubble');
    this.fxLayer = document.getElementById('pet-fx-layer');

    this.cfg = sanitizeCustomizationForSpecies(initialCfg || {
      species: 'cat',
      coat: 'ginger',
      hat: 'glasses',
      eyeColor: 'emerald'
    });

    this.state = 'idle';
    this.anchorEl = null;
    this.anchorRelX = 0.84;
    this.anchorOffsetY = 2;

    this.pos = { x: Math.round((window.innerWidth || 390) * 0.8), y: 184 };
    this.vel = { x: 0, y: 0 };
    this.target = { x: this.pos.x, y: this.pos.y };
    this.dragging = false;
    this.dragMoved = false;
    this.freePhysics = false;
    this.grounded = true;
    this.fallStartY = this.pos.y;
    this.didBigFallQuip = false;
    this.facingYaw = -0.22;
    this.stageSize = { w: window.innerWidth || 390, h: window.innerHeight || 844 };
    this._cachedLedges = [];
    this._dockFloor = 760;
    this._lastScrollY = window.scrollY || 0;

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(34, 0.5, 1, 3000);
      configurePetStage(this.renderer, this.scene);

      this.rig = new PetRig();
      this.rig.setAppearance(this.cfg.species, this.cfg.coat, this.cfg.hat, { eyeColor: this.cfg.eyeColor });
      this.scene.add(this.rig.root);

      this.updateViewport();
      this._bindInteractions();
      this._animate();
    } catch (_) {
      this.rig = null;
    }
  }

  _randomLine(kind) {
    const bank = PERSONALITY_LINES[this.cfg.species] || PERSONALITY_LINES.cat;
    const pool = bank?.[kind] || bank?.pat || ['purrrr ♥'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _refreshPhysicsLedges() {
    const { h } = this.stageSize;
    const dockBar = document.querySelector('.ext-dock-bar');
    this._dockFloor = dockBar ? Math.max(140, dockBar.getBoundingClientRect().top + 2) : (h - 74);

    const els = [
      document.getElementById('live-apply-sheet'),
      document.getElementById('ext-customize-drawer'),
      document.getElementById('summary-strip'),
      ...document.querySelectorAll('.wizard-card, #job-list .job-card')
    ];
    const ledges = [];
    for (const el of els) {
      if (!el || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const y = r.top + 2;
      if (y >= 88 && y <= this._dockFloor) {
        ledges.push({ left: r.left + 12, right: r.right - 12, y });
      }
    }
    ledges.sort((a, b) => a.y - b.y);
    this._cachedLedges = ledges;
  }

  _findFloorBelow(x, prevY, nextY) {
    for (const l of this._cachedLedges) {
      if (x >= l.left && x <= l.right && prevY <= l.y + 14 && nextY >= l.y) {
        return l.y;
      }
    }
    if (nextY >= this._dockFloor) return this._dockFloor;
    return null;
  }

  spawnHeart(count = 2) {
    if (!this.fxLayer) return;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'pet-heart';
      el.textContent = '♥';
      el.style.color = i % 2 === 0 ? '#ef4444' : '#ec4899';
      el.style.left = `${Math.round(this.pos.x + (Math.random() - 0.5) * 34)}px`;
      el.style.top = `${Math.round(this.pos.y - 42 - Math.random() * 18)}px`;
      this.fxLayer.appendChild(el);
      setTimeout(() => el.remove(), 900);
    }
  }

  petMe() {
    this._refreshPhysicsLedges();
    this.freePhysics = true;
    this.grounded = false;
    this.vel.y = -270;
    this.vel.x = (Math.random() - 0.5) * 40;
    this.fallStartY = this.pos.y;
    this.rig?.triggerSquash?.(0.8, 1.26, 0.8);
    this.rig?.triggerBark?.(0.45);
    this.rig?.triggerSpin?.(0.55);
    this.spawnHeart(3);
    this.setBubble(this._randomLine('pat'));
  }

  flipTrick() {
    this._refreshPhysicsLedges();
    this.freePhysics = true;
    this.grounded = false;
    this.vel.y = -340;
    this.vel.x = (Math.random() - 0.5) * 120;
    this.rig?.triggerSpin?.(0.65);
    this.rig?.triggerSquash?.(0.78, 1.28, 0.78);
    this.setBubble(this._randomLine('toss'));
  }

  _bindInteractions() {
    window.addEventListener('resize', () => this.updateViewport(), { passive: true });
    // Keep pet riding smoothly with document scroll!
    window.addEventListener('scroll', () => {
      const curScrollY = window.scrollY || 0;
      const dy = curScrollY - this._lastScrollY;
      this._lastScrollY = curScrollY;
      if (!this.dragging && this.freePhysics && dy !== 0) {
        this.pos.y -= dy;
        this.fallStartY -= dy;
      }
    }, { passive: true });

    if (!this.hitbox) return;
    let dragStart = { x: 0, y: 0 };
    let dragLast = { x: 0, y: 0, t: 0 };

    this.hitbox.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      try { this.hitbox.setPointerCapture(e.pointerId); } catch (_) {}

      this._refreshPhysicsLedges();
      this.dragging = true;
      this.dragMoved = false;
      this.freePhysics = true;
      this.grounded = false;
      this.didBigFallQuip = false;
      this.hitbox.classList.add('grabbing');

      dragStart = { x: e.clientX, y: e.clientY };
      dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.vel = { x: 0, y: 0 };
      this.rig?.triggerSquash?.(0.88, 1.15, 0.88);
    });

    const onMove = (e) => {
      if (!this.dragging) return;
      e.preventDefault();
      if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 6) {
        this.dragMoved = true;
      }
      const now = performance.now();
      const dt = Math.max(8, now - dragLast.t) / 1000;
      this.vel.x = (e.clientX - dragLast.x) / dt;
      this.vel.y = (e.clientY - dragLast.y) / dt;
      this.pos.x = Math.max(30, Math.min(this.stageSize.w - 30, e.clientX));
      this.pos.y = Math.max(86, Math.min(this.stageSize.h - 40, e.clientY + 26));
      this.fallStartY = this.pos.y;
      dragLast = { x: e.clientX, y: e.clientY, t: now };
    };

    const onUp = (e) => {
      if (!this.dragging) return;
      e.preventDefault();
      this.dragging = false;
      this.hitbox.classList.remove('grabbing');
      try { this.hitbox.releasePointerCapture(e.pointerId); } catch (_) {}

      if (!this.dragMoved) {
        this.petMe();
      } else {
        this._refreshPhysicsLedges();
        this.vel.x = Math.max(-880, Math.min(880, this.vel.x * 0.58));
        this.vel.y = Math.max(-760, Math.min(450, this.vel.y * 0.58));
        this.fallStartY = this.pos.y;
        this.grounded = false;
        if (Math.hypot(this.vel.x, this.vel.y) > 150) {
          this.rig?.triggerBark?.(0.35);
          this.setBubble(this._randomLine('toss'));
        }
      }
    };

    this.hitbox.addEventListener('pointermove', onMove);
    this.hitbox.addEventListener('pointerup', onUp);
    this.hitbox.addEventListener('pointercancel', onUp);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp, { passive: false });
  }

  updateViewport() {
    const w = Math.max(320, Math.round(window.innerWidth || 390));
    const h = Math.max(320, Math.round(window.innerHeight || 844));
    this.stageSize = { w, h };
    const camZ = (h / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = w / h;
    this.camera.position.set(0, 0, camZ);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    if (this.rig) {
      const s = w < 640 ? 1.44 : 1.72;
      this.rig.root.scale.set(s, s, s);
    }
  }

  screenToWorld(sx, sy) {
    const { w, h } = this.stageSize;
    return {
      x: ((sx / w) * 2 - 1) * (w / 2),
      y: (1 - (sy / h) * 2) * (h / 2)
    };
  }

  applyCustomization(nextCfg) {
    this.cfg = sanitizeCustomizationForSpecies(nextCfg);
    if (this.rig) {
      this.rig.setAppearance(this.cfg.species, this.cfg.coat, this.cfg.hat, { eyeColor: this.cfg.eyeColor });
      this.rig.triggerSquash?.(0.84, 1.22, 0.84);
    }
    return this.cfg;
  }

  setBubble(msg) {
    if (this.bubble && msg) this.bubble.textContent = msg;
  }

  setMood(nextState, msg) {
    this.state = nextState || 'idle';
    if (nextState === 'celebrate') {
      this.rig?.triggerSquash?.(0.78, 1.28, 0.78);
      this.rig?.triggerBark?.(0.5);
    } else if (nextState === 'walk') {
      this.rig?.triggerSquash?.(0.92, 1.1, 0.92);
    }
    if (msg) this.setBubble(msg);
  }

  anchorToElement(el, relX = 0.84, offsetY = 2) {
    this.freePhysics = false;
    this.grounded = true;
    this.vel = { x: 0, y: 0 };
    this.anchorEl = el || null;
    this.anchorRelX = relX;
    this.anchorOffsetY = offsetY;
    const goal = this._computeTargetPoint();
    if (goal) this.target = goal;
  }

  _computeTargetPoint() {
    const { w, h } = this.stageSize;
    if (this.anchorEl && this.anchorEl.isConnected && getComputedStyle(this.anchorEl).display !== 'none') {
      const r = this.anchorEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return {
          x: Math.max(44, Math.min(w - 44, r.left + r.width * this.anchorRelX)),
          y: r.top + this.anchorOffsetY
        };
      }
    }
    return { x: w * 0.82, y: 176 };
  }

  _animate() {
    let prev = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.005, (now - prev) / 1000));
      prev = now;

      const curW = Math.max(320, Math.round(window.innerWidth || 390));
      const curH = Math.max(320, Math.round(window.innerHeight || 844));
      if (curW !== this.stageSize.w || curH !== this.stageSize.h) {
        this.updateViewport();
      }

      let animState = this.state;
      let speedNorm = 0;

      if (this.dragging) {
        animState = 'fall';
        this.facingYaw = Math.max(-0.7, Math.min(0.7, (this.vel.x || 0) * 0.001));
      } else if (this.freePhysics) {
        if (!this.grounded) {
          this.vel.y += 1200 * dt;
          const prevY = this.pos.y;
          this.pos.x += this.vel.x * dt;
          this.pos.y += this.vel.y * dt;
          this.vel.x *= Math.pow(0.9, dt * 10);

          if (this.pos.x < 34) {
            this.pos.x = 34;
            this.vel.x = Math.abs(this.vel.x) * 0.65;
          } else if (this.pos.x > curW - 34) {
            this.pos.x = curW - 34;
            this.vel.x = -Math.abs(this.vel.x) * 0.65;
          }
          if (this.pos.y < 86) {
            this.pos.y = 86;
            this.vel.y = Math.abs(this.vel.y) * 0.4;
            this.rig?.triggerBonk?.(0.75);
          }

          if (this.vel.y > 260 && (this.pos.y - this.fallStartY) > 150 && !this.didBigFallQuip) {
            this.didBigFallQuip = true;
            this.setBubble('whoaa!!');
          }

          if (this.vel.y >= 0) {
            const landY = this._findFloorBelow(this.pos.x, prevY - 4, this.pos.y);
            if (landY !== null) {
              const hardDrop = (this.pos.y - this.fallStartY) > 130;
              this.pos.y = landY;
              this.vel = { x: 0, y: 0 };
              this.grounded = true;
              this.didBigFallQuip = false;
              this.rig?.triggerSquash?.(hardDrop ? 1.32 : 1.18, hardDrop ? 0.68 : 0.8, hardDrop ? 1.28 : 1.16);
            }
          }
          animState = this.vel.y > 110 ? 'fall' : 'jump';
          if (Math.abs(this.vel.x) > 12) this.facingYaw = this.vel.x > 0 ? 0.55 : -0.55;
        } else {
          animState = this.state === 'celebrate' ? 'idle' : this.state;
        }
      } else {
        const goal = this._computeTargetPoint();
        this.target.x = goal.x;
        this.target.y = goal.y;

        const dx = this.target.x - this.pos.x;
        const dy = this.target.y - this.pos.y;
        const dist = Math.hypot(dx, dy);

        const followRate = Math.min(1, dt * 9);
        this.pos.x += dx * followRate;
        this.pos.y += dy * followRate;

        if (dist > 6) {
          animState = 'walk';
          speedNorm = Math.min(1, dist / 60);
          if (Math.abs(dx) > 2) this.facingYaw = dx > 0 ? 0.55 : -0.55;
        } else {
          this.facingYaw += (0 - this.facingYaw) * Math.min(1, dt * 6);
        }
      }

      const offScreen = this.pos.y < -60 || this.pos.y > curH + 80;
      if (this.rig && !offScreen) {
        const worldPos = this.screenToWorld(this.pos.x, this.pos.y);
        this.rig.root.position.set(worldPos.x, worldPos.y, 0);
        const idleLook = Math.sin(now * 0.0015) * 0.14;
        this.rig.root.rotation.y = (this.dragging || !this.grounded || speedNorm > 0) ? this.facingYaw : idleLook;
        this.rig.update(dt, animState, speedNorm, idleLook * 0.5, 0);
        this.renderer?.render?.(this.scene, this.camera);
      }

      if (this.hitbox) {
        this.hitbox.style.left = `${Math.round(this.pos.x)}px`;
        this.hitbox.style.top = `${Math.round(this.pos.y)}px`;
        this.hitbox.style.display = offScreen ? 'none' : 'block';
      }
      if (this.bubble) {
        this.bubble.style.display = offScreen ? 'none' : 'block';
        if (!offScreen) {
          const bw = this.bubble.offsetWidth || 168;
          const bh = this.bubble.offsetHeight || 34;
          const bx = Math.max(10, Math.min(curW - bw - 10, this.pos.x - bw / 2));
          const by = Math.max(46, this.pos.y - 64 - bh);
          this.bubble.style.left = `${Math.round(bx)}px`;
          this.bubble.style.top = `${Math.round(by)}px`;
        }
      }
    };
    requestAnimationFrame(tick);
  }
}

// 2. App State, Dock Customizer & 4-Step Guided Flow
(async function bootGuidedMobileApp() {
  let petCfg = sanitizeCustomizationForSpecies(safeGetJson(STORAGE_PET_KEY, {
    species: 'cat',
    coat: 'ginger',
    hat: 'glasses',
    eyeColor: 'emerald'
  }));
  const pet = new FloatingScreenPet(petCfg);

  let profile = safeGetJson(STORAGE_PROFILE_KEY, null);
  let savedPdf = safeGetJson(STORAGE_SAVED_PDF_KEY, null);
  let lastUploadedPdfFile = null;
  let prefs = { ...DEFAULT_PREFS, ...safeGetJson(STORAGE_PREFS_KEY, {}) };
  let appliedMap = safeGetJson(STORAGE_APPLIED_KEY, {});
  let jobs = FALLBACK_SNAPSHOT.slice();
  let currentStep = (profile && prefs.onboardingDone) ? 4 : 1;
  let feedView = 'priority';
  let visibleLimit = 50;
  let runningApply = false;
  let stopRequested = false;
  let drawerOpen = false;
  let locationSearchTimer = null;

  const quotaBadge = document.getElementById('quota-badge');
  const resetFlowBtn = document.getElementById('reset-flow-btn');
  const stepEls = {
    1: document.getElementById('step-1'),
    2: document.getElementById('step-2'),
    3: document.getElementById('step-3'),
    4: document.getElementById('step-4')
  };
  const customizeDrawer = document.getElementById('ext-customize-drawer');
  const dockCustomizeBtn = document.getElementById('dock-customize-btn');
  const dockStatusPill = document.getElementById('dock-status-pill');
  const dockStatusText = document.getElementById('dock-status-text');
  const mainApplyBtn = document.getElementById('main-apply-btn');
  const dockQuotaBtn = document.getElementById('dock-quota-btn');
  const liveApplyModal = document.getElementById('live-apply-modal');
  const liveApplySheet = document.getElementById('live-apply-sheet');
  const builderModal = document.getElementById('builder-modal');
  const paywallModal = document.getElementById('paywall-modal');
  const inspectorModal = document.getElementById('inspector-modal');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorBody = document.getElementById('inspector-body');

  function renderCustomizationDrawer() {
    petCfg = sanitizeCustomizationForSpecies(petCfg);
    safeSetJson(STORAGE_PET_KEY, petCfg);

    const spWrap = document.getElementById('custom-species-list');
    spWrap.textContent = '';
    for (const sp of SPECIES_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-chip${petCfg.species === sp.id ? ' active' : ''}`;
      btn.dataset.species = sp.id;
      btn.textContent = sp.label;
      btn.onclick = () => {
        petCfg = pet.applyCustomization({ ...petCfg, species: sp.id });
        renderCustomizationDrawer();
        pet.setBubble(`Switched to ${sp.label}!`);
      };
      spWrap.appendChild(btn);
    }

    const coatWrap = document.getElementById('custom-coats-list');
    coatWrap.textContent = '';
    for (const [id, pal] of getCoatsForSpecies(petCfg.species)) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `swatch-btn${petCfg.coat === id ? ' active' : ''}`;
      sw.title = pal.label;
      sw.style.background = pal.swatch;
      sw.onclick = () => {
        petCfg = pet.applyCustomization({ ...petCfg, coat: id });
        renderCustomizationDrawer();
      };
      coatWrap.appendChild(sw);
    }

    const hatWrap = document.getElementById('custom-hats-list');
    hatWrap.textContent = '';
    for (const h of getHatsForSpecies(petCfg.species)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-chip${petCfg.hat === h.id ? ' active' : ''}`;
      btn.dataset.hat = h.id;
      btn.textContent = h.label;
      btn.onclick = () => {
        petCfg = pet.applyCustomization({ ...petCfg, hat: h.id });
        renderCustomizationDrawer();
      };
      hatWrap.appendChild(btn);
    }

    const eyeWrap = document.getElementById('custom-eyes-list');
    eyeWrap.textContent = '';
    for (const e of getEyeColorsForSpecies(petCfg.species)) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `swatch-btn${petCfg.eyeColor === e.id ? ' active' : ''}`;
      sw.title = e.label;
      sw.style.background = e.swatch;
      sw.onclick = () => {
        petCfg = pet.applyCustomization({ ...petCfg, eyeColor: e.id });
        renderCustomizationDrawer();
      };
      eyeWrap.appendChild(sw);
    }
  }

  function setDrawerOpen(next) {
    drawerOpen = Boolean(next);
    customizeDrawer.classList.toggle('open', drawerOpen);
    dockCustomizeBtn.classList.toggle('active', drawerOpen);
    anchorPetForCurrentStep();
    if (drawerOpen) pet.setBubble('Looking good! Drag or pet me ♥');
  }

  function getPriorityJobs() {
    const mode = String(prefs.workMode || 'any').toLowerCase();
    const hasRegionPref = Boolean(prefs.location && prefs.location.trim());
    return jobs
      .map((j) => ({ ...j, match: scoreMobileJobPriority(j, profile, prefs) }))
      .filter((j) => {
        if (hasRegionPref && j.match.foreignLocked) return false;
        if (mode === 'remote') return Boolean(j.remote);
        if (mode === 'onsite') return !j.remote;
        return true;
      })
      .sort((a, b) => b.match.score - a.match.score);
  }

  function syncQuotaUi() {
    const q = summarizeMobileQuota(loadMobileQuota(profile?.email || ''));
    quotaBadge.textContent = q.paidCredits > 0 ? `${q.remaining} Left` : `${q.freeRemaining}/5 Free`;
    quotaBadge.classList.toggle('low', q.remaining <= 1);

    if (currentStep < 4) {
      dockStatusPill.style.display = 'flex';
      mainApplyBtn.style.display = 'none';
      const stepHint = currentStep === 1
        ? (profile ? 'Resume ready · Edit or Next' : 'Upload resume PDF')
        : (currentStep === 2 ? (prefs.location ? `Location: ${prefs.location.split(',')[0]}` : 'Pick location') : 'Pick work mode & focus');
      dockStatusText.textContent = `${stepHint} · ${q.freeRemaining}/5 free`;
      return;
    }

    dockStatusPill.style.display = 'none';
    mainApplyBtn.style.display = 'flex';

    if (runningApply) {
      const doneInTrial = Math.min(5, q.freeUsed || 0);
      mainApplyBtn.className = 'dock-apply-btn running';
      mainApplyBtn.textContent = `Applying (${doneInTrial}/5)... Tap to Stop`;
    } else if (!q.canApply) {
      mainApplyBtn.className = 'dock-apply-btn paywall';
      mainApplyBtn.textContent = 'Unlock 100 Apps — ₹25';
    } else {
      mainApplyBtn.className = 'dock-apply-btn';
      mainApplyBtn.textContent = q.paidCredits > 0
        ? `Apply Now (${q.remaining} Credits)`
        : `Apply Now (${q.freeRemaining} Free)`;
    }
  }

  function renderStepper() {
    document.querySelectorAll('.step-tab').forEach((tab) => {
      const n = Number(tab.dataset.step);
      const numEl = tab.querySelector('.step-num');
      tab.classList.remove('active', 'done');
      if (n === currentStep) {
        tab.classList.add('active');
        if (numEl) numEl.textContent = String(n);
      } else if (n < currentStep) {
        tab.classList.add('done');
        if (numEl) numEl.textContent = '✓';
      } else {
        if (numEl) numEl.textContent = String(n);
      }
    });
    resetFlowBtn.style.display = currentStep > 1 || profile ? 'inline-block' : 'none';
  }

  function anchorPetForCurrentStep() {
    requestAnimationFrame(() => {
      if (runningApply && liveApplyModal.classList.contains('open')) {
        pet.anchorToElement(liveApplySheet, 0.86, 2);
        return;
      }
      if (drawerOpen) {
        pet.anchorToElement(customizeDrawer, 0.84, 2);
        return;
      }
      if (currentStep === 1) pet.anchorToElement(stepEls[1], 0.84, 2);
      else if (currentStep === 2) pet.anchorToElement(stepEls[2], 0.84, 2);
      else if (currentStep === 3) pet.anchorToElement(stepEls[3], 0.84, 2);
      else if (currentStep === 4) {
        const summaryStrip = document.getElementById('summary-strip') || document.querySelector('#job-list .job-card');
        pet.anchorToElement(summaryStrip, 0.86, 2);
      }
    });
  }

  function goToStep(stepNum, bubbleMsg) {
    if (stepNum > 1 && !profile) {
      pet.setMood('idle', 'Upload or try sample resume first!');
      return;
    }
    if (currentStep === 1 && profile) {
      flushEditableProfileForm();
    }
    currentStep = stepNum;
    document.querySelector('.app-shell')?.classList.toggle('wide-feed', currentStep === 4);
    Object.entries(stepEls).forEach(([k, el]) => {
      el.style.display = Number(k) === currentStep ? 'block' : 'none';
    });
    renderStepper();
    syncQuotaUi();

    if (currentStep === 1) {
      renderProfileStep();
      pet.setMood('idle', bubbleMsg || (profile ? `Edit form below or hit Save & Next!` : 'Drag, throw, or pet me! Upload resume.'));
    } else if (currentStep === 2) {
      renderLocationStep();
      pet.setMood('walk', bubbleMsg || 'Allow GPS or search any city/state!');
    } else if (currentStep === 3) {
      renderPrefsStep();
      pet.setMood('idle', bubbleMsg || 'Choose Remote, Hybrid, or role focus!');
    } else if (currentStep === 4) {
      renderPriorityJobs();
      syncQuotaUi();
      const q = summarizeMobileQuota(loadMobileQuota(profile?.email || ''));
      pet.setMood('celebrate', bubbleMsg || (q.canApply ? 'Ready! Tap Apply Now below.' : 'Trial used — tap below for ₹25 pack!'));
      refreshDynamicStep4Jobs();
    }
    anchorPetForCurrentStep();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Step 1: Editable Parsed Form + Saved PDF
  function flushEditableProfileForm() {
    if (!profile) return;
    const n = document.getElementById('edit-name').value.trim();
    const p = document.getElementById('edit-phone').value.trim();
    const e = document.getElementById('edit-email').value.trim();
    const y = parseInt(document.getElementById('edit-years').value, 10);
    const h = document.getElementById('edit-headline').value.trim();
    const l = document.getElementById('edit-link').value.trim();
    const edu = document.getElementById('edit-edu').value.trim();

    if (n) {
      profile.name = n;
      const parts = n.split(/\s+/).filter(Boolean);
      profile.firstName = parts[0] || n;
      profile.lastName = parts.slice(1).join(' ') || profile.lastName || 'Applicant';
    }
    profile.phone = p;
    profile.email = e;
    if (!Number.isNaN(y) && y >= 0) profile.yearsExp = y;
    profile.headline = h || profile.headline;
    if (l) {
      if (/linkedin/i.test(l)) profile.linkedin = l;
      else profile.portfolio = l;
    }
    profile.education = edu;
    safeSetJson(STORAGE_PROFILE_KEY, profile);
  }

  function renderProfileStep() {
    const sum = document.getElementById('parsed-summary');
    const nextWrap = document.getElementById('step-1-next-wrap');
    const zoneTitle = document.querySelector('#upload-zone .upload-zone-title');
    if (!profile) {
      sum.style.display = 'none';
      nextWrap.style.display = 'none';
      if (zoneTitle) zoneTitle.textContent = 'Tap to Upload Resume PDF';
      return;
    }
    if (zoneTitle) zoneTitle.textContent = 'Tap to Upload New / Replace PDF';
    sum.style.display = 'block';
    nextWrap.style.display = 'flex';

    const pdfBadge = document.getElementById('saved-resume-badge');
    const dlBtn = document.getElementById('download-pdf-btn');
    const reparseBtn = document.getElementById('reparse-pdf-btn');
    if (savedPdf?.fileName) {
      pdfBadge.style.display = 'inline-flex';
      pdfBadge.textContent = `📎 ${savedPdf.fileName} (${savedPdf.sizeKb} KB) · Saved for Forms ✓`;
      dlBtn.style.display = savedPdf.dataUrl ? 'inline-flex' : 'none';
      reparseBtn.style.display = (lastUploadedPdfFile || savedPdf.dataUrl || profile?.rawText) ? 'inline-flex' : 'none';
    } else {
      pdfBadge.style.display = 'inline-flex';
      pdfBadge.textContent = '📄 Profile Saved · Attach or Build PDF';
      dlBtn.style.display = 'none';
      reparseBtn.style.display = profile?.rawText ? 'inline-flex' : 'none';
    }

    document.getElementById('edit-name').value = profile.name || '';
    document.getElementById('edit-phone').value = profile.phone || '';
    document.getElementById('edit-email').value = profile.email || '';
    document.getElementById('edit-years').value = String(profile.yearsExp ?? 1);
    document.getElementById('edit-headline').value = profile.headline || '';
    document.getElementById('edit-link').value = profile.linkedin || profile.portfolio || profile.github || '';
    document.getElementById('edit-edu').value = profile.education || '';

    const expWrap = document.getElementById('parsed-exp-wrap');
    const expList = document.getElementById('parsed-exp-list');
    if (expWrap && expList && Array.isArray(profile.experienceList) && profile.experienceList.length) {
      expWrap.style.display = 'block';
      expList.textContent = '';
      for (const e of profile.experienceList) {
        const div = document.createElement('div');
        div.className = 'exp-entry-card';
        div.innerHTML = `<strong></strong> <span style="color:var(--muted);"></span>`;
        div.querySelector('strong').textContent = e.role || 'Role';
        div.querySelector('span').textContent = `${e.company ? `· ${e.company} ` : ''}${e.duration ? `(${e.duration})` : ''}`;
        if (e.bullets?.[0]) {
          const p = document.createElement('div');
          p.style.cssText = 'color:#475569;font-size:11.5px;margin-top:3px;';
          p.textContent = e.bullets[0];
          div.appendChild(p);
        }
        expList.appendChild(div);
      }
    } else if (expWrap) {
      if (expList) expList.textContent = '';
      expWrap.style.display = 'none';
    }

    const skillsBox = document.getElementById('parsed-skills');
    skillsBox.textContent = '';
    for (const s of (profile.skills || [])) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-chip';
      btn.title = 'Tap to remove';
      btn.textContent = `${s} ×`;
      btn.onclick = () => {
        flushEditableProfileForm();
        profile.skills = (profile.skills || []).filter((x) => x !== s);
        safeSetJson(STORAGE_PROFILE_KEY, profile);
        renderProfileStep();
      };
      skillsBox.appendChild(btn);
    }

    const langsWrap = document.getElementById('parsed-langs-wrap');
    const langsBox = document.getElementById('parsed-langs');
    if (profile.languages?.length) {
      langsWrap.style.display = 'block';
      langsBox.textContent = '';
      for (const lang of profile.languages) {
        const sp = document.createElement('span');
        sp.className = 'lang-chip';
        sp.textContent = lang;
        langsBox.appendChild(sp);
      }
    } else {
      langsWrap.style.display = 'none';
    }
  }

  async function applyParsedProfile(rawText, label, fileObj = null) {
    pet.setMood('walk', 'Parsing resume...');
    profile = await parseResumeToProfile(rawText, fileObj?.name || '');
    if (fileObj) {
      const dataUrl = fileObj.size <= 2_400_000 ? await readFileAsDataUrl(fileObj) : '';
      savedPdf = {
        fileName: fileObj.name,
        sizeKb: Math.max(1, Math.round(fileObj.size / 1024)),
        mimeType: fileObj.type || 'application/pdf',
        dataUrl
      };
      safeSetJson(STORAGE_SAVED_PDF_KEY, savedPdf);
      profile.savedResumeName = fileObj.name;
    } else if (label === 'Sample Resume') {
      savedPdf = { fileName: 'Alex_Rivera_Resume.pdf', sizeKb: 96, mimeType: 'application/pdf', dataUrl: '' };
      safeSetJson(STORAGE_SAVED_PDF_KEY, savedPdf);
    }
    prefs.roleFocus = suggestFocusFromProfile(profile);
    safeSetJson(STORAGE_PROFILE_KEY, profile);
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    if (profile.email) await hydrateQuotaFromPersistentLayers(profile.email);
    renderProfileStep();
    syncQuotaUi();
    const check = validateStep1RequiredFields(true, true);
    if (!check.ok) {
      pet.setMood('idle', `Almost ready! Please enter ${check.missingLabels.join(' & ')} below ♥`);
    } else {
      pet.setMood('celebrate', `Parsed ${profile.skills.length} skills! Review form below.`);
    }
  }

  let lastDynamicQueryKey = '';
  async function refreshDynamicStep4Jobs() {
    const kw = (prefs.customKeywords || (profile?.skills || []).slice(0, 2).join(' ') || profile?.headline || 'engineer').trim();
    const loc = (prefs.location || '').trim();
    const queryKey = `${kw}::${loc}`;
    if (queryKey === lastDynamicQueryKey) return;
    lastDynamicQueryKey = queryKey;
    const extra = await fetchDynamicQueryJobs({
      query: kw,
      location: loc,
      country: prefs.geo?.country || ''
    }).catch(() => []);
    if (!extra.length) return;
    const seen = new Set(jobs.map((j) => j.id));
    let added = 0;
    for (const job of extra) {
      if (seen.has(job.id)) continue;
      seen.add(job.id);
      jobs.unshift(job);
      added++;
    }
    if (added > 0 && currentStep === 4) {
      const feedStatusEl = document.getElementById('feed-status');
      if (feedStatusEl) feedStatusEl.textContent = `${jobs.length} live ATS & query jobs loaded`;
      renderPriorityJobs();
    }
  }

  // Step 2: Live Location
  function updateLocationPreview() {
    const locVal = (document.getElementById('location-input').value || prefs.location || '').trim();
    const previewEl = document.getElementById('location-preview');
    if (!locVal) {
      previewEl.textContent = 'Type any city, state, or country — or tap "Use My Current Location".';
      syncQuotaUi();
      return;
    }
    const cityLabel = locVal.split(',')[0].trim();
    const regionLabel = prefs.geo?.country ? `${cityLabel}, ${prefs.geo.country}` : cityLabel;
    previewEl.textContent = `Targeting ${regionLabel} — live matching & query searches run in Step 4 ✓`;
    syncQuotaUi();
  }

  async function selectPlaceObject(place) {
    if (!place) return;
    const inp = document.getElementById('location-input');
    const sugBox = document.getElementById('location-suggestions');
    inp.value = place.label;
    sugBox.classList.remove('open');
    sugBox.textContent = '';

    prefs.location = place.label;
    prefs.geo = { ...place, stateCities: [] };
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    updateLocationPreview();

    if (place.country && place.state) {
      document.getElementById('location-preview').textContent = `Resolving cities inside ${place.state}...`;
      const stateCities = await fetchCitiesForState(place.country, place.state);
      prefs.geo = { ...place, stateCities };
      safeSetJson(STORAGE_PREFS_KEY, prefs);
      updateLocationPreview();
    }
  }

  function renderLocationSuggestions(places) {
    const sugBox = document.getElementById('location-suggestions');
    sugBox.textContent = '';
    if (!places || !places.length) {
      sugBox.classList.remove('open');
      return;
    }
    for (const p of places) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'loc-option';
      const sub = p.isState ? 'State / Region' : (p.country || 'Location');
      btn.innerHTML = `<span>${p.label}</span><small>${sub}</small>`;
      btn.onclick = () => {
        selectPlaceObject(p);
        pet.setMood('celebrate', `Targeting ${p.name || p.label}!`);
      };
      sugBox.appendChild(btn);
    }
    sugBox.classList.add('open');
  }

  function renderLocationStep() {
    document.getElementById('location-input').value = prefs.location || '';
    document.getElementById('location-suggestions').classList.remove('open');
    updateLocationPreview();
  }

  function renderPrefsStep() {
    document.querySelectorAll('#workmode-chips .choice-chip').forEach((b) => {
      b.classList.toggle('selected', b.dataset.mode === (prefs.workMode || 'any'));
    });
    const activeFocus = new Set(prefs.roleFocus || []);
    document.querySelectorAll('#role-focus-chips .choice-chip').forEach((b) => {
      b.classList.toggle('selected', activeFocus.has(b.dataset.focus));
    });
    document.getElementById('custom-keywords-input').value = prefs.customKeywords || '';
  }

  function buildJobCardDom(job, idx) {
    const record = appliedMap[job.id];
    const card = document.createElement('div');
    card.className = `job-card${idx < 5 && !record ? ' priority-top' : ''}${record ? ' applied-done' : ''}`;
    card.dataset.jobId = job.id;

    const topPart = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'job-meta';
    const rankBadge = idx < 5 && !record && feedView === 'priority' ? `★ PRIORITY #${idx + 1} · ` : '';
    meta.innerHTML = `<span>${rankBadge}${job.company.toUpperCase()} · ${job.source.toUpperCase()}</span>`;

    const badge = document.createElement('span');
    badge.className = `match-badge${idx < 3 && !record ? ' priority' : ''}`;
    badge.textContent = `${job.match.score}% Match`;
    meta.appendChild(badge);

    const title = document.createElement('div');
    title.className = 'job-title';
    title.textContent = job.title;

    const loc = document.createElement('div');
    loc.className = 'job-loc';
    const why = job.match.reasons?.length ? ` · ${job.match.reasons.join(' · ')}` : '';
    loc.textContent = `${job.location}${why}`;
    topPart.append(meta, title, loc);

    const row = document.createElement('div');
    row.className = 'row-between';
    row.style.marginTop = '8px';

    if (record) {
      const tag = document.createElement('span');
      tag.className = 'status-tag';
      tag.textContent = record.status === 'submitted_verified' || record.status === 'submitted_confirmed'
        ? `Submitted ✓ (${record.fieldCount} fields)`
        : `Ready ✓ (${record.fieldCount} fields)`;

      const rightBtns = document.createElement('div');
      rightBtns.style.cssText = 'display:flex;gap:5px;align-items:center;';
      const inspectBtn = document.createElement('button');
      inspectBtn.className = 'mini-chip';
      inspectBtn.textContent = 'View Form';
      inspectBtn.onclick = () => openInspector(job, record.packet);
      const extBtn = document.createElement('a');
      extBtn.className = 'mini-chip';
      extBtn.href = buildPrefilledApplyUrl(job, profile);
      extBtn.target = '_blank';
      extBtn.rel = 'noopener noreferrer';
      extBtn.textContent = 'Official ↗';
      rightBtns.append(inspectBtn, extBtn);
      row.append(tag, rightBtns);
    } else {
      const queuedHint = document.createElement('span');
      queuedHint.style.cssText = 'font-size:11.5px;color:var(--muted);font-weight:600;';
      queuedHint.textContent = idx < 5 ? 'Queued for free trial' : 'Ready in queue';
      const actionsWrap = document.createElement('div');
      actionsWrap.style.cssText = 'display:flex;gap:5px;align-items:center;';
      const liveBtn = document.createElement('button');
      liveBtn.className = 'mini-chip';
      liveBtn.type = 'button';
      liveBtn.textContent = canEmbedInIframe(job.applyUrl) ? '🌐 Live Form' : '📋 Form Helper';
      liveBtn.onclick = () => openInteractivePortalForJob(job, idx);
      const jdLink = document.createElement('a');
      jdLink.className = 'mini-chip';
      jdLink.href = buildPrefilledApplyUrl(job, profile);
      jdLink.target = '_blank';
      jdLink.rel = 'noopener noreferrer';
      jdLink.textContent = 'Open ↗';
      actionsWrap.append(liveBtn, jdLink);
      row.append(queuedHint, actionsWrap);
    }

    card.append(topPart, row);
    return card;
  }

  function updateSingleCardInPlace(job, idx) {
    const existing = document.querySelector(`[data-job-id="${CSS.escape(job.id)}"]`);
    if (existing && existing.parentElement) {
      existing.replaceWith(buildJobCardDom(job, idx));
    }
    const appliedTotal = jobs.filter((j) => Boolean(appliedMap[j.id])).length;
    const btn = document.querySelector('[data-view="applied"]');
    if (btn) btn.textContent = `Applied (${appliedTotal})`;
  }

  function renderPriorityJobs() {
    document.getElementById('summary-title').textContent = `${profile?.name || 'Your'} Priority Matches`;
    const modeLabel = { any: 'Any Setup', remote: 'Remote Only', hybrid: 'Hybrid', onsite: 'On-site' }[prefs.workMode || 'any'];
    document.getElementById('summary-meta').textContent = `${prefs.location || 'Worldwide'} · ${modeLabel}`;

    const scored = getPriorityJobs();
    const appliedList = scored.filter((j) => Boolean(appliedMap[j.id]));
    const cityList = scored.filter((j) => j.match?.exactCityMatch || j.match?.locationMatched);
    const visible = feedView === 'applied' ? appliedList : (feedView === 'city' ? cityList : scored);

    const cityBtn = document.querySelector('[data-view="city"]');
    if (cityBtn) cityBtn.textContent = `Near You (${cityList.length})`;
    document.querySelector('[data-view="applied"]').textContent = `Applied (${appliedList.length})`;
    document.getElementById('priority-heading').textContent = feedView === 'applied'
      ? `Applied Jobs (${appliedList.length})`
      : (feedView === 'city' ? `In Your Region (${cityList.length})` : `Priority Matches (${visible.length})`);

    const listEl = document.getElementById('job-list');
    listEl.textContent = '';

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'job-card';
      empty.style.cssText = 'text-align:center;color:var(--muted);font-size:13px;grid-column:1/-1;';
      empty.textContent = feedView === 'applied'
        ? 'No applications yet — tap "Apply Now" below to watch your pet fill & submit!'
        : 'No strict matches in this filter — tap Edit Filters to broaden city/remote setup.';
      listEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    visible.slice(0, visibleLimit).forEach((job, idx) => frag.appendChild(buildJobCardDom(job, idx)));
    if (visible.length > visibleLimit) {
      const moreBtn = document.createElement('button');
      moreBtn.className = 'btn-secondary';
      moreBtn.style.cssText = 'width:100%;margin-top:4px;grid-column:1/-1;';
      moreBtn.textContent = `Show More Jobs (${visible.length - visibleLimit} remaining)`;
      moreBtn.onclick = () => { visibleLimit += 50; renderPriorityJobs(); };
      frag.appendChild(moreBtn);
    }
    listEl.appendChild(frag);
  }

  function openInspector(job, packet) {
    inspectorTitle.textContent = `${job.company} · ${job.title}`;
    inspectorBody.textContent = '';

    const note = document.createElement('p');
    note.style.cssText = 'font-size:12px;color:var(--muted);margin:0 0 10px;line-height:1.4;';
    note.textContent = `${packet.atsNotes}${savedPdf?.fileName ? ` · Attached: ${savedPdf.fileName}` : ''}`;
    inspectorBody.appendChild(note);

    for (const f of packet.mappedAnswers) {
      const row = document.createElement('div');
      row.className = 'kv-row';
      row.innerHTML = `<div class="kv-label">${f.label}${f.required ? ' *' : ''}</div><div class="kv-val"></div>`;
      row.querySelector('.kv-val').textContent = f.answer || '—';
      inspectorBody.appendChild(row);
    }

    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn-secondary';
    copyBtn.textContent = 'Copy Answers';
    copyBtn.onclick = async () => {
      const dump = [packet.coverPitch, ...packet.mappedAnswers.map((m) => `${m.label}: ${m.answer}`)].join('\n');
      try { await navigator.clipboard?.writeText(dump); } catch (_) {}
      copyBtn.textContent = 'Copied ✓';
    };

    const openLink = document.createElement('a');
    openLink.className = 'btn-primary';
    openLink.href = packet.applyEmail
      ? `mailto:${encodeURIComponent(packet.applyEmail)}?subject=${encodeURIComponent(`Application: ${job.title}`)}&body=${encodeURIComponent(packet.coverPitch)}`
      : buildPrefilledApplyUrl(job, profile);
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.textContent = packet.applyEmail ? 'Send Direct Email ↗' : 'Open Official Form ↗';
    actions.append(copyBtn, openLink);
    inspectorBody.appendChild(actions);
    inspectorModal.classList.add('open');
  }

  const liveHumanBanner = document.getElementById('live-apply-human-banner');
  const liveHumanMsg = document.getElementById('live-apply-human-msg');
  const liveHumanDoneBtn = document.getElementById('live-apply-human-done-btn');
  const liveIframeWrap = document.getElementById('live-apply-iframe-wrap');
  const liveIframe = document.getElementById('live-apply-iframe');
  const liveIframeHost = document.getElementById('live-iframe-host');
  const liveIframePopout = document.getElementById('live-iframe-popout');
  const liveBlockedNote = document.getElementById('live-apply-blocked-note');
  const livePauseBtn = document.getElementById('live-apply-pause-btn');
  const liveMarkBtn = document.getElementById('live-apply-mark-btn');
  const liveSavePdfBtn = document.getElementById('live-save-pdf-btn');
  const liveRunnerWrap = document.getElementById('live-runner-wrap');
  const liveRunnerScreen = document.getElementById('live-runner-screen');
  const liveRunnerProgress = document.getElementById('live-runner-progress');
  const liveRunnerKeyInput = document.getElementById('live-runner-key-input');
  const liveRunnerKeyBtn = document.getElementById('live-runner-key-btn');
  let activeRunnerSocket = null;
  let pendingHumanResolve = null;
  let keepLiveModalOpenOnPause = false;

  function abortActiveRunner() {
    if (activeRunnerSocket) {
      try {
        if (activeRunnerSocket.readyState === WebSocket.OPEN) {
          activeRunnerSocket.send(JSON.stringify({ type: 'ABORT' }));
        }
        activeRunnerSocket.close();
      } catch (_) {}
      activeRunnerSocket = null;
    }
    if (liveRunnerWrap) liveRunnerWrap.style.display = 'none';
    if (liveRunnerScreen) liveRunnerScreen.removeAttribute('src');
  }

  async function runLivePlaywrightSession(runnerUrl, job, packet, prefilledUrl, statusEl, autoSubmit = true) {
    abortActiveRunner();
    if (!runnerUrl || !liveRunnerWrap || !liveRunnerScreen) return null;

    if (liveIframeWrap) liveIframeWrap.style.display = 'none';
    if (liveBlockedNote) liveBlockedNote.style.display = 'none';
    liveRunnerWrap.style.display = 'block';
    if (liveRunnerProgress) liveRunnerProgress.textContent = 'Starting live mobile browser...';
    statusEl.style.color = '#2563eb';
    statusEl.textContent = `Connecting to live browser for ${job.company}...`;

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (activeRunnerSocket === ws) activeRunnerSocket = null;
        try { ws.close(); } catch (_) {}
        resolve(result);
      };

      const ws = new WebSocket(runnerUrl);
      activeRunnerSocket = ws;

      const sendTapCoords = (clientX, clientY) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const rect = liveRunnerScreen.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.round(((clientX - rect.left) / rect.width) * 390);
        const y = Math.round(((clientY - rect.top) / rect.height) * 680);
        ws.send(JSON.stringify({ type: 'POINTER_TAP', x, y }));
      };

      liveRunnerScreen.onclick = (ev) => sendTapCoords(ev.clientX, ev.clientY);
      liveRunnerScreen.onwheel = (ev) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'SCROLL_BY', dy: Math.round(ev.deltaY || 120) }));
        }
      };
      if (liveRunnerKeyBtn) {
        liveRunnerKeyBtn.onclick = () => {
          const val = liveRunnerKeyInput?.value || '';
          if (!val || ws.readyState !== WebSocket.OPEN) return;
          ws.send(JSON.stringify({ type: 'KEY_TEXT', text: val }));
          if (liveRunnerKeyInput) liveRunnerKeyInput.value = '';
        };
      }

      ws.onopen = () => {
        const qpSkip = new URLSearchParams(window.location.search).get('skipCaptcha');
        const skipCaptcha = qpSkip === '0' ? false : (localStorage.getItem('pawplySkipCaptcha') !== '0');
        ws.send(JSON.stringify({
          type: 'RUN_JOB',
          jobId: job.id,
          applyUrl: prefilledUrl,
          company: job.company,
          title: job.title,
          profile,
          prefs,
          savedPdf,
          coverPitch: packet.coverPitch,
          mappedAnswers: packet.mappedAnswers,
          autoSubmit,
          skipCaptcha
        }));
      };

      ws.onmessage = async (ev) => {
        let msg = null;
        try { msg = JSON.parse(String(ev.data)); } catch { return; }

        if (msg.type === 'FRAME' && msg.dataUrl) {
          liveRunnerScreen.src = msg.dataUrl;
          return;
        }
        if (msg.type === 'STATUS') {
          statusEl.textContent = msg.text || 'Loading live portal...';
          if (liveRunnerProgress) liveRunnerProgress.textContent = msg.step || 'Active';
          return;
        }
        if (msg.type === 'FIELD_FILLED') {
          if (liveRunnerProgress) liveRunnerProgress.textContent = `Filled #${msg.count}: ${msg.label}`;
          statusEl.textContent = `Typing ${msg.label} into ${job.company}...`;
          pet.setMood('typing', `Filling ${msg.label}...`);
          return;
        }
        if (msg.type === 'HUMAN_NEEDED') {
          const cuteText = msg.message || 'Ooh, quick human check! Tap the verification box on the screen above pls ♥';
          if (liveRunnerProgress) liveRunnerProgress.textContent = 'Paused for your tap ♥';
          await showCuteHumanPause(cuteText);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'HUMAN_DONE' }));
          }
          return;
        }
        if (msg.type === 'JOB_RESULT') {
          if (msg.status === 'captcha_skipped') {
            statusEl.style.color = '#d97706';
            statusEl.textContent = `Skipped ${job.company} (CAPTCHA gate) — moving to next job...`;
            if (liveRunnerProgress) liveRunnerProgress.textContent = 'Skipped (CAPTCHA) ↷';
            pet.setMood('idle', `CAPTCHA on ${job.company} — skipping to next!`);
            await new Promise((r) => setTimeout(r, 400));
            finish({ ...msg, ok: false, verifiedSubmitted: false });
            return;
          }
          if (msg.ok === false || msg.status === 'verification_failed') {
            statusEl.style.color = '#dc2626';
            statusEl.textContent = msg.confirmationSnippet || 'Submission did not verify yet — check screen above.';
            if (liveRunnerProgress) liveRunnerProgress.textContent = 'Needs Verification ⚠';
            pet.setMood('idle', 'Wait — submission needs manual check above ♥');
            finish({ ...msg, ok: false, verifiedSubmitted: false });
            return;
          }
          statusEl.style.color = '#059669';
          statusEl.textContent = msg.status === 'submitted_confirmed'
            ? `Submitted & verified on ${job.company} ✓`
            : `Live browser finished ${job.company} (${msg.filledCount || 0} fields) ✓`;
          if (liveRunnerProgress) liveRunnerProgress.textContent = msg.status === 'submitted_confirmed' ? 'Verified Submitted ✓' : 'Done ✓';
          pet.spawnHeart(3);
          pet.setMood('celebrate', `Submitted to ${job.company}! ✓`);
          await new Promise((r) => setTimeout(r, 850));
          finish({ ok: true, ...msg });
          return;
        }
        if (msg.type === 'JOB_ERROR') {
          finish({ ok: false, error: msg.message || 'Runner error' });
        }
      };

      ws.onerror = () => finish({ ok: false, error: 'Could not connect to live browser runner.' });
      ws.onclose = () => { if (!settled) finish({ ok: false, error: 'Live browser closed.' }); };
    });
  }

  function triggerSavedPdfDownload() {
    if (!savedPdf?.dataUrl) {
      pet.setMood('idle', 'Upload or generate your PDF in Step 1 first!');
      return false;
    }
    const a = document.createElement('a');
    a.href = savedPdf.dataUrl;
    a.download = savedPdf.fileName || 'Resume.pdf';
    a.click();
    pet.setMood('celebrate', `Saved ${savedPdf.fileName || 'Resume.pdf'} to device! ♥`);
    return true;
  }

  async function copyTextToClipboard(text) {
    const val = String(text || '').trim();
    if (!val) return false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(val);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, val.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  function setupLiveCopyBar(packet) {
    const fieldValues = {
      name: profile?.name || '',
      email: profile?.email || '',
      phone: profile?.phone || '',
      linkedin: profile?.linkedin || '',
      pitch: packet?.coverPitch || ''
    };
    document.querySelectorAll('#live-copy-bar [data-copy-field]').forEach((btn) => {
      btn.classList.remove('copied');
      const key = btn.dataset.copyField;
      btn.style.display = fieldValues[key] ? 'inline-flex' : 'none';
      btn.onclick = async () => {
        const val = fieldValues[key];
        const ok = await copyTextToClipboard(val);
        if (ok) {
          btn.classList.add('copied');
          pet.setMood('idle', `Copied ${key}! Paste it right into the form ♥`);
          setTimeout(() => btn.classList.remove('copied'), 1400);
        } else {
          pet.setMood('idle', `${key}: ${val}`);
        }
      };
    });
    if (liveSavePdfBtn) {
      liveSavePdfBtn.style.display = savedPdf?.dataUrl ? 'inline-flex' : 'none';
      liveSavePdfBtn.onclick = () => triggerSavedPdfDownload();
    }
  }

  function configureLivePortalFrame(job, prefilledUrl) {
    if (!liveIframeWrap || !liveIframe) return;
    if (canEmbedInIframe(prefilledUrl)) {
      let hostLabel = job.source || 'ATS';
      try { hostLabel = new URL(prefilledUrl).hostname; } catch {}
      if (liveIframeHost) liveIframeHost.textContent = `🌐 Live on ${hostLabel}`;
      if (liveIframePopout) liveIframePopout.href = prefilledUrl;
      if (liveIframe.getAttribute('data-loaded-url') !== prefilledUrl) {
        liveIframe.src = prefilledUrl;
        liveIframe.setAttribute('data-loaded-url', prefilledUrl);
      }
      liveIframeWrap.style.display = 'block';
      if (liveBlockedNote) liveBlockedNote.style.display = 'none';
    } else {
      liveIframeWrap.style.display = 'none';
      liveIframe.src = 'about:blank';
      liveIframe.removeAttribute('data-loaded-url');
      if (liveBlockedNote) {
        liveBlockedNote.style.display = 'block';
        liveBlockedNote.innerHTML = `🔒 <strong>${job.company}</strong> (${job.source}) blocks embedded iframes (<code>X-Frame-Options</code>). Use your <strong>1-Tap Copy Pills</strong> above and tap <strong>Official Form ↗</strong> below to apply on their site!`;
      }
    }
  }

  async function openInteractivePortalForJob(job, idx) {
    if (runningApply) return;
    const packet = await inspectAndPrepareAtsPayload(job, profile, prefs);
    const prefilledUrl = buildPrefilledApplyUrl(job, profile);
    if (liveHumanBanner) liveHumanBanner.style.display = 'none';
    document.getElementById('live-apply-step').textContent = canEmbedInIframe(prefilledUrl)
      ? '🌐 Live Portal Viewer'
      : '📋 Guided Form Helper';
    document.getElementById('live-apply-company').textContent = `${job.company} · ${job.source}`;
    document.getElementById('live-apply-match').textContent = `${job.match.score}% Match`;
    document.getElementById('live-apply-role').textContent = job.title;
    document.getElementById('live-apply-loc').textContent = job.location;
    document.getElementById('live-apply-ext-link').href = prefilledUrl;

    setupLiveCopyBar(packet);
    if (getConfiguredRunnerUrl()) {
      if (liveIframeWrap) liveIframeWrap.style.display = 'none';
      if (liveBlockedNote) liveBlockedNote.style.display = 'none';
    } else {
      abortActiveRunner();
      configureLivePortalFrame(job, prefilledUrl);
    }

    const runnerUrl = await selectBestRunnerUrl();
    if (runnerUrl && prefilledUrl && prefilledUrl !== '#') {
      const fieldsContainerBox = document.getElementById('live-apply-fields');
      if (fieldsContainerBox) fieldsContainerBox.textContent = '';
      const runnerRes = await runLivePlaywrightSession(runnerUrl, job, packet, prefilledUrl, statusEl, true);
      if (runnerRes?.verifiedSubmitted) {
        return { ok: true, verifiedSubmitted: true, status: 'submitted_verified' };
      }
      if (runnerRes?.status === 'verification_failed') {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = `Verification paused: ${runnerRes.confirmationSnippet || 'Check live screen above & mark when submitted.'}`;
        pet.setMood('idle', 'Wait — submission did not confirm yet! Check screen ♥');
        return { ok: false, verifiedSubmitted: false, status: 'verification_failed' };
      }
      // Fall back smoothly if runner unavailable
      abortActiveRunner();
      configureLivePortalFrame(job, prefilledUrl);
    }

    const fieldsContainer = document.getElementById('live-apply-fields');
    fieldsContainer.textContent = '';
    const statusEl = document.getElementById('live-apply-status');
    statusEl.style.color = '#2563eb';
    statusEl.textContent = canEmbedInIframe(prefilledUrl)
      ? 'Use 1-Tap Copy pills above to fill & submit right in this viewer.'
      : 'Use 1-Tap Copy pills above, then finish cleanly on Official Form ↗.';

    if (livePauseBtn) livePauseBtn.style.display = 'none';
    if (liveMarkBtn) {
      liveMarkBtn.style.display = 'inline-flex';
      liveMarkBtn.onclick = () => {
        const credit = consumeMobileCredit(profile?.email || '');
        if (!credit.allowed) {
          liveApplyModal.classList.remove('open');
          paywallModal.classList.add('open');
          return;
        }
        appliedMap[job.id] = {
          status: 'submitted_form',
          at: new Date().toISOString(),
          fieldCount: packet.fieldCount,
          packet
        };
        safeSetJson(STORAGE_APPLIED_KEY, appliedMap);
        updateSingleCardInPlace(job, idx);
        syncQuotaUi();
        liveApplyModal.classList.remove('open');
        if (liveIframe) liveIframe.src = 'about:blank';
        pet.spawnHeart(2);
        pet.setMood('celebrate', `Marked ${job.company} applied! ✓`);
      };
    }

    liveApplyModal.classList.add('open');
    anchorPetForCurrentStep();
    pet.setMood('idle', canEmbedInIframe(prefilledUrl)
      ? `Live ${job.company} form open! Tap Copy pills above to paste ♥`
      : `Tap Copy pills above, then open ${job.company}'s form ♥`);
  }

  function showCuteHumanPause(message) {
    const cuteText = message || 'Ooh, quick human check! Tap this box for me pls ♥';
    if (liveHumanMsg) liveHumanMsg.textContent = cuteText;
    if (liveHumanBanner) liveHumanBanner.style.display = 'block';
    pet.setMood('idle', cuteText);
    return new Promise((resolve) => {
      pendingHumanResolve = resolve;
      if (liveHumanDoneBtn) {
        liveHumanDoneBtn.onclick = () => {
          if (liveHumanBanner) liveHumanBanner.style.display = 'none';
          const fn = pendingHumanResolve;
          pendingHumanResolve = null;
          if (fn) fn('completed');
        };
      }
    });
  }

  function handlePortalBridgeEvent(detail) {
    if (!detail || detail.type !== 'PAWPLY_HUMAN_NEEDED') return;
    const cuteMsg = detail.message || 'Ooh, quick human check! Tap this box for me pls ♥';
    if (liveHumanMsg) liveHumanMsg.textContent = cuteMsg;
    if (liveHumanBanner) liveHumanBanner.style.display = 'block';
    pet.setMood('idle', cuteMsg);
  }
  window.addEventListener('pawply:native-portal-event', (e) => handlePortalBridgeEvent(e.detail));
  window.addEventListener('pawply:portal-event', (e) => handlePortalBridgeEvent(e.detail));

  // Smooth 60fps Animated Live Company Application Form Sheet while Pet applies 1-by-1!
  async function animateLiveFormFill(job, packet, indexNum, totalBatch) {
    if (liveHumanBanner) liveHumanBanner.style.display = 'none';
    document.getElementById('live-apply-step').textContent = `🐾 Pet Applying ${indexNum} of ${totalBatch}`;
    document.getElementById('live-apply-company').textContent = `${job.company} · ${job.source}`;
    document.getElementById('live-apply-match').textContent = `${job.match.score}% Match`;
    document.getElementById('live-apply-role').textContent = job.title;
    document.getElementById('live-apply-loc').textContent = job.location;
    const prefilledUrl = buildPrefilledApplyUrl(job, profile);
    document.getElementById('live-apply-ext-link').href = prefilledUrl;

    setupLiveCopyBar(packet);
    if (getConfiguredRunnerUrl()) {
      if (liveIframeWrap) liveIframeWrap.style.display = 'none';
      if (liveBlockedNote) liveBlockedNote.style.display = 'none';
    } else {
      abortActiveRunner();
      configureLivePortalFrame(job, prefilledUrl);
    }
    if (liveMarkBtn) liveMarkBtn.style.display = 'none';
    if (livePauseBtn) {
      livePauseBtn.style.display = 'inline-flex';
      livePauseBtn.onclick = () => {
        keepLiveModalOpenOnPause = true;
        stopRequested = true;
        livePauseBtn.style.display = 'none';
        if (liveMarkBtn) liveMarkBtn.style.display = 'inline-flex';
        pet.setMood('idle', 'Paused here! Use Copy pills above & hit Mark Applied ✓');
      };
    }

    const statusEl = document.getElementById('live-apply-status');
    statusEl.style.color = '#2563eb';
    statusEl.textContent = `Inspecting ${job.company} ATS fields...`;
    liveApplyModal.classList.add('open');
    anchorPetForCurrentStep();

    const workerUrl = getConfiguredWorkerUrl();
    const activePdf = packet.tailoredPdf || savedPdf;

    // Tier 1: Direct Email Dispatch via Cloudflare Resend (<400ms, 0 browser RAM, 0 CAPTCHA)
    if (packet.applyEmail && workerUrl) {
      statusEl.textContent = `Tier 1 Direct Email → ${packet.applyEmail}...`;
      const mailRes = await dispatchResendEmailApply({
        workerUrl,
        toEmail: packet.applyEmail,
        candidateName: profile?.name || 'Candidate',
        candidateEmail: profile?.email || '',
        candidatePhone: profile?.phone || '',
        jobTitle: job.title,
        company: job.company,
        jobId: job.id,
        coverNote: packet.coverPitch,
        resumePdf: activePdf
      });
      if (mailRes.ok) {
        statusEl.style.color = '#059669';
        statusEl.textContent = `Emailed ${packet.applyEmail} (+ CC to your inbox) ✓`;
        pet.spawnHeart(2);
        pet.setMood('celebrate', `Sent real mail to ${job.company}! ✓`);
        await new Promise((r) => setTimeout(r, 600));
        return { ok: true, verifiedSubmitted: true, status: 'submitted_verified', channel: 'email_direct' };
      }
    }

    // Tier 2: Direct Zero-Browser HTTP Form POST (if Cloudflare Worker configured; runner WS also checks locally before launching Chromium)
    if (workerUrl && prefilledUrl && prefilledUrl !== '#') {
      statusEl.textContent = `Tier 2 Instant HTTP Submit → ${job.company}...`;
      const httpRes = await dispatchHttpApply({
        endpointUrl: `${workerUrl}/api/apply-http`,
        applyUrl: prefilledUrl,
        company: job.company,
        title: job.title,
        profile,
        prefs,
        savedPdf: activePdf,
        coverPitch: packet.coverPitch,
        mappedAnswers: packet.mappedAnswers
      });
      if (httpRes?.verifiedSubmitted) {
        statusEl.style.color = '#059669';
        statusEl.textContent = `Direct HTTP verified on ${job.company} (${httpRes.filledCount || packet.fieldCount} fields) ✓`;
        pet.spawnHeart(3);
        pet.setMood('celebrate', `Fast HTTP applied to ${job.company}! ✓`);
        await new Promise((r) => setTimeout(r, 550));
        return { ok: true, verifiedSubmitted: true, status: 'submitted_verified', channel: 'http_direct' };
      }
    }

    // Tier 3: Fast-Queue Playwright Live Runner across Oracle + HF pool
    const runnerUrl = await selectBestRunnerUrl();
    if (runnerUrl && prefilledUrl && prefilledUrl !== '#') {
      const fieldsContainerBox = document.getElementById('live-apply-fields');
      if (fieldsContainerBox) fieldsContainerBox.textContent = '';
      const runnerRes = await runLivePlaywrightSession(
        runnerUrl,
        job,
        { ...packet, tailoredPdf: activePdf },
        prefilledUrl,
        statusEl,
        true
      );
      if (runnerRes?.verifiedSubmitted) {
        return { ok: true, verifiedSubmitted: true, status: 'submitted_verified', channel: runnerRes.channel || 'playwright_runner' };
      }
      if (runnerRes?.status === 'captcha_skipped') {
        return { ok: false, verifiedSubmitted: false, status: 'captcha_skipped' };
      }
      if (runnerRes?.status === 'verification_failed') {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = `Verification paused: ${runnerRes.confirmationSnippet || 'Check live screen above & mark when submitted.'}`;
        pet.setMood('idle', 'Wait — submission did not confirm yet! Check screen ♥');
        return { ok: false, verifiedSubmitted: false, status: 'verification_failed' };
      }
      // Fall back smoothly if runner unavailable
      abortActiveRunner();
      configureLivePortalFrame(job, prefilledUrl);
    }

    const fieldsContainer = document.getElementById('live-apply-fields');
    fieldsContainer.textContent = '';

    const visibleRows = [
      { label: 'Full Name', value: profile?.name || 'Candidate' },
      { label: 'Email', value: profile?.email || '—' },
      { label: 'Phone Number', value: profile?.phone || '—' },
      { label: 'Resume Attachment', value: (packet.tailoredPdf || savedPdf)?.fileName ? `📎 ${(packet.tailoredPdf || savedPdf).fileName} (${(packet.tailoredPdf || savedPdf).sizeKb} KB${packet.tailoredKeywords?.length ? ' · Tailored' : ''})` : '📎 Parsed Resume Profile' },
      { label: 'Location / Auth', value: `${prefs.location || 'Remote'} · Authorized` },
      { label: 'Why You / Cover Note', value: packet.coverPitch }
    ];

    const rowEls = visibleRows.map((f) => {
      const div = document.createElement('div');
      div.className = 'live-field-row';
      div.innerHTML = `<div class="kv-label">${f.label}</div><div class="kv-val" style="font-size:12px;color:#94a3b8;">Waiting for pet...</div>`;
      fieldsContainer.appendChild(div);
      return { div, valEl: div.querySelector('.kv-val'), target: f.value };
    });

    liveApplyModal.classList.add('open');
    anchorPetForCurrentStep();
    pet.setMood('typing', `Filling ${job.company} form...`);

    for (let i = 0; i < rowEls.length; i++) {
      if (stopRequested) return;
      const item = rowEls[i];
      item.div.classList.add('filling');
      item.div.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      item.valEl.style.color = '#0f172a';
      item.valEl.textContent = item.target;
      await new Promise((r) => setTimeout(r, 560));
      item.div.classList.remove('filling');
      item.div.classList.add('filled');
    }

    if (window.PawplyNativeBridge?.isNative?.() && prefilledUrl && prefilledUrl !== '#') {
      statusEl.textContent = `Opening real ${job.company} portal in mobile WebView...`;
      const nativeRes = await window.PawplyNativeBridge.openPortal({
        applyUrl: prefilledUrl,
        profile,
        prefs,
        savedPdf,
        coverPitch: packet.coverPitch
      });
      if (nativeRes?.pausedFor) {
        await showCuteHumanPause(nativeRes.message);
      }
      if (nativeRes?.ok) {
        statusEl.style.color = '#059669';
        statusEl.textContent = `Filled real ${job.company} WebView form (${nativeRes.filledCount || packet.fieldCount} fields) ✓`;
        pet.spawnHeart(2);
        pet.setMood('celebrate', `WebView filled ${job.company}! ✓`);
        await new Promise((r) => setTimeout(r, 240));
        return { ok: true, verifiedSubmitted: true, status: 'submitted_verified' };
      }
    }

    statusEl.style.color = '#059669';
    statusEl.textContent = packet.applyEmail && !workerUrl
      ? `Verified packet #${indexNum} ready — link Worker for auto-email or tap Open ↗`
      : `Verified packet #${indexNum} ready for ${job.company} (${packet.fieldCount} fields) ✓`;
    pet.spawnHeart(2);
    pet.setMood('celebrate', `Packet ready for ${job.company}! ✓`);
    await new Promise((r) => setTimeout(r, 1050));
    return { ok: true, verifiedSubmitted: false, status: 'packet_prepared' };
  }

  async function runOneByOneAutoApply() {
    setDrawerOpen(false);
    const initialQuota = summarizeMobileQuota(loadMobileQuota(profile?.email || ''));
    if (!initialQuota.canApply) {
      pet.setMood('idle', '5/5 Free used! Unlock 100 apps for ₹25.');
      paywallModal.classList.add('open');
      return;
    }

    if (runningApply) {
      stopRequested = true;
      return;
    }

    feedView = 'priority';
    document.querySelectorAll('#feed-view-tabs .mini-chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === 'priority');
    });

    runningApply = true;
    stopRequested = false;
    syncQuotaUi();

    const targets = getPriorityJobs();
    const unappliedPairs = targets
      .map((job, idx) => ({ job, idx }))
      .filter(({ job }) => !appliedMap[job.id]);
    const plannedTotal = Math.min(unappliedPairs.length, initialQuota.remaining, 10);
    let batchCount = 0;

    for (const { job, idx } of unappliedPairs) {
      if (stopRequested || batchCount >= 10) break;
      const curQuota = summarizeMobileQuota(loadMobileQuota(profile?.email || ''));
      if (!curQuota.canApply) {
        liveApplyModal.classList.remove('open');
        paywallModal.classList.add('open');
        break;
      }

      batchCount++;
      const [packet, tailoredResult] = await Promise.all([
        inspectAndPrepareAtsPayload(job, { ...(profile || {}), savedFileName: savedPdf?.fileName || '' }, prefs),
        tailorPdfForJobApplication(profile, job, savedPdf)
      ]);
      if (tailoredResult?.pdf) {
        packet.tailoredPdf = tailoredResult.pdf;
        packet.tailoredKeywords = tailoredResult.matchedKeywords || [];
      }
      if (stopRequested) break;

      const stepOutcome = await animateLiveFormFill(job, packet, batchCount, plannedTotal);
      if (stopRequested) break;
      if (!stepOutcome?.ok) {
        if (stepOutcome?.status === 'captcha_skipped') {
          continue;
        }
        keepLiveModalOpenOnPause = true;
        break;
      }

      const credit = consumeMobileCredit(profile?.email || '');
      if (credit.allowed && getConfiguredWorkerUrl()) {
        consumeServerCredit(getConfiguredWorkerUrl(), profile?.email || '');
      }
      if (!credit.allowed) {
        liveApplyModal.classList.remove('open');
        paywallModal.classList.add('open');
        break;
      }

      appliedMap[job.id] = {
        status: stepOutcome.verifiedSubmitted ? 'submitted_verified' : 'packet_prepared',
        at: new Date().toISOString(),
        fieldCount: packet.fieldCount,
        packet
      };
      safeSetJson(STORAGE_APPLIED_KEY, appliedMap);
      updateSingleCardInPlace(job, idx);
      syncQuotaUi();

      if (!credit.summary.canApply) {
        await new Promise((r) => setTimeout(r, 420));
        liveApplyModal.classList.remove('open');
        pet.setMood('celebrate', '5/5 Free complete! Unlock 100 for ₹25.');
        paywallModal.classList.add('open');
        break;
      }
    }

    if (!keepLiveModalOpenOnPause) {
      abortActiveRunner();
      liveApplyModal.classList.remove('open');
      if (liveIframe) liveIframe.src = 'about:blank';
    }
    keepLiveModalOpenOnPause = false;
    runningApply = false;
    stopRequested = false;
    syncQuotaUi();
    anchorPetForCurrentStep();
  }

  // Step 1 Required Contact Field Validation (Name, Phone & Email needed before proceeding)
  function validateStep1RequiredFields(showUi = true, softNotice = false) {
    const nameEl = document.getElementById('edit-name');
    const phoneEl = document.getElementById('edit-phone');
    const emailEl = document.getElementById('edit-email');
    const msgEl = document.getElementById('step-1-validation-msg');

    const nameVal = (nameEl?.value || '').trim();
    const phoneVal = (phoneEl?.value || '').trim();
    const emailVal = (emailEl?.value || '').trim();

    const badName = nameVal.length < 2 || /^candidate$/i.test(nameVal);
    const badPhone = phoneVal.replace(/\D/g, '').length < 7;
    const badEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal);

    const missingLabels = [];
    if (badName) missingLabels.push('Full Name');
    if (badPhone) missingLabels.push('Phone Number');
    if (badEmail) missingLabels.push('Email Address');

    if (showUi) {
      nameEl?.classList.toggle('field-missing', badName);
      phoneEl?.classList.toggle('field-missing', badPhone);
      emailEl?.classList.toggle('field-missing', badEmail);
      if (msgEl) {
        if (missingLabels.length) {
          msgEl.style.display = 'block';
          msgEl.textContent = softNotice
            ? `Almost there — please fill in your ${missingLabels.join(', ')} above (required to apply on job portals).`
            : `Required before moving forward: please enter a valid ${missingLabels.join(', ')}.`;
        } else {
          msgEl.style.display = 'none';
        }
      }
    }

    const firstBadEl = badName ? nameEl : (badPhone ? phoneEl : (badEmail ? emailEl : null));
    return { ok: missingLabels.length === 0, missingLabels, firstBadEl };
  }

  // Event Wiring
  document.getElementById('stepper').onclick = (e) => {
    const tab = e.target.closest('.step-tab');
    if (!tab) return;
    const targetStep = Number(tab.dataset.step);
    if (targetStep === 1) { goToStep(1); return; }
    if (!profile) { pet.setMood('idle', 'Upload & save Resume first!'); return; }
    if (currentStep === 1) {
      flushEditableProfileForm();
      const v = validateStep1RequiredFields(true, false);
      if (!v.ok) {
        v.firstBadEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        v.firstBadEl?.focus();
        pet.setMood('idle', `Please fill ${v.missingLabels.join(' & ')} first ♥`);
        return;
      }
    }
    if (targetStep <= 4) goToStep(targetStep);
  };

  resetFlowBtn.onclick = () => {
    runningApply = false;
    stopRequested = true;
    liveApplyModal.classList.remove('open');
    prefs.onboardingDone = false;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    setDrawerOpen(false);
    goToStep(1, 'Fresh start! Upload your resume PDF.');
  };

  dockCustomizeBtn.onclick = () => setDrawerOpen(!drawerOpen);
  dockStatusPill.onclick = () => setDrawerOpen(!drawerOpen);
  document.getElementById('close-drawer-btn').onclick = () => setDrawerOpen(false);
  document.getElementById('drawer-pet-action').onclick = () => pet.petMe();
  document.getElementById('drawer-flip-action').onclick = () => pet.flipTrick();
  document.getElementById('live-apply-stop-btn').onclick = () => {
    keepLiveModalOpenOnPause = false;
    stopRequested = true;
    abortActiveRunner();
    liveApplyModal.classList.remove('open');
    if (liveIframe) liveIframe.src = 'about:blank';
  };

  // Step 1
  const pdfInput = document.getElementById('pdf-upload');
  const uploadZone = document.getElementById('upload-zone');
  const scanCard = document.getElementById('pdf-scan-card');
  const scanThumb = document.getElementById('pdf-scan-thumb');
  const scanTitle = document.getElementById('pdf-scan-title');
  const scanSub = document.getElementById('pdf-scan-sub');

  uploadZone.onclick = () => pdfInput.click();
  uploadZone.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') pdfInput.click(); };
  pdfInput.onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    lastUploadedPdfFile = file;
    scanCard.classList.add('active');
    scanTitle.textContent = `Pet reading ${file.name}...`;
    scanSub.textContent = 'Reconstructing columns, clickable links & dates...';
    pet.anchorToElement(scanCard, 0.86, 2);
    pet.setMood('walk', `Reading ${file.name}...`);
    try {
      const parsed = await extractPdfWithPreviews(file, 1);
      if (parsed.previewPages?.[0]) scanThumb.src = parsed.previewPages[0];
      scanTitle.textContent = `Read ${parsed.pageCount} page(s) · Extracting experience...`;
      scanSub.textContent = `${parsed.annotationLinks?.length || 0} hyperlink(s) & sections found`;
      await new Promise((r) => setTimeout(r, 520));
      await applyParsedProfile(parsed.text || '', file.name, file);
    } catch (_) {
      pet.setMood('idle', 'Could not read PDF — try Build Resume or Paste Text!');
    } finally {
      scanCard.classList.remove('active');
      anchorPetForCurrentStep();
    }
    pdfInput.value = '';
  };

  document.getElementById('open-builder-btn').onclick = () => {
    if (profile) {
      document.getElementById('bld-name').value = profile.name || '';
      document.getElementById('bld-phone').value = profile.phone || '';
      document.getElementById('bld-email').value = profile.email || '';
      document.getElementById('bld-years').value = String(profile.yearsExp ?? 2);
      document.getElementById('bld-role').value = profile.headline || '';
      document.getElementById('bld-edu').value = profile.education || '';
      document.getElementById('bld-skills').value = (profile.skills || []).slice(0, 10).join(', ');
    }
    builderModal.classList.add('open');
  };
  document.getElementById('close-builder-btn').onclick = () => builderModal.classList.remove('open');
  document.getElementById('builder-fill-sample-btn').onclick = () => {
    document.getElementById('bld-name').value = 'Alex Rivera';
    document.getElementById('bld-phone').value = '+91 98765 43210';
    document.getElementById('bld-email').value = 'alex.rivera@example.com';
    document.getElementById('bld-years').value = '4';
    document.getElementById('bld-role').value = 'Senior Full-Stack Product Engineer';
    document.getElementById('bld-company').value = 'FurryLabs (2022 - Present)';
    document.getElementById('bld-edu').value = 'B.Tech Computer Science, 2021';
    document.getElementById('bld-skills').value = 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, AWS, Figma';
    document.getElementById('bld-summary').value = 'Built real-time web products serving 120k+ users and automated ATS workflows.';
  };
  document.getElementById('generate-cv-btn').onclick = async () => {
    const bName = document.getElementById('bld-name').value.trim() || 'Candidate';
    const bPhone = document.getElementById('bld-phone').value.trim();
    const bEmail = document.getElementById('bld-email').value.trim();
    const bYears = parseInt(document.getElementById('bld-years').value, 10) || 2;
    const bRole = document.getElementById('bld-role').value.trim() || 'Product Builder';
    const bComp = document.getElementById('bld-company').value.trim();
    const bEdu = document.getElementById('bld-edu').value.trim();
    const bSkills = document.getElementById('bld-skills').value.split(/[,|]+/).map((s) => s.trim()).filter(Boolean);
    const bSum = document.getElementById('bld-summary').value.trim();

    if (!bEmail || !bSkills.length) {
      pet.setMood('idle', 'Add at least Email & Skills to build PDF!');
      return;
    }

    const builtProfile = {
      name: bName,
      email: bEmail,
      phone: bPhone,
      headline: bRole,
      education: bEdu,
      skills: bSkills,
      summary: bSum,
      experienceList: bComp ? [{ role: bRole, company: bComp, duration: '', bullets: bSum ? [bSum] : [] }] : []
    };
    const pdfBlob = buildResumePdfBlob(builtProfile);
    const pdfFileName = `${bName.replace(/[^a-z0-9]+/gi, '_')}_Resume.pdf`;
    const pdfFile = new File([pdfBlob], pdfFileName, { type: 'application/pdf' });

    const textDump = [
      bName,
      [bEmail, bPhone].filter(Boolean).join(' | '),
      bRole,
      bSum,
      'Experience',
      bComp ? `${bRole} at ${bComp}` : `${bRole} (${bYears} years)`,
      bSum ? `- ${bSum}` : '',
      'Skills',
      bSkills.join(', '),
      bEdu ? `Education\n${bEdu}` : ''
    ].filter(Boolean).join('\n');

    builderModal.classList.remove('open');
    await applyParsedProfile(textDump, pdfFileName, pdfFile);
    profile.yearsExp = bYears;
    safeSetJson(STORAGE_PROFILE_KEY, profile);
    renderProfileStep();
  };

  document.getElementById('download-pdf-btn').onclick = () => {
    triggerSavedPdfDownload();
  };

  document.getElementById('clear-resume-btn').onclick = () => {
    profile = null;
    savedPdf = null;
    lastUploadedPdfFile = null;
    try {
      localStorage.removeItem(STORAGE_PROFILE_KEY);
      localStorage.removeItem(STORAGE_SAVED_PDF_KEY);
    } catch (_) {}
    renderProfileStep();
    syncQuotaUi();
    pet.setMood('idle', 'Resume removed! Upload a new PDF or build one.');
  };

  document.getElementById('reparse-pdf-btn').onclick = async () => {
    scanCard.classList.add('active');
    scanTitle.textContent = `Re-parsing ${savedPdf?.fileName || 'resume'}...`;
    scanSub.textContent = 'Running updated spatial + hyperlink parser...';
    pet.setMood('walk', 'Re-reading PDF...');
    try {
      let targetFile = lastUploadedPdfFile;
      if (!targetFile && savedPdf?.dataUrl) {
        const resp = await fetch(savedPdf.dataUrl);
        const blob = await resp.blob();
        targetFile = new File([blob], savedPdf.fileName || 'Resume.pdf', { type: 'application/pdf' });
      }
      if (targetFile) {
        const parsed = await extractPdfWithPreviews(targetFile, 1);
        if (parsed.previewPages?.[0]) scanThumb.src = parsed.previewPages[0];
        await applyParsedProfile(parsed.text || '', targetFile.name, targetFile);
      } else if (profile?.rawText) {
        await applyParsedProfile(profile.rawText, savedPdf?.fileName || 'Saved Resume', null);
      }
    } catch (_) {
      pet.setMood('idle', 'Please re-upload the PDF file cleanly.');
    } finally {
      scanCard.classList.remove('active');
      anchorPetForCurrentStep();
    }
  };
  document.getElementById('toggle-paste-btn').onclick = () => {
    const box = document.getElementById('paste-box');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  };
  document.getElementById('parse-text-btn').onclick = async () => {
    const txt = document.getElementById('paste-textarea').value.trim();
    if (txt.length < 20) { pet.setMood('idle', 'Paste a bit more resume text first!'); return; }
    await applyParsedProfile(txt, 'Pasted Resume', null);
    document.getElementById('paste-box').style.display = 'none';
  };
  document.getElementById('add-skill-btn').onclick = () => {
    if (!profile) return;
    flushEditableProfileForm();
    const inp = document.getElementById('add-skill-input');
    const val = inp.value.trim();
    if (!val) return;
    if (!profile.skills.some((s) => s.toLowerCase() === val.toLowerCase())) {
      profile.skills.push(val);
      safeSetJson(STORAGE_PROFILE_KEY, profile);
      renderProfileStep();
    }
    inp.value = '';
  };
  for (const id of ['edit-name', 'edit-phone', 'edit-email', 'edit-years', 'edit-headline', 'edit-link', 'edit-edu']) {
    const inp = document.getElementById(id);
    inp.addEventListener('change', () => flushEditableProfileForm());
    inp.addEventListener('input', () => {
      flushEditableProfileForm();
      if (id === 'edit-name' || id === 'edit-phone' || id === 'edit-email') {
        validateStep1RequiredFields(true, true);
      }
    });
  }
  document.getElementById('to-step-2-btn').onclick = () => {
    flushEditableProfileForm();
    const check = validateStep1RequiredFields(true, false);
    if (!check.ok) {
      check.firstBadEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      check.firstBadEl?.focus();
      pet.setMood('idle', `Need your ${check.missingLabels.join(' & ')} before Step 2 ♥`);
      return;
    }
    goToStep(2);
  };

  // Step 2: Live GPS + Maps Search
  const geoBtn = document.getElementById('geo-locate-btn');
  geoBtn.onclick = () => {
    if (!navigator.geolocation) {
      pet.setMood('idle', 'Location unavailable — please type your city.');
      return;
    }
    geoBtn.textContent = 'Locating via GPS...';
    geoBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const place = await reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
        geoBtn.textContent = '📍 Use My Current Location';
        geoBtn.disabled = false;
        if (place) {
          await selectPlaceObject(place);
          pet.setMood('celebrate', `Located ${place.city || place.label}!`);
        }
      },
      () => {
        geoBtn.textContent = '📍 Use My Current Location';
        geoBtn.disabled = false;
        pet.setMood('idle', 'Permission denied — search your city above!');
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  document.getElementById('location-input').oninput = (e) => {
    const val = e.target.value;
    prefs.location = val.trim();
    prefs.geo = null;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    updateLocationPreview();

    clearTimeout(locationSearchTimer);
    const sugBox = document.getElementById('location-suggestions');
    if (val.trim().length < 2) {
      sugBox.classList.remove('open');
      return;
    }
    locationSearchTimer = setTimeout(async () => {
      const places = await searchPlacesAutocomplete(val);
      renderLocationSuggestions(places);
    }, 240);
  };

  document.getElementById('back-to-1-btn').onclick = () => goToStep(1);
  document.getElementById('to-step-3-btn').onclick = async () => {
    const typed = document.getElementById('location-input').value.trim();
    if (!typed) {
      pet.setMood('idle', 'Allow GPS or type your city/state first!');
      return;
    }
    if (!prefs.geo || prefs.geo.label.toLowerCase() !== typed.toLowerCase()) {
      const matches = await searchPlacesAutocomplete(typed);
      if (matches[0]) await selectPlaceObject(matches[0]);
      else {
        prefs.location = typed;
        prefs.geo = { label: typed, city: typed, state: '', country: '', countryCode: '', stateCities: [] };
        safeSetJson(STORAGE_PREFS_KEY, prefs);
      }
    }
    goToStep(3);
  };

  // Step 3
  document.getElementById('workmode-chips').onclick = (e) => {
    const chip = e.target.closest('[data-mode]');
    if (!chip) return;
    prefs.workMode = chip.dataset.mode;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    renderPrefsStep();
  };
  document.getElementById('role-focus-chips').onclick = (e) => {
    const chip = e.target.closest('[data-focus]');
    if (!chip) return;
    const set = new Set(prefs.roleFocus || []);
    if (set.has(chip.dataset.focus)) set.delete(chip.dataset.focus);
    else set.add(chip.dataset.focus);
    prefs.roleFocus = [...set];
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    renderPrefsStep();
  };
  document.getElementById('custom-keywords-input').oninput = (e) => {
    prefs.customKeywords = e.target.value;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
  };
  document.getElementById('back-to-2-btn').onclick = () => goToStep(2);
  document.getElementById('to-step-4-btn').onclick = () => {
    prefs.onboardingDone = true;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    goToStep(4);
  };

  // Step 4
  document.getElementById('edit-setup-btn').onclick = () => goToStep(2);
  document.getElementById('feed-view-tabs').onclick = (e) => {
    const tab = e.target.closest('[data-view]');
    if (!tab) return;
    feedView = tab.dataset.view;
    document.querySelectorAll('#feed-view-tabs .mini-chip').forEach((b) => {
      b.classList.toggle('active', b === tab);
    });
    renderPriorityJobs();
  };

  mainApplyBtn.onclick = () => runOneByOneAutoApply();

  // Modals
  quotaBadge.onclick = () => paywallModal.classList.add('open');
  dockQuotaBtn.onclick = () => paywallModal.classList.add('open');
  document.getElementById('close-paywall-btn').onclick = () => paywallModal.classList.remove('open');
  document.getElementById('close-inspector-btn').onclick = () => inspectorModal.classList.remove('open');
  document.getElementById('unlock-25-btn').onclick = async () => {
    const workerUrl = getConfiguredWorkerUrl();
    if (workerUrl) {
      try {
        const ordRes = await fetch(`${workerUrl}/api/razorpay/create-order`, { method: 'POST' }).then((r) => r.json());
        if (ordRes && ordRes.demoMode === false && ordRes.orderId) {
          if (!window.Razorpay) {
            await new Promise((res, rej) => {
              const s = document.createElement('script');
              s.src = 'https://checkout.razorpay.com/v1/checkout.js';
              s.onload = res;
              s.onerror = rej;
              document.head.appendChild(s);
            });
          }
          if (window.Razorpay) {
            const rzp = new window.Razorpay({
            key: ordRes.keyId,
            amount: ordRes.amountPaise || 2500,
            currency: 'INR',
            name: 'FurryPals',
            description: 'Starter Pack — +100 Job Applications',
            order_id: ordRes.orderId,
            prefill: { name: profile?.name || '', email: profile?.email || '', contact: profile?.phone || '' },
            handler: async (pay) => {
              const ver = await fetch(`${workerUrl}/api/quota/unlock`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ email: profile?.email || '', ...pay })
              }).then((r) => r.json());
              if (ver?.ok) {
                const res = activateMobilePack25();
                paywallModal.classList.remove('open');
                syncQuotaUi();
                pet.spawnHeart(3);
                pet.setMood('celebrate', `+100 apps unlocked (${res.summary.remaining} ready)!`);
              }
            }
            });
            rzp.open();
            return;
          }
        }
      } catch (_) {}
    }
    const res = activateMobilePack25();
    paywallModal.classList.remove('open');
    syncQuotaUi();
    pet.spawnHeart(3);
    pet.setMood('celebrate', `+100 apps unlocked (${res.summary.remaining} ready)!`);
  };

  // Boot & reconcile multi-layer persistent quota ledger + persist ?worker= / ?runner= query params
  const bootWorkerUrl = getConfiguredWorkerUrl();
  getConfiguredRunnerUrl();
  renderCustomizationDrawer();
  syncQuotaUi();
  goToStep(currentStep);
  hydrateQuotaFromPersistentLayers(profile?.email || '').then(() => syncQuotaUi());
  if (bootWorkerUrl) {
    syncQuotaWithWorker(bootWorkerUrl, profile?.email || '').then((s) => { if (s) syncQuotaUi(); });
  }

  const feed = await fetchLiveAtsJobs();
  jobs = (feed.jobs && feed.jobs.length > 0) ? feed.jobs : FALLBACK_SNAPSHOT;
  document.getElementById('feed-status').textContent = feed.sourceMode === 'offline_cache'
    ? `${jobs.length} curated ATS roles`
    : `${jobs.length} live ATS jobs fetched`;
  if (currentStep === 2) updateLocationPreview();
  if (currentStep === 4) {
    renderPriorityJobs();
    anchorPetForCurrentStep();
  }
})();
