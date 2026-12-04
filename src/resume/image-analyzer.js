// Instant local image visual analyzer + Chromium TextDetector/FaceDetector OCR + multimodal Vision bridge

const NAMED_COLORS = [
  { name: 'charcoal black', r: 24, g: 24, b: 32 },
  { name: 'slate gray', r: 95, g: 105, b: 122 },
  { name: 'silver white', r: 228, g: 232, b: 240 },
  { name: 'cream beige', r: 224, g: 204, b: 176 },
  { name: 'warm brown', r: 102, g: 64, b: 44 },
  { name: 'warm tan', r: 196, g: 146, b: 98 },
  { name: 'amber gold', r: 224, g: 168, b: 56 },
  { name: 'crimson red', r: 196, g: 56, b: 58 },
  { name: 'emerald green', r: 48, g: 148, b: 96 },
  { name: 'sky blue', r: 72, g: 156, b: 228 },
  { name: 'deep navy', r: 28, g: 48, b: 96 },
  { name: 'neon violet', r: 146, g: 96, b: 236 }
];

function nearestColorName(r, g, b) {
  let best = 'neutral tone';
  let minDist = Infinity;
  for (const c of NAMED_COLORS) {
    const d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
    if (d < minDist) {
      minDist = d;
      best = c.name;
    }
  }
  return best;
}

async function loadImageAndDownscale(dataUrl, maxDim = 768) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image load failed'));
    el.src = dataUrl;
  });

  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, dw, dh);
  return { img, canvas, ctx, width: w, height: h, scaledWidth: dw, scaledHeight: dh };
}

function inspectCanvasFeatures(canvas, ctx) {
  const w = canvas.width;
  const h = canvas.height;
  const { data } = ctx.getImageData(0, 0, w, h);

  let lumSum = 0;
  let edgeCount = 0;
  let skinCount = 0;
  const buckets = new Map();
  const rowEdges = new Float32Array(h);

  const step = Math.max(1, Math.floor(Math.min(w, h) / 96));
  let sampleTotal = 0;

  for (let y = 0; y < h; y += step) {
    let rowDiff = 0;
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += lum;
      sampleTotal++;

      const name = nearestColorName(r, g, b);
      buckets.set(name, (buckets.get(name) || 0) + 1);

      // Simple skin-tone heuristic
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && (r - Math.min(g, b)) > 15) {
        skinCount++;
      }

      if (x + step < w) {
        const nIdx = (y * w + (x + step)) * 4;
        const nLum = 0.299 * data[nIdx] + 0.587 * data[nIdx + 1] + 0.114 * data[nIdx + 2];
        const diff = Math.abs(lum - nLum);
        if (diff > 28) edgeCount++;
        rowDiff += diff;
      }
    }
    rowEdges[y] = rowDiff / Math.max(1, w / step);
  }

  const avgLum = lumSum / Math.max(1, sampleTotal);
  const edgeRatio = edgeCount / Math.max(1, sampleTotal);
  const skinRatio = skinCount / Math.max(1, sampleTotal);
  const topColors = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  const orientation = w > h * 1.15 ? 'landscape' : h > w * 1.15 ? 'portrait' : 'square';
  const lighting = avgLum < 85 ? 'dark/low-key' : avgLum > 175 ? 'bright/high-key' : 'balanced';

  let sceneHint = 'visual image';
  if (edgeRatio > 0.22 && avgLum > 150) sceneHint = 'document / bright screenshot with dense text';
  else if (edgeRatio > 0.22) sceneHint = 'UI screenshot or high-detail graphic';
  else if (skinRatio > 0.08) sceneHint = 'photo / portrait';

  // Detect high-contrast horizontal regions for pet jump focus targets
  const regions = [];
  const bandHeight = Math.max(1, Math.floor(h / 5));
  for (let b = 0; b < 5; b++) {
    let sum = 0;
    const y0 = b * bandHeight;
    const y1 = Math.min(h, y0 + bandHeight);
    for (let y = y0; y < y1; y += step) sum += rowEdges[y];
    const score = sum / Math.max(1, (y1 - y0) / step);
    if (score > 8) {
      regions.push({
        kind: 'focus',
        label: `Section ${b + 1}`,
        xRatio: 0.5,
        yRatio: (b + 0.5) / 5
      });
    }
  }

  return { orientation, lighting, sceneHint, topColors, regions, edgeRatio };
}

async function detectWithChromeVisionAPIs(canvas) {
  let ocrText = '';
  const ocrBoxes = [];
  let faceCount = 0;

  try {
    if (typeof window !== 'undefined' && 'TextDetector' in window) {
      const detector = new window.TextDetector();
      const blocks = await Promise.race([
        detector.detect(canvas),
        new Promise((r) => setTimeout(() => r([]), 1000))
      ]);
      if (Array.isArray(blocks) && blocks.length) {
        const lines = [];
        for (const blk of blocks) {
          const val = (blk.rawValue || '').trim();
          if (!val) continue;
          lines.push(val);
          const bb = blk.boundingBox;
          if (bb && canvas.width && canvas.height) {
            ocrBoxes.push({
              kind: 'ocr',
              label: val.slice(0, 40),
              xRatio: (bb.x + bb.width * 0.5) / canvas.width,
              yRatio: (bb.y + bb.height * 0.5) / canvas.height
            });
          }
        }
        ocrText = lines.join('\n').trim();
      }
    }
  } catch (_) {}

  try {
    if (typeof window !== 'undefined' && 'FaceDetector' in window) {
      const fd = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
      const faces = await Promise.race([
        fd.detect(canvas),
        new Promise((r) => setTimeout(() => r([]), 700))
      ]);
      if (Array.isArray(faces)) faceCount = faces.length;
    }
  } catch (_) {}

  return { ocrText, ocrBoxes, faceCount };
}

export async function analyzeUploadedImage(dataUrl) {
  const { canvas, ctx, width, height } = await loadImageAndDownscale(dataUrl, 768);
  const visual = inspectCanvasFeatures(canvas, ctx);
  const chromeDet = await detectWithChromeVisionAPIs(canvas);

  const compactDataUrl = canvas.toDataURL('image/jpeg', 0.82);

  // Try local multimodal Gemini Nano Vision if available in browser/offscreen
  let aiVisionSummary = '';
  let aiVisionText = '';
  try {
    const res = await Promise.race([
      chrome.runtime.sendMessage({
        type: 'PAWPLY_ANALYZE_IMAGE_AI',
        payload: {
          imageDataUrl: compactDataUrl,
          prompt: 'Describe the main subject/scene concisely in 1 sentence, then list ANY visible text in the image verbatim on a new line prefixed with TEXT:.'
        }
      }).catch(() => null),
      new Promise((r) => setTimeout(() => r(null), 2600))
    ]);
    if (res?.text) {
      const raw = res.text.trim();
      const textMarker = raw.match(/\bTEXT:\s*([\s\S]+)$/i);
      if (textMarker) {
        aiVisionSummary = raw.slice(0, textMarker.index).trim();
        const extracted = textMarker[1].trim();
        if (!/^(none|no text|n\/a)/i.test(extracted)) aiVisionText = extracted;
      } else {
        aiVisionSummary = raw;
      }
    }
  } catch (_) {}

  const combinedText = [chromeDet.ocrText, aiVisionText].filter(Boolean).join('\n').trim();
  const faceNote = chromeDet.faceCount > 0
    ? `${chromeDet.faceCount} face${chromeDet.faceCount > 1 ? 's' : ''} detected, `
    : '';

  const fallbackDesc = `${visual.orientation} ${visual.sceneHint} (${width}x${height}px, ${visual.lighting} lighting, ${faceNote}colors: ${visual.topColors.join(', ')})`;

  const summaryParts = [];
  summaryParts.push(`• ${aiVisionSummary || fallbackDesc}`);
  if (combinedText) {
    summaryParts.push(`• Text in image: "${combinedText.replace(/\s+/g, ' ').slice(0, 180)}"`);
  } else if (visual.edgeRatio > 0.2) {
    summaryParts.push('• Visual text blocks spotted — ask me about any part of the image.');
  } else {
    summaryParts.push(`• Palette: ${visual.topColors.join(', ')} (${visual.lighting}).`);
  }

  return {
    compactDataUrl,
    text: combinedText,
    visualDesc: aiVisionSummary || fallbackDesc,
    summary: summaryParts.join('\n'),
    regions: chromeDet.ocrBoxes.length ? chromeDet.ocrBoxes : visual.regions,
    width,
    height,
    colors: visual.topColors
  };
}
