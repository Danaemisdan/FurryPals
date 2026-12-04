export const PORTAL_CSS = `
  .pawply-portal {
    position: fixed;
    width: 44px;
    height: 112px;
    transform: translate(-50%, -50%) scale(0.1);
    border-radius: 50%;
    pointer-events: none;
    background: radial-gradient(ellipse at center, #ffffff 0%, #c084fc 34%, #ec4899 68%, rgba(99, 102, 241, 0) 100%);
    box-shadow:
      0 0 26px rgba(192, 132, 252, 0.82),
      0 0 48px rgba(236, 72, 153, 0.48),
      inset 0 0 18px rgba(255, 255, 255, 0.92);
    opacity: 0;
    animation: pawply-portal-life 820ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
  .pawply-portal.floor {
    width: 260px;
    height: 56px;
    background: radial-gradient(ellipse at center, rgba(255,255,255,0.95) 0%, rgba(192,132,252,0.82) 40%, rgba(236,72,153,0.48) 72%, rgba(99,102,241,0) 100%);
    box-shadow:
      0 0 38px rgba(192, 132, 252, 0.85),
      0 -22px 54px rgba(236, 72, 153, 0.34),
      inset 0 0 22px rgba(255, 255, 255, 0.95);
  }

  /* Persistent big studio portal right on top of the dock when customizing */
  .pawply-studio-portal {
    position: fixed;
    width: 270px;
    height: 56px;
    transform: translate(-50%, -50%) scale(0);
    border-radius: 50%;
    pointer-events: none;
    opacity: 0;
    z-index: 0;
    background: radial-gradient(ellipse at center, rgba(255,255,255,0.96) 0%, rgba(192,132,252,0.78) 42%, rgba(236,72,153,0.45) 74%, rgba(99,102,241,0) 100%);
    box-shadow:
      0 0 42px rgba(192, 132, 252, 0.85),
      0 -26px 65px rgba(236, 72, 153, 0.32),
      inset 0 0 24px rgba(255, 255, 255, 0.95);
    transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease;
  }
  .pawply-studio-portal.open {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
  .pawply-studio-portal.closed {
    opacity: 0.15;
    transform: translate(-50%, -50%) scale(0.08);
  }

  /* Laser / Saber scan ring sweeping over pet on customization */
  .pawply-saber-ring {
    position: fixed;
    width: 156px;
    height: 22px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    pointer-events: none;
    border: 2.5px solid #67e8f9;
    background: radial-gradient(ellipse at center, rgba(103, 232, 249, 0.35) 0%, rgba(192, 132, 252, 0.15) 60%, transparent 100%);
    box-shadow:
      0 0 18px rgba(103, 232, 249, 0.95),
      0 0 36px rgba(192, 132, 252, 0.75),
      inset 0 0 12px rgba(255, 255, 255, 0.85);
    animation: pawply-saber-sweep 420ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }
  @keyframes pawply-saber-sweep {
    0% { opacity: 0; margin-top: 24px; transform: translate(-50%, -50%) scale(0.6); }
    20% { opacity: 1; transform: translate(-50%, -50%) scale(1.06); }
    55% { opacity: 1; margin-top: -112px; transform: translate(-50%, -50%) scale(1.02); }
    100% { opacity: 0; margin-top: -20px; transform: translate(-50%, -50%) scale(0.75); }
  }
  @keyframes pawply-portal-life {
    0% { opacity: 0; transform: translate(-50%, -50%) scale(0.15); }
    22% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
    72% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    100% { opacity: 0; transform: translate(-50%, -50%) scale(0.1); }
  }
  @keyframes pawply-portal-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  /* AirDrop / Quick Look floating glassmorphic document & image viewer */
  .pawply-doc-card {
    position: fixed;
    left: 50%;
    top: 46%;
    transform: translate(-50%, calc(-50% + 56px)) scale(0.76);
    width: min(620px, 82vw);
    max-height: calc(100vh - 154px);
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: rgba(16, 20, 32, 0.42);
    backdrop-filter: blur(28px) saturate(185%);
    -webkit-backdrop-filter: blur(28px) saturate(185%);
    border: 1px solid rgba(255, 255, 255, 0.24);
    box-shadow:
      0 32px 84px rgba(0, 0, 0, 0.56),
      inset 0 1px 0 rgba(255, 255, 255, 0.34),
      inset 0 -1px 0 rgba(255, 255, 255, 0.08);
    color: #f8fafc;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    z-index: 3;
    transition: opacity 260ms ease, transform 440ms cubic-bezier(0.22, 1.24, 0.36, 1);
  }
  .pawply-doc-card.single-page {
    width: auto;
    min-width: min(440px, 76vw);
    max-width: min(640px, 82vw);
  }
  .pawply-doc-card.open {
    opacity: 1;
    pointer-events: auto;
    transform: translate(-50%, -50%) scale(1);
  }
  .pawply-doc-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 12px 9px 16px;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.04));
    border-bottom: 1px solid rgba(255, 255, 255, 0.16);
    font-size: 12px;
    font-weight: 700;
    flex-shrink: 0;
    position: relative;
    z-index: 2;
  }
  .pawply-doc-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .pawply-doc-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: rgba(248, 250, 252, 0.94);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  }
  /* Translucent glassmorphic window controls */
  .pawply-xp-controls {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .pawply-xp-btn {
    width: 24px;
    height: 24px;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: rgba(255, 255, 255, 0.96);
    font-size: 13px;
    font-weight: 800;
    line-height: 1;
    cursor: pointer;
    padding: 0;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.28);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.45),
      0 2px 8px rgba(0, 0, 0, 0.28);
    transition: filter 120ms ease, transform 90ms ease, background 140ms ease;
  }
  .pawply-xp-btn:hover {
    filter: brightness(1.16);
  }
  .pawply-xp-btn:active {
    transform: translateY(0.5px) scale(0.95);
    filter: brightness(0.92);
  }
  .pawply-xp-min {
    background: linear-gradient(180deg, rgba(96, 165, 250, 0.44), rgba(37, 99, 235, 0.32));
  }
  .pawply-xp-close {
    background: linear-gradient(180deg, rgba(248, 113, 113, 0.50), rgba(220, 38, 38, 0.36));
  }
  .pawply-doc-stage {
    position: relative;
    flex: 1;
    min-height: 180px;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 12px;
    background: rgba(255, 255, 255, 0.04);
  }
  .pawply-doc-card.single-page .pawply-doc-stage {
    padding: 10px;
    overflow: hidden;
    justify-content: center;
  }
  .pawply-doc-page {
    width: 100%;
    height: auto;
    display: block;
    border-radius: 10px;
    box-shadow: 0 8px 26px rgba(0, 0, 0, 0.32);
    background: rgba(255, 255, 255, 0.96);
  }
  .pawply-doc-card.single-page .pawply-doc-page {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: calc(100vh - 216px);
    object-fit: contain;
  }
  .pawply-doc-text {
    width: 100%;
    font-size: 12px;
    line-height: 1.55;
    white-space: pre-wrap;
    color: rgba(241, 245, 249, 0.92);
    background: rgba(15, 23, 42, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 10px;
    padding: 16px 18px;
    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.18);
    box-sizing: border-box;
  }
  .pawply-doc-saber {
    position: absolute;
    left: 0;
    right: 0;
    width: 100%;
    height: 4px;
    top: 0;
    pointer-events: none;
    background: linear-gradient(90deg, transparent 0%, #38bdf8 18%, #ffffff 50%, #a855f7 82%, transparent 100%);
    box-shadow:
      0 0 22px 5px rgba(56, 189, 248, 0.85),
      0 0 44px 10px rgba(168, 85, 247, 0.45);
    opacity: 0;
    z-index: 6;
  }
  .pawply-doc-saber::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: -28px;
    height: 28px;
    background: linear-gradient(180deg, transparent, rgba(56, 189, 248, 0.18));
    pointer-events: none;
  }
  .pawply-doc-saber.scanning {
    animation: pawply-doc-sweep 1250ms cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite alternate;
  }
  @keyframes pawply-doc-sweep {
    0% { top: 0%; opacity: 0.25; }
    12% { opacity: 1; }
    88% { opacity: 1; }
    100% { top: calc(100% - 4px); opacity: 0.25; }
  }
`;

export function spawnPortalEffect(fxLayer, x, y, variant = 'vertical') {
  fxLayer.querySelectorAll('.pawply-portal').forEach((el) => el.remove());
  const ring = document.createElement('div');
  ring.className = variant === 'floor' ? 'pawply-portal floor' : 'pawply-portal';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  fxLayer.appendChild(ring);
  setTimeout(() => ring.remove(), 840);
}

export function spawnSaberScan(fxLayer, x, y) {
  fxLayer.querySelectorAll('.pawply-saber-ring').forEach((el) => el.remove());
  const ring = document.createElement('div');
  ring.className = 'pawply-saber-ring';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  fxLayer.appendChild(ring);
  setTimeout(() => ring.remove(), 440);
}
