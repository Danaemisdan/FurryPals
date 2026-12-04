import { pipeline, env } from '@huggingface/transformers';
import * as pdfjsLib from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs';

globalThis.pdfjsWorker = pdfjsWorker;

// MV3 strict compliance: local ORT folder + browser cache, disable blob workers
env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('ort/');

const TINY_MODEL_ID = 'HuggingFaceTB/SmolLM2-135M-Instruct';

let generator = null;
let loadingPromise = null;
let loadStatus = { state: 'idle', progress: 0, model: TINY_MODEL_ID, device: null, error: null };

function broadcastProgress() {
  chrome.runtime.sendMessage({
    type: 'PAWPLY_LLM_STATUS',
    payload: loadStatus
  }).catch(() => {});
}

async function createPipelineWithFallback(onProgress) {
  const devices = (typeof navigator !== 'undefined' && 'gpu' in navigator)
    ? ['webgpu', 'wasm']
    : ['wasm'];

  let lastErr = null;
  for (const device of devices) {
    try {
      const pipe = await pipeline('text-generation', TINY_MODEL_ID, {
        dtype: 'q4',
        device,
        progress_callback: onProgress
      });
      return { pipe, device };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('No ONNX backend available');
}

async function ensureModel() {
  if (generator) return generator;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      loadStatus = { state: 'downloading', progress: 4, model: TINY_MODEL_ID, device: null, error: null };
      broadcastProgress();

      const { pipe, device } = await createPipelineWithFallback((info) => {
        if (info?.status === 'progress' && typeof info.progress === 'number') {
          loadStatus = {
            state: 'downloading',
            progress: Math.min(99, Math.round(info.progress)),
            model: TINY_MODEL_ID,
            device: null,
            error: null
          };
          broadcastProgress();
        }
      });

      generator = pipe;
      loadStatus = { state: 'ready', progress: 100, model: TINY_MODEL_ID, device, error: null };
      broadcastProgress();
      return generator;
    } catch (err) {
      loadStatus = {
        state: 'error',
        progress: 0,
        model: TINY_MODEL_ID,
        device: null,
        error: err?.message || 'Failed to load tiny LLM'
      };
      broadcastProgress();
      loadingPromise = null;
      throw err;
    }
  })();

  return loadingPromise;
}

async function generateText(systemPrompt, userPrompt, maxNewTokens = 120) {
  const pipe = await ensureModel();
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ];
  const out = await pipe(messages, {
    max_new_tokens: maxNewTokens,
    temperature: 0.6,
    do_sample: true,
    return_full_text: false
  });
  const generated = out?.[0]?.generated_text;
  let text = '';
  if (Array.isArray(generated)) {
    const last = generated[generated.length - 1];
    text = (last?.content || '').trim();
  } else {
    text = String(generated || '').trim();
  }
  return text.replace(/<\|im_end\|>|<\|im_start\|>(?:assistant|system|user)?/gi, '').trim();
}

async function extractPdfFromBytes(byteArray) {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(byteArray) });
  const pdf = await loadingTask.promise;
  const pages = [];
  const previewPages = [];
  const maxPreview = Math.min(pdf.numPages, 4);

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item) => item.str || '').filter(Boolean);
    pages.push(strings.join(' '));

    if (i <= maxPreview && typeof document !== 'undefined') {
      try {
        const baseVp = page.getViewport({ scale: 1 });
        const targetWidth = 640;
        const scale = Math.min(1.6, Math.max(0.6, targetWidth / Math.max(1, baseVp.width)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          previewPages.push(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch (_) {}
    }
  }

  return {
    pageCount: pdf.numPages,
    pagesText: pages,
    previewPages,
    text: pages.join('\n\n').replace(/[ \t]+/g, ' ').trim()
  };
}

// Auto-start loading the embedded local LLM as soon as the offscreen host spins up
ensureModel().catch(() => {});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen') return;

  if (msg.type === 'OFFSCREEN_LLM_STATUS') {
    sendResponse(loadStatus);
    return;
  }

  if (msg.type === 'OFFSCREEN_LLM_WARMUP') {
    ensureModel()
      .then(() => sendResponse({ ok: true, status: loadStatus }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'load-failed', status: loadStatus }));
    return true;
  }

  if (msg.type === 'OFFSCREEN_LLM_GENERATE') {
    generateText(msg.systemPrompt, msg.userPrompt, msg.maxTokens || 120)
      .then((text) => sendResponse({ ok: true, text, model: TINY_MODEL_ID }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'gen-failed' }));
    return true;
  }

  if (msg.type === 'OFFSCREEN_PARSE_PDF') {
    extractPdfFromBytes(msg.bytes || [])
      .then((res) => sendResponse({ ok: true, ...res }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'pdf-parse-failed' }));
    return true;
  }

  if (msg.type === 'OFFSCREEN_ANALYZE_IMAGE') {
    (async () => {
      try {
        if (typeof LanguageModel !== 'undefined' && typeof LanguageModel.create === 'function' && msg.imageDataUrl) {
          const avail = typeof LanguageModel.availability === 'function' ? await LanguageModel.availability() : 'available';
          if (avail && avail !== 'unavailable') {
            const blob = await (await fetch(msg.imageDataUrl)).blob();
            const session = await LanguageModel.create({
              expectedInputs: [{ type: 'image' }, { type: 'text' }]
            });
            const out = await session.prompt([
              {
                role: 'user',
                content: [
                  { type: 'text', value: msg.prompt || 'Describe this image concisely and transcribe any visible text.' },
                  { type: 'image', value: blob }
                ]
              }
            ]);
            if (out && String(out).trim()) {
              sendResponse({ ok: true, text: String(out).trim(), source: 'gemini-nano-vision' });
              return;
            }
          }
        }
      } catch (_) {}
      sendResponse({ ok: false, text: null });
    })();
    return true;
  }
});
