import * as THREE from 'three';
import { PetRig, configurePetStage } from '../../src/pet-rig.js';
import { extractPdfWithPreviews } from '../../src/resume/pdf-parser.js';
import { parseResumeToProfile, scoreJobMatchFast } from '../../src/resume/profile-engine.js';
import {
  loadMobileQuota,
  summarizeMobileQuota,
  consumeMobileCredit,
  activateMobilePack25
} from './mobile-quota.js';
import { fetchLiveAtsJobs, inspectAndPrepareAtsPayload, FALLBACK_SNAPSHOT } from './mobile-ats.js';

const STORAGE_PROFILE_KEY = 'pawplyMobileProfileV1';
const STORAGE_PREFS_KEY = 'pawplyMobilePrefsV1';
const STORAGE_APPLIED_KEY = 'pawplyMobileAppliedV1';

const DEFAULT_PREFS = {
  location: 'Bangalore / Remote',
  workAuth: 'Yes',
  visaSponsorship: 'No',
  noticePeriod: 'Immediate / 2 weeks'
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
    'Senior Full-Stack Engineer (4+ years)',
    'Skills: TypeScript, JavaScript, React, Next.js, Node.js, Python, PostgreSQL, AWS, Docker, GraphQL, Tailwind CSS',
    '- Built real-time web applications serving 120k+ monthly active users and cut p95 latency by 38%.',
    '- Shipped end-to-end automated ATS workflows and REST API integrations cleanly.'
  ].join('\n');
}

// 1. Mini 3D Pet Companion Controller
function initMobilePet() {
  const canvas = document.getElementById('mobile-pet-canvas');
  const bubbleEl = document.getElementById('pet-bubble');
  let rig = null;
  let state = 'idle';
  let bounceTimer = 0;

  try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(92, 92, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
    camera.position.set(0, 1.35, 7.6);
    camera.lookAt(0, 0.9, 0);
    configurePetStage(renderer, scene);

    rig = new PetRig();
    rig.setAppearance('cat', 'ginger', 'glasses', { eyeColor: 'emerald' });
    rig.root.scale.set(0.032, 0.032, 0.032);
    rig.root.position.set(0, 0.12, 0);
    scene.add(rig.root);

    let prev = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.005, (now - prev) / 1000));
      prev = now;
      if (bounceTimer > 0) bounceTimer -= dt;
      const yaw = Math.sin(now * 0.0014) * 0.28;
      rig.root.rotation.y = yaw;
      rig.update(dt, state, 0, yaw * 0.4, 0);
      renderer.render(scene, camera);
    };
    requestAnimationFrame(tick);
  } catch (_) {}

  const coatMap = { cat: 'ginger', bunny: 'mint', corgi: 'corgi', shiba: 'shiba' };
  const hatMap = { cat: 'glasses', bunny: 'leaf', corgi: 'none', shiba: 'none' };

  return {
    setSpecies(sp) {
      if (!rig) return;
      rig.setAppearance(sp, coatMap[sp] || 'ginger', hatMap[sp] || 'none', { eyeColor: 'emerald' });
      rig.triggerSquash?.(0.84, 1.2, 0.84);
    },
    setMood(nextState, msg) {
      state = nextState || 'idle';
      if (nextState === 'celebrate') {
        rig?.triggerSquash?.(0.8, 1.25, 0.8);
        rig?.triggerBark?.(0.45);
      } else if (nextState === 'walk') {
        rig?.triggerSquash?.(0.92, 1.1, 0.92);
      }
      if (bubbleEl && msg) bubbleEl.textContent = msg;
    }
  };
}

// 2. App Boot & State
(async function bootMobileJobApp() {
  const pet = initMobilePet();
  let profile = safeGetJson(STORAGE_PROFILE_KEY, null);
  let prefs = { ...DEFAULT_PREFS, ...safeGetJson(STORAGE_PREFS_KEY, {}) };
  let appliedMap = safeGetJson(STORAGE_APPLIED_KEY, {});
  let jobs = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let runningQueue = false;
  let cancelQueue = false;
  let activeRunningJobId = null;

  const quotaBadge = document.getElementById('quota-badge');
  const dockTitle = document.getElementById('dock-status-title');
  const dockSub = document.getElementById('dock-status-sub');
  const startQueueBtn = document.getElementById('start-queue-btn');
  const stopQueueBtn = document.getElementById('stop-queue-btn');
  const feedStatus = document.getElementById('feed-status');
  const jobListEl = document.getElementById('job-list');
  const paywallModal = document.getElementById('paywall-modal');
  const inspectorModal = document.getElementById('inspector-modal');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorBody = document.getElementById('inspector-body');

  function syncQuotaUi() {
    const q = summarizeMobileQuota(loadMobileQuota());
    quotaBadge.textContent = q.tierLabel;
    quotaBadge.classList.toggle('low', q.remaining <= 1);
    dockTitle.textContent = q.canApply
      ? `${q.remaining} application credit${q.remaining === 1 ? '' : 's'} left`
      : '5/5 Free used — Unlock 100 for ₹25';
    dockSub.textContent = q.paidCredits > 0
      ? `Starter Pack active · ${q.totalApplied} applied`
      : 'First 5 apps free · Then ₹25 for 100';
    startQueueBtn.textContent = runningQueue
      ? 'Applying...'
      : (q.canApply ? `▶ Auto-Apply Queue (${Math.min(5, q.remaining)})` : 'Unlock 100 Apps — ₹25');
  }

  function renderProfileUi() {
    const metaEl = document.getElementById('resume-meta');
    const badgeEl = document.getElementById('resume-badge');
    const skillsEl = document.getElementById('resume-skills');
    if (!profile) {
      metaEl.textContent = 'Upload PDF once — parsed locally in <10ms';
      badgeEl.style.display = 'none';
      skillsEl.textContent = '';
      return;
    }
    metaEl.textContent = `${profile.name} · ${profile.yearsExp || 2}+ yrs · ${profile.email || 'no email parsed'}`;
    badgeEl.style.display = 'inline-flex';
    badgeEl.textContent = `${profile.skills?.length || 0} skills`;
    skillsEl.textContent = '';
    for (const s of (profile.skills || []).slice(0, 8)) {
      const chip = document.createElement('span');
      chip.className = 'skill-chip';
      chip.textContent = s;
      skillsEl.appendChild(chip);
    }
  }

  function computeScoredJobs() {
    const q = searchQuery.trim().toLowerCase();
    return jobs
      .map((j) => {
        const match = profile
          ? scoreJobMatchFast(profile, `${j.description || ''} ${(j.tags || []).join(' ')}`, j.title)
          : { score: 0, matchedSkills: [], missingSkills: [] };
        return { ...j, match };
      })
      .filter((j) => {
        if (q) {
          const hay = `${j.company} ${j.title} ${j.location} ${(j.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (activeFilter === 'match') return j.match.score >= 50;
        if (activeFilter === 'greenhouse') return j.source === 'greenhouse';
        if (activeFilter === 'lever') return j.source === 'lever';
        if (activeFilter === 'remote') return Boolean(j.remote);
        if (activeFilter === 'applied') return Boolean(appliedMap[j.id]);
        return true;
      })
      .sort((a, b) => {
        const appA = appliedMap[a.id] ? 1 : 0;
        const appB = appliedMap[b.id] ? 1 : 0;
        if (appA !== appB) return appA - appB;
        return b.match.score - a.match.score;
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

    const pitchRow = document.createElement('div');
    pitchRow.className = 'kv-row';
    pitchRow.innerHTML = '<div class="kv-label">Tailored Pitch</div><div class="kv-val"></div>';
    pitchRow.querySelector('.kv-val').textContent = packet.coverPitch;
    inspectorBody.appendChild(pitchRow);

    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn-secondary';
    copyBtn.textContent = 'Copy Answers + Pitch';
    copyBtn.onclick = async () => {
      const dump = [
        packet.coverPitch,
        ...packet.mappedAnswers.map((m) => `${m.label}: ${m.answer}`)
      ].join('\n');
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
    openLink.textContent = packet.applyEmail ? 'Send Direct Email ↗' : 'Open Pre-Filled Form ↗';

    actions.append(copyBtn, openLink);
    inspectorBody.appendChild(actions);
    inspectorModal.classList.add('open');
  }

  async function processSingleJob(job, { skipConfirmUi = false } = {}) {
    if (!profile) {
      pet.setMood('idle', 'Upload a PDF or tap Try Demo Profile first!');
      document.getElementById('resume-card').scrollIntoView({ behavior: 'smooth' });
      return { stopped: true, reason: 'no_profile' };
    }

    const credit = consumeMobileCredit();
    syncQuotaUi();
    if (!credit.allowed) {
      pet.setMood('idle', '5/5 Free apps used — unlock 100 for ₹25!');
      paywallModal.classList.add('open');
      return { stopped: true, reason: 'quota_exhausted' };
    }

    activeRunningJobId = job.id;
    renderJobs();
    pet.setMood('walk', `Fetching ${job.company} ATS fields...`);
    await new Promise((r) => setTimeout(r, 550));

    pet.setMood('typing', `Mapping CV to ${job.company}...`);
    const packet = await inspectAndPrepareAtsPayload(job, profile, prefs);
    await new Promise((r) => setTimeout(r, 650));

    appliedMap[job.id] = {
      status: packet.applyEmail ? 'direct_ready' : 'verify_needed',
      at: new Date().toISOString(),
      fieldCount: packet.fieldCount,
      packet
    };
    safeSetJson(STORAGE_APPLIED_KEY, appliedMap);

    activeRunningJobId = null;
    pet.setMood('celebrate', packet.applyEmail
      ? `Mapped ${packet.fieldCount} fields + direct email ✓`
      : `Prepared ${packet.fieldCount} fields for ${job.company} ✓`);
    renderJobs();
    syncQuotaUi();

    if (!skipConfirmUi) openInspector(job, packet);
    return { stopped: false, packet };
  }

  function renderJobs() {
    const list = computeScoredJobs();
    jobListEl.textContent = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'card';
      empty.style.cssText = 'text-align:center;color:var(--muted);font-size:13px;';
      empty.textContent = 'No matching jobs in this filter yet — try "All" or clear search.';
      jobListEl.appendChild(empty);
      return;
    }

    for (const job of list.slice(0, 40)) {
      const card = document.createElement('div');
      card.className = `job-card${activeRunningJobId === job.id ? ' running' : ''}`;
      const record = appliedMap[job.id];

      const meta = document.createElement('div');
      meta.className = 'job-meta';
      meta.innerHTML = `<span>${job.company} · ${job.source.toUpperCase()}</span>`;
      if (profile) {
        const mb = document.createElement('span');
        mb.className = `match-badge${job.match.score < 55 ? ' mid' : ''}`;
        mb.textContent = `${job.match.score}% Match`;
        meta.appendChild(mb);
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'job-title';
      titleEl.textContent = job.title;

      const locEl = document.createElement('div');
      locEl.className = 'job-loc';
      locEl.textContent = `${job.location}${job.match?.matchedSkills?.length ? ` · Matched: ${job.match.matchedSkills.slice(0, 4).join(', ')}` : ''}`;

      const rowActions = document.createElement('div');
      rowActions.className = 'row-between';

      if (record) {
        const tag = document.createElement('span');
        tag.className = `status-tag${record.status === 'verify_needed' ? ' verify' : ''}`;
        tag.textContent = record.status === 'direct_ready'
          ? `Ready (${record.fieldCount} fields ✓)`
          : `1-Tap Submit (${record.fieldCount} mapped)`;

        const viewBtn = document.createElement('button');
        viewBtn.className = 'btn-secondary';
        viewBtn.style.padding = '6px 10px';
        viewBtn.textContent = 'Open / Verify ↗';
        viewBtn.onclick = () => openInspector(job, record.packet);
        rowActions.append(tag, viewBtn);
      } else {
        const applyBtn = document.createElement('button');
        applyBtn.className = 'btn-primary';
        applyBtn.style.padding = '7px 12px';
        applyBtn.textContent = activeRunningJobId === job.id ? 'Processing...' : 'Prepare & Apply';
        applyBtn.disabled = runningQueue;
        applyBtn.onclick = () => processSingleJob(job);

        const linkEl = document.createElement('a');
        linkEl.className = 'btn-secondary';
        linkEl.style.padding = '7px 10px';
        linkEl.href = job.applyUrl;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.textContent = 'View JD';
        rowActions.append(applyBtn, linkEl);
      }

      card.append(meta, titleEl, locEl, rowActions);
      jobListEl.appendChild(card);
    }
  }

  // Event Wiring
  document.getElementById('species-strip').onclick = (e) => {
    const btn = e.target.closest('[data-species]');
    if (!btn) return;
    document.querySelectorAll('[data-species]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    pet.setSpecies(btn.dataset.species);
  };

  const pdfInput = document.getElementById('pdf-upload');
  document.getElementById('upload-pdf-btn').onclick = () => pdfInput.click();
  pdfInput.onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pet.setMood('walk', `Parsing ${file.name}...`);
    try {
      const parsed = await extractPdfWithPreviews(file, 0);
      profile = await parseResumeToProfile(parsed.text || '');
      safeSetJson(STORAGE_PROFILE_KEY, profile);
      renderProfileUi();
      renderJobs();
      pet.setMood('celebrate', `Parsed ${profile.skills.length} skills!`);
    } catch (err) {
      pet.setMood('idle', 'Could not read PDF — try Demo Profile.');
    }
    pdfInput.value = '';
  };

  document.getElementById('demo-cv-btn').onclick = async () => {
    profile = await parseResumeToProfile(createDemoResumeText());
    safeSetJson(STORAGE_PROFILE_KEY, profile);
    renderProfileUi();
    renderJobs();
    pet.setMood('celebrate', `Loaded ${profile.name} · ranked jobs!`);
  };

  document.getElementById('prefs-btn').onclick = () => {
    inspectorTitle.textContent = 'ATS Q&A Defaults';
    inspectorBody.innerHTML = `
      <div class="kv-row"><div class="kv-label">Location / City</div><input id="pref-loc" class="search-bar" style="margin:4px 0 0;" value="${prefs.location.replace(/"/g, '&quot;')}" /></div>
      <div class="kv-row"><div class="kv-label">Work Authorization</div><input id="pref-auth" class="search-bar" style="margin:4px 0 0;" value="${prefs.workAuth.replace(/"/g, '&quot;')}" /></div>
      <div class="kv-row"><div class="kv-label">Notice Period</div><input id="pref-notice" class="search-bar" style="margin:4px 0 0;" value="${prefs.noticePeriod.replace(/"/g, '&quot;')}" /></div>
      <button id="save-prefs-btn" class="btn-primary" style="width:100%;margin-top:12px;">Save Answers</button>
    `;
    document.getElementById('save-prefs-btn').onclick = () => {
      prefs = {
        ...prefs,
        location: document.getElementById('pref-loc').value.trim() || DEFAULT_PREFS.location,
        workAuth: document.getElementById('pref-auth').value.trim() || DEFAULT_PREFS.workAuth,
        noticePeriod: document.getElementById('pref-notice').value.trim() || DEFAULT_PREFS.noticePeriod
      };
      safeSetJson(STORAGE_PREFS_KEY, prefs);
      inspectorModal.classList.remove('open');
      pet.setMood('celebrate', 'Saved ATS defaults ✓');
    };
    inspectorModal.classList.add('open');
  };

  document.getElementById('job-search').oninput = (e) => {
    searchQuery = e.target.value || '';
    renderJobs();
  };

  document.getElementById('filter-tabs').onclick = (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    document.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.filter;
    renderJobs();
  };

  quotaBadge.onclick = () => paywallModal.classList.add('open');
  document.getElementById('close-paywall-btn').onclick = () => paywallModal.classList.remove('open');
  document.getElementById('close-inspector-btn').onclick = () => inspectorModal.classList.remove('open');

  document.getElementById('unlock-25-btn').onclick = () => {
    const res = activateMobilePack25();
    paywallModal.classList.remove('open');
    syncQuotaUi();
    pet.setMood('celebrate', `+100 apps unlocked (${res.summary.remaining} left)!`);
  };

  stopQueueBtn.onclick = () => {
    cancelQueue = true;
    runningQueue = false;
    stopQueueBtn.style.display = 'none';
    syncQuotaUi();
    pet.setMood('idle', 'Paused queue.');
  };

  startQueueBtn.onclick = async () => {
    const q = summarizeMobileQuota(loadMobileQuota());
    if (!q.canApply) {
      paywallModal.classList.add('open');
      return;
    }
    if (!profile) {
      pet.setMood('idle', 'Upload a Resume PDF or tap Try Demo Profile first!');
      document.getElementById('resume-card').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (runningQueue) return;

    runningQueue = true;
    cancelQueue = false;
    stopQueueBtn.style.display = 'inline-flex';
    syncQuotaUi();

    const targets = computeScoredJobs().filter((j) => !appliedMap[j.id]).slice(0, Math.min(10, q.remaining + 1));
    for (const job of targets) {
      if (cancelQueue) break;
      const stepRes = await processSingleJob(job, { skipConfirmUi: true });
      if (stepRes.stopped) break;
      await new Promise((r) => setTimeout(r, 420));
    }

    runningQueue = false;
    stopQueueBtn.style.display = 'none';
    syncQuotaUi();
    renderJobs();
  };

  // Initial Hydrate: render starter board immediately, then seamlessly swap in live ATS feed
  jobs = FALLBACK_SNAPSHOT;
  feedStatus.textContent = 'Syncing live ATS boards...';
  renderProfileUi();
  syncQuotaUi();
  renderJobs();

  const feed = await fetchLiveAtsJobs();
  jobs = feed.jobs || FALLBACK_SNAPSHOT;
  feedStatus.textContent = feed.sourceMode === 'offline_cache'
    ? `${jobs.length} cached boards`
    : `${jobs.length} live ATS jobs`;
  renderJobs();
})();
