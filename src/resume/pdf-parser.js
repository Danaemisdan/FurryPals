import * as pdfjsLib from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs';

// Use in-memory worker handler so host-page CSP (LinkedIn, Discord, Gmail) or offscreen IPC never stalls PDF rendering
globalThis.pdfjsWorker = pdfjsWorker;

function joinLineSegments(spans) {
  if (!spans.length) return '';
  let text = spans[0].str;
  for (let i = 1; i < spans.length; i++) {
    const prev = spans[i - 1];
    const cur = spans[i];
    const prevEnd = prev.x + prev.w;
    const gap = cur.x - prevEnd;
    const avgChar = Math.max(2.8, (prev.h || 10) * 0.26);
    const touchesEmailOrDot = text.endsWith('@') || cur.str.startsWith('@') || (/^[a-z0-9]$/i.test(text.slice(-1)) && cur.str.startsWith('.'));
    if (!touchesEmailOrDot && gap > avgChar && !text.endsWith(' ') && !cur.str.startsWith(' ')) {
      text += ' ';
    }
    text += cur.str;
  }
  return text.replace(/[ \t]+/g, ' ').trim();
}

function splitRowSegments(rowSpans, pageWidth) {
  const sorted = [...rowSpans].sort((a, b) => a.x - b.x);
  const gutterThreshold = Math.max(36, pageWidth * 0.065);
  const groups = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const gap = cur.x - (prev.x + prev.w);
    if (gap > gutterThreshold) {
      groups.push([cur]);
    } else {
      groups[groups.length - 1].push(cur);
    }
  }
  return groups.map((grp) => ({
    xMin: grp[0].x,
    xMax: grp[grp.length - 1].x + grp[grp.length - 1].w,
    y: grp[0].y,
    h: grp[0].h,
    text: joinLineSegments(grp)
  })).filter((g) => g.text);
}

function extractPageLines(items, pageWidth = 600, pageHeight = 800) {
  const cleanItems = [];
  for (const item of items || []) {
    const str = String(item.str || '');
    if (!str.trim()) continue;
    const x = Number(item.transform?.[4] ?? 0);
    const y = Number(item.transform?.[5] ?? 0);
    const w = Number(item.width ?? 0);
    const h = Math.abs(Number(item.transform?.[3] ?? item.transform?.[0] ?? 10)) || 10;
    cleanItems.push({ str, x, y, w, h });
  }
  if (!cleanItems.length) return '';

  // Cluster items into visual horizontal rows by Y coordinate
  cleanItems.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of cleanItems) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - it.y) <= Math.max(4.5, it.h * 0.45)) {
      lastRow.push(it);
    } else {
      rows.push([it]);
    }
  }

  const DATE_ONLY_SEG_RE = /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}(?:\s*[-–—to]+\s*(?:present|current|now|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2}|\d{4}))?$/i;

  const segmentedRows = rows.map((r) => splitRowSegments(r, pageWidth));
  const twoColRows = segmentedRows.filter((segs) => segs.length >= 2);

  // Only treat as true multi-column sidebar layout if a consistent vertical gutter divides >= 4 substantial blocks
  // (NOT single-column Word/Google Docs CVs that merely right-align dates/cities or label: value pairs)
  if (twoColRows.length >= 4) {
    const splitMidpoints = twoColRows.map((segs) => (segs[0].xMax + segs[1].xMin) / 2);
    splitMidpoints.sort((a, b) => a - b);
    const gutterX = splitMidpoints[Math.floor(splitMidpoints.length / 2)];
    const rowsCrossingGutter = segmentedRows.filter((segs) =>
      segs.some((s) => s.xMin < gutterX - 18 && s.xMax > gutterX + 18)
    ).length;
    const substantialRightCols = twoColRows.filter((segs) => {
      const rightText = segs.slice(1).map((s) => s.text).join(' ').trim();
      return rightText.length >= 12 && !DATE_ONLY_SEG_RE.test(rightText);
    }).length;

    const rightStarts = twoColRows.map((segs) => segs[1].xMin).sort((a, b) => a - b);
    const medianRightX = rightStarts[Math.floor(rightStarts.length / 2)] || 0;
    const alignedRightRows = twoColRows.filter((segs) => Math.abs(segs[1].xMin - medianRightX) <= 24).length;

    const isTrueTwoColumn = gutterX >= pageWidth * 0.24
      && gutterX <= pageWidth * 0.58
      && rowsCrossingGutter / Math.max(1, segmentedRows.length) < 0.35
      && substantialRightCols >= 4
      && alignedRightRows >= 4;

    if (isTrueTwoColumn) {
      const headerFloorY = pageHeight * 0.8;
      const topBanner = [];
      const leftCol = [];
      const rightCol = [];

      for (const segs of segmentedRows) {
        if (segs.length === 1 && segs[0].y >= headerFloorY && (segs[0].xMax - segs[0].xMin) > pageWidth * 0.42) {
          topBanner.push(segs[0].text);
          continue;
        }
        for (const seg of segs) {
          const center = (seg.xMin + seg.xMax) / 2;
          if (center < gutterX) leftCol.push(seg.text);
          else rightCol.push(seg.text);
        }
      }

      return [...topBanner, '', ...leftCol, '', ...rightCol]
        .join('\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
  }

  // Natural top-to-bottom reading order for 1-column / hybrid layouts, keeping wide right-aligned columns cleanly delimited
  return segmentedRows
    .map((segs) => {
      if (segs.length === 1) return segs[0].text;
      let lineStr = segs[0].text;
      for (let i = 1; i < segs.length; i++) {
        const gap = segs[i].xMin - segs[i - 1].xMax;
        lineStr += gap > 75 && !/:$/.test(lineStr.trim()) ? `  |  ${segs[i].text}` : `  ${segs[i].text}`;
      }
      return lineStr;
    })
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
  const annotationLinks = [];
  const previewLimit = Math.min(pdf.numPages, maxPreviewPages);

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    pagesText.push(extractPageLines(content.items, baseVp.width, baseVp.height));

    // Extract embedded clickable links (LinkedIn, GitHub, mailto:, tel:, Portfolio) from Figma/Canva/Word PDFs!
    try {
      const anns = await page.getAnnotations();
      for (const a of anns || []) {
        const href = String(a?.url || a?.unsafeUrl || '').trim();
        if (href && !annotationLinks.includes(href)) annotationLinks.push(href);
      }
    } catch (_) {}

    if (i <= previewLimit && typeof document !== 'undefined') {
      const targetWidth = Math.min(1120, Math.max(720, Math.round((window.innerWidth || 1280) * 0.85)));
      const scale = Math.min(2.0, Math.max(0.85, targetWidth / Math.max(1, baseVp.width)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        previewPages.push(canvas.toDataURL('image/jpeg', 0.82));
      }
    }
  }

  let combinedText = pagesText.join('\n\n').trim();
  const isImageOnly = combinedText.length < 20 && previewPages.length > 0;
  if (annotationLinks.length) {
    combinedText += `\nLinks: ${annotationLinks.join(' ')}`;
  }

  return {
    pageCount: pdf.numPages,
    pagesText,
    previewPages,
    annotationLinks,
    isImageOnly,
    text: combinedText
  };
}

export async function extractTextFromPdfFile(file) {
  const res = await extractPdfWithPreviews(file, 0);
  return {
    pageCount: res.pageCount,
    annotationLinks: res.annotationLinks,
    text: res.text
  };
}
