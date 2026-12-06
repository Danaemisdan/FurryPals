import * as THREE from 'three';
import { PetRig, configurePetStage } from '../../src/pet-rig.js';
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
  FALLBACK_SNAPSHOT
} from './mobile-ats.js';

const STORAGE_PROFILE_KEY = 'pawplyMobileProfileV2';
const STORAGE_PREFS_KEY = 'pawplyMobilePrefsV2';
const STORAGE_APPLIED_KEY = 'pawplyMobileAppliedV2';

const DEFAULT_PREFS = {
  location: 'India / Bengaluru',
  workMode: 'any',
  roleFocus: ['full-stack software engineer'],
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
  if (skills.has('react') || skills.has('next.js') || skills.has('vue') || skills.has('angular')) {
    picked.push('frontend react typescript');
  }
  if (skills.has('node.js') || skills.has('python') || skills.has('go') || skills.has('java')) {
    picked.push('backend api python node');
  }
  if (skills.has('pytorch') || skills.has('tensorflow') || skills.has('llm') || skills.has('machine learning')) {
    picked.push('ai machine learning llm');
  }
  if (skills.has('react native') || skills.has('flutter') || skills.has('swift') || skills.has('kotlin')) {
    picked.push('mobile ios android flutter');
  }
  if (skills.has('figma') || skills.has('product management')) {
    picked.push('product design figma');
  }
  if (picked.length === 0) picked.push('full-stack software engineer');
  else if (picked.length >= 2) picked.unshift('full-stack software engineer');
  return [...new Set(picked)].slice(0, 3);
}

// 1. Free-Roaming Full-Viewport 3D Screen Pet (Zero Box Frame!)
class FloatingScreenPet {
  constructor() {
    this.canvas = document.getElementById('mobile-pet-canvas');
    this.hitbox = document.getElementById('pet-hitbox');
    this.bubble = document.getElementById('pet-bubble');

    this.state = 'idle';
    this.anchorEl = null;
    this.anchorRelX = 0.84;
    this.anchorOffsetY = 2;
    this.pos = { x: window.innerWidth * 0.78, y: 170 };
    this.target = { x: window.innerWidth * 0.78, y: 170 };
    this.facingYaw = -0.25;
    this.stageSize = { w: window.innerWidth || 390, h: window.innerHeight || 844 };

    this.coatMap = { cat: 'ginger', bunny: 'mint', corgi: 'corgi', shiba: 'shiba' };
    this.hatMap = { cat: 'glasses', bunny: 'leaf', corgi: 'none', shiba: 'none' };

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(34, 0.5, 1, 3000);
      configurePetStage(this.renderer, this.scene);

      this.rig = new PetRig();
      this.rig.setAppearance('cat', 'ginger', 'glasses', { eyeColor: 'emerald' });
      this.scene.add(this.rig.root);

      this.updateViewport();
      window.addEventListener('resize', () => this.updateViewport(), { passive: true });

      this.hitbox.addEventListener('click', () => {
        this.rig?.triggerSquash?.(0.8, 1.24, 0.8);
        this.rig?.triggerBark?.(0.5);
      });

      this._animate();
    } catch (_) {
      this.rig = null;
    }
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
      const s = w < 640 ? 1.42 : 1.72;
      this.rig.root.scale.set(s, s, s);
    }
  }

  screenToWorld(sx, sy) {
    const { w, h } = this.stageSize;
    const halfH = h / 2;
    const halfW = w / 2;
    return {
      x: ((sx / w) * 2 - 1) * halfW,
      y: (1 - (sy / h) * 2) * halfH
    };
  }

  setSpecies(sp) {
    if (!this.rig) return;
    this.rig.setAppearance(sp, this.coatMap[sp] || 'ginger', this.hatMap[sp] || 'none', { eyeColor: 'emerald' });
    this.rig.triggerSquash?.(0.84, 1.2, 0.84);
  }

  setMood(nextState, msg) {
    this.state = nextState || 'idle';
    if (nextState === 'celebrate') {
      this.rig?.triggerSquash?.(0.78, 1.28, 0.78);
      this.rig?.triggerBark?.(0.5);
    } else if (nextState === 'walk') {
      this.rig?.triggerSquash?.(0.92, 1.1, 0.92);
    }
    if (this.bubble && msg) {
      this.bubble.textContent = msg;
    }
  }

  anchorToElement(el, relX = 0.84, offsetY = 2) {
    this.anchorEl = el || null;
    this.anchorRelX = relX;
    this.anchorOffsetY = offsetY;
    const goal = this._computeTargetPoint();
    if (goal) this.target = goal;
  }

  _computeTargetPoint() {
    const { w, h } = this.stageSize;
    if (this.anchorEl && this.anchorEl.isConnected) {
      const r = this.anchorEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const px = Math.max(44, Math.min(w - 44, r.left + r.width * this.anchorRelX));
        const py = Math.max(106, Math.min(h - 108, r.top + this.anchorOffsetY));
        return { x: px, y: py };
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

      const goal = this._computeTargetPoint();
      this.target.x = goal.x;
      this.target.y = goal.y;

      const dx = this.target.x - this.pos.x;
      const dy = this.target.y - this.pos.y;
      const dist = Math.hypot(dx, dy);

      const followRate = Math.min(1, dt * 8.5);
      this.pos.x += dx * followRate;
      this.pos.y += dy * followRate;

      let animState = this.state;
      let speedNorm = 0;
      if (dist > 6) {
        animState = 'walk';
        speedNorm = Math.min(1, dist / 60);
        if (Math.abs(dx) > 2) {
          this.facingYaw = dx > 0 ? 0.55 : -0.55;
        }
      } else {
        this.facingYaw += (0 - this.facingYaw) * Math.min(1, dt * 6);
      }

      const worldPos = this.screenToWorld(this.pos.x, this.pos.y);
      this.rig.root.position.set(worldPos.x, worldPos.y, 0);
      const idleLook = Math.sin(now * 0.0015) * 0.14;
      this.rig.root.rotation.y = dist > 6 ? this.facingYaw : idleLook;
      this.rig.update(dt, animState, speedNorm, idleLook * 0.5, 0);

      // Keep clickable hitbox & bubble anchored directly above the pet's head
      if (this.hitbox) {
        this.hitbox.style.left = `${Math.round(this.pos.x)}px`;
        this.hitbox.style.top = `${Math.round(this.pos.y)}px`;
      }
      if (this.bubble) {
        const bw = this.bubble.offsetWidth || 168;
        const bh = this.bubble.offsetHeight || 34;
        const bx = Math.max(10, Math.min(curW - bw - 10, this.pos.x - bw / 2));
        const by = Math.max(46, this.pos.y - 62 - bh);
        this.bubble.style.left = `${Math.round(bx)}px`;
        this.bubble.style.top = `${Math.round(by)}px`;
      }

      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }
}

// 2. App State & Guided 4-Step Flow
(async function bootGuidedMobileApp() {
  const pet = new FloatingScreenPet();

  let profile = safeGetJson(STORAGE_PROFILE_KEY, null);
  let prefs = { ...DEFAULT_PREFS, ...safeGetJson(STORAGE_PREFS_KEY, {}) };
  let appliedMap = safeGetJson(STORAGE_APPLIED_KEY, {});
  let jobs = FALLBACK_SNAPSHOT.slice();
  let currentStep = (profile && prefs.onboardingDone) ? 4 : 1;
  let feedView = 'priority'; // 'priority' | 'applied'
  let runningApply = false;
  let stopRequested = false;
  let activeRunningJobId = null;

  const quotaBadge = document.getElementById('quota-badge');
  const resetFlowBtn = document.getElementById('reset-flow-btn');
  const stepEls = {
    1: document.getElementById('step-1'),
    2: document.getElementById('step-2'),
    3: document.getElementById('step-3'),
    4: document.getElementById('step-4')
  };
  const bottomDock = document.getElementById('bottom-apply-dock');
  const mainApplyBtn = document.getElementById('main-apply-btn');
  const dockCaption = document.getElementById('dock-caption');
  const paywallModal = document.getElementById('paywall-modal');
  const inspectorModal = document.getElementById('inspector-modal');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorBody = document.getElementById('inspector-body');

  function getPriorityJobs() {
    return jobs
      .map((j) => ({ ...j, match: scoreMobileJobPriority(j, profile, prefs) }))
      .sort((a, b) => b.match.score - a.match.score);
  }

  function syncQuotaUi() {
    const q = summarizeMobileQuota(loadMobileQuota());
    quotaBadge.textContent = q.paidCredits > 0 ? `${q.remaining} Left` : `${q.freeRemaining}/5 Free`;
    quotaBadge.classList.toggle('low', q.remaining <= 1);

    if (runningApply) {
      const doneInTrial = Math.min(5, q.freeUsed || 0);
      mainApplyBtn.className = 'apply-now-hero-btn running';
      mainApplyBtn.textContent = `Applying (${doneInTrial}/5)... Tap to Pause`;
      dockCaption.textContent = 'Watch your pet apply 1-by-1 · Stops cleanly after 5 free';
    } else if (!q.canApply) {
      mainApplyBtn.className = 'apply-now-hero-btn paywall';
      mainApplyBtn.textContent = 'Unlock 100 Applications — ₹25';
      dockCaption.textContent = '5/5 free trial applications used · Starter Pack unlocks 100 more';
    } else {
      mainApplyBtn.className = 'apply-now-hero-btn';
      mainApplyBtn.textContent = q.paidCredits > 0
        ? `Apply Now (${q.remaining} Credits Left)`
        : `Apply Now (${q.freeRemaining} Free Left)`;
      dockCaption.textContent = q.paidCredits > 0
        ? `Starter Pack active · ${q.totalApplied} total applied`
        : 'Your pet will apply 1-by-1 for 5 jobs free, then pause for ₹25 upgrade';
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
      pet.setMood('idle', 'Upload or try demo resume first!');
      return;
    }
    currentStep = stepNum;
    Object.entries(stepEls).forEach(([k, el]) => {
      el.style.display = Number(k) === currentStep ? 'block' : 'none';
    });
    bottomDock.classList.toggle('visible', currentStep === 4);
    renderStepper();

    if (currentStep === 1) {
      renderProfileStep();
      pet.setMood('idle', bubbleMsg || (profile ? `Parsed ${profile.name}! Ready for Step 2.` : 'Drop your resume PDF here!'));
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

  // Step 1: Resume UI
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
    document.getElementById('parsed-name').textContent = `${profile.name} (${profile.yearsExp || 2}+ yrs exp)`;
    document.getElementById('parsed-headline').textContent = `${profile.headline || 'Ready to match'} · ${profile.email || 'Contact parsed'}`;
    const skillsBox = document.getElementById('parsed-skills');
    skillsBox.textContent = '';
    for (const s of (profile.skills || []).slice(0, 10)) {
      const sp = document.createElement('span');
      sp.className = 'skill-chip';
      sp.textContent = s;
      skillsBox.appendChild(sp);
    }
  }

  async function applyParsedProfile(rawText, label) {
    pet.setMood('walk', 'Parsing resume...');
    profile = await parseResumeToProfile(rawText);
    prefs.roleFocus = suggestFocusFromProfile(profile);
    safeSetJson(STORAGE_PROFILE_KEY, profile);
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    renderProfileStep();
    pet.setMood('celebrate', `Parsed ${profile.skills.length} skills from ${label}!`);
  }

  // Step 2: Location UI
  function updateLocationPreview() {
    const locVal = document.getElementById('location-input').value.trim() || prefs.location;
    prefs.location = locVal;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    let exactCount = 0;
    let broadCount = 0;
    for (const j of jobs) {
      const geo = doesJobMatchLocation(j, locVal);
      if (geo.exact) exactCount++;
      if (geo.exact || geo.country || geo.globalRemote) broadCount++;
    }
    const cityLabel = locVal.split(',')[0].trim();
    document.getElementById('location-preview').textContent = exactCount > 0
      ? `${exactCount} live jobs in ${cityLabel} · ${broadCount} total w/ region & worldwide remote`
      : `${broadCount} live regional & worldwide remote roles for "${locVal}"`;
    document.querySelectorAll('#location-presets .choice-chip').forEach((b) => {
      b.classList.toggle('selected', b.dataset.loc.toLowerCase() === locVal.toLowerCase());
    });
  }

  function renderLocationStep() {
    const inp = document.getElementById('location-input');
    inp.value = prefs.location || DEFAULT_PREFS.location;
    updateLocationPreview();
  }

  // Step 3: Preferences UI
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

  // Step 4: Priority Jobs Showcase
  function renderPriorityJobs() {
    document.getElementById('summary-title').textContent = `${profile?.name || 'Your'} Priority Matches`;
    const modeLabel = { any: 'Any Setup', remote: 'Remote Only', hybrid: 'Hybrid', onsite: 'On-site' }[prefs.workMode || 'any'];
    document.getElementById('summary-meta').textContent = `${prefs.location} · ${modeLabel}`;

    const scored = getPriorityJobs();
    const appliedList = scored.filter((j) => Boolean(appliedMap[j.id]));
    const cityList = scored.filter((j) => j.match?.exactCityMatch || j.match?.locationMatched);
    const visible = feedView === 'applied' ? appliedList : (feedView === 'city' ? cityList : scored);

    const cityBtn = document.querySelector('[data-view="city"]');
    if (cityBtn) cityBtn.textContent = `Near You (${cityList.length})`;
    document.querySelector('[data-view="applied"]').textContent = `Applied (${appliedList.length})`;
    document.getElementById('priority-heading').textContent = feedView === 'applied'
      ? `Applied Jobs (${appliedList.length})`
      : (feedView === 'city' ? `In Your Region (${cityList.length})` : `Top ${Math.min(visible.length, 30)} Priority Matches`);

    const listEl = document.getElementById('job-list');
    listEl.textContent = '';

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'job-card';
      empty.style.cssText = 'text-align:center;color:var(--muted);font-size:13px;';
      empty.textContent = feedView === 'applied'
        ? 'No applications yet — tap "Apply Now" below and watch your pet apply!'
        : 'No jobs in this filter right now — tap Edit Filters to broaden location.';
      listEl.appendChild(empty);
      return;
    }

    visible.slice(0, 30).forEach((job, idx) => {
      const record = appliedMap[job.id];
      const isRunning = activeRunningJobId === job.id;
      const card = document.createElement('div');
      card.className = `job-card${idx < 5 && !record ? ' priority-top' : ''}${isRunning ? ' running' : ''}${record ? ' applied-done' : ''}`;
      card.dataset.jobId = job.id;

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

      const row = document.createElement('div');
      row.className = 'row-between';

      if (isRunning) {
        const tag = document.createElement('span');
        tag.className = 'status-tag running';
        tag.textContent = '🐾 Pet applying right now...';
        row.appendChild(tag);
      } else if (record) {
        const tag = document.createElement('span');
        tag.className = 'status-tag';
        tag.textContent = `Applied ✓ (${record.fieldCount} fields)`;
        const inspectBtn = document.createElement('button');
        inspectBtn.className = 'mini-chip';
        inspectBtn.textContent = 'View Submission ↗';
        inspectBtn.onclick = () => openInspector(job, record.packet);
        row.append(tag, inspectBtn);
      } else {
        const queuedHint = document.createElement('span');
        queuedHint.style.cssText = 'font-size:11.5px;color:var(--muted);font-weight:600;';
        queuedHint.textContent = idx < 5 ? 'Queued for free trial' : 'Ready in queue';
        const jdLink = document.createElement('a');
        jdLink.className = 'mini-chip';
        jdLink.href = job.applyUrl;
        jdLink.target = '_blank';
        jdLink.rel = 'noopener noreferrer';
        jdLink.textContent = 'View JD ↗';
        row.append(queuedHint, jdLink);
      }

      card.append(meta, title, loc, row);
      listEl.appendChild(card);
    });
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
      : job.applyUrl;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.textContent = packet.applyEmail ? 'Email Recruiter ↗' : 'Open Hosted Form ↗';
    actions.append(copyBtn, openLink);
    inspectorBody.appendChild(actions);
    inspectorModal.classList.add('open');
  }

  // Pet 1-by-1 Auto-Apply Engine (5 Free -> Pay ₹25 for 100)
  async function runOneByOneAutoApply() {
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
        status: packet.applyEmail ? 'direct_ready' : 'submitted_queued',
        at: new Date().toISOString(),
        fieldCount: packet.fieldCount,
        packet
      };
      safeSetJson(STORAGE_APPLIED_KEY, appliedMap);
      batchApplied++;

      const afterSummary = credit.summary;
      pet.setMood('celebrate', afterSummary.freeRemaining === 0 && afterSummary.paidCredits === 0
        ? `Done 5/5 free! Want 100 more?`
        : `Applied to ${job.company}! (${afterSummary.remaining} left)`);

      activeRunningJobId = null;
      renderPriorityJobs();
      syncQuotaUi();

      // If free trial just finished its 5th application, stop right here and open paywall!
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

  // Wire Stepper Tabs & Reset
  document.getElementById('stepper').onclick = (e) => {
    const tab = e.target.closest('.step-tab');
    if (!tab) return;
    const targetStep = Number(tab.dataset.step);
    if (targetStep <= currentStep || (profile && targetStep <= 4)) {
      goToStep(targetStep);
    } else {
      pet.setMood('idle', 'Finish Step 1 (Resume) first!');
    }
  };

  resetFlowBtn.onclick = () => {
    runningApply = false;
    stopRequested = true;
    prefs.onboardingDone = false;
    safeSetJson(STORAGE_PREFS_KEY, prefs);
    goToStep(1, 'Fresh start! Upload your resume PDF.');
  };

  // Wire Pet Switcher
  document.getElementById('species-strip').onclick = (e) => {
    const btn = e.target.closest('[data-species]');
    if (!btn) return;
    document.querySelectorAll('#species-strip [data-species]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    pet.setSpecies(btn.dataset.species);
  };

  // Wire Step 1 (Upload PDF / Demo / Paste)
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
    if (txt.length < 20) {
      pet.setMood('idle', 'Paste a bit more resume text first!');
      return;
    }
    await applyParsedProfile(txt, 'Pasted Resume');
    document.getElementById('paste-box').style.display = 'none';
  };

  document.getElementById('to-step-2-btn').onclick = () => goToStep(2);

  // Wire Step 2 (Location)
  document.getElementById('location-input').oninput = () => updateLocationPreview();
  document.getElementById('location-presets').onclick = (e) => {
    const chip = e.target.closest('[data-loc]');
    if (!chip) return;
    document.getElementById('location-input').value = chip.dataset.loc;
    updateLocationPreview();
    pet.setMood('celebrate', `Targeting ${chip.dataset.loc}!`);
  };
  document.getElementById('back-to-1-btn').onclick = () => goToStep(1);
  document.getElementById('to-step-3-btn').onclick = () => goToStep(3);

  // Wire Step 3 (Preferences)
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

  // Wire Step 4 (Priority Feed & Main Apply Now)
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

  // Wire Modals
  quotaBadge.onclick = () => paywallModal.classList.add('open');
  document.getElementById('close-paywall-btn').onclick = () => paywallModal.classList.remove('open');
  document.getElementById('close-inspector-btn').onclick = () => inspectorModal.classList.remove('open');
  document.getElementById('unlock-25-btn').onclick = () => {
    const res = activateMobilePack25();
    paywallModal.classList.remove('open');
    syncQuotaUi();
    pet.setMood('celebrate', `+100 apps unlocked (${res.summary.remaining} ready)!`);
  };

  // Boot & Fetch Live ATS Jobs in Background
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
