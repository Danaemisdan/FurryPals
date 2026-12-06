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
import { parseResumeToProfile } from '../../src/resume/profile-engine.js';
import {
  loadMobileQuota,
  summarizeMobileQuota,
  consumeMobileCredit,
  activateMobilePack25
} from './mobile-quota.js';
import {
  fetchLiveAtsJobs,
  inspectAndPrepareAtsPayload,
  scoreMobileJobPriority,
  doesJobMatchLocation,
  searchPlacesAutocomplete,
  reverseGeocodeCoords,
  fetchCitiesForState,
  buildPrefilledApplyUrl,
  FALLBACK_SNAPSHOT
} from './mobile-ats.js';

const STORAGE_PROFILE_KEY = 'pawplyMobileProfileV3';
const STORAGE_PREFS_KEY = 'pawplyMobilePrefsV3';
const STORAGE_APPLIED_KEY = 'pawplyMobileAppliedV3';
const STORAGE_PET_KEY = 'pawplyMobilePetCfgV1';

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

function createDemoResumeText() {
  return [
    'Alex Rivera',
    'alex.rivera@example.com | +91 98765 43210',
    'https://github.com/alexrivera https://linkedin.com/in/alexrivera',
    'Senior Full-Stack Software Engineer (4+ years)',
    'Skills: TypeScript, JavaScript, React, Next.js, Node.js, Python, PostgreSQL, AWS, Docker, GraphQL, Tailwind CSS',
    '- Built high-speed web applications serving 120k+ monthly active users and cut p95 latency by 38%.',
    '- Shipped end-to-end automated ATS integrations and cloud APIs.'
  ].join('\n');
}

function suggestFocusFromProfile(profile) {
  const skills = new Set((profile?.skills || []).map((s) => s.toLowerCase()));
  const picked = [];
  if (skills.has('growth') || skills.has('marketing') || skills.has('seo') || skills.has('copywriting') || skills.has('meta ads') || skills.has('content marketing')) {
    picked.push('growth marketing seo content');
  }
  if (skills.has('llm') || skills.has('nlp') || skills.has('generative ai') || skills.has('prompt engineering') || skills.has('pytorch') || skills.has('machine learning')) {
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
  if (skills.has('react native') || skills.has('flutter') || skills.has('swift') || skills.has('kotlin')) {
    picked.push('mobile ios android flutter');
  }
  if (skills.has('sales') || skills.has('operations') || skills.has('business development') || skills.has('partnerships')) {
    picked.push('operations strategy sales');
  }
  if (picked.length === 0) picked.push('full-stack software engineer');
  return [...new Set(picked)].slice(0, 4);
}

// 1. Free-Roaming Full-Viewport 3D Screen Pet w/ Drag, Throw Physics, Wall Bounces & Heart Petting!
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
    this.freePhysics = false; // active when dragged/thrown/petted until re-anchored
    this.grounded = true;
    this.fallStartY = this.pos.y;
    this.didBigFallQuip = false;
    this.facingYaw = -0.22;
    this.stageSize = { w: window.innerWidth || 390, h: window.innerHeight || 844 };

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

  spawnHeart(count = 2) {
    if (!this.fxLayer) return;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'pet-heart';
      el.textContent = '♥';
      el.style.color = i % 2 === 0 ? '#ff6b93' : '#f472b6';
      el.style.left = `${Math.round(this.pos.x + (Math.random() - 0.5) * 34)}px`;
      el.style.top = `${Math.round(this.pos.y - 42 - Math.random() * 18)}px`;
      this.fxLayer.appendChild(el);
      setTimeout(() => el.remove(), 920);
    }
  }

  petMe() {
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
    if (!this.hitbox) return;

    let dragStart = { x: 0, y: 0 };
    let dragLast = { x: 0, y: 0, t: 0 };

    this.hitbox.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      try { this.hitbox.setPointerCapture(e.pointerId); } catch (_) {}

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

  _findFloorBelow(x, prevY, nextY) {
    const { h } = this.stageSize;
    const dockBar = document.querySelector('.ext-dock-bar');
    const dockFloor = dockBar ? Math.max(140, dockBar.getBoundingClientRect().top + 2) : (h - 74);

    // Check visible surface ledges the pet can stand on after being thrown!
    const candidates = [
      document.getElementById('ext-customize-drawer'),
      document.getElementById('summary-strip'),
      ...document.querySelectorAll('.wizard-card, #job-list .job-card')
    ].filter((el) => el && el.isConnected && getComputedStyle(el).display !== 'none');

    let bestY = null;
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (x >= r.left + 14 && x <= r.right - 14) {
        const ledgeY = r.top + 2;
        if (ledgeY >= 92 && ledgeY <= dockFloor && prevY <= ledgeY + 14 && nextY >= ledgeY) {
          if (bestY === null || ledgeY < bestY) bestY = ledgeY;
        }
      }
    }
    if (bestY !== null) return bestY;
    if (nextY >= dockFloor) return dockFloor;
    return null;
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
          y: Math.max(106, Math.min(h - 92, r.top + this.anchorOffsetY))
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

        const followRate = Math.min(1, dt * 8.5);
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

      if (this.rig) {
        const worldPos = this.screenToWorld(this.pos.x, this.pos.y);
        this.rig.root.position.set(worldPos.x, worldPos.y, 0);
        const idleLook = Math.sin(now * 0.0015) * 0.14;
        this.rig.root.rotation.y = (this.dragging || !this.grounded || speedNorm > 0) ? this.facingYaw : idleLook;
        this.rig.update(dt, animState, speedNorm, idleLook * 0.5, 0);
      }

      if (this.hitbox) {
        this.hitbox.style.left = `${Math.round(this.pos.x)}px`;
        this.hitbox.style.top = `${Math.round(this.pos.y)}px`;
      }
      if (this.bubble) {
        const bw = this.bubble.offsetWidth || 168;
        const bh = this.bubble.offsetHeight || 34;
        const bx = Math.max(10, Math.min(curW - bw - 10, this.pos.x - bw / 2));
        const by = Math.max(46, this.pos.y - 64 - bh);
        this.bubble.style.left = `${Math.round(bx)}px`;
        this.bubble.style.top = `${Math.round(by)}px`;
      }

      this.renderer?.render?.(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }
}

// 2. App State, Bottom Extension Dock & Guided 4-Step Flow
(async function bootGuidedMobileApp() {
  let petCfg = sanitizeCustomizationForSpecies(safeGetJson(STORAGE_PET_KEY, {
    species: 'cat',
    coat: 'ginger',
    hat: 'glasses',
    eyeColor: 'emerald'
  }));
  const pet = new FloatingScreenPet(petCfg);

  let profile = safeGetJson(STORAGE_PROFILE_KEY, null);
  let prefs = { ...DEFAULT_PREFS, ...safeGetJson(STORAGE_PREFS_KEY, {}) };
  let appliedMap = safeGetJson(STORAGE_APPLIED_KEY, {});
  let jobs = FALLBACK_SNAPSHOT.slice();
  let currentStep = (profile && prefs.onboardingDone) ? 4 : 1;
  let feedView = 'priority'; // 'priority' | 'city' | 'applied'
  let visibleLimit = 50;
  let runningApply = false;
  let stopRequested = false;
  let activeRunningJobId = null;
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
  const paywallModal = document.getElementById('paywall-modal');
  const inspectorModal = document.getElementById('inspector-modal');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorBody = document.getElementById('inspector-body');

  // Bottom Extension Customization UI Builder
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
    if (drawerOpen) pet.setBubble('Looking good! Drag or pet me too ♥');
  }

  function getPriorityJobs() {
    const mode = String(prefs.workMode || 'any').toLowerCase();
    const hasRegionPref = Boolean(prefs.location && prefs.location.trim());
    return jobs
      .map((j) => ({ ...j, match: scoreMobileJobPriority(j, profile, prefs) }))
      .filter((j) => {
        // Strict location guard: when user picked a real country/region, exclude foreign geo-locked jobs (e.g. US-only when in India)
        if (hasRegionPref && j.match.foreignLocked) return false;
        // Strict workMode guard: "Remote Only" shows ONLY genuine remote jobs!
        if (mode === 'remote') return Boolean(j.remote);
        if (mode === 'onsite') return !j.remote;
        return true;
      })
      .sort((a, b) => b.match.score - a.match.score);
  }

  function syncQuotaUi() {
    const q = summarizeMobileQuota(loadMobileQuota());
    quotaBadge.textContent = q.paidCredits > 0 ? `${q.remaining} Left` : `${q.freeRemaining}/5 Free`;
    quotaBadge.classList.toggle('low', q.remaining <= 1);

    if (currentStep < 4) {
      dockStatusPill.style.display = 'flex';
      mainApplyBtn.style.display = 'none';
      const stepHint = currentStep === 1
        ? (profile ? 'Resume ready · Tap Next' : 'Upload resume PDF')
        : (currentStep === 2 ? (prefs.location ? `Location: ${prefs.location.split(',')[0]}` : 'Pick location') : 'Pick work mode & focus');
      dockStatusText.textContent = `${stepHint} · ${q.freeRemaining}/5 free`;
      return;
    }

    dockStatusPill.style.display = 'none';
    mainApplyBtn.style.display = 'flex';

    if (runningApply) {
      const doneInTrial = Math.min(5, q.freeUsed || 0);
      mainApplyBtn.className = 'dock-apply-btn running';
      mainApplyBtn.textContent = `Preparing (${doneInTrial}/5)... Tap to Stop`;
    } else if (!q.canApply) {
      mainApplyBtn.className = 'dock-apply-btn paywall';
      mainApplyBtn.textContent = 'Unlock 100 Apps — ₹25';
    } else {
      mainApplyBtn.className = 'dock-apply-btn';
      mainApplyBtn.textContent = q.paidCredits > 0
        ? `Prepare & Apply (${q.remaining} Credits)`
        : `Prepare & Apply (${q.freeRemaining} Free)`;
    }
  }

  function renderStepper() {
    document.querySelectorAll('.step-tab').forEach((tab) => {
      const n = Number(tab.dataset.step);
      tab.classList.remove('active', 'done');
      if (n === currentStep) tab.classList.add('active');
      else if (n < currentStep) tab.classList.add('done');
    });
    resetFlowBtn.style.display = currentStep > 1 || profile ? 'inline-block' : 'none';
  }

  function anchorPetForCurrentStep() {
    requestAnimationFrame(() => {
      if (drawerOpen) {
        pet.anchorToElement(customizeDrawer, 0.84, 2);
        return;
      }
      if (currentStep === 1) {
        pet.anchorToElement(stepEls[1], 0.84, 2);
      } else if (currentStep === 2) {
        pet.anchorToElement(stepEls[2], 0.84, 2);
      } else if (currentStep === 3) {
        pet.anchorToElement(stepEls[3], 0.84, 2);
      } else if (currentStep === 4) {
        if (activeRunningJobId) {
          const activeCard = document.querySelector(`[data-job-id="${CSS.escape(activeRunningJobId)}"]`);
          if (activeCard) {
            pet.anchorToElement(activeCard, 0.86, 2);
            return;
          }
        }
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
    currentStep = stepNum;
    document.querySelector('.app-shell')?.classList.toggle('wide-feed', currentStep === 4);
    Object.entries(stepEls).forEach(([k, el]) => {
      el.style.display = Number(k) === currentStep ? 'block' : 'none';
    });
    renderStepper();
    syncQuotaUi();

    if (currentStep === 1) {
      renderProfileStep();
      pet.setMood('idle', bubbleMsg || (profile ? `Parsed ${profile.name}! Tap Next.` : 'Drag, throw, or pet me! Drop resume.'));
    } else if (currentStep === 2) {
      renderLocationStep();
      pet.setMood('walk', bubbleMsg || 'Where should I look for jobs?');
    } else if (currentStep === 3) {
      renderPrefsStep();
      pet.setMood('idle', bubbleMsg || 'Remote, hybrid, or specific roles?');
    } else if (currentStep === 4) {
      renderPriorityJobs();
      syncQuotaUi();
      const q = summarizeMobileQuota(loadMobileQuota());
      pet.setMood('celebrate', bubbleMsg || (q.canApply ? 'Ready! Tap Apply Now below.' : 'Trial used — tap below for ₹25 pack!'));
    }
    anchorPetForCurrentStep();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderProfileStep() {
    const sum = document.getElementById('parsed-summary');
    const nextWrap = document.getElementById('step-1-next-wrap');
    if (!profile) {
      sum.style.display = 'none';
      nextWrap.style.display = 'none';
      return;
    }
    sum.style.display = 'block';
    nextWrap.style.display = 'flex';
    const expStr = profile.yearsExp ? `${profile.yearsExp}+ yrs exp` : 'Parsed';
    document.getElementById('parsed-name').textContent = `${profile.name} (${expStr})`;
    document.getElementById('parsed-headline').textContent = `${profile.headline || 'Ready to match'}${profile.email ? ` · ${profile.email}` : ''}`;
    const eduEl = document.getElementById('parsed-edu');
    if (eduEl) {
      eduEl.style.display = profile.education ? 'block' : 'none';
      eduEl.textContent = profile.education ? `Education: ${profile.education}` : '';
    }
    const skillsBox = document.getElementById('parsed-skills');
    skillsBox.textContent = '';
    for (const s of (profile.skills || [])) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-chip';
      btn.title = 'Tap to remove skill';
      btn.textContent = `${s} ×`;
      btn.onclick = () => {
        profile.skills = (profile.skills || []).filter((x) => x !== s);
        safeSetJson(STORAGE_PROFILE_KEY, profile);
        renderProfileStep();
      };
      skillsBox.appendChild(btn);
    }
  }

  async function applyParsedProfile(rawText, label) {
    pet.setMood('walk', 'Parsing resume...');
    profile = await parseResumeToProfile(rawText);
    prefs.roleFocus = suggestFocusFromProfile(profile);
    safeSetJson(STORAGE_PROFILE_KEY, profile);
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    renderProfileStep();
    syncQuotaUi();
    pet.setMood('celebrate', `Parsed ${profile.skills.length} skills from ${label}!`);
  }

  function updateLocationPreview() {
    const locVal = (document.getElementById('location-input').value || prefs.location || '').trim();
    const previewEl = document.getElementById('location-preview');
    if (!locVal) {
      previewEl.textContent = `Enter your city/state or tap "Use My Current Location" (${jobs.length} live jobs loaded).`;
      syncQuotaUi();
      return;
    }
    const target = (prefs.geo && prefs.geo.label?.toLowerCase() === locVal.toLowerCase()) ? prefs.geo : locVal;
    let exactCount = 0;
    let countryCount = 0;
    let remoteCount = 0;
    for (const j of jobs) {
      const geo = doesJobMatchLocation(j, target);
      if (geo.exact) exactCount++;
      else if (geo.country) countryCount++;
      else if (geo.globalRemote) remoteCount++;
    }
    const cityLabel = locVal.split(',')[0].trim();
    const regionTotal = exactCount + countryCount + remoteCount;
    previewEl.textContent = exactCount > 0
      ? `${exactCount} direct jobs in ${cityLabel} · ${exactCount + countryCount} in ${prefs.geo?.country || 'region'} + ${remoteCount} worldwide remote`
      : (countryCount > 0
        ? `0 direct on-site in ${cityLabel} · ${countryCount} across ${prefs.geo?.country || 'India'} + ${remoteCount} worldwide remote (${regionTotal} total)`
        : `${remoteCount} worldwide remote roles available for "${cityLabel}"`);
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

  function renderPriorityJobs() {
    document.getElementById('summary-title').textContent = `${profile?.name || 'Your'} Priority Matches`;
    const modeLabel = { any: 'Any Setup', remote: 'Remote Only', hybrid: 'Hybrid', onsite: 'On-site' }[prefs.workMode || 'any'];
    document.getElementById('summary-meta').textContent = `${prefs.location || 'Worldwide'} · ${modeLabel}`;

    const scored = getPriorityJobs();
    const stagedList = scored.filter((j) => Boolean(appliedMap[j.id]));
    const cityList = scored.filter((j) => j.match?.exactCityMatch || j.match?.locationMatched);
    const visible = feedView === 'staged' ? stagedList : (feedView === 'city' ? cityList : scored);

    const cityBtn = document.querySelector('[data-view="city"]');
    if (cityBtn) cityBtn.textContent = `Near You (${cityList.length})`;
    const stagedBtn = document.querySelector('[data-view="staged"]');
    if (stagedBtn) stagedBtn.textContent = `Staged (${stagedList.length})`;
    document.getElementById('priority-heading').textContent = feedView === 'staged'
      ? `Staged Applications (${stagedList.length})`
      : (feedView === 'city' ? `In Your Region (${cityList.length})` : `Priority Matches (${visible.length})`);

    const listEl = document.getElementById('job-list');
    listEl.textContent = '';

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'job-card';
      empty.style.cssText = 'text-align:center;color:var(--muted);font-size:13px;grid-column:1/-1;';
      empty.textContent = feedView === 'staged'
        ? 'No staged forms yet — tap "Prepare & Apply" below to map your top 5 forms.'
        : 'No strict matches in this filter — tap Edit Filters to broaden city/remote setup.';
      listEl.appendChild(empty);
      return;
    }

    visible.slice(0, visibleLimit).forEach((job, idx) => {
      const record = appliedMap[job.id];
      const isRunning = activeRunningJobId === job.id;
      const isConfirmed = record?.confirmed === true;
      const card = document.createElement('div');
      card.className = `job-card${idx < 5 && !record ? ' priority-top' : ''}${isRunning ? ' running' : ''}${record ? (isConfirmed ? ' applied-done' : ' staged-ready') : ''}`;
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

      if (isRunning) {
        const tag = document.createElement('span');
        tag.className = 'status-tag running';
        tag.textContent = '🐾 Mapping ATS form...';
        row.appendChild(tag);
      } else if (record) {
        const launchHref = record.packet?.applyEmail
          ? `mailto:${encodeURIComponent(record.packet.applyEmail)}?subject=${encodeURIComponent(`Application: ${job.title}`)}&body=${encodeURIComponent(record.packet.coverPitch)}`
          : buildPrefilledApplyUrl(job, profile);

        const leftCol = document.createElement('div');
        leftCol.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';

        const submitLink = document.createElement('a');
        submitLink.className = isConfirmed ? 'mini-chip' : 'status-tag';
        submitLink.style.cssText = isConfirmed ? '' : 'background:rgba(245,158,11,0.2);color:#fbbf24;cursor:pointer;';
        submitLink.href = launchHref;
        submitLink.target = '_blank';
        submitLink.rel = 'noopener noreferrer';
        submitLink.textContent = record.packet?.applyEmail ? 'Send Email ↗' : 'Submit Form ↗';
        submitLink.onclick = async () => {
          const dump = [record.packet?.coverPitch || '', ...(record.packet?.mappedAnswers || []).map((m) => `${m.label}: ${m.answer}`)].join('\n');
          try { await navigator.clipboard?.writeText(dump); } catch (_) {}
          pet.setMood('celebrate', `Opened ${job.company} form + copied answers!`);
        };

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'mini-chip';
        confirmBtn.style.cssText = isConfirmed ? 'background:rgba(16,185,129,0.2);color:#34d399;border-color:rgba(16,185,129,0.4);' : '';
        confirmBtn.textContent = isConfirmed ? 'Confirmed Sent ✓' : 'Mark Sent ✓';
        confirmBtn.onclick = () => {
          appliedMap[job.id].confirmed = !appliedMap[job.id].confirmed;
          safeSetJson(STORAGE_APPLIED_KEY, appliedMap);
          renderPriorityJobs();
        };

        leftCol.append(submitLink, confirmBtn);

        const inspectBtn = document.createElement('button');
        inspectBtn.className = 'mini-chip';
        inspectBtn.textContent = `Fields (${record.fieldCount})`;
        inspectBtn.onclick = () => openInspector(job, record.packet);
        row.append(leftCol, inspectBtn);
      } else {
        const queuedHint = document.createElement('span');
        queuedHint.style.cssText = 'font-size:11.5px;color:var(--muted);font-weight:600;';
        queuedHint.textContent = idx < 5 ? 'Queued in batch' : 'Ready';
        const jdLink = document.createElement('a');
        jdLink.className = 'mini-chip';
        jdLink.href = job.applyUrl;
        jdLink.target = '_blank';
        jdLink.rel = 'noopener noreferrer';
        jdLink.textContent = 'View JD ↗';
        row.append(queuedHint, jdLink);
      }

      card.append(topPart, row);
      listEl.appendChild(card);
    });

    if (visible.length > visibleLimit) {
      const moreBtn = document.createElement('button');
      moreBtn.className = 'btn-secondary';
      moreBtn.style.cssText = 'width:100%;margin-top:4px;grid-column:1/-1;';
      moreBtn.textContent = `Show More Jobs (${visible.length - visibleLimit} remaining)`;
      moreBtn.onclick = () => {
        visibleLimit += 50;
        renderPriorityJobs();
      };
      listEl.appendChild(moreBtn);
    }
  }

  function openInspector(job, packet) {
    inspectorTitle.textContent = `${job.company} · ${job.title}`;
    inspectorBody.textContent = '';

    const note = document.createElement('p');
    note.style.cssText = 'font-size:12px;color:var(--muted);margin:0 0 10px;line-height:1.4;';
    note.textContent = packet.atsNotes;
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
    openLink.textContent = packet.applyEmail ? 'Email Recruiter ↗' : 'Submit Pre-Filled Form ↗';
    actions.append(copyBtn, openLink);
    inspectorBody.appendChild(actions);
    inspectorModal.classList.add('open');
  }

  async function runOneByOneAutoApply() {
    setDrawerOpen(false);
    const initialQuota = summarizeMobileQuota(loadMobileQuota());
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

    const targets = getPriorityJobs().filter((j) => !appliedMap[j.id]);
    let batchApplied = 0;

    for (const job of targets) {
      if (stopRequested) break;

      const credit = consumeMobileCredit();
      if (!credit.allowed) {
        pet.setMood('celebrate', '5/5 Free Trial complete! Unlock 100 for ₹25.');
        paywallModal.classList.add('open');
        break;
      }

      activeRunningJobId = job.id;
      renderPriorityJobs();
      syncQuotaUi();

      const cardEl = document.querySelector(`[data-job-id="${CSS.escape(job.id)}"]`);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pet.anchorToElement(cardEl, 0.86, 2);
      }

      const appNum = batchApplied + 1;
      pet.setMood('walk', `Walking to ${job.company}...`);
      await new Promise((r) => setTimeout(r, 560));
      if (stopRequested) break;

      pet.setMood('typing', `Applying #${appNum} at ${job.company}...`);
      const packet = await inspectAndPrepareAtsPayload(job, profile, prefs);
      await new Promise((r) => setTimeout(r, 620));

      appliedMap[job.id] = {
        status: 'staged',
        confirmed: false,
        at: new Date().toISOString(),
        fieldCount: packet.fieldCount,
        packet
      };
      safeSetJson(STORAGE_APPLIED_KEY, appliedMap);
      batchApplied++;

      const afterSummary = credit.summary;
      pet.spawnHeart(2);
      pet.setMood('celebrate', afterSummary.freeRemaining === 0 && afterSummary.paidCredits === 0
        ? '5/5 staged! Tap Submit Form ↗ on each card!'
        : `Staged ${job.company} (${afterSummary.remaining} left)`);

      activeRunningJobId = null;
      renderPriorityJobs();
      syncQuotaUi();

      if (!afterSummary.canApply) {
        await new Promise((r) => setTimeout(r, 650));
        paywallModal.classList.add('open');
        break;
      }

      await new Promise((r) => setTimeout(r, 380));
    }

    activeRunningJobId = null;
    runningApply = false;
    stopRequested = false;
    renderPriorityJobs();
    syncQuotaUi();
    anchorPetForCurrentStep();
  }

  // Event Wiring: Stepper + Dock Customizer
  document.getElementById('stepper').onclick = (e) => {
    const tab = e.target.closest('.step-tab');
    if (!tab) return;
    const targetStep = Number(tab.dataset.step);
    if (targetStep <= currentStep || (profile && targetStep <= 4)) goToStep(targetStep);
    else pet.setMood('idle', 'Finish Step 1 (Resume) first!');
  };

  resetFlowBtn.onclick = () => {
    runningApply = false;
    stopRequested = true;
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

  // Step 1
  const pdfInput = document.getElementById('pdf-upload');
  const uploadZone = document.getElementById('upload-zone');
  uploadZone.onclick = () => pdfInput.click();
  uploadZone.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') pdfInput.click(); };
  pdfInput.onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pet.setMood('walk', `Reading ${file.name}...`);
    try {
      const parsed = await extractPdfWithPreviews(file, 0);
      await applyParsedProfile(parsed.text || '', file.name);
    } catch (_) {
      pet.setMood('idle', 'Could not read PDF — try Sample Resume or Paste Text!');
    }
    pdfInput.value = '';
  };

  document.getElementById('demo-cv-btn').onclick = async () => {
    await applyParsedProfile(createDemoResumeText(), 'Sample Resume');
  };
  document.getElementById('toggle-paste-btn').onclick = () => {
    const box = document.getElementById('paste-box');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  };
  document.getElementById('parse-text-btn').onclick = async () => {
    const txt = document.getElementById('paste-textarea').value.trim();
    if (txt.length < 20) { pet.setMood('idle', 'Paste a bit more resume text first!'); return; }
    await applyParsedProfile(txt, 'Pasted Resume');
    document.getElementById('paste-box').style.display = 'none';
  };
  document.getElementById('add-skill-btn').onclick = () => {
    if (!profile) return;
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
  document.getElementById('to-step-2-btn').onclick = () => goToStep(2);

  // Step 2: Live Geolocation Permission + Real Place Autocomplete + State-City Resolution
  const geoBtn = document.getElementById('geo-locate-btn');
  geoBtn.onclick = () => {
    if (!navigator.geolocation) {
      pet.setMood('idle', 'Location permission unavailable — please type your city.');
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
        pet.setMood('idle', 'Permission denied — type your city or state above!');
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
      pet.setMood('idle', 'Please allow location or type your city/state!');
      return;
    }
    // If user typed directly without tapping dropdown (e.g. typed "Tamil Nadu"), resolve via live Photon + state city index!
    if (!prefs.geo || prefs.geo.label.toLowerCase() !== typed.toLowerCase()) {
      const matches = await searchPlacesAutocomplete(typed);
      if (matches[0]) {
        await selectPlaceObject(matches[0]);
      } else {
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
  document.getElementById('unlock-25-btn').onclick = () => {
    const res = activateMobilePack25();
    paywallModal.classList.remove('open');
    syncQuotaUi();
    pet.spawnHeart(3);
    pet.setMood('celebrate', `+100 apps unlocked (${res.summary.remaining} ready)!`);
  };

  // Boot
  renderCustomizationDrawer();
  syncQuotaUi();
  goToStep(currentStep);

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
