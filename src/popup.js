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

let settings = { ...DEFAULT_SETTINGS };
const statusEl = document.getElementById('status');

function setStatus(text) {
  statusEl.textContent = text;
}

// Live 3D preview inside popup
const canvas = document.getElementById('preview-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(296, 128, false);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 296 / 128, 1, 500);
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
  previewHopVel = 95;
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

async function saveAndBroadcast() {
  await chrome.storage.local.set({ pawplySettings: settings });
  previewRig.setAppearance(settings.species, settings.coat, settings.hat, {
    eyeColor: settings.eyeColor,
    customPrimary: settings.customPrimary,
    customSecondary: settings.customSecondary
  });
  previewRig.triggerSquash(1.16, 0.84, 1.16);
  renderUI();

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

function renderUI() {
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

document.getElementById('drop-tab-btn').onclick = async () => {
  settings.enabled = true;
  await saveAndBroadcast();
  const res = await chrome.runtime.sendMessage({ type: 'PAWPLY_INJECT_ACTIVE_TAB' });
  if (res?.ok) {
    setStatus('Pet dropped on current page!');
  } else if (res?.reason === 'restricted-tab') {
    setStatus('Chrome blocks extensions on chrome:// pages — try Job Playground!');
  } else {
    setStatus('Could not inject on this tab — try a normal webpage.');
  }
};

document.getElementById('open-demo-btn').onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('demo.html') });
};

(async () => {
  const stored = await chrome.storage.local.get('pawplySettings');
  if (stored?.pawplySettings && stored.pawplySettings.settingsVersion === DEFAULT_SETTINGS.settingsVersion) {
    settings = { ...DEFAULT_SETTINGS, ...stored.pawplySettings };
  } else {
    settings = { ...DEFAULT_SETTINGS, ...(stored?.pawplySettings || {}), mode: 'parkour', settingsVersion: DEFAULT_SETTINGS.settingsVersion };
    await chrome.storage.local.set({ pawplySettings: settings });
  }
  previewRig.setAppearance(settings.species, settings.coat, settings.hat, {
    eyeColor: settings.eyeColor,
    customPrimary: settings.customPrimary,
    customSecondary: settings.customSecondary
  });
  renderUI();
})();
