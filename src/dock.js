import {
  COAT_PALETTES,
  SPECIES_OPTIONS,
  getCoatsForSpecies,
  getEyeColorsForSpecies,
  getHatsForSpecies,
  sanitizeCustomizationForSpecies
} from './config.js';
import { extractPdfWithPreviews } from './resume/pdf-parser.js';
import { analyzeUploadedImage } from './resume/image-analyzer.js';
import { parseResumeToProfile } from './resume/profile-engine.js';
import { PetAgentRunner } from './agent/agent-runner.js';
import {
  DEFAULT_QUEST_STATS,
  DEFAULT_PIPELINE_COUNTS,
  PIPELINE_STAGES,
  loadQuestStats,
  loadJobPipeline,
  getPipelineCounts,
  awardQuestXP,
  getLevelInfo,
  buildStoryScene,
  getAutomationCatalog,
  JOB_MODE_ACTIONS
} from './agent/story-quest-engine.js';
import { classifyWebsiteKnowledge } from './agent/site-knowledge.js';
import { VoiceCommandController } from './agent/voice-controller.js';
import { loadQuota, summarizeQuota, activateCareerPack20 } from './agent/quota-engine.js';

const SVG_PAW = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="6.5" cy="8.5" r="2.1"/><circle cx="10.2" cy="5.8" r="2.1"/><circle cx="14.2" cy="5.8" r="2.1"/><circle cx="17.8" cy="8.5" r="2.1"/><path d="M12.1 10.4c-3.1 0-5.4 2.3-5.4 5.1 0 1.9 1.4 3.2 3.1 3.2.9 0 1.6-.3 2.3-.3s1.4.3 2.3.3c1.7 0 3.1-1.3 3.1-3.2 0-2.8-2.3-5.1-5.4-5.1z"/></svg>`;
const SVG_CLIP = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
const SVG_BOLT = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
const SVG_MOON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SVG_PLAN = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="M10 3l-2 6 4 12 4-12-2-6"/></svg>`;
const SVG_PALETTE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`;
const SVG_GLASSES = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-4 0"/><path d="M2.5 13L5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13L19 7c-.7-1.3-1.5-2-3-2"/></svg>`;
const SVG_SLIDERS = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;
const SVG_CHECK = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
const SVG_MIC = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
const SVG_BRIEFCASE = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M2 13h20"/></svg>`;

function buildPetAvatarSvg(species, coatId) {
  const pal = COAT_PALETTES[coatId] || COAT_PALETTES.ginger;
  const body = pal.primary;
  const cheek = pal.blush;
  const eye = pal.eye;

  let ears = '';
  if (species === 'bunny') {
    ears = `<ellipse cx="9" cy="6" rx="2.1" ry="5" fill="${body}"/><ellipse cx="15" cy="6" rx="2.1" ry="5" fill="${body}"/>`;
  } else if (species === 'dog') {
    ears = `<ellipse cx="5.4" cy="13" rx="2.2" ry="4.4" transform="rotate(14 5.4 13)" fill="${pal.secondary}"/><ellipse cx="18.6" cy="13" rx="2.2" ry="4.4" transform="rotate(-14 18.6 13)" fill="${pal.secondary}"/>`;
  } else if (species === 'hamster' || species === 'capybara') {
    ears = `<circle cx="7.2" cy="8.2" r="2.3" fill="${body}"/><circle cx="16.8" cy="8.2" r="2.3" fill="${body}"/>`;
  } else {
    ears = `<polygon points="6.2,10.5 7.4,5.2 11,8.5" fill="${body}"/><polygon points="17.8,10.5 16.6,5.2 13,8.5" fill="${body}"/>`;
  }

  return `
    <svg class="pet-avatar-svg" width="22" height="22" viewBox="0 0 24 24">
      <g class="pet-avatar-bob">
        ${ears}
        <ellipse cx="12" cy="14" rx="6.6" ry="5.6" fill="${body}"/>
        <circle cx="9.6" cy="13.6" r="1" fill="${eye}" class="pet-avatar-eye"/>
        <circle cx="14.4" cy="13.6" r="1" fill="${eye}" class="pet-avatar-eye"/>
        <ellipse cx="7.8" cy="15" rx="1.2" ry="0.7" fill="${cheek}" opacity="0.75"/>
        <ellipse cx="16.2" cy="15" rx="1.2" ry="0.7" fill="${cheek}" opacity="0.75"/>
        <ellipse cx="12" cy="14.8" rx="0.9" ry="0.6" fill="${pal.nose}"/>
      </g>
    </svg>
  `;
}

export function detectLightPage(sampleX = window.innerWidth * 0.5, sampleY = window.innerHeight - 36) {
  try {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const x = Math.max(4, Math.min(vw - 4, sampleX));
    const y = Math.max(4, Math.min(vh - 4, sampleY));
    const candidates = [
      ...document.elementsFromPoint(x, y),
      document.body,
      document.documentElement
    ];
    for (const el of candidates) {
      if (!el || el.id === 'pawply-root') continue;
      const st = window.getComputedStyle(el);
      const bg = st.backgroundColor;
      const m = bg && bg.match(/[\d.]+/g);
      if (!m || m.length < 3) continue;
      const alpha = m[3] !== undefined ? parseFloat(m[3]) : 1;
      if (alpha < 0.2) continue;
      // Ignore full-screen modal dim backdrops so light pages behind modals keep light-theme contrast
      const r = el.getBoundingClientRect?.();
      if (r && r.width >= vw * 0.88 && r.height >= vh * 0.88 && alpha < 0.88) continue;
      const lum = (0.299 * +m[0] + 0.587 * +m[1] + 0.114 * +m[2]) / 255;
      return lum > 0.52;
    }
    return true;
  } catch (_) {
    return true;
  }
}

export const DOCK_CSS = `
  *, *::before, *::after {
    box-sizing: border-box;
  }
  .pawply-hover-zone {
    position: fixed;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: fit-content;
    max-width: 96vw;
    padding: 16px 10px 12px;
    z-index: 2147483647;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    pointer-events: none;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;

    --glass-bg: linear-gradient(145deg, rgba(22, 24, 34, 0.72) 0%, rgba(22, 24, 34, 0.54) 100%);
    --glass-panel-bg: linear-gradient(160deg, rgba(22, 24, 34, 0.82) 0%, rgba(22, 24, 34, 0.68) 100%);
    --glass-border: rgba(255, 255, 255, 0.26);
    --glass-highlight: rgba(255, 255, 255, 0.36);
    --glass-text: #ffffff;
    --glass-muted: rgba(255, 255, 255, 0.74);
    --glass-btn: rgba(255, 255, 255, 0.13);
    --glass-btn-hover: rgba(255, 255, 255, 0.24);
    --glass-active-bg: rgba(255, 255, 255, 0.94);
    --glass-active-text: #151720;
    --glass-shadow: 0 18px 46px rgba(0, 0, 0, 0.3);
  }
  .pawply-hover-zone.light-theme {
    --glass-bg: linear-gradient(145deg, rgba(255, 255, 255, 0.84) 0%, rgba(238, 242, 251, 0.72) 100%);
    --glass-panel-bg: linear-gradient(160deg, rgba(255, 255, 255, 0.9) 0%, rgba(240, 244, 252, 0.82) 100%);
    --glass-border: rgba(15, 23, 42, 0.12);
    --glass-highlight: rgba(255, 255, 255, 0.96);
    --glass-text: #11131c;
    --glass-muted: rgba(17, 19, 28, 0.64);
    --glass-btn: rgba(17, 19, 28, 0.07);
    --glass-btn-hover: rgba(17, 19, 28, 0.14);
    --glass-active-bg: #151720;
    --glass-active-text: #ffffff;
    --glass-shadow: 0 14px 36px rgba(15, 23, 42, 0.16);
  }
  .pawply-hover-zone.open {
    pointer-events: auto;
  }
  .pawply-handle {
    position: fixed;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 96px;
    height: 20px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding-bottom: 6px;
    pointer-events: auto;
    cursor: pointer;
    transition: opacity 180ms ease;
    z-index: 2147483646;
  }
  .pawply-handle::after {
    content: "";
    width: 48px;
    height: 4px;
    border-radius: 999px;
    background: rgba(130, 136, 154, 0.45);
    backdrop-filter: blur(8px);
    transition: width 150ms ease, background 150ms ease;
  }
  .pawply-handle:hover::after {
    width: 60px;
    background: rgba(160, 170, 195, 0.75);
  }
  .pawply-dock-shell {
    width: fit-content;
    max-width: 96vw;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    transform: translateY(calc(100% + 28px));
    opacity: 0;
    pointer-events: none;
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
  }
  .pawply-hover-zone.open .pawply-dock-shell {
    transform: translateY(0);
    opacity: 1;
    pointer-events: auto;
  }
  .pawply-hover-zone.open + .pawply-handle {
    opacity: 0;
    pointer-events: none;
  }
  .pawply-glass-panel {
    width: min(500px, 94vw);
    max-height: 290px;
    overflow-y: auto;
    background: var(--glass-panel-bg);
    backdrop-filter: blur(32px) saturate(190%);
    -webkit-backdrop-filter: blur(32px) saturate(190%);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
    border-radius: 20px;
    padding: 13px 15px;
    color: var(--glass-text);
    display: none;
    font-size: 12px;
  }
  .pawply-glass-panel.open {
    display: block;
  }
  .pawply-chat-bar {
    width: fit-content;
    max-width: 96vw;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-radius: 999px;
    background: var(--glass-bg);
    backdrop-filter: blur(32px) saturate(190%);
    -webkit-backdrop-filter: blur(32px) saturate(190%);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
    transition: border-color 150ms ease, transform 150ms ease;
  }
  .pawply-chat-bar.dragover {
    border-color: rgba(236, 72, 153, 0.85);
    transform: scale(1.015);
  }
  .paw-logo-btn {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 140ms ease, background 140ms ease;
  }
  .paw-logo-btn:hover {
    transform: scale(1.08);
    background: var(--glass-btn-hover);
  }
  .icon-btn {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 1px solid transparent;
    background: var(--glass-btn);
    color: var(--glass-text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 120ms ease, transform 120ms ease, border-color 120ms ease;
  }
  .icon-btn:hover {
    background: var(--glass-btn-hover);
    transform: translateY(-0.5px);
  }
  .icon-btn.active {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
  }
  .icon-btn.listening {
    background: rgba(239, 68, 68, 0.86);
    color: #fff;
    animation: pawply-pulse 1s ease-in-out infinite;
  }
  .icon-btn.send {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
  }
  .pet-avatar-btn {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    overflow: hidden;
    transition: transform 140ms ease, background 140ms ease, border-color 140ms ease;
  }
  .pet-avatar-btn:hover {
    transform: scale(1.08);
    background: var(--glass-btn-hover);
  }
  .pet-avatar-btn.active {
    border-color: var(--glass-text);
    box-shadow: 0 0 0 2px var(--glass-btn-hover);
  }
  .pet-avatar-bob {
    transform-origin: 12px 14px;
    animation: pet-mini-bob 2.2s ease-in-out infinite;
  }
  .pet-avatar-eye {
    transform-origin: center;
    animation: pet-mini-blink 3.8s ease-in-out infinite;
  }
  @keyframes pet-mini-bob {
    0%, 100% { transform: translateY(0.6px) rotate(-2deg); }
    50% { transform: translateY(-1.2px) rotate(2deg); }
  }
  @keyframes pet-mini-blink {
    0%, 92%, 100% { transform: scaleY(1); }
    96% { transform: scaleY(0.12); }
  }
  @keyframes pawply-pulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.09); }
  }
  .story-banner {
    width: fit-content;
    max-width: min(460px, 94vw);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 11px;
    border-radius: 999px;
    background: var(--glass-panel-bg);
    backdrop-filter: blur(28px) saturate(185%);
    -webkit-backdrop-filter: blur(28px) saturate(185%);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
    color: var(--glass-text);
    font-size: 11px;
    box-sizing: border-box;
  }
  .story-level-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    font-weight: 800;
    font-size: 10px;
    flex-shrink: 0;
  }
  .story-xp-track {
    width: 42px;
    height: 5px;
    border-radius: 999px;
    background: var(--glass-btn);
    overflow: hidden;
    flex-shrink: 0;
  }
  .story-xp-fill {
    height: 100%;
    background: linear-gradient(90deg, #38bdf8, #a855f7);
    border-radius: 999px;
    transition: width 260ms ease;
  }
  .story-stage-tag {
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: 0.05em;
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(56, 189, 248, 0.22);
    border: 1px solid rgba(56, 189, 248, 0.45);
    color: var(--glass-text);
    flex-shrink: 0;
  }
  .story-line {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
    opacity: 0.92;
  }
  .story-stop-pill {
    border: none;
    border-radius: 999px;
    padding: 2px 8px;
    font-size: 10px;
    font-weight: 700;
    background: #ef4444;
    color: #fff;
    cursor: pointer;
    flex-shrink: 0;
    display: none;
  }
  .job-mode-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 120ms ease, background 120ms ease, box-shadow 120ms ease;
  }
  .job-mode-btn:hover {
    background: var(--glass-btn-hover);
    transform: translateY(-1px);
  }
  .job-mode-btn.active {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    border-color: transparent;
  }
  .job-mode-btn.career-on {
    background: linear-gradient(135deg, #10b981, #059669);
    color: #fff;
    border-color: transparent;
    box-shadow: 0 4px 12px rgba(16, 185, 129, 0.32);
  }
  .story-choice-btn:hover {
    background: var(--glass-btn-hover);
    transform: translateY(-1px);
  }
  .story-choice-btn:active {
    transform: scale(0.96);
  }
  .story-choice-btn.primary {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    border-color: transparent;
    box-shadow: 0 4px 14px rgba(56, 189, 248, 0.28);
  }
  .story-choice-btn:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  .quest-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 8px;
  }
  .quest-card-btn {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    border-radius: 10px;
    padding: 7px 10px;
    font-size: 11px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    transition: background 120ms ease, transform 120ms ease;
  }
  .quest-card-btn:hover {
    background: var(--glass-btn-hover);
    transform: translateY(-1px);
  }
  .quest-card-btn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .dnd-tag {
    font-size: 9px;
    font-weight: 800;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.22);
    border: 1px solid rgba(56, 189, 248, 0.45);
    letter-spacing: 0.04em;
  }
  .pipeline-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 10px;
  }
  .pipeline-pill {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    border-radius: 10px;
    padding: 6px 6px;
    text-align: center;
    color: var(--glass-text);
  }
  .pipeline-pill strong {
    display: block;
    font-size: 13px;
    line-height: 1.1;
  }
  .pipeline-pill span {
    display: block;
    font-size: 9.5px;
    opacity: 0.78;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dnd-toggle-pill {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 10.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .dnd-toggle-pill.active {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    border-color: transparent;
  }
  .panel-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
    font-weight: 700;
    font-size: 12.5px;
    color: var(--glass-text);
  }
  .panel-link {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .chat-feed {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .msg {
    max-width: 86%;
    padding: 8px 11px;
    border-radius: 13px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 12px;
  }
  .msg.user {
    align-self: flex-end;
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    font-weight: 500;
  }
  .msg.pet {
    align-self: flex-start;
    background: var(--glass-btn);
    color: var(--glass-text);
    border: 1px solid var(--glass-border);
  }
  .sec-label {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--glass-muted);
    margin: 8px 0 5px;
  }
  .opt-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .opt-btn {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    color: var(--glass-text);
    border-radius: 8px;
    padding: 4px 9px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .opt-btn.active {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    border-color: transparent;
  }
  .swatch-row { display: flex; gap: 7px; flex-wrap: wrap; }
  .swatch-dot {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--glass-border);
    cursor: pointer;
  }
  .swatch-dot.active { box-shadow: 0 0 0 2px var(--glass-active-bg); }
  .plan-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 8px;
  }
  .plan-card {
    border: 1px solid var(--glass-border);
    background: var(--glass-btn);
    border-radius: 12px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .plan-card.highlight {
    background: var(--glass-btn-hover);
    border-color: var(--glass-text);
  }
  .plan-price { font-size: 16px; font-weight: 800; }
  .plan-sub { font-size: 10.5px; color: var(--glass-muted); }

  /* Studio Glass Icon Dock & Tray */
  .studio-shell {
    display: none;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  .studio-shell.open {
    display: flex;
  }
  .studio-tray {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 999px;
    background: var(--glass-panel-bg);
    backdrop-filter: blur(32px) saturate(190%);
    -webkit-backdrop-filter: blur(32px) saturate(190%);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
    max-width: 92vw;
  }
  .studio-dock {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 999px;
    background: var(--glass-bg);
    backdrop-filter: blur(32px) saturate(190%);
    -webkit-backdrop-filter: blur(32px) saturate(190%);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
  }
  .studio-cat-btn {
    height: 36px;
    padding: 0 13px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: var(--glass-btn);
    color: var(--glass-text);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: transform 130ms ease, background 130ms ease;
  }
  .studio-cat-btn:hover {
    background: var(--glass-btn-hover);
    transform: translateY(-1px);
  }
  .studio-cat-btn.active {
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
  }
  .studio-done-btn {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: none;
    background: var(--glass-active-bg);
    color: var(--glass-active-text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 130ms ease;
  }
  .studio-done-btn:hover { transform: scale(1.07); }
`;

export class BottomDock {
  constructor(shadowRoot, overlay) {
    this.shadow = shadowRoot;
    this.overlay = overlay;
    if (overlay && !overlay.dock) overlay.dock = this;
    this.agent = new PetAgentRunner(overlay);
    this.quotaSummary = summarizeQuota();
    this.voice = new VoiceCommandController({
      onTranscript: (text) => {
        this.overlay?.spawnBubble?.(`🎤 "${text.slice(0, 48)}"`, { duration: 1800 });
      },
      onCommand: (cmd) => this.handleVoiceCommand(cmd),
      onStateChange: (st) => this.syncVoiceUi(st)
    });
    this.loopStatus = this.agent.loopController?.getStatus?.() || { running: false };
    this.agent.onLoopStatusChange((st) => {
      this.loopStatus = st;
      this.renderStoryHud();
      if (this.activePanel === 'quests' || this.activePanel === 'job') this.renderPanel();
    });
    this.activePanel = null;
    this.messages = [];
    this.profile = null;
    this.questStats = { ...DEFAULT_QUEST_STATS };
    this.jobPipeline = { records: {} };
    this.pipelineCounts = { ...DEFAULT_PIPELINE_COUNTS };
    this.hovering = false;
    this.hideTimer = null;
    this.studioOpen = false;
    this.studioTab = 'species';
    this.runningChoice = false;

    this._build();
    this._loadProfile();
    this.syncTheme();
  }

  syncTheme() {
    const isLight = detectLightPage();
    this.zone.classList.toggle('light-theme', isLight);
    if (this.petBtn) {
      this.petBtn.innerHTML = buildPetAvatarSvg(this.overlay.settings.species, this.overlay.settings.coat);
    }
    if (this.dndBtn) {
      const dndCount = Array.isArray(this.overlay.settings?.dndTabIds) ? this.overlay.settings.dndTabIds.length : 0;
      const anyDnd = Boolean(this.overlay.settings?.dnd || dndCount > 0);
      this.dndBtn.classList.toggle('active', anyDnd || this.activePanel === 'tabs');
      this.dndBtn.title = dndCount > 0
        ? `Do Not Disturb (${dndCount} silenced tab${dndCount > 1 ? 's' : ''}) — select tabs`
        : (this.overlay.settings?.dnd ? 'Global DND Active — manage tabs' : 'Select DND Tabs (keep Pawply off chosen tabs)');
    }
  }

  getPortalAnchor() {
    const rect = this.portalBtn.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return { x: window.innerWidth / 2, y: window.innerHeight - 24 };
  }

  _build() {
    this.zone = document.createElement('div');
    this.zone.className = 'pawply-hover-zone';

    this.shell = document.createElement('div');
    this.shell.className = 'pawply-dock-shell';

    this.panel = document.createElement('div');
    this.panel.className = 'pawply-glass-panel';

    this.bar = document.createElement('div');
    this.bar.className = 'pawply-chat-bar';

    // Single Paw Logo / Portal Summon
    this.portalBtn = document.createElement('button');
    this.portalBtn.className = 'paw-logo-btn';
    this.portalBtn.title = 'Summon pet';
    this.portalBtn.innerHTML = SVG_PAW;
    this.portalBtn.onclick = () => {
      this.overlay.updateSettings({ enabled: true });
      this.overlay.spawnFromPortal({
        fromDock: true,
        text: 'hey'
      });
    };

    // Attach PDF, image, or text document
    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.pdf,image/*,.txt,.md,.csv,.json,application/pdf';
    this.fileInput.style.display = 'none';
    this.fileInput.onchange = (e) => {
      const f = e.target.files?.[0];
      if (f) this.handlePdfDrop(f);
      this.fileInput.value = '';
    };

    this.attachBtn = document.createElement('button');
    this.attachBtn.className = 'icon-btn';
    this.attachBtn.title = 'Drop or attach PDF, image, or document';
    this.attachBtn.innerHTML = SVG_CLIP;
    this.attachBtn.onclick = () => this.fileInput.click();

    // Top Story Quest Narrator Strip (RPG Lv + XP + live dynamic quest status)
    this.storyBanner = document.createElement('div');
    this.storyBanner.className = 'story-banner';
    this.storyLevelEl = document.createElement('span');
    this.storyLevelEl.className = 'story-level-pill';
    this.storyXpTrackEl = document.createElement('div');
    this.storyXpTrackEl.className = 'story-xp-track';
    this.storyXpFillEl = document.createElement('div');
    this.storyXpFillEl.className = 'story-xp-fill';
    this.storyXpTrackEl.appendChild(this.storyXpFillEl);
    this.storyStageEl = document.createElement('span');
    this.storyStageEl.className = 'story-stage-tag';
    this.storyLineEl = document.createElement('span');
    this.storyLineEl.className = 'story-line';
    this.storyLineEl.style.cursor = 'pointer';
    this.storyLineEl.title = 'Click to view command log & replies';
    this.storyLineEl.onclick = () => this.togglePanel('chat');
    this.storyStopBtn = document.createElement('button');
    this.storyStopBtn.className = 'story-stop-pill';
    this.storyStopBtn.textContent = 'Stop';
    this.storyStopBtn.onclick = () => this.runStoryChoice('stop_loop');
    this.storyBanner.append(this.storyLevelEl, this.storyXpTrackEl, this.storyStageEl, this.storyLineEl, this.storyStopBtn);

    // Dedicated Job Mode toggle button (separated cleanly from general automations)
    this.jobBtn = document.createElement('button');
    this.jobBtn.className = 'job-mode-btn';
    this.jobBtn.title = 'Job Mode (10 Free Apps, Resume Match, Find Careers, Auto-Apply)';
    this.jobBtn.innerHTML = `${SVG_BRIEFCASE}<span>Job</span>`;
    this.jobBtn.onclick = () => this.togglePanel('job');

    // Voice Command Toggle (Mic)
    this.micBtn = document.createElement('button');
    this.micBtn.className = 'icon-btn';
    this.micBtn.title = 'Toggle Voice Commands ("scroll up", "save this pic", "open youtube")';
    this.micBtn.innerHTML = SVG_MIC;
    this.micBtn.onclick = () => this.toggleVoiceCommands();

    // Automations Menu toggle
    this.questsBtn = document.createElement('button');
    this.questsBtn.className = 'icon-btn';
    this.questsBtn.title = 'Platform Automations Menu & Watchers';
    this.questsBtn.innerHTML = SVG_BOLT;
    this.questsBtn.onclick = () => this.togglePanel('quests');

    // Do Not Disturb Tab Selector (select exact tabs where Pawply stays completely inactive)
    this.dndBtn = document.createElement('button');
    this.dndBtn.className = 'icon-btn';
    this.dndBtn.innerHTML = SVG_MOON;
    this.dndBtn.onclick = () => this.togglePanel('tabs');

    // Live animated pet avatar button -> enters full-screen blurred Studio Mode
    this.petBtn = document.createElement('button');
    this.petBtn.className = 'pet-avatar-btn';
    this.petBtn.title = 'Customize pet';
    this.petBtn.innerHTML = buildPetAvatarSvg(this.overlay.settings.species, this.overlay.settings.coat);
    this.petBtn.onclick = () => this.openStudio();

    // Minimal Diamond Stats & Plans button
    this.planBtn = document.createElement('button');
    this.planBtn.className = 'icon-btn';
    this.planBtn.title = 'Quest Stats & Plans';
    this.planBtn.innerHTML = SVG_PLAN;
    this.planBtn.onclick = () => this.togglePanel('plan');

    this.bar.append(
      this.portalBtn,
      this.fileInput,
      this.attachBtn,
      this.jobBtn,
      this.questsBtn,
      this.micBtn,
      this.dndBtn,
      this.petBtn,
      this.planBtn
    );

    this.studioShell = document.createElement('div');
    this.studioShell.className = 'studio-shell';
    this.studioTray = document.createElement('div');
    this.studioTray.className = 'studio-tray';
    this.studioDock = document.createElement('div');
    this.studioDock.className = 'studio-dock';
    this._buildStudioDock();
    this.studioShell.append(this.studioTray, this.studioDock);

    this.shell.append(this.panel, this.storyBanner, this.bar, this.studioShell);
    this.zone.append(this.shell);
    this.renderStoryHud();

    this.handle = document.createElement('div');
    this.handle.className = 'pawply-handle';

    this.shadow.append(this.zone, this.handle);

    this.handle.addEventListener('mouseenter', () => {
      this.hovering = true;
      this.openDock();
    });
    this.handle.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.hovering = true;
      this.openDock();
      this.bar.classList.add('dragover');
    });
    // Also peek dock cleanly only when dragging an actual file into bottom-center strip
    window.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (e.clientY >= vh - 56 && Math.abs(e.clientX - vw * 0.5) <= 220) {
        this.openDock();
      }
    }, { passive: true });

    this.zone.addEventListener('mouseenter', () => {
      this.hovering = true;
      this.openDock();
    });
    this.zone.addEventListener('mouseleave', () => {
      this.hovering = false;
      this.scheduleHide();
    });

    this.zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.openDock();
      this.bar.classList.add('dragover');
    });
    this.zone.addEventListener('dragleave', () => {
      this.bar.classList.remove('dragover');
    });
    this.zone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.bar.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this.handlePdfDrop(file);
    });
  }

  openDock() {
    clearTimeout(this.hideTimer);
    this.syncTheme();
    this.renderStoryHud();
    this.zone.classList.add('open');
  }

  scheduleHide() {
    clearTimeout(this.hideTimer);
    if (this.hovering || this.activePanel || this.studioOpen) return;
    this.hideTimer = setTimeout(() => {
      if (!this.hovering && !this.activePanel && !this.studioOpen) {
        this.zone.classList.remove('open');
      }
    }, 380);
  }

  _buildStudioDock() {
    const cats = [
      { id: 'species', label: 'Pet', icon: SVG_PAW },
      { id: 'color', label: 'Color', icon: SVG_PALETTE },
      { id: 'accessories', label: 'Accessories', icon: SVG_GLASSES },
      { id: 'style', label: 'Style', icon: SVG_SLIDERS }
    ];
    this.studioCatBtns = {};
    this.studioDock.textContent = '';
    for (const c of cats) {
      const btn = document.createElement('button');
      btn.className = `studio-cat-btn ${this.studioTab === c.id ? 'active' : ''}`;
      btn.innerHTML = `${c.icon}<span>${c.label}</span>`;
      btn.onclick = () => {
        this.studioTab = c.id;
        this.renderStudio();
      };
      this.studioCatBtns[c.id] = btn;
      this.studioDock.appendChild(btn);
    }

    const doneBtn = document.createElement('button');
    doneBtn.className = 'studio-done-btn';
    doneBtn.title = 'Done';
    doneBtn.innerHTML = SVG_CHECK;
    doneBtn.onclick = () => this.closeStudio();
    this.studioDock.appendChild(doneBtn);
  }

  openStudio() {
    this.studioOpen = true;
    this.activePanel = null;
    this.panel.classList.remove('open');
    this.storyBanner.style.display = 'none';
    this.bar.style.display = 'none';
    this.studioShell.classList.add('open');
    this.openDock();
    this.overlay.enterStudioMode();
    this.renderStudio();
  }

  closeStudio() {
    if (!this.studioOpen) return;
    this.studioOpen = false;
    this.studioShell.classList.remove('open');
    this.storyBanner.style.display = 'flex';
    this.bar.style.display = 'flex';
    this.overlay.exitStudioMode();
    this.scheduleHide();
  }

  renderStudio() {
    for (const [id, btn] of Object.entries(this.studioCatBtns || {})) {
      btn.classList.toggle('active', id === this.studioTab);
    }

    const s = this.overlay.settings;
    this.studioTray.textContent = '';

    if (this.studioTab === 'species') {
      for (const sp of SPECIES_OPTIONS) {
        const b = document.createElement('button');
        b.className = `opt-btn ${s.species === sp.id ? 'active' : ''}`;
        b.textContent = sp.label;
        b.onclick = () => {
          this.overlay.applyCustomWithTransition({ species: sp.id }, { kind: 'portal' });
          setTimeout(() => { this.syncTheme(); this.renderStudio(); }, 230);
        };
        this.studioTray.appendChild(b);
      }
    } else if (this.studioTab === 'color') {
      for (const [id, pal] of getCoatsForSpecies(s.species)) {
        const d = document.createElement('button');
        d.className = `swatch-dot ${s.coat === id ? 'active' : ''}`;
        d.style.background = pal.swatch;
        d.title = pal.label;
        d.onclick = () => {
          this.overlay.applyCustomWithTransition({ coat: id, customPrimary: '', customSecondary: '' }, { kind: 'saber' });
          setTimeout(() => { this.syncTheme(); this.renderStudio(); }, 180);
        };
        this.studioTray.appendChild(d);
      }
      for (const e of getEyeColorsForSpecies(s.species)) {
        const eb = document.createElement('button');
        eb.className = `swatch-dot ${(s.eyeColor || 'classic') === e.id ? 'active' : ''}`;
        eb.style.background = e.swatch;
        eb.style.borderRadius = '6px';
        eb.title = `Eyes: ${e.label}`;
        eb.onclick = () => {
          this.overlay.applyCustomWithTransition({ eyeColor: e.id }, { kind: 'saber' });
          setTimeout(() => this.renderStudio(), 180);
        };
        this.studioTray.appendChild(eb);
      }
    } else if (this.studioTab === 'accessories') {
      for (const h of getHatsForSpecies(s.species)) {
        const b = document.createElement('button');
        b.className = `opt-btn ${s.hat === h.id ? 'active' : ''}`;
        b.textContent = h.label;
        b.onclick = () => {
          this.overlay.applyCustomWithTransition({ hat: h.id }, { kind: 'saber' });
          setTimeout(() => this.renderStudio(), 180);
        };
        this.studioTray.appendChild(b);
      }
    } else if (this.studioTab === 'style') {
      for (const m of [{ id: 'parkour', label: 'Parkour' }, { id: 'chill', label: 'Chill' }]) {
        const b = document.createElement('button');
        b.className = `opt-btn ${s.mode === m.id ? 'active' : ''}`;
        b.textContent = m.label;
        b.onclick = () => { this.overlay.updateSettings({ mode: m.id }); this.renderStudio(); };
        this.studioTray.appendChild(b);
      }

      const soundBtn = document.createElement('button');
      soundBtn.className = `opt-btn ${s.soundEnabled ? 'active' : ''}`;
      soundBtn.textContent = s.soundEnabled ? 'Sound On' : 'Muted';
      soundBtn.onclick = () => { this.overlay.updateSettings({ soundEnabled: !s.soundEnabled }); this.renderStudio(); };
      this.studioTray.appendChild(soundBtn);

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '1.1';
      slider.max = '2.2';
      slider.step = '0.05';
      slider.value = String(s.size || 1.65);
      slider.style.width = '92px';
      slider.oninput = (e) => this.overlay.updateSettings({ size: parseFloat(e.target.value) });
      this.studioTray.appendChild(slider);

      const demoBtn = document.createElement('button');
      demoBtn.className = 'opt-btn';
      demoBtn.textContent = 'Playground';
      demoBtn.onclick = () => window.open(chrome.runtime.getURL('demo.html'), '_blank');
      this.studioTray.appendChild(demoBtn);
    }
  }

  setVisible(vis) {
    this.zone.style.display = vis ? 'flex' : 'none';
    this.handle.style.display = vis ? 'flex' : 'none';
  }

  revealBriefly() {
    this.openDock();
    this.hovering = false;
    setTimeout(() => this.scheduleHide(), 2200);
  }

  togglePanel(name) {
    if (this.activePanel === name) {
      this.activePanel = null;
      this.panel.classList.remove('open');
    } else {
      this.activePanel = name;
      this.panel.classList.add('open');
      this.openDock();
      this.renderPanel();
    }
    this.jobBtn?.classList.toggle('active', this.activePanel === 'job');
    this.jobBtn?.classList.toggle('career-on', Boolean(this.overlay.settings?.careerMode));
    this.questsBtn?.classList.toggle('active', this.activePanel === 'quests');
    this.dndBtn?.classList.toggle('active', this.activePanel === 'tabs' || Boolean(this.overlay.settings?.dnd) || (this.overlay.settings?.dndTabIds?.length > 0));
    this.petBtn.classList.toggle('active', this.activePanel === 'pet');
    this.planBtn.classList.toggle('active', this.activePanel === 'plan');
    if (!this.activePanel) this.scheduleHide();
  }

  syncVoiceUi(st = {}) {
    const listening = Boolean(st?.listening);
    this.micBtn?.classList.toggle('listening', listening);
    this.overlay?.updateSettings?.({ voiceEnabled: listening });
    if (st?.error === 'permission_denied') {
      this.overlay?.spawnBubble?.('Mic permission blocked — allow microphone in Chrome!', { duration: 3200 });
    } else if (st?.error === 'unsupported') {
      this.overlay?.spawnBubble?.('Speech recognition unavailable on this page.', { duration: 2800 });
    }
    if (this.activePanel === 'quests') this.renderPanel();
  }

  toggleVoiceCommands() {
    const res = this.voice.toggle();
    if (res?.ok) {
      this.overlay?.spawnBubble?.(
        this.voice.enabled ? 'Voice ON — say "scroll up", "save this pic", "open youtube"' : 'Voice OFF',
        { duration: 2400 }
      );
    } else if (res?.reason) {
      this.overlay?.spawnBubble?.(res.reason, { duration: 2800 });
    }
  }

  stopVoiceCommands() {
    this.voice.stop();
  }

  async handleVoiceCommand(transcript) {
    return this.submitCommand(transcript, { fromVoice: true });
  }

  async submitCommand(rawText, { fromVoice = false } = {}) {
    const text = String(rawText || '').trim();
    if (!text || this.runningChoice) return;
    if (!fromVoice && this.input) this.input.value = '';
    if (typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.id) {
      this.overlay?.spawnBubble?.('Pawply updated — refresh tab (Cmd+R / F5) once!', { duration: 4000 });
      return;
    }

    this.runningChoice = true;
    this.sendBtn && (this.sendBtn.disabled = true);
    this.overlay?.setPetActivity?.('thinking');
    this.pushChat('user', fromVoice ? `🎤 ${text}` : text);
    let reply = '';
    try {
      reply = await Promise.race([
        this.agent.handleCommand(text, this.profile),
        new Promise((resolve) => setTimeout(() => resolve('Step timed out — try again or open a specific tab.'), 18000))
      ]);
      await this.refreshQuota();
      this.questStats = await loadQuestStats();
      this.jobPipeline = await loadJobPipeline();
      this.pipelineCounts = getPipelineCounts(this.jobPipeline);
    } catch (err) {
      reply = `Command hiccup: ${err?.message || 'failed'}`;
    } finally {
      this.runningChoice = false;
      this.sendBtn && (this.sendBtn.disabled = false);
      if (this.overlay?.petActivity === 'thinking') {
        this.overlay?.setPetActivity?.(null);
      }
      this.renderStoryHud();
    }

    if (reply) {
      this.pushChat('pet', reply);
      if (this.storyLineEl) this.storyLineEl.textContent = reply.split('\n')[0].slice(0, 96);
      this.overlay?.rig?.triggerBark?.(0.35);
      const bubbleText = reply.length > 160 ? `${reply.slice(0, 157)}...` : reply;
      this.overlay?.spawnBubble?.(bubbleText, { speak: true, duration: 3600 });
      if (this.activePanel === 'chat' || reply.includes('\n') || reply.length > 130) {
        this.activePanel = 'chat';
        this.panel?.classList?.add('open');
        this.renderPanel();
      }
    }
  }

  async refreshQuota() {
    this.quotaSummary = summarizeQuota(await loadQuota());
    this.renderStoryHud();
    if (this.activePanel === 'plan' || this.activePanel === 'quests') this.renderPanel();
  }

  openPlanPaywall() {
    if (this.activePanel !== 'plan') this.togglePanel('plan');
    else this.renderPanel();
  }

  async _loadProfile() {
    try {
      const res = await chrome.storage.local.get([
        'pawplyProfile',
        'pawplyHistory',
        'pawplyQuestStats',
        'pawplyJobPipeline'
      ]);
      if (res?.pawplyProfile) this.profile = res.pawplyProfile;
      if (Array.isArray(res?.pawplyHistory)) this.messages = res.pawplyHistory;
      if (res?.pawplyQuestStats) this.questStats = { ...DEFAULT_QUEST_STATS, ...res.pawplyQuestStats };
      if (res?.pawplyJobPipeline) {
        this.jobPipeline = res.pawplyJobPipeline;
        this.pipelineCounts = getPipelineCounts(res.pawplyJobPipeline);
      }
      this.quotaSummary = summarizeQuota(await loadQuota());
      this.renderStoryHud();
    } catch (_) {}
  }

  toggleDndMode() {
    const nextDnd = !this.overlay.settings?.dnd;
    this.overlay.updateSettings?.({ dnd: nextDnd });
    this.syncTheme();
    this.renderStoryHud();
    if (this.activePanel === 'quests') this.renderPanel();
    this.overlay.spawnBubble?.(
      nextDnd
        ? 'DND ON — quiet here, automations use background tabs.'
        : 'DND OFF — Pawply active on screen!',
      { duration: 2400 }
    );
  }

  renderStoryHud() {
    if (!this.storyLevelEl) return;
    const world = this.agent.getWorld(false);
    const scene = buildStoryScene(world, this.profile, this.agent.activeDocument, this.questStats, {
      dnd: Boolean(this.overlay.settings?.dnd),
      careerMode: Boolean(this.overlay.settings?.careerMode),
      quotaSummary: this.quotaSummary,
      pipelineCounts: this.pipelineCounts,
      loopStatus: this.loopStatus
    });

    this.jobBtn?.classList.toggle('career-on', Boolean(this.overlay.settings?.careerMode));
    this.storyLevelEl.textContent = `Lv.${scene.lv.level} · ${this.questStats.appliedCount || 0} Applied`;
    this.storyXpFillEl.style.width = `${Math.max(6, scene.lv.progressPct)}%`;
    this.storyStageEl.textContent = scene.stageBadge;
    this.storyLineEl.textContent = scene.questLine;
    if (this.storyStopBtn) {
      this.storyStopBtn.style.display = this.loopStatus?.running ? 'inline-flex' : 'none';
    }
  }

  async runStoryChoice(actionId) {
    if (actionId === 'upload_cv') {
      this.fileInput.click();
      return;
    }
    if (actionId === 'quests_menu') {
      this.togglePanel('quests');
      return;
    }
    if (actionId === 'open_job_panel') {
      this.togglePanel('job');
      return;
    }
    if (actionId === 'open_plan_panel') {
      this.openPlanPaywall();
      return;
    }
    if (actionId === 'stop_loop') {
      const msg = this.agent.loopController?.stopLoop?.() || 'Loop stopped.';
      this.renderStoryHud();
      if (this.activePanel === 'quests') this.renderPanel();
      this.overlay.spawnBubble?.(msg, { duration: 2000 });
      return;
    }
    if (this.runningChoice) return;
    if (typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.id) {
      this.overlay.spawnBubble('Pawply updated — refresh tab (Cmd+R / F5) once!', { duration: 4000 });
      return;
    }

    this.runningChoice = true;
    this.renderStoryHud();
    this.overlay.setPetActivity?.('thinking');
    let reply = '';
    try {
      reply = await Promise.race([
        this.agent.executeStoryAction(actionId, this.profile),
        new Promise((resolve) => setTimeout(() => resolve('Quest step timed out — try next action.'), 14000))
      ]);
      this.questStats = await loadQuestStats();
      this.jobPipeline = await loadJobPipeline();
      this.pipelineCounts = getPipelineCounts(this.jobPipeline);
    } catch (err) {
      reply = `Quest hiccup: ${err?.message || 'failed'}`;
    } finally {
      this.runningChoice = false;
      if (this.overlay.petActivity === 'thinking') {
        this.overlay.setPetActivity?.(null);
      }
      this.renderStoryHud();
      if (this.activePanel === 'plan' || this.activePanel === 'quests' || this.activePanel === 'job') this.renderPanel();
    }

    if (reply) {
      this.pushChat('pet', reply);
      const bubbleText = reply.length > 160 ? `${reply.slice(0, 157)}...` : reply;
      this.overlay.rig.triggerBark(0.35);
      this.overlay.spawnBubble(bubbleText, { speak: true, forceVoice: true, duration: 3800 });
    }
  }

  pushChat(role, text) {
    this.messages.push({ role, text });
    if (this.messages.length > 40) this.messages.shift();
    chrome.storage.local.set({ pawplyHistory: this.messages }).catch(() => {});
  }

  async handlePdfDrop(file) {
    const name = file.name || 'upload';
    const lowerName = name.toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(lowerName);
    const isText = file.type.startsWith('text/') || /\.(txt|md|csv|json|log)$/i.test(lowerName);

    if (!isPdf && !isImage && !isText) {
      this.pushChat('pet', `Unsupported file "${name}". Drop a PDF, image, or text document.`);
      return;
    }

    this.pushChat('user', `Uploaded: ${name}`);
    this.openDock();

    const doc = {
      fileName: name,
      kind: isPdf ? 'pdf' : isImage ? 'image' : 'text',
      pageCount: 1,
      pagesText: [],
      previewPages: [],
      imageUrl: null,
      text: '',
      profile: null,
      aiEngine: 'Scanning',
      summary: 'Analyzing with local AI...'
    };

    try {
      // Render real pages / image FIRST (~50ms in-memory) so AirDrop preview opens directly showing the actual file!
      if (isPdf) {
        const parsed = await extractPdfWithPreviews(file, 6);
        doc.pageCount = parsed.pageCount || 1;
        doc.pagesText = parsed.pagesText || [];
        doc.previewPages = parsed.previewPages || [];
        doc.text = parsed.text || '';
      } else if (isImage) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Could not read image'));
          reader.readAsDataURL(file);
        });
        const dims = await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () => resolve({ width: 0, height: 0 });
          img.src = dataUrl;
        });
        doc.imageUrl = dataUrl;
        doc.width = dims.width;
        doc.height = dims.height;
      } else {
        doc.text = (await file.text()).slice(0, 24000);
      }

      // Smooth glass AirDrop open directly showing the real rendered PDF / image + Saber beam + pet on side!
      await this.overlay.enterDocumentScanMode?.(doc, { scanning: true });
      this.overlay.setPetActivity?.('thinking');

      if (isImage && doc.imageUrl) {
        const imgInfo = await analyzeUploadedImage(doc.imageUrl);
        doc.compactDataUrl = imgInfo.compactDataUrl;
        doc.text = imgInfo.text || '';
        doc.visualDesc = imgInfo.visualDesc || '';
        doc.regions = imgInfo.regions || [];
        doc.colors = imgInfo.colors || [];
        doc.preSummary = imgInfo.summary || '';
      } else if (isPdf && !doc.text && doc.previewPages?.length) {
        // Scanned image-only PDF: extract OCR text from rendered first page
        const scannedInfo = await analyzeUploadedImage(doc.previewPages[0]);
        if (scannedInfo.text) doc.text = scannedInfo.text;
        if (scannedInfo.regions?.length) doc.regions = scannedInfo.regions;
      }

      if (isPdf && doc.text) {
        this.profile = await parseResumeToProfile(doc.text);
        doc.profile = this.profile;
        chrome.storage.local.set({ pawplyProfile: this.profile }).catch(() => {});
        const xpRes = await awardQuestXP(20, 'actionsCount', `Equipped ${name}`);
        this.questStats = xpRes.stats;
      }

      this.agent.setActiveDocument(doc);
      const summary = await this.agent.analyzeUploadedDocument(doc);
      this.overlay.updateDocumentScanCard?.(doc, { scanning: false });
      this.renderStoryHud();

      this.pushChat('pet', summary);
      this.overlay.rig.triggerBark(0.42);
      this.overlay.spawnBubble(summary.split('\n')[0].slice(0, 140), { speak: true, forceVoice: true, duration: 3800 });
    } catch (err) {
      const msg = `Could not open ${name}: ${err?.message || 'parse error'}`;
      doc.summary = msg;
      doc.aiEngine = 'Error';
      await this.overlay.enterDocumentScanMode?.(doc, { scanning: false });
      this.pushChat('pet', msg);
      this.overlay.spawnBubble(msg, { speak: true, duration: 3000 });
    } finally {
      this.overlay.setPetActivity?.(null);
    }
  }

  openClarificationPanel(clarification) {
    clearTimeout(this.hideTimer);
    this.pendingClarificationUi = clarification;
    this.activePanel = 'clarify';
    this.panel.classList.add('open');
    this.openDock();
    this.renderPanel();
  }

  renderPanel() {
    this.panel.textContent = '';
    if (this.activePanel === 'quests') this._renderQuestsPanel();
    else if (this.activePanel === 'job') this._renderJobPanel();
    else if (this.activePanel === 'clarify') this._renderClarificationPanel();
    else if (this.activePanel === 'chat') this._renderChatPanel();
    else if (this.activePanel === 'tabs') this._renderTabsPanel();
    else if (this.activePanel === 'pet') this._renderPetPanel();
    else if (this.activePanel === 'plan') this._renderPlanPanel();
  }

  _renderClarificationPanel() {
    const q = this.pendingClarificationUi || this.agent.pendingClarification;
    if (!q) {
      this.activePanel = null;
      this.panel.classList.remove('open');
      return;
    }

    const header = document.createElement('div');
    header.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = q.kind === 'subscribe'
      ? 'Choose Channel / Creator'
      : (q.kind === 'search_prompt' ? 'Search Video / Topic' : 'Choose Thumbnail / Image');
    const closeBtn = document.createElement('button');
    closeBtn.className = 'panel-link';
    closeBtn.textContent = 'Cancel';
    closeBtn.onclick = () => {
      this.agent.pendingClarification = null;
      this.pendingClarificationUi = null;
      this.togglePanel('clarify');
    };
    header.append(title, closeBtn);
    this.panel.appendChild(header);

    const promptEl = document.createElement('div');
    promptEl.className = 'plan-sub';
    promptEl.style.marginBottom = '8px';
    promptEl.textContent = q.prompt;
    this.panel.appendChild(promptEl);

    if (Array.isArray(q.options) && q.options.length) {
      const grid = document.createElement('div');
      grid.className = 'quest-grid';
      q.options.forEach((opt, idx) => {
        const b = document.createElement('button');
        b.className = 'quest-card-btn';
        b.textContent = `${idx + 1}. ${opt.label}`;
        b.onclick = async () => {
          this.activePanel = null;
          this.panel.classList.remove('open');
          this.pendingClarificationUi = null;
          const reply = await this.agent.resolveClarificationChoice(idx);
          if (reply) this.overlay?.spawnBubble?.(reply.slice(0, 140), { speak: true, duration: 3200 });
          this.renderStoryHud();
        };
        grid.appendChild(b);
      });
      this.panel.appendChild(grid);
    }

    // Small contextual answer box (appears ONLY when Pawply asks "To whom?" or "What to search?")
    const answerRow = document.createElement('div');
    answerRow.style.cssText = 'display:flex;gap:6px;margin-top:6px;align-items:center;';
    const ansInput = document.createElement('input');
    ansInput.type = 'text';
    ansInput.placeholder = q.kind === 'subscribe' ? 'Or type channel name / number...' : (q.kind === 'search_prompt' ? 'e.g. lofi beats...' : 'Or type 1-4 / title...');
    ansInput.style.cssText = 'flex:1;min-width:0;border:1px solid var(--glass-border);background:var(--glass-btn);color:var(--glass-text);border-radius:10px;padding:6px 10px;font-size:12px;outline:none;';
    const stopK = (e) => e.stopPropagation();
    ansInput.addEventListener('keyup', stopK);
    ansInput.addEventListener('keypress', stopK);
    const submitAns = async () => {
      const v = ansInput.value.trim();
      if (!v) return;
      this.activePanel = null;
      this.panel.classList.remove('open');
      this.pendingClarificationUi = null;
      const reply = await this.agent.resolveClarificationChoice(v);
      if (reply) this.overlay?.spawnBubble?.(reply.slice(0, 140), { speak: true, duration: 3200 });
      this.renderStoryHud();
    };
    ansInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); submitAns(); }
    });
    const goBtn = document.createElement('button');
    goBtn.className = 'dnd-toggle-pill active';
    goBtn.textContent = 'Go';
    goBtn.onclick = submitAns;
    answerRow.append(ansInput, goBtn);
    this.panel.appendChild(answerRow);
  }

  _renderChatPanel() {
    const header = document.createElement('div');
    header.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = 'Command Output & Chat';
    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    const clearBtn = document.createElement('button');
    clearBtn.className = 'panel-link';
    clearBtn.textContent = 'Clear';
    clearBtn.onclick = () => {
      this.messages = [];
      chrome.storage?.local?.set?.({ pawplyHistory: [] }).catch(() => {});
      this.renderPanel();
    };
    const closeBtn = document.createElement('button');
    closeBtn.className = 'panel-link';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => this.togglePanel('chat');
    actions.append(clearBtn, closeBtn);
    header.append(title, actions);
    this.panel.appendChild(header);

    const feed = document.createElement('div');
    feed.className = 'chat-feed';
    const recent = (this.messages || []).slice(-14);
    if (!recent.length) {
      const empty = document.createElement('div');
      empty.className = 'plan-sub';
      empty.textContent = 'Turn on Voice (🎤) or open a menu to instruct Pawply.';
      feed.appendChild(empty);
    } else {
      for (const m of recent) {
        const bubble = document.createElement('div');
        bubble.className = `msg ${m.role === 'user' ? 'user' : 'pet'}`;
        bubble.textContent = m.text;
        feed.appendChild(bubble);
      }
    }
    this.panel.appendChild(feed);
  }

  async _renderTabsPanel() {
    const isGlobalDnd = Boolean(this.overlay.settings?.dnd);
    const header = document.createElement('div');
    header.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = 'Tabs & Do Not Disturb';

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    const myTabId = this.overlay?.myTabId;
    const isTabMuted = Boolean(myTabId && Array.isArray(this.overlay.settings?.dndTabIds) && this.overlay.settings.dndTabIds.includes(myTabId));
    const silenceHereBtn = document.createElement('button');
    silenceHereBtn.className = `panel-link${isTabMuted ? ' active' : ''}`;
    silenceHereBtn.textContent = isTabMuted ? 'Unmute This Tab' : 'Mute This Tab';
    silenceHereBtn.title = isTabMuted
      ? 'Turn DND OFF for the current tab — bring your pet back here'
      : 'Turn DND ON for the current tab — hides the pet while keeping the dock accessible';
    silenceHereBtn.onclick = async () => {
      const res = await this.agent._sendRuntime({ type: 'PAWPLY_TOGGLE_TAB_DND', payload: { force: !isTabMuted } }, 800);
      if (res?.dndTabIds) this.overlay.updateSettings({ dndTabIds: res.dndTabIds });
      this._renderTabsPanelWrapper();
    };

    const allDndBtn = document.createElement('button');
    allDndBtn.className = `dnd-toggle-pill${isGlobalDnd ? ' active' : ''}`;
    allDndBtn.textContent = isGlobalDnd ? 'All DND: ON' : 'All DND: OFF';
    allDndBtn.onclick = () => {
      this.toggleDndMode();
      this._renderTabsPanelWrapper();
    };

    const closeBtn = document.createElement('button');
    closeBtn.className = 'panel-link';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => this.togglePanel('tabs');

    actions.append(silenceHereBtn, allDndBtn, closeBtn);
    header.append(title, actions);
    this.panel.appendChild(header);

    const hint = document.createElement('div');
    hint.className = 'plan-sub';
    hint.style.marginBottom = '8px';
    hint.textContent = 'Select tabs for DND — your pet stays hidden & quiet there while the dock stays available to toggle DND.';
    this.panel.appendChild(hint);

    const loading = document.createElement('div');
    loading.className = 'plan-sub';
    loading.textContent = 'Loading open tabs...';
    this.panel.appendChild(loading);

    const res = await this.agent._sendRuntime({ type: 'PAWPLY_LIST_TABS' }, 1000);
    if (this.activePanel !== 'tabs') return;
    loading.remove();

    const tabs = (res?.tabs || []).slice().sort((a, b) => (b.isJobTab ? 1 : 0) - (a.isJobTab ? 1 : 0));
    if (tabs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'plan-sub';
      empty.textContent = 'No tabs found in this window.';
      this.panel.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '6px';
    for (const tab of tabs) {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '6px';

      const goBtn = document.createElement('button');
      goBtn.className = 'quest-card-btn';
      goBtn.style.flex = '1';
      goBtn.style.minWidth = '0';
      const tag = tab.active ? '[HERE] ' : tab.isJobTab ? '[JOB] ' : '';
      goBtn.textContent = `${tag}${tab.title}`;
      if (tab.active) goBtn.style.opacity = '0.78';
      goBtn.onclick = async () => {
        this.togglePanel('tabs');
        await this.agent._sendRuntime({ type: 'PAWPLY_SWITCH_TAB', payload: { tabId: tab.id } }, 800);
      };

      const dndPill = document.createElement('button');
      dndPill.className = `dnd-toggle-pill${tab.isDnd ? ' active' : ''}`;
      dndPill.style.flexShrink = '0';
      dndPill.textContent = tab.isDnd ? 'DND ON' : 'DND';
      dndPill.title = tab.isDnd
        ? 'Pawply stays off this tab — click to allow Pawply here'
        : 'Mark this tab DND so Pawply never enters or disturbs it';
      dndPill.onclick = async () => {
        const tg = await this.agent._sendRuntime({
          type: 'PAWPLY_TOGGLE_TAB_DND',
          payload: { tabId: tab.id, force: !tab.isDnd }
        }, 800);
        if (tg?.ok) {
          this.overlay.updateSettings({ dndTabIds: tg.dndTabIds });
          if (this.activePanel === 'tabs') this.renderPanel();
        }
      };

      row.append(goBtn, dndPill);
      list.appendChild(row);
    }
    this.panel.appendChild(list);
  }

  _renderTabsPanelWrapper() {
    if (this.activePanel === 'tabs') this.renderPanel();
  }

  _makePanelTop(titleText, extraBtnText = null, onExtra = null) {
    const top = document.createElement('div');
    top.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = titleText;

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.gap = '6px';

    if (extraBtnText && onExtra) {
      const ex = document.createElement('button');
      ex.className = 'panel-link';
      ex.textContent = extraBtnText;
      ex.onclick = onExtra;
      right.appendChild(ex);
    }

    const close = document.createElement('button');
    close.className = 'panel-link';
    close.textContent = 'Close';
    close.onclick = () => this.togglePanel(this.activePanel);
    right.appendChild(close);

    top.append(title, right);
    return top;
  }

  _renderPetPanel() {
    const s = this.overlay.settings;
    this.panel.appendChild(this._makePanelTop('Pet'));

    const addLabel = (txt) => {
      const l = document.createElement('div');
      l.className = 'sec-label';
      l.textContent = txt;
      this.panel.appendChild(l);
    };

    addLabel('Species');
    const spRow = document.createElement('div');
    spRow.className = 'opt-row';
    for (const sp of SPECIES_OPTIONS) {
      const b = document.createElement('button');
      b.className = `opt-btn ${s.species === sp.id ? 'active' : ''}`;
      b.textContent = sp.label;
      b.onclick = () => {
        this.overlay.updateSettings({ species: sp.id });
        this.syncTheme();
        this.renderPanel();
      };
      spRow.appendChild(b);
    }
    this.panel.appendChild(spRow);

    addLabel('Coat');
    const cRow = document.createElement('div');
    cRow.className = 'swatch-row';
    for (const [id, pal] of getCoatsForSpecies(s.species)) {
      const d = document.createElement('button');
      d.className = `swatch-dot ${s.coat === id ? 'active' : ''}`;
      d.style.background = pal.swatch;
      d.title = pal.label;
      d.onclick = () => {
        this.overlay.updateSettings({ coat: id });
        this.syncTheme();
        this.renderPanel();
      };
      cRow.appendChild(d);
    }
    this.panel.appendChild(cRow);

    addLabel('Accessory');
    const hRow = document.createElement('div');
    hRow.className = 'opt-row';
    for (const h of getHatsForSpecies(s.species)) {
      const b = document.createElement('button');
      b.className = `opt-btn ${s.hat === h.id ? 'active' : ''}`;
      b.textContent = h.label;
      b.onclick = () => { this.overlay.updateSettings({ hat: h.id }); this.renderPanel(); };
      hRow.appendChild(b);
    }
    this.panel.appendChild(hRow);

    addLabel('Behavior, Size & Audio');
    const mRow = document.createElement('div');
    mRow.className = 'opt-row';
    mRow.style.alignItems = 'center';
    for (const m of [{ id: 'parkour', label: 'Parkour' }, { id: 'chill', label: 'Chill' }]) {
      const b = document.createElement('button');
      b.className = `opt-btn ${s.mode === m.id ? 'active' : ''}`;
      b.textContent = m.label;
      b.onclick = () => { this.overlay.updateSettings({ mode: m.id }); this.renderPanel(); };
      mRow.appendChild(b);
    }

    const soundBtn = document.createElement('button');
    soundBtn.className = `opt-btn ${s.soundEnabled ? 'active' : ''}`;
    soundBtn.textContent = s.soundEnabled ? 'Sound On' : 'Muted';
    soundBtn.onclick = () => { this.overlay.updateSettings({ soundEnabled: !s.soundEnabled }); this.renderPanel(); };
    mRow.appendChild(soundBtn);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '1.1';
    slider.max = '2.2';
    slider.step = '0.05';
    slider.value = String(s.size || 1.65);
    slider.style.width = '96px';
    slider.oninput = (e) => this.overlay.updateSettings({ size: parseFloat(e.target.value) });
    mRow.appendChild(slider);

    const demoBtn = document.createElement('button');
    demoBtn.className = 'opt-btn';
    demoBtn.textContent = 'Job Playground';
    demoBtn.onclick = () => window.open(chrome.runtime.getURL('demo.html'), '_blank');
    mRow.appendChild(demoBtn);

    this.panel.appendChild(mRow);
  }

  _renderQuestsPanel() {
    const isDnd = Boolean(this.overlay.settings?.dnd);
    const settings = this.overlay.settings || {};
    const loopSt = this.agent.loopController?.getStatus?.() || { running: false };
    const siteKnow = classifyWebsiteKnowledge(window.location.href, document);
    const catalog = getAutomationCatalog(siteKnow);

    const header = document.createElement('div');
    header.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = `${siteKnow.label} · Automations`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    const dndTabsBtn = document.createElement('button');
    dndTabsBtn.className = 'dnd-toggle-pill';
    const dndCount = Array.isArray(settings.dndTabIds) ? settings.dndTabIds.length : 0;
    if (dndCount > 0 || isDnd) dndTabsBtn.classList.add('active');
    dndTabsBtn.textContent = dndCount > 0 ? `DND Tabs (${dndCount})` : 'DND Tabs';
    dndTabsBtn.onclick = () => this.togglePanel('tabs');

    const jobJumpBtn = document.createElement('button');
    jobJumpBtn.className = 'panel-link';
    jobJumpBtn.textContent = '💼 Job Mode →';
    jobJumpBtn.onclick = () => this.togglePanel('job');
    actions.append(dndTabsBtn, jobJumpBtn);
    header.append(title, actions);
    this.panel.appendChild(header);

    // Active Continuous Loop Banner + Stop Button
    if (loopSt.running) {
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(37,99,235,0.22);border:1px solid rgba(96,165,250,0.45);margin-bottom:8px;';
      const info = document.createElement('span');
      info.style.cssText = 'font-size:11px;font-weight:600;color:var(--glass-text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      info.textContent = `● ${loopSt.stateText || `${loopSt.label} (${loopSt.count})`}`;
      const stopBtn = document.createElement('button');
      stopBtn.className = 'dnd-toggle-pill active';
      stopBtn.textContent = 'Stop Loop';
      stopBtn.onclick = () => this.runStoryChoice('stop_loop');
      bar.append(info, stopBtn);
      this.panel.appendChild(bar);
    }

    // Platform-Relevant Watchers & Voice ONLY (no YouTube/Shorts toggles on GitHub/Canva/etc.)
    const watchLbl = document.createElement('div');
    watchLbl.className = 'sec-label';
    watchLbl.textContent = `${siteKnow.categoryLabel} · Watchers & Voice`;
    const watchRow = document.createElement('div');
    watchRow.className = 'opt-row';

    const voicePill = document.createElement('button');
    voicePill.className = `opt-btn${this.voice.enabled ? ' active' : ''}`;
    voicePill.textContent = this.voice.enabled ? '🎤 Voice ON' : '🎤 Voice OFF';
    voicePill.onclick = () => {
      this.toggleVoiceCommands();
      this.renderPanel();
    };
    watchRow.appendChild(voicePill);

    for (const w of catalog.relevantWatchers) {
      const enabled = w.def ? settings[w.key] !== false : Boolean(settings[w.key]);
      const pill = document.createElement('button');
      pill.className = `opt-btn${enabled ? ' active' : ''}`;
      pill.textContent = `${enabled ? '✓ ' : ''}${w.label}`;
      pill.onclick = () => {
        this.overlay.updateSettings({ [w.key]: !enabled });
        this.renderPanel();
      };
      watchRow.appendChild(pill);
    }
    this.panel.append(watchLbl, watchRow);

    const addSection = (secTitle, items) => {
      const lbl = document.createElement('div');
      lbl.className = 'sec-label';
      lbl.textContent = secTitle;
      const grid = document.createElement('div');
      grid.className = 'quest-grid';
      for (const item of items) {
        const b = document.createElement('button');
        b.className = 'quest-card-btn';
        const isActiveLoop = loopSt.running && loopSt.id === item.id;
        if (isActiveLoop) b.style.borderColor = '#60a5fa';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = isActiveLoop ? `● ${item.label}` : item.label;
        b.appendChild(nameSpan);
        if (isDnd && item.supportsDnd) {
          const badge = document.createElement('span');
          badge.className = 'dnd-tag';
          badge.textContent = 'BG';
          b.appendChild(badge);
        }
        b.onclick = () => {
          if (item.id === 'toggle_shorts_loop') {
            this.overlay.updateSettings({ autoScrollShorts: !settings.autoScrollShorts });
            this.renderPanel();
            return;
          }
          if (item.id === 'toggle_skip_ads') {
            this.overlay.updateSettings({ autoSkipAds: !(settings.autoSkipAds !== false) });
            this.renderPanel();
            return;
          }
          this.togglePanel('quests');
          this.runStoryChoice(item.id);
        };
        grid.appendChild(b);
      }
      this.panel.append(lbl, grid);
    };

    for (const section of catalog.sections) {
      addSection(section.title, section.items);
    }
  }

  _renderJobPanel() {
    const isDnd = Boolean(this.overlay.settings?.dnd);
    const settings = this.overlay.settings || {};
    const loopSt = this.agent.loopController?.getStatus?.() || { running: false };
    const q = this.quotaSummary || summarizeQuota();
    const counts = this.pipelineCounts || DEFAULT_PIPELINE_COUNTS;

    const header = document.createElement('div');
    header.className = 'panel-top';
    const title = document.createElement('span');
    title.textContent = '💼 Job Mode · Career Focus';

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    const cvBtn = document.createElement('button');
    cvBtn.className = 'panel-link';
    cvBtn.textContent = this.profile ? `CV: ${this.profile.name.split(' ')[0]}` : 'Equip CV';
    cvBtn.onclick = () => this.fileInput.click();

    const focusBtn = document.createElement('button');
    focusBtn.className = `dnd-toggle-pill${settings.careerMode ? ' active' : ''}`;
    focusBtn.textContent = settings.careerMode ? '● Focus ON' : 'Start Focus';
    focusBtn.onclick = () => {
      this.togglePanel('job');
      this.runStoryChoice('toggle_career_mode');
    };
    actions.append(cvBtn, focusBtn);
    header.append(title, actions);
    this.panel.appendChild(header);

    // Quota & Credit Banner (10 Free Apps -> ₹20 / 100 Apps)
    const quotaBox = document.createElement('div');
    quotaBox.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.35);margin-bottom:8px;';
    const qText = document.createElement('div');
    qText.style.cssText = 'font-size:11px;line-height:1.35;color:var(--glass-text);min-width:0;';
    qText.innerHTML = `<strong>${q.tierLabel}</strong> · Applied: ${q.totalApplied || 0}${this.profile ? ` · CV Ready (${(this.profile.skills || []).slice(0, 3).join(', ')})` : ' · Equip Resume PDF for higher match rate'}`;
    const qBtn = document.createElement('button');
    qBtn.className = 'dnd-toggle-pill active';
    qBtn.textContent = q.canApply ? '+100 Apps (₹20)' : 'Unlock 100 (₹20)';
    qBtn.onclick = async () => {
      const res = await activateCareerPack20();
      this.quotaSummary = res.summary;
      this.renderStoryHud();
      this.renderPanel();
      this.overlay?.spawnBubble?.(`Unlocked +100 job credits! (${res.summary.remaining} left)`, { duration: 2800 });
    };
    quotaBox.append(qText, qBtn);
    this.panel.appendChild(quotaBox);

    if (loopSt.running) {
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(37,99,235,0.22);border:1px solid rgba(96,165,250,0.45);margin-bottom:8px;';
      const info = document.createElement('span');
      info.style.cssText = 'font-size:11px;font-weight:600;color:var(--glass-text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      info.textContent = `● ${loopSt.stateText || `${loopSt.label} (${loopSt.count})`}`;
      const stopBtn = document.createElement('button');
      stopBtn.className = 'dnd-toggle-pill active';
      stopBtn.textContent = 'Stop Loop';
      stopBtn.onclick = () => this.runStoryChoice('stop_loop');
      bar.append(info, stopBtn);
      this.panel.appendChild(bar);
    }

    // Pipeline counts (4 stages)
    const pipeRow = document.createElement('div');
    pipeRow.className = 'pipeline-row';
    for (const [key, label] of Object.entries(PIPELINE_STAGES)) {
      const pill = document.createElement('div');
      pill.className = 'pipeline-pill';
      pill.innerHTML = `<strong>${counts[key] || 0}</strong><span>${label}</span>`;
      pipeRow.appendChild(pill);
    }
    this.panel.appendChild(pipeRow);

    // Job Mode Focused Action Grid
    const jLbl = document.createElement('div');
    jLbl.className = 'sec-label';
    jLbl.textContent = 'Focused Job Workflows';
    const grid = document.createElement('div');
    grid.className = 'quest-grid';
    for (const item of JOB_MODE_ACTIONS) {
      const b = document.createElement('button');
      b.className = 'quest-card-btn';
      const isActiveLoop = loopSt.running && loopSt.id === item.id;
      if (isActiveLoop) b.style.borderColor = '#10b981';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = isActiveLoop ? `● ${item.label}` : item.label;
      b.appendChild(nameSpan);
      if (isDnd && item.supportsDnd) {
        const badge = document.createElement('span');
        badge.className = 'dnd-tag';
        badge.textContent = 'BG';
        b.appendChild(badge);
      }
      b.onclick = () => {
        this.togglePanel('job');
        this.runStoryChoice(item.id);
      };
      grid.appendChild(b);
    }
    this.panel.append(jLbl, grid);
  }

  _renderPlanPanel() {
    const lv = getLevelInfo(this.questStats.xp);
    const q = this.quotaSummary || summarizeQuota();
    this.panel.appendChild(this._makePanelTop(`Lv.${lv.level} ${lv.title} · Career Credits`));
    const cvInfo = this.profile
      ? `Equipped CV: ${this.profile.name} (${(this.profile.skills || []).slice(0, 4).join(', ')})`
      : 'No CV equipped yet — drop a Resume PDF on the dock (+20 XP)!';
    const sub = document.createElement('div');
    sub.className = 'plan-sub';
    sub.textContent = `${q.tierLabel} · Applied: ${q.totalApplied || 0} · XP: ${lv.xp}\n${cvInfo}`;
    sub.style.whiteSpace = 'pre-wrap';
    this.panel.appendChild(sub);

    const grid = document.createElement('div');
    grid.className = 'plan-grid';
    grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';

    const trialCard = document.createElement('div');
    trialCard.className = `plan-card ${q.freeRemaining > 0 && q.paidCredits === 0 ? 'highlight' : ''}`;
    trialCard.innerHTML = `<div style="font-weight:700;font-size:11px;">Free Trial</div><div class="plan-price">Free</div><div class="plan-sub">First 10 job applications (${q.freeRemaining}/10 left)</div>`;

    const packCard = document.createElement('div');
    packCard.className = `plan-card ${q.paidCredits > 0 || !q.canApply ? 'highlight' : ''}`;
    packCard.innerHTML = `<div style="font-weight:700;font-size:11px;">Career Pack</div><div class="plan-price">₹20</div><div class="plan-sub">100 job applications across all sites</div>`;

    const buyBtn = document.createElement('button');
    buyBtn.className = 'opt-btn active';
    buyBtn.style.marginTop = '8px';
    buyBtn.style.width = '100%';
    buyBtn.textContent = q.canApply ? 'Add 100 Apps (₹20)' : 'Unlock 100 Apps — ₹20';
    buyBtn.onclick = async () => {
      const res = await activateCareerPack20();
      this.quotaSummary = res.summary;
      this.renderStoryHud();
      this.renderPanel();
      this.overlay?.spawnBubble?.(`Unlocked +100 apps! (${res.summary.remaining} left)`, { duration: 2800 });
    };
    packCard.appendChild(buyBtn);

    grid.append(trialCard, packCard);
    this.panel.appendChild(grid);
  }
}
