import * as THREE from 'three';
import {
  COAT_PALETTES,
  EYE_COLOR_OPTIONS,
  SPECIES_OPTIONS,
  HAT_OPTIONS,
  PERSONALITY_LINES,
  getCoatsForSpecies,
  getEyeColorsForSpecies,
  getHatsForSpecies,
  sanitizeCustomizationForSpecies
} from '../../src/config.js';
import { PetRig, configurePetStage } from '../../src/pet-rig.js';

const HERO_PHRASES = [
  {
    sansLine: 'Let my AI cat',
    serifLine: 'apply for jobs.',
    text: 'Let my AI cat apply for jobs.',
    bubble: 'Easy Apply done! +50 XP'
  },
  {
    sansLine: 'Let my AI parrot',
    serifLine: 'reply to all my messages.',
    text: 'Let my AI parrot reply to all my messages.',
    bubble: 'cleared 6 inbox threads'
  },
  {
    sansLine: 'Let my AI bunny',
    serifLine: 'fill every form cleanly.',
    text: 'Let my AI bunny fill every form cleanly.',
    bubble: 'CV fields filled in 1.2s'
  },
  {
    sansLine: 'Let my AI panda',
    serifLine: 'watch recruiter replies.',
    text: 'Let my AI panda watch recruiter replies.',
    bubble: '2 interviews spotted'
  }
];

function createScreenToWorld(camera) {
  return function screenToWorld(sx, sy, zPx = 0) {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const dist = camera.position.z - zPx;
    const halfH = Math.tan(fovRad / 2) * dist;
    const halfW = halfH * (w / h);
    return {
      x: ((sx / w) * 2 - 1) * halfW,
      y: (1 - (sy / h) * 2) * halfH,
      z: zPx
    };
  };
}

// 1. KINETIC PIXEL-CRUMBLE HERO HEADLINE ENGINE
function initHeroCrumble(onPhraseChange) {
  const headlineEl = document.getElementById('hero-headline');
  const canvas = document.getElementById('hero-crumble-canvas');
  if (!headlineEl || !canvas) return;

  const ctx = canvas.getContext('2d');
  const particles = [];
  let activeIdx = 0;

  function resizeCanvas() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(100, Math.round(r.width * dpr));
    canvas.height = Math.max(80, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function spawnPixelCrumbleBurst() {
    const wrapRect = canvas.getBoundingClientRect();
    const charEls = headlineEl.querySelectorAll('.hero-char');
    const palette = ['#ffffff', '#dbeafe', '#93c5fd', '#bae6fd'];

    charEls.forEach((ch, idx) => {
      const cr = ch.getBoundingClientRect();
      if (cr.width < 1) return;
      const cx = cr.left - wrapRect.left + cr.width * 0.5;
      const cy = cr.top - wrapRect.top + cr.height * 0.5;
      const count = idx % 2 === 0 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: cx + (Math.random() - 0.5) * cr.width,
          y: cy + (Math.random() - 0.5) * cr.height * 0.5,
          vx: (Math.random() - 0.5) * 110,
          vy: -34 - Math.random() * 82,
          size: Math.random() < 0.5 ? 2.5 : 4,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 0.65 + Math.random() * 0.3,
          maxLife: 0.95
        });
      }
      ch.classList.add('crumbling');
    });
  }

  function renderPhraseDom(phraseObj) {
    headlineEl.textContent = '';
    const lines = [
      { text: phraseObj.sansLine, cls: 'hero-line-sans' },
      { text: phraseObj.serifLine, cls: 'hero-line-serif' }
    ];
    let charDelay = 0;

    lines.forEach((lineObj, lIdx) => {
      const lineSpan = document.createElement('span');
      lineSpan.className = lineObj.cls;
      const words = lineObj.text.split(' ');
      words.forEach((word, wIdx) => {
        const spanWord = document.createElement('span');
        spanWord.style.display = 'inline-block';
        spanWord.style.whiteSpace = 'nowrap';
        for (const ch of word) {
          const c = document.createElement('span');
          c.className = 'hero-char entering';
          c.textContent = ch;
          c.style.transitionDelay = `${Math.min(220, charDelay * 7)}ms`;
          spanWord.appendChild(c);
          charDelay++;
        }
        lineSpan.appendChild(spanWord);
        if (wIdx < words.length - 1) {
          lineSpan.appendChild(document.createTextNode(' '));
        }
      });
      headlineEl.appendChild(lineSpan);
      if (lIdx === 0) headlineEl.appendChild(document.createTextNode(' '));
    });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        headlineEl.querySelectorAll('.hero-char').forEach((el) => el.classList.remove('entering'));
      });
    });
  }

  function stepParticles() {
    requestAnimationFrame(stepParticles);
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= 0.016;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 380 * 0.016;
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(stepParticles);

  function switchTo(nextIdx, immediate = false) {
    activeIdx = (nextIdx + HERO_PHRASES.length) % HERO_PHRASES.length;
    const target = HERO_PHRASES[activeIdx];
    if (immediate) {
      renderPhraseDom(target);
      onPhraseChange(target);
      return;
    }
    spawnPixelCrumbleBurst();
    setTimeout(() => {
      renderPhraseDom(target);
      onPhraseChange(target);
    }, 240);
  }

  switchTo(0, true);
  setInterval(() => switchTo(activeIdx + 1), 3800);
}

// 2. CURATED 3-PET WORLD (Strict cap — zero pet spam or overlapping text clutter!)
class WebsitePetWorld {
  constructor() {
    this.canvas = document.getElementById('pet-world-canvas');
    this.shell = this.canvas?.closest('.ch-hero-shell') || document.querySelector('.ch-hero-shell');
    this.bubblesLayer = document.getElementById('pet-bubbles-layer');
    this.hitboxLayer = document.getElementById('pet-hitbox-layer');

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1.5, 1, 2600);
    this.stageSize = { w: 1200, h: 800 };
    this.updateCamera();

    configurePetStage(this.renderer, this.scene);

    this.screenToWorld = (sx, sy, zPx = 0) => {
      const w = this.stageSize.w || 1200;
      const h = this.stageSize.h || 800;
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const dist = this.camera.position.z - zPx;
      const halfH = Math.tan(fovRad / 2) * dist;
      const halfW = halfH * (w / h);
      return {
        x: ((sx / w) * 2 - 1) * halfW,
        y: (1 - (sy / h) * 2) * halfH,
        z: zPx
      };
    };
    this.actors = [];
    this.mouse = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };

    this._bindEvents();
    this._spawnCuratedPack();
    this._animate();
  }

  updateCamera() {
    const sr = this.shell?.getBoundingClientRect?.();
    const w = Math.max(320, sr?.width || window.innerWidth || 1200);
    const h = Math.max(320, sr?.height || window.innerHeight || 800);
    this.stageSize = { w, h };
    this.camera.aspect = w / h;
    this.camera.position.set(0, 0, Math.max(660, h * 0.92));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    const petScale = w < 640 ? 0.96 : 1.38;
    for (const a of this.actors || []) {
      a.rig.root.scale.set(petScale, petScale, petScale);
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.updateCamera();
      this._syncAnchoredFrame();
    });
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    }, { passive: true });
  }

  _getLocalAnchor(el, relX) {
    const w = this.stageSize.w || 1200;
    const h = this.stageSize.h || 800;
    if (!el || !el.isConnected || !this.shell) {
      return { x: w * relX, y: h * 0.65 };
    }
    const sr = this.shell.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(48, Math.min(w - 48, (r.left - sr.left) + r.width * relX)),
      y: Math.max(78, (r.top - sr.top) + 3)
    };
  }

  _syncAnchoredFrame() {
    const w = this.stageSize.w || 1200;
    for (const actor of this.actors) {
      if (!actor.flight && actor.anchorEl) {
        const pt = this._getLocalAnchor(actor.anchorEl, actor.relX);
        actor.pos.x = pt.x;
        actor.pos.y = pt.y;
      }
      const worldPos = this.screenToWorld(actor.pos.x, actor.pos.y, actor.pos.z);
      actor.rig.root.position.set(worldPos.x, worldPos.y, worldPos.z);
      actor.rig.shadowMesh.position.set(worldPos.x, worldPos.y + 1, worldPos.z - 2);
      actor.hitbox.style.left = `${actor.pos.x}px`;
      actor.hitbox.style.top = `${actor.pos.y}px`;
      if (actor.bubbleEl) {
        const bxMargin = w < 640 ? 90 : 110;
        const byOffset = w < 640 ? 74 : 102;
        actor.bubbleEl.style.left = `${Math.max(bxMargin, Math.min(w - bxMargin, actor.pos.x))}px`;
        actor.bubbleEl.style.top = `${Math.max(40, actor.pos.y - byOffset)}px`;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  addPetActor({ species, coat, hat, eyeColor = 'classic', customPrimary = '', customSecondary = '', spotId = 'hero', role = 'roamer', offsetX = 0.14 }) {
    const rig = new PetRig();
    rig.setAppearance(species, coat, hat, { eyeColor, customPrimary, customSecondary });
    const scale = 1.38;
    rig.root.scale.set(scale, scale, scale);
    this.scene.add(rig.root);
    this.scene.add(rig.shadowMesh);

    const hitbox = document.createElement('div');
    hitbox.className = 'world-pet-hitbox';
    hitbox.title = `Pat ${species}`;
    this.hitboxLayer.appendChild(hitbox);

    const anchorEl = document.querySelector(`[data-pet-spot="${spotId}"]`) || document.querySelector('.hero-glass-frame');
    const startPt = this._getLocalAnchor(anchorEl, offsetX);
    const startX = startPt.x;
    const startY = startPt.y;

    const initYaw = species === 'parrot' ? (offsetX > 0.5 ? -0.68 : 0.68) : (offsetX > 0.5 ? -0.38 : 0.38);
    const actor = {
      id: `${species}-${this.actors.length + 1}`,
      species,
      role,
      rig,
      hitbox,
      anchorEl,
      relX: offsetX,
      pos: { x: startX, y: startY, z: 24 },
      yaw: initYaw,
      targetYaw: initYaw,
      flight: null,
      roamTimer: role === 'roamer' ? 4.2 : 999999,
      celebrateTimer: 0,
      bubbleEl: null,
      bubbleTimer: null
    };

    hitbox.addEventListener('click', (e) => {
      e.stopPropagation();
      actor.celebrateTimer = 1.0;
      rig.triggerSquash(0.82, 1.22, 0.82);
      rig.triggerSpin(0.6);
      rig.triggerBark(0.35);
      const bank = PERSONALITY_LINES[actor.species]?.pat || ['♥'];
      this.speak(actor, bank[Math.floor(Math.random() * bank.length)], 2000);
    });

    this.actors.push(actor);
    return actor;
  }

  _spawnCuratedPack() {
    // Strictly 2 Hero pals perched cleanly on the Hero frosted glass wings (zero overlap below Hero!)
    this.addPetActor({ species: 'cat', coat: 'ginger', hat: 'glasses', eyeColor: 'emerald', spotId: 'hero', role: 'hero-pal', offsetX: 0.08 });
    this.addPetActor({ species: 'parrot', coat: 'scarlet', hat: 'none', eyeColor: 'classic', spotId: 'hero', role: 'explainer', offsetX: 0.92 });
  }

  updatePrimaryPal(cfg) {
    // Swap the active Hero Pal & scrolling companion in-place — zero pet spam!
    const pal = this.actors.find((a) => a.role === 'hero-pal') || this.actors[0];
    if (!pal) return;
    const clean = sanitizeCustomizationForSpecies(cfg);
    pal.species = clean.species;
    pal.rig.setAppearance(clean.species, clean.coat, clean.hat, {
      eyeColor: clean.eyeColor
    });
    pal.celebrateTimer = 1.2;
    pal.rig.triggerSquash(0.82, 1.22, 0.82);
    pal.rig.triggerSpin(0.55);
    this.speak(pal, 'new look!', 2000);
    this.onPaletteApplied?.(clean);
  }

  speak(actor, text, duration = 2200) {
    if (!text) return;
    if (actor.bubbleEl) actor.bubbleEl.remove();
    clearTimeout(actor.bubbleTimer);

    const b = document.createElement('div');
    b.className = 'pet-bubble';
    b.textContent = text;
    this.bubblesLayer.appendChild(b);
    actor.bubbleEl = b;
    actor.bubbleTimer = setTimeout(() => {
      b.remove();
      if (actor.bubbleEl === b) actor.bubbleEl = null;
    }, duration);
  }

  sendActorToElement(actor, el, caption = '', relX = null) {
    if (!actor || !el) return;
    const rx = relX ?? (actor.role === 'explainer' ? 0.88 : 0.14);
    actor.anchorEl = el;
    actor.relX = rx;

    const endPt = this._getLocalAnchor(el, rx);
    const dist = Math.hypot(endPt.x - actor.pos.x, endPt.y - actor.pos.y);

    actor.flight = {
      startX: actor.pos.x,
      startY: actor.pos.y,
      endX: endPt.x,
      endY: endPt.y,
      elapsed: 0,
      duration: Math.max(0.36, Math.min(0.72, 0.28 + dist / 1600)),
      arcHeight: Math.min(115, Math.max(38, dist * 0.18)),
      caption
    };
    actor.targetYaw = endPt.x >= actor.pos.x ? 0.45 : -0.45;
    actor.rig.triggerSquash(1.16, 0.84, 1.16);
  }

  focusHeroPhrase(phraseObj) {
    const heroActor = this.actors.find((a) => a.role === 'hero-pal') || this.actors[0];
    if (!heroActor) return;
    heroActor.rig.triggerSquash(0.86, 1.16, 0.86);
    this.speak(heroActor, phraseObj.bubble, 2400);
  }

  _animate() {
    let last = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const sr = this.shell?.getBoundingClientRect?.() || { left: 0, top: 0, width: 1200 };
      const w = this.stageSize.w || 1200;
      const localMouseX = this.mouse.x - sr.left;
      const localMouseY = this.mouse.y - sr.top;

      for (const actor of this.actors) {
        let state = 'idle';

        if (actor.flight) {
          const f = actor.flight;
          f.elapsed += dt;
          const p = Math.min(1, f.elapsed / f.duration);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          actor.pos.x = f.startX + (f.endX - f.startX) * ease;
          const baseLineY = f.startY + (f.endY - f.startY) * ease;
          actor.pos.y = baseLineY - Math.sin(p * Math.PI) * f.arcHeight;
          state = 'jump';

          if (p >= 1) {
            actor.pos.x = f.endX;
            actor.pos.y = f.endY;
            actor.flight = null;
            actor.targetYaw = actor.species === 'parrot'
              ? (actor.pos.x > w * 0.5 ? -0.68 : 0.68)
              : (actor.pos.x > w * 0.5 ? -0.35 : 0.35);
            actor.rig.triggerSquash(1.22, 0.78, 1.18);
            if (f.caption) this.speak(actor, f.caption, 2200);
          }
        } else {
          if (actor.anchorEl && actor.anchorEl.isConnected) {
            const pt = this._getLocalAnchor(actor.anchorEl, actor.relX);
            actor.pos.x = pt.x;
            actor.pos.y = pt.y;
          }

          if (actor.celebrateTimer > 0) {
            actor.celebrateTimer = Math.max(0, actor.celebrateTimer - dt);
            state = 'celebrate';
          }
        }

        const lookYaw = THREE.MathUtils.clamp((localMouseX - actor.pos.x) / 280, -0.45, 0.45);
        const lookPitch = THREE.MathUtils.clamp((localMouseY - (actor.pos.y - 24)) / 320, -0.15, 0.2);
        actor.yaw += (actor.targetYaw - actor.yaw) * Math.min(1, dt * 10);
        actor.rig.root.rotation.y = actor.yaw;

        const worldPos = this.screenToWorld(actor.pos.x, actor.pos.y, actor.pos.z);
        actor.rig.root.position.set(worldPos.x, worldPos.y, worldPos.z);
        actor.rig.shadowMesh.position.set(worldPos.x, worldPos.y + 1, worldPos.z - 2);

        actor.hitbox.style.left = `${actor.pos.x}px`;
        actor.hitbox.style.top = `${actor.pos.y}px`;

        if (actor.bubbleEl) {
          const bxMargin = w < 640 ? 90 : 110;
          const byOffset = w < 640 ? 74 : 102;
          actor.bubbleEl.style.left = `${Math.max(bxMargin, Math.min(w - bxMargin, actor.pos.x))}px`;
          actor.bubbleEl.style.top = `${Math.max(40, actor.pos.y - byOffset)}px`;
        }
        actor.rig.update(dt, state, 0, lookYaw, lookPitch);
      }

      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }
}

// 3. LIVE 3D EXTENSION APPLYING PLAYGROUND (Pet actually walks, types, climbs popups & submits!)
function initSolutionsDemos() {
  const viewport = document.getElementById('playground-viewport');
  const pgCanvas = document.getElementById('playground-pet-canvas');
  const bubbleEl = document.getElementById('pg-pet-bubble');
  const clickRing = document.getElementById('pg-click-ring');
  if (!viewport || !pgCanvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas: pgCanvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const fov = 26;
  const camera = new THREE.PerspectiveCamera(fov, 2, 1, 2000);
  configurePetStage(renderer, scene);

  const rig = new PetRig();
  rig.setAppearance('cat', 'ginger', 'glasses', { eyeColor: 'emerald' });
  rig.root.scale.set(1.48, 1.48, 1.48);
  scene.add(rig.root);
  scene.add(rig.shadowMesh);

  let viewW = 760;
  let viewH = 368;
  let camZ = 700;
  const syncPgSize = () => {
    const r = viewport.getBoundingClientRect();
    viewW = Math.max(280, r.width);
    viewH = Math.max(240, r.height);
    camZ = (viewH / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    camera.aspect = viewW / viewH;
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(viewW, viewH, false);
  };
  syncPgSize();
  window.addEventListener('resize', syncPgSize);

  const localToWorld = (lx, ly) => {
    const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (camZ - 18);
    const halfW = halfH * (viewW / viewH);
    return {
      x: ((lx / viewW) * 2 - 1) * halfW,
      y: (1 - (ly / viewH) * 2) * halfH,
      z: 18
    };
  };

  const paneJobs = document.getElementById('pg-pane-jobs');
  const paneMessages = document.getElementById('pg-pane-messages');
  const paneTexts = document.getElementById('pg-pane-texts');
  const urlText = document.getElementById('pg-url-text');

  const applyBtn = document.getElementById('pg-apply-btn');
  const pdfSlot = document.getElementById('pg-pdf-slot');
  const pdfState = document.getElementById('pg-pdf-state');
  const formInput = document.getElementById('pg-form-input');
  const submitBtn = document.getElementById('pg-submit-btn');
  const jobTitleEl = document.getElementById('pg-job-title');

  const msgInput = document.getElementById('pg-msg-input');
  const msgSend = document.getElementById('pg-msg-send');

  const textCard1 = document.getElementById('pg-text-1');
  const textCard2 = document.getElementById('pg-text-2');
  const textBadge1 = document.getElementById('pg-text-badge-1');
  const textBadge2 = document.getElementById('pg-text-badge-2');
  const textBtn1 = document.getElementById('pg-text-btn-1');
  const textBtn2 = document.getElementById('pg-text-btn-2');

  const modalBackdrop = document.getElementById('pg-modal-backdrop');
  const modalBox = document.getElementById('pg-modal-box');
  const continueBtn = document.getElementById('pg-continue-btn');
  const cmdPills = {
    apply: document.getElementById('pg-cmd-apply'),
    messages: document.getElementById('pg-cmd-msg'),
    texts: document.getElementById('pg-cmd-text'),
    popup: document.getElementById('pg-cmd-popup')
  };

  const getLocalAnchor = (el, rx = 0.5, ry = 0.5, dy = 0) => {
    if (!el) return { x: viewW * 0.5, y: viewH * 0.65 };
    const vr = viewport.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return {
      x: Math.max(54, Math.min(viewW - 54, er.left - vr.left + er.width * rx)),
      y: Math.max(72, Math.min(viewH - 22, er.top - vr.top + er.height * ry + dy))
    };
  };

  let petPos = { x: 160, y: 270 };
  let petYaw = 0.35;
  let targetYaw = 0.35;
  let petState = 'idle';
  let flight = null;
  let jobIdx = 0;
  let autoPlay = true;
  let stepTimeout = null;
  let typeInterval = null;

  const JOBS = [
    { rowId: 'pg-row-1', title: 'Staff Frontend Engineer · Stripe', note: '6 yrs TypeScript & WebGL · CV ready' },
    { rowId: 'pg-row-2', title: 'Product AI Engineer · Linear', note: 'Built local-first Chrome MV3 agents' },
    { rowId: 'pg-row-3', title: 'Design Technologist · Figma', note: 'Interactive 3D UI & shader tooling' }
  ];

  const speakPg = (txt) => {
    if (!bubbleEl) return;
    bubbleEl.textContent = txt;
    bubbleEl.style.opacity = txt ? '1' : '0';
  };

  const fireRing = (x, y) => {
    if (!clickRing) return;
    clickRing.style.left = `${x}px`;
    clickRing.style.top = `${y}px`;
    clickRing.classList.remove('burst');
    void clickRing.offsetWidth;
    clickRing.classList.add('burst');
  };

  const setActiveCmd = (key) => {
    for (const [k, el] of Object.entries(cmdPills)) {
      if (el) el.classList.toggle('active', k === key);
    }
  };

  const setPane = (mode) => {
    paneJobs?.classList.toggle('active', mode === 'jobs');
    paneMessages?.classList.toggle('active', mode === 'messages');
    paneTexts?.classList.toggle('active', mode === 'texts');
    if (urlText) {
      urlText.textContent = mode === 'messages'
        ? 'inbox.furrypals.xyz · Reply Drafts'
        : mode === 'texts'
          ? 'messages.local · Polite Check-ins'
          : 'linkedin.com/jobs · FurryPals Active';
    }
  };

  const resetVisuals = () => {
    clearTimeout(stepTimeout);
    clearInterval(typeInterval);
    modalBackdrop?.classList.remove('open');
    applyBtn?.classList.remove('lit');
    submitBtn?.classList.remove('lit');
    pdfSlot?.classList.remove('lit');
    formInput?.classList.remove('lit');
    msgInput?.classList.remove('lit');
    msgSend?.classList.remove('lit');
    textCard1?.classList.remove('lit');
    textCard2?.classList.remove('lit');
    textBtn1?.classList.remove('lit');
    textBtn2?.classList.remove('lit');
    rig.root.visible = true;
    rig.shadowMesh.visible = true;
    if (bubbleEl) bubbleEl.style.display = 'block';
  };

  const jumpTo = (target, caption = '', onArrive = null) => {
    const startX = petPos.x;
    const startY = petPos.y;
    const dist = Math.hypot(target.x - startX, target.y - startY);
    targetYaw = target.x >= startX ? 0.22 : -0.22;
    rig.triggerSquash(1.14, 0.86, 1.14);
    flight = {
      startX,
      startY,
      endX: target.x,
      endY: target.y,
      elapsed: 0,
      duration: Math.max(0.58, Math.min(0.96, 0.44 + dist / 460)),
      arc: Math.min(78, Math.max(34, dist * 0.24)),
      caption,
      onArrive: () => {
        targetYaw = 0.08;
        if (onArrive) onArrive();
      }
    };
  };

  const runApplySequence = (cycleNext = true) => {
    resetVisuals();
    setPane('jobs');
    const job = JOBS[jobIdx % JOBS.length];
    document.querySelectorAll('.pg-job-row').forEach((r) => r.classList.toggle('active', r.id === job.rowId));
    if (jobTitleEl) jobTitleEl.textContent = job.title;
    if (pdfState) pdfState.textContent = 'Ready';
    if (formInput) formInput.textContent = 'Waiting for pal...';
    setActiveCmd('apply');

    requestAnimationFrame(() => {
      const tApply = getLocalAnchor(applyBtn, 0.44, 0.14, 2);
      jumpTo(tApply, 'boop Easy Apply!', () => {
        applyBtn?.classList.add('lit');
        fireRing(tApply.x, tApply.y + 8);
        pdfSlot?.classList.add('lit');
        if (pdfState) pdfState.textContent = 'Attached ✓';

        stepTimeout = setTimeout(() => {
          const tInput = getLocalAnchor(formInput, 0.36, 0.0, 2);
          jumpTo(tInput, 'typing cover...', () => {
            petState = 'typing';
            formInput?.classList.add('lit');
            let charIdx = 0;
            typeInterval = setInterval(() => {
              charIdx += 1;
              if (formInput) formInput.textContent = job.note.slice(0, charIdx) + (charIdx < job.note.length ? '|' : '');
              if (charIdx >= job.note.length) {
                clearInterval(typeInterval);
                stepTimeout = setTimeout(() => {
                  if (!cycleNext) {
                    petState = 'idle';
                    return;
                  }
                  runPopupSequence(true);
                }, 980);
              }
            }, 38);
          });
        }, 880);
      });
    });
  };

  const runPopupSequence = (finishSubmit = true) => {
    resetVisuals();
    setPane('jobs');
    setActiveCmd('popup');
    modalBackdrop?.classList.add('open');

    requestAnimationFrame(() => {
      const tModalTop = getLocalAnchor(modalBox, 0.66, 0.0, 4);
      jumpTo(tModalTop, 'climbed modal!', () => {
        petState = 'idle';
        stepTimeout = setTimeout(() => {
          const tCont = getLocalAnchor(continueBtn, 0.48, 0.16, 2);
          jumpTo(tCont, 'Continue applying ✓', () => {
            fireRing(tCont.x, tCont.y + 6);
            stepTimeout = setTimeout(() => {
              modalBackdrop?.classList.remove('open');
              if (finishSubmit) {
                stepTimeout = setTimeout(() => {
                  const tSub = getLocalAnchor(submitBtn, 0.42, 0.08, 2);
                  jumpTo(tSub, 'Applied ✓', () => {
                    fireRing(tSub.x, tSub.y + 8);
                    submitBtn?.classList.add('lit');
                    jobIdx = (jobIdx + 1) % JOBS.length;
                    petState = 'celebrate';
                    rig.triggerSquash(0.84, 1.2, 0.84);
                    stepTimeout = setTimeout(() => {
                      petState = 'idle';
                      if (autoPlay) runMessagesSequence(true);
                    }, 1650);
                  });
                }, 620);
              }
            }, 640);
          });
        }, 1050);
      });
    });
  };

  const runMessagesSequence = (cycleNext = false) => {
    resetVisuals();
    setPane('messages');
    setActiveCmd('messages');
    if (msgInput) msgInput.textContent = 'Drafting polite reply...';
    if (msgSend) msgSend.textContent = 'Send Reply ✓';

    const replyText = 'Thursday 2pm works great — sent my calendar!';
    requestAnimationFrame(() => {
      const tInput = getLocalAnchor(msgInput, 0.34, 0.0, 2);
      jumpTo(tInput, 'replying to Sarah...', () => {
        petState = 'typing';
        msgInput?.classList.add('lit');
        let charIdx = 0;
        typeInterval = setInterval(() => {
          charIdx += 1;
          if (msgInput) msgInput.textContent = replyText.slice(0, charIdx) + (charIdx < replyText.length ? '|' : '');
          if (charIdx >= replyText.length) {
            clearInterval(typeInterval);
            stepTimeout = setTimeout(() => {
              const tSend = getLocalAnchor(msgSend, 0.38, 0.06, 2);
              jumpTo(tSend, 'reply sent ✓', () => {
                fireRing(tSend.x, tSend.y + 6);
                msgSend?.classList.add('lit');
                if (msgSend) msgSend.textContent = 'Sent ✓';
                petState = 'celebrate';
                rig.triggerSquash(0.84, 1.2, 0.84);
                stepTimeout = setTimeout(() => {
                  petState = 'idle';
                  if (cycleNext && autoPlay) runTextsSequence(true);
                }, 1650);
              });
            }, 820);
          }
        }, 36);
      });
    });
  };

  const runTextsSequence = (cycleNext = false) => {
    resetVisuals();
    setPane('texts');
    setActiveCmd('texts');
    if (textBadge1) textBadge1.textContent = 'Queued';
    if (textBadge2) textBadge2.textContent = 'Queued';
    if (textBtn1) textBtn1.textContent = 'Send Text';
    if (textBtn2) textBtn2.textContent = 'Send Text';

    requestAnimationFrame(() => {
      const tBtn1 = getLocalAnchor(textBtn1, 0.42, 0.08, 2);
      jumpTo(tBtn1, 'texted Alex ✓', () => {
        fireRing(tBtn1.x, tBtn1.y + 6);
        textCard1?.classList.add('lit');
        textBtn1?.classList.add('lit');
        if (textBadge1) textBadge1.textContent = 'Sent ✓';
        if (textBtn1) textBtn1.textContent = 'Sent ✓';

        stepTimeout = setTimeout(() => {
          const tBtn2 = getLocalAnchor(textBtn2, 0.42, 0.08, 2);
          jumpTo(tBtn2, 'texted Maya ✓', () => {
            fireRing(tBtn2.x, tBtn2.y + 6);
            textCard2?.classList.add('lit');
            textBtn2?.classList.add('lit');
            if (textBadge2) textBadge2.textContent = 'Sent ✓';
            if (textBtn2) textBtn2.textContent = 'Sent ✓';
            petState = 'celebrate';
            rig.triggerSquash(0.84, 1.2, 0.84);
            stepTimeout = setTimeout(() => {
              petState = 'idle';
              if (cycleNext && autoPlay) runApplySequence(true);
            }, 1750);
          });
        }, 1050);
      });
    });
  };

  // Controls binding
  const stepBtns = [...document.querySelectorAll('#diorama-tabs [data-pg-step]')];
  stepBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stepBtns.forEach((b) => b.classList.toggle('active', b === btn));
      const mode = btn.dataset.pgStep;
      if (mode === 'auto') {
        autoPlay = true;
        runApplySequence(true);
      } else if (mode === 'apply') {
        autoPlay = false;
        runApplySequence(false);
      } else if (mode === 'messages') {
        autoPlay = false;
        runMessagesSequence(false);
      } else if (mode === 'texts') {
        autoPlay = false;
        runTextsSequence(false);
      } else if (mode === 'popup') {
        autoPlay = false;
        runPopupSequence(true);
      }
    });
  });

  document.querySelectorAll('#pg-species-switch .pg-sp-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#pg-species-switch .pg-sp-chip').forEach((c) => c.classList.toggle('active', c === chip));
      const sp = chip.dataset.pgSp;
      const clean = sanitizeCustomizationForSpecies({ species: sp });
      rig.setAppearance(clean.species, clean.coat, clean.hat, { eyeColor: clean.eyeColor });
      rig.triggerSquash(1.18, 0.82, 1.18);
      speakPg(`${chip.textContent} ready!`);
    });
  });

  // Start automatic loop cleanly once visible
  runApplySequence(true);

  let prevT = performance.now();
  function animatePlayground(now) {
    requestAnimationFrame(animatePlayground);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevT) / 1000));
    prevT = now;

    let frameState = petState;
    if (flight) {
      flight.elapsed += dt;
      const p = Math.min(1, flight.elapsed / flight.duration);
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      petPos.x = flight.startX + (flight.endX - flight.startX) * ease;
      const baseLine = flight.startY + (flight.endY - flight.startY) * ease;
      petPos.y = baseLine - Math.sin(p * Math.PI) * flight.arc;
      frameState = 'jump';
      if (p >= 1) {
        petPos.x = flight.endX;
        petPos.y = flight.endY;
        const doneCb = flight.onArrive;
        const cap = flight.caption;
        flight = null;
        rig.triggerSquash(1.22, 0.78, 1.18);
        if (cap) speakPg(cap);
        if (doneCb) doneCb();
      }
    }

    if (rig.root.visible) {
      petYaw += (targetYaw - petYaw) * Math.min(1, dt * 10);
      rig.root.rotation.y = petYaw;
      const wp = localToWorld(petPos.x, petPos.y);
      rig.root.position.set(wp.x, wp.y, wp.z);
      rig.shadowMesh.position.set(wp.x, wp.y + 1, wp.z - 2);
      if (bubbleEl) {
        bubbleEl.style.left = `${Math.max(80, Math.min(viewW - 80, petPos.x))}px`;
        bubbleEl.style.top = `${Math.max(28, petPos.y - 78)}px`;
      }
      rig.update(dt, frameState, 0, petYaw * 0.6, 0);
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(animatePlayground);
}

// 4. FULL CUSTOMIZER STUDIO (Always faces forward cleanly unless dragged!)
function initCustomStudio(world) {
  const canvas = document.getElementById('studio-canvas');
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 330 / 330, 1, 500);
  camera.position.set(0, 22, 92);
  camera.lookAt(0, 17, 0);

  configurePetStage(renderer, scene);

  const rig = new PetRig();
  scene.add(rig.root);
  scene.add(rig.shadowMesh);

  const state = {
    species: 'parrot',
    coat: 'scarlet',
    eyeColor: 'classic',
    customPrimary: '',
    customSecondary: '',
    hat: 'none'
  };

  const naturalYawFor = (sp) => (sp === 'parrot' ? 0.62 : sp === 'axolotl' ? 0.42 : -0.24);
  let spinYaw = naturalYawFor(state.species);
  let dragging = false;
  let lastX = 0;

  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    spinYaw += (e.clientX - lastX) * 0.015;
    lastX = e.clientX;
  });
  window.addEventListener('pointerup', () => { dragging = false; });

  function syncStudioResize() {
    const r = canvas.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      renderer.setSize(r.width, r.height, false);
    }
  }
  syncStudioResize();
  window.addEventListener('resize', syncStudioResize);

  function applyRig() {
    Object.assign(state, sanitizeCustomizationForSpecies(state));
    spinYaw = naturalYawFor(state.species);
    rig.setAppearance(state.species, state.coat, state.hat, {
      eyeColor: state.eyeColor
    });
    rig.triggerSquash(1.12, 0.88, 1.12);

    const spLabel = SPECIES_OPTIONS.find((x) => x.id === state.species)?.label || state.species;
    const coatLabel = COAT_PALETTES[state.coat]?.label || state.coat;
    const eyeLabel = EYE_COLOR_OPTIONS.find((x) => x.id === state.eyeColor)?.label || state.eyeColor;
    const hatLabel = HAT_OPTIONS.find((x) => x.id === state.hat)?.label || state.hat;

    document.getElementById('lbl-species').textContent = spLabel;
    document.getElementById('lbl-coat').textContent = coatLabel;
    document.getElementById('lbl-eyes').textContent = eyeLabel;
    document.getElementById('lbl-hat').textContent = hatLabel;
    document.getElementById('studio-badge').textContent = `${spLabel.toUpperCase()} · ${coatLabel.toUpperCase()} · ${hatLabel.toUpperCase()}`;
  }

  function renderControls() {
    Object.assign(state, sanitizeCustomizationForSpecies(state));
    const speciesCoats = getCoatsForSpecies(state.species);
    const speciesEyes = getEyeColorsForSpecies(state.species);
    const speciesHats = getHatsForSpecies(state.species);

    const spBox = document.getElementById('studio-species');
    spBox.textContent = '';
    for (const s of SPECIES_OPTIONS) {
      const b = document.createElement('button');
      b.className = `opt-chip ${state.species === s.id ? 'active' : ''}`;
      b.textContent = s.label;
      b.onclick = () => {
        Object.assign(state, sanitizeCustomizationForSpecies({ ...state, species: s.id }));
        applyRig();
        renderControls();
      };
      spBox.appendChild(b);
    }

    const coatBox = document.getElementById('studio-coats');
    coatBox.textContent = '';
    for (const [id, pal] of speciesCoats) {
      const b = document.createElement('button');
      b.className = `combo-swatch ${state.coat === id ? 'active' : ''}`;
      b.style.background = pal.swatch;
      b.title = pal.label;
      b.onclick = () => {
        state.coat = id;
        state.customPrimary = '';
        state.customSecondary = '';
        applyRig();
        renderControls();
      };
      coatBox.appendChild(b);
    }

    const eyeBox = document.getElementById('studio-eyes');
    eyeBox.textContent = '';
    for (const e of speciesEyes) {
      const b = document.createElement('button');
      b.className = `combo-swatch ${state.eyeColor === e.id ? 'active' : ''}`;
      b.style.background = e.swatch;
      b.style.borderRadius = '50%';
      b.title = `Eyes: ${e.label}`;
      b.onclick = () => { state.eyeColor = e.id; applyRig(); renderControls(); };
      eyeBox.appendChild(b);
    }

    const hatBox = document.getElementById('studio-hats');
    hatBox.textContent = '';
    for (const h of speciesHats) {
      const b = document.createElement('button');
      b.className = `opt-chip ${state.hat === h.id ? 'active' : ''}`;
      b.textContent = h.label;
      b.onclick = () => { state.hat = h.id; applyRig(); renderControls(); };
      hatBox.appendChild(b);
    }
  }

  // Update Hero/Page Pal in place — zero pet spam!
  document.getElementById('btn-apply-pal')?.addEventListener('click', () => {
    world.updatePrimaryPal(state);
  });

  document.getElementById('btn-randomize')?.addEventListener('click', () => {
    const nextSpecies = SPECIES_OPTIONS[Math.floor(Math.random() * SPECIES_OPTIONS.length)].id;
    const spCoats = getCoatsForSpecies(nextSpecies);
    const spEyes = getEyeColorsForSpecies(nextSpecies);
    const spHats = getHatsForSpecies(nextSpecies);
    state.species = nextSpecies;
    state.coat = spCoats[Math.floor(Math.random() * spCoats.length)][0];
    state.eyeColor = spEyes[Math.floor(Math.random() * spEyes.length)].id;
    state.hat = spHats[Math.floor(Math.random() * spHats.length)].id;
    state.customPrimary = '';
    state.customSecondary = '';
    applyRig();
    renderControls();
  });

  renderControls();
  applyRig();

  let prev = performance.now();
  function animateStudio(now) {
    requestAnimationFrame(animateStudio);
    const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    // Gentle front-facing idle sway unless manually dragged
    rig.root.rotation.y = dragging ? spinYaw : (spinYaw + Math.sin(now * 0.0011) * 0.24);
    rig.update(dt, 'idle', 0, 0, 0);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animateStudio);
}

// 5. SPOTLIGHT CARDS, REVEALS & INSTALL MODAL
function initChromeUiExtras() {
  document.querySelectorAll('.arch-card').forEach((card) => {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  const revIo = new IntersectionObserver((entries) => {
    for (const ent of entries) {
      if (ent.isIntersecting) ent.target.classList.add('in');
    }
  }, { threshold: 0.14 });
  document.querySelectorAll('.reveal').forEach((el) => revIo.observe(el));

  const modal = document.getElementById('install-modal');
  document.querySelectorAll('[data-open-install]').forEach((btn) => {
    btn.addEventListener('click', () => modal?.classList.add('open'));
  });
  document.getElementById('btn-close-install')?.addEventListener('click', () => modal?.classList.remove('open'));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
}

// 6. INTERACTIVE HERO AUTOMATION SHELF (Clipboard-Hero style bar)
function initHeroShowcaseDock(world) {
  const clockEl = document.getElementById('hero-menubar-clock');
  const updateClock = () => {
    if (!clockEl) return;
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    clockEl.textContent = `${hh}:${mm}`;
  };
  updateClock();
  setInterval(updateClock, 20000);

  const cardsEl = document.getElementById('shelf-cards');
  const searchEl = document.getElementById('shelf-search-input');
  const tabBtns = [...document.querySelectorAll('#shelf-tabs .shelf-tab')];
  if (!cardsEl) return;

  const QUEST_CARDS = [
    {
      id: 'apply-stripe',
      cat: 'applying',
      theme: 'theme-light',
      title: 'Stripe · Frontend Eng',
      body: 'Easy Apply submitted with tailored CV PDF.',
      badge: 'L',
      badgeColor: '#2563eb',
      meta: 'Free to start',
      petNote: 'Easy Apply sent to Stripe!'
    },
    {
      id: 'apply-linear',
      cat: 'applying',
      theme: 'theme-blue',
      title: 'Linear · Easy Apply',
      body: 'Attached portfolio & cleared 2 screener questions.',
      badge: 'A',
      badgeColor: '#3b82f6',
      meta: '2m ago',
      petNote: 'Linear quest complete!'
    },
    {
      id: 'reply-recruiter',
      cat: 'messages',
      theme: 'theme-dark',
      title: 'Reply · Sarah Chen DM',
      body: '"Thursday 2pm works great — sent my calendar!"',
      badge: 'M',
      badgeColor: '#22c55e',
      meta: 'Reply sent',
      petNote: 'replied to Sarah politely!'
    },
    {
      id: 'text-alex',
      cat: 'messages',
      theme: 'theme-warm',
      title: 'Text Follow-Up · Alex',
      body: 'Polite Tuesday note check-in sent automatically.',
      badge: 'T',
      badgeColor: '#d97706',
      meta: 'Texted ✓',
      petNote: 'sent quick follow-up text!'
    },
    {
      id: 'fill-form',
      cat: 'forms',
      theme: 'theme-code',
      title: 'resume.autofill()',
      body: 'role: "Staff UI"\nexp: "6 yrs" · ok',
      badge: 'F',
      badgeColor: '#10b981',
      meta: '14 fields',
      petNote: 'Auto-filled 14 fields'
    },
    {
      id: 'popup-climb',
      cat: 'forms',
      theme: 'theme-sky',
      title: 'Popup Watcher',
      body: 'Climbed above "Best fit" modal safely.',
      badge: 'P',
      badgeColor: '#f97316',
      meta: 'Unblocked',
      petNote: 'climbed above modal!'
    }
  ];

  let activeFilter = 'all';
  let query = '';
  let dndQuiet = false;

  const renderCards = () => {
    cardsEl.textContent = '';
    const q = query.trim().toLowerCase();
    const list = QUEST_CARDS.filter((item) => {
      if (activeFilter !== 'all' && item.cat !== activeFilter) return false;
      if (q && !`${item.title} ${item.body}`.toLowerCase().includes(q)) return false;
      return true;
    });

    for (const item of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `shelf-card ${item.theme}`;

      const t = document.createElement('div');
      t.className = 'shelf-card-title';
      t.textContent = item.title;

      const b = document.createElement('div');
      b.className = 'shelf-card-body';
      b.style.whiteSpace = 'pre-line';
      b.textContent = item.body;

      const foot = document.createElement('div');
      foot.className = 'shelf-card-footer';
      const badge = document.createElement('span');
      badge.className = 'shelf-badge';
      badge.style.background = item.badgeColor;
      badge.textContent = item.badge;
      const meta = document.createElement('span');
      meta.textContent = item.meta;
      foot.appendChild(badge);
      foot.appendChild(meta);

      card.appendChild(t);
      card.appendChild(b);
      card.appendChild(foot);
      card.addEventListener('click', () => {
        const pal = world.actors.find((a) => a.role === 'hero-pal') || world.actors[0];
        if (!pal) return;
        pal.celebrateTimer = 0.85;
        pal.rig.triggerSquash(0.84, 1.18, 0.84);
        world.speak(pal, item.petNote, 2100);
      });
      cardsEl.appendChild(card);
    }
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'all';
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      renderCards();
    });
  });

  searchEl?.addEventListener('input', (e) => {
    query = e.target.value || '';
    renderCards();
  });

  document.getElementById('shelf-btn-dnd')?.addEventListener('click', (e) => {
    dndQuiet = !dndQuiet;
    e.currentTarget.classList.toggle('active', dndQuiet);
    const pal = world.actors.find((a) => a.role === 'explainer') || world.actors[1];
    if (pal) {
      pal.rig.triggerSquash(0.88, 1.12, 0.88);
      world.speak(pal, dndQuiet ? 'DND active on this tab' : 'Back in active tabs!', 2000);
    }
  });

  document.getElementById('shelf-btn-pulse')?.addEventListener('click', () => {
    const pal = world.actors.find((a) => a.role === 'hero-pal') || world.actors[0];
    if (pal) {
      pal.celebrateTimer = 1.2;
      pal.rig.triggerSpin(0.6);
      world.speak(pal, 'automating smoothly!', 2000);
    }
  });

  let dragDown = false;
  let dragStartX = 0;
  let scrollStart = 0;
  cardsEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.shelf-card')) return;
    dragDown = true;
    dragStartX = e.clientX;
    scrollStart = cardsEl.scrollLeft;
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragDown) return;
    cardsEl.scrollLeft = scrollStart - (e.clientX - dragStartX);
  });
  window.addEventListener('pointerup', () => { dragDown = false; });

  renderCards();
}

// 7. PROBLEM CARDS STAGE PETS (Full-size Shiba & Bunny perched right on the card tops, following hover cleanly!)
function initProblemStagePets(world) {
  const stage = document.getElementById('problem-stage');
  const canvas = document.getElementById('problem-pet-canvas');
  const bubbles = document.getElementById('problem-pet-bubbles');
  const hitboxes = document.getElementById('problem-pet-hitboxes');
  if (!stage || !canvas || !bubbles || !hitboxes) return;

  const cards = [...stage.querySelectorAll('.problem-clean-card')];
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const fov = 26;
  const camera = new THREE.PerspectiveCamera(fov, 4, 1, 1600);
  configurePetStage(renderer, scene);

  let sw = 960;
  let sh = 98;
  let camZ = 420;
  const syncSize = () => {
    const cr = canvas.getBoundingClientRect();
    sw = Math.max(280, cr.width || 960);
    sh = Math.max(82, cr.height || 98);
    camZ = (sh / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    camera.aspect = sw / sh;
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(sw, sh, false);
    const ps = sw < 640 ? 0.92 : 1.18;
    shiba.rig.root.scale.set(ps, ps, ps);
    bunny.rig.root.scale.set(ps, ps, ps);
  };

  const toWorld = (lx, ly) => {
    const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (camZ - 14);
    const halfW = halfH * (sw / sh);
    return {
      x: ((lx / sw) * 2 - 1) * halfW,
      y: (1 - (ly / sh) * 2) * halfH,
      z: 14
    };
  };

  const makeActor = (species, coat, hat, initX, initYaw, defaultState, lines) => {
    const rig = new PetRig();
    rig.setAppearance(species, coat, hat, { eyeColor: 'classic' });
    scene.add(rig.root);
    scene.add(rig.shadowMesh);
    const hb = document.createElement('button');
    hb.type = 'button';
    hb.className = 'problem-pet-hitbox';
    hb.setAttribute('aria-label', `Pat ${species}`);
    hitboxes.appendChild(hb);
    const obj = { species, rig, hb, x: initX, targetX: initX, y: sh - 10, yaw: initYaw, targetYaw: initYaw, defaultState, celebrate: 0, bubble: null, timer: null, lines };
    hb.addEventListener('click', () => {
      obj.celebrate = 1.15;
      rig.triggerSquash(0.8, 1.24, 0.8);
      rig.triggerSpin(0.6);
      speakActor(obj, lines[Math.floor(Math.random() * lines.length)], 2100);
    });
    return obj;
  };

  const speakActor = (obj, txt, ms = 2000) => {
    if (!txt) return;
    if (obj.bubble) obj.bubble.remove();
    clearTimeout(obj.timer);
    const b = document.createElement('div');
    b.className = 'problem-pet-bubble';
    b.textContent = txt;
    bubbles.appendChild(b);
    obj.bubble = b;
    obj.timer = setTimeout(() => { b.remove(); if (obj.bubble === b) obj.bubble = null; }, ms);
  };

  const shiba = makeActor('shiba', 'red_sesame', 'bandana', 180, 0.24, 'thinking', ['no $200/mo bills!', '1-click local ♥', 'ready to automate!']);
  const bunny = makeActor('bunny', 'ivory', 'sprout', 780, -0.26, 'idle', ['real browser actions!', 'hops over modals 🐾', 'free to start ♥']);

  const cardCenterRel = (cardIdx) => {
    const card = cards[cardIdx];
    if (!card || sw < 640) return sw * (cardIdx === 0 ? 0.24 : 0.78);
    const sr = stage.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    return (cr.left - sr.left) + cr.width * (cardIdx === 2 ? 0.25 : 0.75);
  };

  syncSize();
  shiba.x = shiba.targetX = cardCenterRel(0);
  bunny.x = bunny.targetX = cardCenterRel(cards.length - 1);
  window.addEventListener('resize', () => {
    syncSize();
    shiba.targetX = cardCenterRel(activeCardIdx);
    bunny.targetX = cardCenterRel(cards.length - 1);
  });

  let activeCardIdx = 0;
  const CARD_NOTES = ['free to start ♥', '1-click setup!', 'does real work!'];
  cards.forEach((card, idx) => {
    card.addEventListener('mouseenter', () => {
      activeCardIdx = idx;
      if (sw >= 640) {
        shiba.targetX = cardCenterRel(idx);
        shiba.targetYaw = shiba.targetX >= shiba.x ? 0.28 : -0.28;
        speakActor(shiba, CARD_NOTES[idx] || 'ready!', 1800);
      }
    });
  });

  world.onPaletteApplied = (clean) => {
    shiba.rig.setAppearance(clean.species, clean.coat, clean.hat, { eyeColor: clean.eyeColor });
    shiba.rig.triggerSquash(0.84, 1.2, 0.84);
    speakActor(shiba, 'custom pal here!', 2000);
  };

  let mx = sw * 0.5;
  let my = sh;
  window.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mx = e.clientX - r.left;
    my = e.clientY - r.top;
  }, { passive: true });

  let prev = performance.now();
  function animateStage(now) {
    requestAnimationFrame(animateStage);
    const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;

    const r = stage.getBoundingClientRect();
    if (r.bottom < -120 || r.top > (window.innerHeight || 900) + 120) return;

    const floorY = sh - 10;
    for (const [idx, actor] of [shiba, bunny].entries()) {
      if (idx === 1 && sw < 640) {
        actor.rig.root.visible = false;
        actor.rig.shadowMesh.visible = false;
        actor.hb.style.display = 'none';
        continue;
      }
      actor.rig.root.visible = true;
      actor.rig.shadowMesh.visible = true;
      actor.hb.style.display = 'block';

      const dx = actor.targetX - actor.x;
      const moving = Math.abs(dx) > 4;
      actor.x += dx * Math.min(1, dt * 4.5);
      if (!moving) actor.targetYaw = idx === 0 ? 0.22 : -0.24;
      actor.yaw += (actor.targetYaw - actor.yaw) * Math.min(1, dt * 8);
      actor.rig.root.rotation.y = actor.yaw;

      const wp = toWorld(actor.x, floorY);
      actor.rig.root.position.set(wp.x, wp.y, wp.z);
      actor.rig.shadowMesh.position.set(wp.x, wp.y + 1, wp.z - 2);
      actor.hb.style.left = `${actor.x}px`;
      actor.hb.style.top = `${floorY}px`;
      if (actor.bubble) {
        actor.bubble.style.left = `${Math.max(82, Math.min(sw - 82, actor.x))}px`;
        actor.bubble.style.top = `${Math.max(8, floorY - 76)}px`;
      }

      let st = moving ? 'walk' : actor.defaultState;
      if (actor.celebrate > 0) {
        actor.celebrate = Math.max(0, actor.celebrate - dt);
        st = 'celebrate';
      }
      const lookYaw = THREE.MathUtils.clamp((mx - actor.x) / 260, -0.4, 0.4);
      const lookPitch = THREE.MathUtils.clamp((my - (floorY - 24)) / 240, -0.15, 0.2);
      actor.rig.update(dt, st, moving ? 90 : 0, lookYaw, lookPitch);
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animateStage);
}

// 8. FOOTER CUTE PETS STAGE (Playful pets perched right inside the dark-aurora footer!)
function initFooterPetsStage() {
  const stage = document.getElementById('footer-pets-stage');
  const canvas = document.getElementById('footer-pet-canvas');
  const bubbles = document.getElementById('footer-pet-bubbles');
  const hitboxes = document.getElementById('footer-pet-hitboxes');
  if (!stage || !canvas || !bubbles || !hitboxes) return;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const fov = 26;
  const camera = new THREE.PerspectiveCamera(fov, 3, 1, 1800);
  configurePetStage(renderer, scene);

  let sw = 900;
  let sh = 112;
  let camZ = 480;
  const pets = [];

  const syncSize = () => {
    const r = stage.getBoundingClientRect();
    sw = Math.max(280, r.width || 900);
    sh = Math.max(84, r.height || 112);
    camZ = (sh / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    camera.aspect = sw / sh;
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(sw, sh, false);
    const petScale = sw < 640 ? 0.94 : 1.24;
    for (const p of pets) p.rig.root.scale.set(petScale, petScale, petScale);
  };

  const toWorld = (lx, ly) => {
    const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (camZ - 16);
    const halfW = halfH * (sw / sh);
    return {
      x: ((lx / sw) * 2 - 1) * halfW,
      y: (1 - (ly / sh) * 2) * halfH,
      z: 16
    };
  };

  const SPECS = [
    { species: 'panda', coat: 'panda_classic', hat: 'sprout', state: 'sit', desktopX: 0.62, mobileX: 0.24, yaw: 0.24, lines: ['bamboo nap... 🎋', 'free to start 🐾', 'comfy here ♥'] },
    { species: 'dog', coat: 'golden_pup', hat: 'none', state: 'idle', desktopX: 0.77, mobileX: 0.52, yaw: -0.18, lines: ['woof! automate?', 'wag wag ♥', 'click add to chrome!'] },
    { species: 'axolotl', coat: 'axolotl_pink', hat: 'none', state: 'celebrate', desktopX: 0.91, mobileX: 0.80, yaw: -0.34, lines: ['blub blub ♥', 'tiny automation buddy!', 'yay! ✨'] }
  ];

  for (const cfg of SPECS) {
    const rig = new PetRig();
    rig.setAppearance(cfg.species, cfg.coat, cfg.hat, { eyeColor: 'classic' });
    scene.add(rig.root);
    scene.add(rig.shadowMesh);

    const hb = document.createElement('button');
    hb.type = 'button';
    hb.className = 'footer-pet-hitbox';
    hb.setAttribute('aria-label', `Pat footer ${cfg.species}`);
    hitboxes.appendChild(hb);

    const pObj = { ...cfg, rig, hb, celebrateTimer: 0, bubble: null, timer: null };
    hb.addEventListener('click', () => {
      pObj.celebrateTimer = 1.15;
      rig.triggerSquash(0.8, 1.24, 0.8);
      rig.triggerSpin(0.6);
      if (pObj.bubble) pObj.bubble.remove();
      clearTimeout(pObj.timer);
      const b = document.createElement('div');
      b.className = 'footer-pet-bubble';
      b.textContent = pObj.lines[Math.floor(Math.random() * pObj.lines.length)];
      bubbles.appendChild(b);
      pObj.bubble = b;
      pObj.timer = setTimeout(() => { b.remove(); if (pObj.bubble === b) pObj.bubble = null; }, 2200);
    });
    pets.push(pObj);
  }

  syncSize();
  window.addEventListener('resize', syncSize);

  let mouseX = sw * 0.75;
  let mouseY = sh * 0.4;
  window.addEventListener('mousemove', (e) => {
    const r = stage.getBoundingClientRect();
    mouseX = e.clientX - r.left;
    mouseY = e.clientY - r.top;
  }, { passive: true });

  let prev = performance.now();
  function animateFooter(now) {
    requestAnimationFrame(animateFooter);
    const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;

    const sr = stage.getBoundingClientRect();
    if (sr.bottom < -120 || sr.top > (window.innerHeight || 900) + 120) return;

    const baseY = sh - 12;
    for (let i = 0; i < pets.length; i++) {
      const p = pets[i];
      const lx = sw * (sw < 640 ? p.mobileX : p.desktopX);
      const wp = toWorld(lx, baseY);
      p.rig.root.position.set(wp.x, wp.y, wp.z);
      p.rig.shadowMesh.position.set(wp.x, wp.y + 1, wp.z - 2);
      p.rig.root.rotation.y = p.yaw;

      p.hb.style.left = `${lx}px`;
      p.hb.style.top = `${baseY}px`;
      if (p.bubble) {
        p.bubble.style.left = `${Math.max(76, Math.min(sw - 76, lx))}px`;
        p.bubble.style.top = `${Math.max(10, baseY - 76)}px`;
      }

      let st = p.state;
      if (p.celebrateTimer > 0) {
        p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
        st = 'celebrate';
      } else if (st === 'celebrate') {
        st = Math.sin(now * 0.0015 + i) > 0.35 ? 'celebrate' : 'idle';
      }

      const lookYaw = THREE.MathUtils.clamp((mouseX - lx) / 260, -0.38, 0.38);
      const lookPitch = THREE.MathUtils.clamp((mouseY - (baseY - 24)) / 240, -0.15, 0.18);
      p.rig.update(dt, st, 0, lookYaw, lookPitch);
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(animateFooter);
}

window.addEventListener('DOMContentLoaded', () => {
  const world = new WebsitePetWorld();
  initHeroCrumble((phraseObj) => world.focusHeroPhrase(phraseObj));
  initHeroShowcaseDock(world);
  initSolutionsDemos(world);
  initCustomStudio(world);
  initChromeUiExtras();
  initProblemStagePets(world);
  initFooterPetsStage();
});
