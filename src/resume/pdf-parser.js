import * as pdfjsLib from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs';

// Use in-memory worker handler so host-page CSP (LinkedIn, Discord, Gmail) or offscreen IPC never stalls PDF rendering
globalThis.pdfjsWorker = pdfjsWorker;

function extractPageLines(items) {
  let out = '';
  let lastY = null;
  for (const item of items || []) {
    const str = item.str || '';
    if (!str) continue;
    const y = item.transform?.[5];
    if (lastY !== null && typeof y === 'number' && Math.abs(y - lastY) > 4) {
      out += '\n';
    } else if (out && !out.endsWith(' ') && !out.endsWith('\n') && !str.startsWith(' ')) {
      out += ' ';
    }
    out += str;
    if (typeof y === 'number') lastY = y;
  }
  return out.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractPdfWithPreviews(file, maxPreviewPages = 6) {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false
  });
  const pdf = await loadingTask.promise;

  const pagesText = [];
  const previewPages = [];
  const previewLimit = Math.min(pdf.numPages, maxPreviewPages);

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pagesText.push(extractPageLines(content.items));

    if (i <= previewLimit && typeof document !== 'undefined') {
      const baseVp = page.getViewport({ scale: 1 });
      const targetWidth = Math.min(1120, Math.max(820, Math.round((window.innerWidth || 1280) * 0.85)));
      const scale = Math.min(2.2, Math.max(1.0, targetWidth / Math.max(1, baseVp.width)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        previewPages.push(canvas.toDataURL('image/png'));
      }
    }
  }

  return {
    pageCount: pdf.numPages,
    pagesText,
    previewPages,
    text: pagesText.join('\n\n').trim()
  };
}

export async function extractTextFromPdfFile(file) {
  const res = await extractPdfWithPreviews(file, 0);
  return {
    pageCount: res.pageCount,
    text: res.text
  };
}
