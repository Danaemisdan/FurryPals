import * as THREE from 'three';
import {
  DEFAULT_SETTINGS,
  COAT_PALETTES,
  SPECIES_OPTIONS,
  getCoatsForSpecies,
  getHatsForSpecies,
  sanitizeCustomizationForSpecies
} from './config.js';
import { PetRig, configurePetStage } from './pet-rig.js';
import { getAIStatus, warmupTinyLLM } from './ai/ai-brain.js';
import { extractTextFromPdfFile } from './resume/pdf-parser.js';
import { parseResumeToProfile, scoreJobMatch, roastAndImproveResume } from './resume/profile-engine.js';

let settings = { ...DEFAULT_SETTINGS };
let masterProfile = null;

// --- Tab Navigation ---
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`)?.classList.add('active');
  });
});

// --- Live 3D Pet Preview ---
const canvas = document.getElementById('preview-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(320, 136, false);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 320 / 136, 1, 500);
camera.position.set(0, 23, 94);
camera.lookAt(0, 18, 0);

configurePetStage(renderer, scene);

const previewRig = new PetRig();
scene.add(previewRig.root);
scene.add(previewRig.shadowMesh);
previewRig.shadowMesh.position.set(0, 0, 0);

let previewHopY = 0;
let previewHopVel = 0;
canvas.style.cursor = 'pointer';
canvas.onclick = () => {
  previewHopVel = 98;
  previewRig.triggerSquash(0.84, 1.22, 0.84);
  previewRig.triggerBark(0.45);
};

let lastTime = performance.now();
function animatePreview(now) {
  requestAnimationFrame(animatePreview);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (previewHopY > 0 || previewHopVel !== 0) {
    previewHopVel -= 380 * dt;
    previewHopY += previewHopVel * dt;
    if (previewHopY <= 0) {
      previewHopY = 0;
      previewHopVel = 0;
      previewRig.triggerSquash(1.2, 0.8, 1.2);
    }
  }
  previewRig.root.position.y = previewHopY;
  const s = Math.max(0.5, 1 - previewHopY / 45);
  previewRig.shadowMesh.scale.set(s, s, 1);
  previewRig.root.rotation.y = Math.sin(now * 0.0018) * 0.55;
  previewRig.update(dt, previewHopY > 0 ? 'jump' : (settings.mode === 'parkour' ? 'walk' : 'idle'), 0, 0);
  renderer.render(scene, camera);
}
requestAnimationFrame(animatePreview);

function setPetStatus(text) {
  document.getElementById('pet-status').textContent = text;
}

async function saveAndBroadcast() {
  await chrome.storage.local.set({ pawplySettings: settings });
  previewRig.setAppearance(settings.species, settings.coat, settings.hat);
  previewRig.triggerSquash(1.16, 0.84, 1.16);
  renderPetUI();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, {
        type: 'PAWPLY_UPDATE_SETTINGS',
        payload: settings
      }).catch(() => {});
    }
  } catch (_) {}
}

function renderPetUI() {
  const toggleBtn = document.getElementById('toggle-enabled');
  toggleBtn.textContent = settings.enabled ? 'Visible' : 'Hidden';
  toggleBtn.classList.toggle('on', settings.enabled);

  const speciesRow = document.getElementById('species-row');
  speciesRow.innerHTML = '';
  for (const sp of SPECIES_OPTIONS) {
    const btn = document.createElement('button');
    btn.className = `pill ${settings.species === sp.id ? 'active' : ''}`;
    btn.textContent = sp.label;
    btn.onclick = () => {
      Object.assign(settings, sanitizeCustomizationForSpecies({ ...settings, species: sp.id }));
      saveAndBroadcast();
    };
    speciesRow.appendChild(btn);
  }

  Object.assign(settings, sanitizeCustomizationForSpecies(settings));
  const coatRow = document.getElementById('coat-row');
  coatRow.innerHTML = '';
  document.getElementById('coat-name').textContent = COAT_PALETTES[settings.coat]?.label || '';
  for (const [id, pal] of getCoatsForSpecies(settings.species)) {
    const btn = document.createElement('button');
    btn.className = `swatch ${settings.coat === id ? 'active' : ''}`;
    btn.style.background = pal.swatch;
    btn.title = pal.label;
    btn.onclick = () => {
      settings.coat = id;
      saveAndBroadcast();
    };
    coatRow.appendChild(btn);
  }

  const hatRow = document.getElementById('hat-row');
  hatRow.innerHTML = '';
  for (const h of getHatsForSpecies(settings.species)) {
    const btn = document.createElement('button');
    btn.className = `pill ${settings.hat === h.id ? 'active' : ''}`;
    btn.textContent = h.label;
    btn.onclick = () => {
      settings.hat = h.id;
      saveAndBroadcast();
    };
    hatRow.appendChild(btn);
  }

  document.querySelectorAll('#mode-row .pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === settings.mode);
  });

  document.getElementById('size-slider').value = String(settings.size);
  document.getElementById('auto-dodge').checked = Boolean(settings.autoDodge);
}

async function refreshPortalPermissionUI() {
  const hasAll = await chrome.permissions.contains({ origins: ['<all_urls>'] }).catch(() => false);
  const badge = document.getElementById('portal-perm-badge');
  const btn = document.getElementById('enable-cross-tab-btn');
  if (hasAll) {
    badge.textContent = 'Cross-Tab ON';
    btn.textContent = settings.followAcrossTabs ? 'Portal Hopping: ON (Click to Pause)' : 'Portal Hopping: Paused (Click to Resume)';
  } else {
    badge.textContent = '1-Tab Mode';
    btn.textContent = 'Enable Tab-to-Tab Portal Hopping';
  }
}

async function refreshAIStatusUI() {
  const info = await getAIStatus();
  const pill = document.getElementById('ai-pill');
  const desc = document.getElementById('ai-engine-desc');
  const loadBtn = document.getElementById('load-llm-btn');
  const progWrap = document.getElementById('llm-progress-wrap');
  const progFill = document.getElementById('llm-progress-fill');

  pill.textContent = info.engine === 'gemini-nano'
    ? 'Gemini Nano'
    : info.engine === 'tiny-llm'
      ? 'SmolLM2 Ready'
      : info.engine === 'downloading'
        ? `Loading ${info.offscreen.progress}%`
        : 'Offline AI';

  desc.textContent = `Active: ${info.label}`;

  if (info.offscreen.state === 'downloading') {
    progWrap.style.display = 'block';
    progFill.style.width = `${info.offscreen.progress || 5}%`;
    loadBtn.disabled = true;
    loadBtn.textContent = `Downloading Mini-LLM (${info.offscreen.progress}%)...`;
  } else if (info.offscreen.state === 'ready') {
    progWrap.style.display = 'none';
    loadBtn.disabled = true;
    loadBtn.textContent = 'Embedded Mini-LLM Active ✓';
  } else {
    progWrap.style.display = 'none';
    loadBtn.disabled = false;
    loadBtn.textContent = 'Load Embedded Mini-LLM (SmolLM2-135M)';
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'PAWPLY_LLM_STATUS') {
    refreshAIStatusUI();
  }
});

// --- Pet Tab Controls ---
document.getElementById('toggle-enabled').onclick = () => {
  settings.enabled = !settings.enabled;
  saveAndBroadcast();
};

document.querySelectorAll('#mode-row .pill').forEach((btn) => {
  btn.onclick = () => {
    settings.mode = btn.dataset.mode;
    saveAndBroadcast();
  };
});

document.getElementById('size-slider').oninput = (e) => {
  settings.size = parseFloat(e.target.value);
  saveAndBroadcast();
};

document.getElementById('auto-dodge').onchange = (e) => {
  settings.autoDodge = e.target.checked;
  saveAndBroadcast();
};

document.getElementById('jump-out-btn').onclick = async () => {
  settings.enabled = true;
  await saveAndBroadcast();
  const res = await chrome.runtime.sendMessage({ type: 'PAWPLY_INJECT_ACTIVE_TAB' });
  if (res?.ok) {
    setPetStatus('Pet leaped out of the Side Panel portal!');
  } else if (res?.reason === 'demo-loading') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'PAWPLY_PORTAL_ENTER',
        payload: { side: 'right', yRatio: 0.54, text: 'popped out!' }
      }).catch(() => {});
      setPetStatus('Pet leaped onto Job Playground!');
    }
  } else if (res?.reason === 'restricted-tab') {
    setPetStatus('Chrome blocks chrome:// pages — switch to any site or Job Playground!');
  } else {
    setPetStatus('Could not drop on this tab — try any normal website.');
  }
};

document.getElementById('ai-quip-btn').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  await chrome.runtime.sendMessage({ type: 'PAWPLY_INJECT_ACTIVE_TAB' }).catch(() => {});
  await chrome.tabs.sendMessage(tab.id, {
    type: 'PAWPLY_ACTION',
    action: 'SAY_AI_QUIP'
  }).catch(() => {});
  setPetStatus('Asked local AI brain for a reaction!');
};

document.getElementById('enable-cross-tab-btn').onclick = async () => {
  const hasAll = await chrome.permissions.contains({ origins: ['<all_urls>'] }).catch(() => false);
  if (!hasAll) {
    const granted = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
    if (granted) {
      settings.followAcrossTabs = true;
      await saveAndBroadcast();
      setPetStatus('Portal hopping enabled across all tabs!');
      await chrome.runtime.sendMessage({ type: 'PAWPLY_INJECT_ACTIVE_TAB' }).catch(() => {});
    } else {
      setPetStatus('Permission declined — click "Jump Out of Panel" per tab instead.');
    }
  } else {
    settings.followAcrossTabs = !settings.followAcrossTabs;
    await saveAndBroadcast();
    setPetStatus(settings.followAcrossTabs ? 'Tab-to-Tab Portal Hopping resumed!' : 'Portal Hopping paused.');
  }
  refreshPortalPermissionUI();
};

document.getElementById('load-llm-btn').onclick = async () => {
  setPetStatus('Starting embedded SmolLM2-135M download into browser cache...');
  refreshAIStatusUI();
  const res = await warmupTinyLLM();
  await refreshAIStatusUI();
  if (res?.ok) {
    setPetStatus('Embedded Mini-LLM loaded and cached locally!');
  } else {
    setPetStatus(`Mini-LLM load error: ${res?.error || 'check network'}`);
  }
};

// --- Resume Tab Controls ---
function renderProfileCard(profile) {
  masterProfile = profile;
  const card = document.getElementById('profile-card');
  card.style.display = profile ? 'block' : 'none';
  if (!profile) return;

  document.getElementById('profile-headline').textContent = `${profile.name} — ${profile.headline}`;
  const skillsEl = document.getElementById('profile-skills');
  skillsEl.innerHTML = '';
  for (const s of (profile.skills || []).slice(0, 16)) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = s;
    skillsEl.appendChild(chip);
  }
  document.getElementById('profile-json-editor').value = JSON.stringify(profile, null, 2);
}

async function ingestResumeText(rawText, label) {
  const status = document.getElementById('resume-status');
  status.textContent = `Parsing ${label} with local AI...`;
  const profile = await parseResumeToProfile(rawText);
  await chrome.storage.local.set({ pawplyProfile: profile });
  renderProfileCard(profile);
  status.textContent = `Parsed ${label} (${profile.skills.length} skills found)!`;
}

const pdfInput = document.getElementById('pdf-input');
const dropzone = document.getElementById('pdf-dropzone');

pdfInput.onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  document.getElementById('resume-status').textContent = 'Extracting text from PDF locally...';
  try {
    const { pageCount, text } = await extractTextFromPdfFile(file);
    await ingestResumeText(text, `${file.name} (${pageCount}p)`);
  } catch (err) {
    document.getElementById('resume-status').textContent = `PDF parse failed: ${err?.message || 'invalid PDF'}`;
  }
};

dropzone.ondragover = (e) => { e.preventDefault(); dropzone.style.borderColor = '#ff6284'; };
dropzone.ondragleave = () => { dropzone.style.borderColor = ''; };
dropzone.ondrop = async (e) => {
  e.preventDefault();
  dropzone.style.borderColor = '';
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type === 'application/pdf') {
    const { pageCount, text } = await extractTextFromPdfFile(file);
    await ingestResumeText(text, `${file.name} (${pageCount}p)`);
  }
};

document.getElementById('sample-resume-btn').onclick = async () => {
  const sample = [
    'Alex Verma | alex.verma@example.com | github.com/alexverma | linkedin.com/in/alexverma',
    'Full-Stack & Product Engineer building React, TypeScript, Node.js, PostgreSQL, and Three.js apps.',
    '• Built analytics dashboard in React & TypeScript cutting load time by 42% for 15k users.',
    '• Designed REST APIs with Node.js, Express, and Redis handling 3x traffic spikes.',
    '• Hardworking team player passionate about building scalable web apps with Docker and AWS.'
  ].join('\n');
  await ingestResumeText(sample, 'Sample Resume');
};

document.getElementById('save-json-btn').onclick = async () => {
  try {
    const parsed = JSON.parse(document.getElementById('profile-json-editor').value);
    await chrome.storage.local.set({ pawplyProfile: parsed });
    renderProfileCard(parsed);
    document.getElementById('resume-status').textContent = 'Saved edited Master Profile JSON!';
  } catch (err) {
    document.getElementById('resume-status').textContent = `Invalid JSON: ${err.message}`;
  }
};

document.getElementById('roast-btn').onclick = async () => {
  if (!masterProfile) return;
  const roast = await roastAndImproveResume(masterProfile);
  const card = document.getElementById('roast-card');
  card.style.display = 'block';
  document.getElementById('roast-quips').textContent = `"${roast.quips[0]}"`;
  const list = document.getElementById('roast-issues');
  list.innerHTML = '';
  for (const item of roast.issues) {
    const li = document.createElement('li');
    li.textContent = item;
    list.appendChild(li);
  }
  const rw = document.getElementById('roast-rewrite');
  if (roast.improvedBullet) {
    rw.style.display = 'block';
    rw.textContent = '';
    const title = document.createElement('b');
    title.textContent = `AI Rewrite (${roast.improvedBullet.source}):`;
    rw.appendChild(title);
    rw.appendChild(document.createElement('br'));
    rw.appendChild(document.createTextNode(roast.improvedBullet.rewritten));
  } else {
    rw.style.display = 'none';
  }
};

// --- Match Tab Controls ---
document.getElementById('scan-jd-btn').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  await chrome.runtime.sendMessage({ type: 'PAWPLY_INJECT_ACTIVE_TAB' }).catch(() => {});
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'PAWPLY_EXTRACT_PAGE_TEXT' });
    if (res?.text) {
      document.getElementById('jd-textarea').value = `${res.title}\n\n${res.text}`;
      document.getElementById('score-jd-btn').click();
    }
  } catch (_) {
    document.getElementById('jd-textarea').placeholder = 'Could not read this tab — paste the JD text manually!';
  }
};

document.getElementById('score-jd-btn').onclick = async () => {
  const jdText = document.getElementById('jd-textarea').value;
  if (!masterProfile) {
    document.getElementById('match-result-card').style.display = 'block';
    document.getElementById('match-verdict').textContent = 'Upload or load a Resume in the Resume tab first!';
    document.getElementById('match-score-num').textContent = '--';
    return;
  }
  const result = await scoreJobMatch(masterProfile, jdText);
  const card = document.getElementById('match-result-card');
  card.style.display = 'block';
  document.getElementById('match-score-num').textContent = `${result.score}%`;
  document.getElementById('match-verdict').textContent = result.verdict;

  const matchedEl = document.getElementById('matched-chips');
  matchedEl.innerHTML = '';
  for (const s of result.matchedSkills) {
    const c = document.createElement('span');
    c.className = 'chip green';
    c.textContent = s;
    matchedEl.appendChild(c);
  }
  if (!result.matchedSkills.length) matchedEl.textContent = 'No exact keyword matches yet';

  const missingEl = document.getElementById('missing-chips');
  missingEl.innerHTML = '';
  for (const s of result.missingSkills) {
    const c = document.createElement('span');
    c.className = 'chip amber';
    c.textContent = s;
    missingEl.appendChild(c);
  }
  if (!result.missingSkills.length) missingEl.textContent = 'None detected!';

  const tipsEl = document.getElementById('match-tips');
  tipsEl.innerHTML = '';
  for (const tip of result.suggestions) {
    const li = document.createElement('li');
    li.textContent = tip;
    tipsEl.appendChild(li);
  }
};

// --- More Tab ---
document.getElementById('open-demo-btn').onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('demo.html') });
};

// --- Init ---
(async () => {
  const stored = await chrome.storage.local.get(['pawplySettings', 'pawplyProfile']);
  if (stored?.pawplySettings && stored.pawplySettings.settingsVersion === DEFAULT_SETTINGS.settingsVersion) {
    settings = { ...DEFAULT_SETTINGS, ...stored.pawplySettings };
  } else {
    settings = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}), mode: 'parkour', settingsVersion: DEFAULT_SETTINGS.settingsVersion };
    await chrome.storage.local.set({ pawplySettings: settings });
  }
  if (stored?.pawplyProfile) {
    renderProfileCard(stored.pawplyProfile);
  }

  previewRig.setAppearance(settings.species, settings.coat, settings.hat);
  renderPetUI();
  refreshPortalPermissionUI();
  refreshAIStatusUI();
})();
