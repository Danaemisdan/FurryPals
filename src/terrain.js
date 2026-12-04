export const MODAL_SELECTOR = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .artdeco-modal, .modal.show, .modal, [data-pawply-modal]';

const PLATFORM_SELECTOR = [
  'button',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="link"]',
  '[role="listitem"]',
  '[role="treeitem"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[contenteditable="true"]',
  '[data-slate-editor="true"]',
  '[data-tooltip]',
  '[data-list-item-id]',
  '[tabindex="0"]',
  'input:not([type="hidden"])',
  'textarea',
  'select',
  'a[href]',
  'dialog[open]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[aria-modal="true"]',
  '.artdeco-modal',
  '.modal',
  '.job-card',
  '.card',
  'article',
  'h1',
  'h2',
  'h3',
  'p',
  'li',
  '[class*="messageContent"]',
  '[data-pawply-platform]'
].join(',');

export function getEffectiveZIndex(el) {
  let maxZ = 0;
  let cur = el;
  while (cur && cur !== document.documentElement) {
    try {
      if (cur.matches?.('dialog[open], [popover]:popover-open')) {
        maxZ = Math.max(maxZ, 2000000);
      }
      const win = cur.ownerDocument?.defaultView || window;
      const st = win.getComputedStyle(cur);
      const z = parseInt(st.zIndex, 10);
      if (!Number.isNaN(z) && (st.position !== 'static' || cur.hasAttribute('role') || cur.matches?.(MODAL_SELECTOR))) {
        maxZ = Math.max(maxZ, z);
      }
    } catch (_) {}
    cur = cur.parentElement;
  }
  return maxZ;
}

export function findVisiblePopups(ignoreHost = null) {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const candidates = [];
  const seen = new Set();

  const roots = collectSearchRoots(ignoreHost);
  for (const { root, ox, oy } of roots) {
    let nodes;
    try {
      nodes = root.querySelectorAll(`${MODAL_SELECTOR}, [class*="modal-dialog" i], [class*="modal-content" i], [class*="popup" i][role], [popover]:popover-open`);
    } catch (_) {
      continue;
    }
    let domOrder = 0;
    for (const el of nodes) {
      domOrder++;
      if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) continue;
      if (seen.has(el)) continue;

      const win = el.ownerDocument?.defaultView || window;
      const style = win.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) continue;

      // If this element is an outer backdrop holding a smaller inner modal card, skip the backdrop wrapper
      const innerCard = el.querySelector?.('.artdeco-modal, .modal-dialog, .modal-content, [role="dialog"] > div');
      if (innerCard && innerCard !== el) {
        const ir = innerCard.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        if (ir.width >= 150 && ir.height >= 80 && (er.width > vw * 0.92 || er.height > vh * 0.92)) {
          continue;
        }
      }

      const rawRect = el.getBoundingClientRect();
      const rect = {
        left: rawRect.left + ox,
        right: rawRect.right + ox,
        top: rawRect.top + oy,
        bottom: rawRect.bottom + oy,
        width: rawRect.width,
        height: rawRect.height
      };
      if (rect.width < 140 || rect.height < 64) continue;
      if (rect.bottom < 12 || rect.top > vh - 12 || rect.right < 12 || rect.left > vw - 12) continue;
      if (rect.width > vw * 0.95 && rect.height > vh * 0.95) continue;

      seen.add(el);
      candidates.push({
        el,
        rect,
        zIndex: getEffectiveZIndex(el),
        domOrder
      });
    }
  }

  // Sort highest z-index first, breaking ties by later DOM order
  candidates.sort((a, b) => (b.zIndex - a.zIndex) || (b.domOrder - a.domOrder));
  return candidates;
}

export function isControlElement(el) {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role') || '';
  const isButton = tag === 'button' || tag === 'a' || role === 'button' || role === 'tab' || role === 'menuitem' || role === 'listitem' || role === 'treeitem' || role === 'link' || el.classList.contains('btn') || el.hasAttribute('data-tooltip') || el.hasAttribute('data-list-item-id') || el.getAttribute('tabindex') === '0';
  const isInput = tag === 'input' || tag === 'textarea' || tag === 'select' || role === 'textbox' || role === 'combobox' || el.isContentEditable;
  const isModal = Boolean(el.closest(MODAL_SELECTOR));
  return isButton || isInput || isModal;
}

export function isStagnantElement(el) {
  let cur = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    try {
      const style = window.getComputedStyle(cur);
      if (style.position === 'fixed' || style.position === 'sticky') return true;
      const tag = cur.tagName.toLowerCase();
      const role = cur.getAttribute('role') || '';
      if (tag === 'header' || tag === 'nav' || role === 'navigation' || role === 'banner') {
        return true;
      }
    } catch (_) {
      break;
    }
    cur = cur.parentElement;
  }
  return false;
}

export function measureTightRect(el, isControl = isControlElement(el)) {
  const box = el.getBoundingClientRect();
  if (isControl) return box;

  // Measure actual rendered non-empty text glyph bounds via TreeWalker + Range
  try {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent || node.textContent.trim().length < 2) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      for (const r of rects) {
        if (r.width >= 20 && r.height >= 10 && r.bottom > 56 && r.top < window.innerHeight - 66) {
          return {
            left: Math.max(box.left, r.left),
            right: Math.min(box.right, r.right),
            top: Math.max(box.top, r.top),
            bottom: Math.min(box.bottom, r.bottom),
            width: Math.min(box.width, r.width),
            height: Math.min(box.height, r.height)
          };
        }
      }
    }
  } catch (_) {}

  return box;
}

export function collectSearchRoots(ignoreHost) {
  const roots = [];
  const visited = new Set();

  function walk(root, ox, oy, depth = 0) {
    if (!root || visited.has(root) || depth > 5) return;
    visited.add(root);
    roots.push({ root, ox, oy });

    let all;
    try {
      all = root.querySelectorAll('*');
    } catch (_) {
      return;
    }

    for (const el of all) {
      if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) continue;
      if (el.shadowRoot) {
        walk(el.shadowRoot, ox, oy, depth + 1);
      }
      if (el.tagName === 'IFRAME') {
        try {
          const doc = el.contentDocument;
          if (doc && doc.body) {
            const r = el.getBoundingClientRect();
            if (r.width >= 40 && r.height >= 40) {
              walk(doc, ox + r.left, oy + r.top, depth + 1);
            }
          }
        } catch (_) {}
      }
    }
  }

  walk(document, 0, 0, 0);
  return roots;
}

export function getElementViewportOffset(el) {
  if (!el || !el.ownerDocument || el.ownerDocument === document) {
    return { ox: 0, oy: 0 };
  }
  const roots = collectSearchRoots(null);
  for (const r of roots) {
    if (r.root === el.ownerDocument || (r.root.contains && r.root.contains(el))) {
      return { ox: r.ox, oy: r.oy };
    }
  }
  return { ox: 0, oy: 0 };
}

export function scanDomPlatforms(ignoreHost) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const platforms = [];
  const seen = new Set();

  const pushElementPlatform = (el, ox = 0, oy = 0, { forceModal = false, modalRank = 0, isPopupTop = false } = {}) => {
    if (!el || seen.has(el)) return;
    if (ignoreHost && (el === ignoreHost || ignoreHost.contains(el))) return;

    const win = el.ownerDocument?.defaultView || window;
    const style = win.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return;
    }

    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role') || '';
    const isButton = !isPopupTop && (tag === 'button' || tag === 'a' || role === 'button' || role === 'tab' || role === 'menuitem' || role === 'listitem' || role === 'treeitem' || role === 'link' || el.classList.contains('btn') || el.hasAttribute('data-tooltip') || el.hasAttribute('data-list-item-id') || el.getAttribute('tabindex') === '0');
    const isInput = !isPopupTop && (tag === 'input' || tag === 'textarea' || tag === 'select' || role === 'textbox' || role === 'combobox' || el.isContentEditable);
    const isModal = forceModal || Boolean(el.closest(MODAL_SELECTOR));
    const isControl = isButton || isInput || isModal;

    const rawRect = isPopupTop ? el.getBoundingClientRect() : measureTightRect(el, isControl);
    const rect = {
      left: rawRect.left + ox,
      right: rawRect.right + ox,
      top: rawRect.top + oy,
      bottom: rawRect.bottom + oy,
      width: rawRect.width,
      height: rawRect.height
    };
    if (rect.width < 10 || rect.height < 10) return;
    if (rect.bottom < 6 || rect.top > vh - 6) return;
    if (rect.right < 8 || rect.left > vw - 8) return;
    if (!isPopupTop && rect.width > vw * 0.9 && rect.height > vh * 0.78) return;

    seen.add(el);

    const zIndex = parseInt(style.zIndex, 10);
    let z = 8;
    if (isPopupTop) {
      z = 96 + Math.max(0, 16 - modalRank * 4);
    } else if (isModal) {
      z = 82 + Math.max(0, 16 - modalRank * 4);
    } else if (!Number.isNaN(zIndex) && zIndex >= 40) {
      z = 56;
    } else if (isButton || tag === 'h1' || tag === 'h2') {
      z = 22;
    }

    const kind = isPopupTop ? 'modal' : isButton ? 'button' : isInput ? 'input' : isModal ? 'modal' : 'text';
    const clampedMin = Math.max(24, rect.left + 6);
    const clampedMax = Math.min(vw - 24, rect.right - 6);
    if (clampedMax - clampedMin < 14) return;

    platforms.push({
      el,
      kind,
      isModal,
      isPopupTop,
      isStagnant: isStagnantElement(el),
      xMin: clampedMin,
      xMax: clampedMax,
      centerX: (clampedMin + clampedMax) / 2,
      y: Math.max(66, Math.min(vh - 72, rect.top - 1)),
      bottom: rect.bottom,
      width: clampedMax - clampedMin,
      height: rect.height,
      z
    });
  };

  // 1. Scan visible popups & modals FIRST (prevents dense pages like LinkedIn from hitting limit before modals)
  const popups = findVisiblePopups(ignoreHost);
  popups.forEach((popup, rank) => {
    const { ox, oy } = getElementViewportOffset(popup.el);
    // Climbable popup top surface so Pawply can jump & perch directly on top of open popups
    pushElementPlatform(popup.el, ox, oy, { forceModal: true, modalRank: rank, isPopupTop: true });
    try {
      const innerNodes = popup.el.querySelectorAll(PLATFORM_SELECTOR);
      for (const child of innerNodes) {
        if (platforms.length >= 340) break;
        pushElementPlatform(child, ox, oy, { forceModal: true, modalRank: rank });
      }
    } catch (_) {}
  });

  // 2. Scan regular viewport DOM nodes
  const roots = collectSearchRoots(ignoreHost);
  for (const { root, ox, oy } of roots) {
    let nodes;
    try {
      nodes = root.querySelectorAll(PLATFORM_SELECTOR);
    } catch (_) {
      continue;
    }
    for (const el of nodes) {
      if (platforms.length >= 340) break;
      pushElementPlatform(el, ox, oy);
    }
    if (platforms.length >= 340) break;
  }

  // 3. Sort so active popups / higher stacking z always sit at the top priority
  platforms.sort((a, b) => (b.isModal ? 1 : 0) - (a.isModal ? 1 : 0) || (b.z || 0) - (a.z || 0));
  return platforms;
}

export function findSupportingPlatform(platforms, x, y, preferModal = false) {
  let best = null;
  let bestScore = Infinity;
  const hasModal = preferModal || platforms.some((p) => p.isModal);

  for (const p of platforms) {
    if (x < p.xMin - 4 || x > p.xMax + 4) continue;
    if (p.y < y - 14) continue;
    const dy = p.y - y;
    const modalBonus = hasModal && p.isModal ? -160 : 0;
    const zBonus = -(p.z || 0) * 0.4;
    const score = dy + modalBonus + zBonus;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best;
}

export function squishElement(el) {
  if (!el || !el.isConnected) return;
  if (el.dataset.pawplySquishing === '1') return;

  el.dataset.pawplySquishing = '1';
  const prevTransition = el.style.transition;
  const prevTransform = el.style.transform;

  el.style.transition = 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';
  el.style.transform = `${prevTransform ? prevTransform + ' ' : ''}translateY(3px) scale(0.985)`.trim();

  setTimeout(() => {
    if (!el.isConnected) return;
    el.style.transition = 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)';
    el.style.transform = prevTransform;
    setTimeout(() => {
      if (!el.isConnected) return;
      el.style.transition = prevTransition;
      delete el.dataset.pawplySquishing;
    }, 230);
  }, 115);
}
