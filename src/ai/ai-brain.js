import { PERSONALITY_LINES } from '../config.js';

let nanoSession = null;

export async function detectBuiltInAI() {
  try {
    if (typeof LanguageModel !== 'undefined' && typeof LanguageModel.availability === 'function') {
      const avail = await LanguageModel.availability();
      return avail && avail !== 'unavailable' ? avail : 'unavailable';
    }
  } catch (_) {}
  return 'unavailable';
}

async function promptGeminiNano(systemPrompt, userPrompt) {
  const avail = await detectBuiltInAI();
  if (avail !== 'available' && avail !== 'readily') return null;

  const work = (async () => {
    if (!nanoSession) {
      nanoSession = await LanguageModel.create({
        systemPrompt: systemPrompt || 'You are Pawply, a tiny cute AI job-hunting pet.'
      });
    }
    const out = await nanoSession.prompt(userPrompt);
    return String(out || '').trim();
  })();

  return Promise.race([
    work,
    new Promise((resolve) => setTimeout(() => resolve(null), 2200))
  ]).catch(() => null);
}

async function promptOffscreenTinyLLM(systemPrompt, userPrompt, maxTokens = 140) {
  if (typeof window !== 'undefined') {
    await chrome.runtime.sendMessage({ type: 'PAWPLY_ENSURE_OFFSCREEN' }).catch(() => {});
  }
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 3200));
  const call = chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'OFFSCREEN_LLM_GENERATE',
    systemPrompt,
    userPrompt,
    maxTokens
  }).catch(() => null);

  const res = await Promise.race([call, timeout]);
  if (res?.ok && res.text) return res.text;
  return null;
}

export async function getAIStatus() {
  const nano = await detectBuiltInAI();
  let offscreen = { state: 'idle', progress: 0, model: 'SmolLM2-135M-Instruct' };
  try {
    await chrome.runtime.sendMessage({ type: 'PAWPLY_ENSURE_OFFSCREEN' }).catch(() => {});
    const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_LLM_STATUS' });
    if (res) offscreen = res;
  } catch (_) {}

  if (nano === 'available' || nano === 'readily') {
    return { engine: 'gemini-nano', label: 'Gemini Nano (Built-in)', nano, offscreen };
  }
  if (offscreen.state === 'ready') {
    return { engine: 'tiny-llm', label: 'Embedded SmolLM2 (Local)', nano, offscreen };
  }
  if (offscreen.state === 'downloading') {
    return { engine: 'downloading', label: `Downloading Mini-LLM (${offscreen.progress}%)`, nano, offscreen };
  }
  return { engine: 'heuristic', label: 'Fast Offline Brain (Mini-LLM ready to load)', nano, offscreen };
}

export async function warmupTinyLLM() {
  await chrome.runtime.sendMessage({ type: 'PAWPLY_ENSURE_OFFSCREEN' }).catch(() => {});
  return chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_LLM_WARMUP' });
}

const PROMPT_LEAK_RE = /\b(?:you are pawply|a sharp,?\s*curious|chat naturally|1-2 short plain sentences|weave in relevant|user message:|visible items:|current site:|where:|purpose:|snippet:|never pick close|return only json|break a browser user goal|map user command to|max 9 words|perched on|playful lowercase|lowercase observation|under 8 words|no emojis|no quotes|user is viewing|never repeat|these instructions|role descriptions)\b/i;

function hasPromptOverlap(cleanText, promptText) {
  if (!promptText) return false;
  const outWords = cleanText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const promptWords = promptText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (outWords.length < 3 || promptWords.length < 3) return false;

  const promptNorm = ` ${promptWords.join(' ')} `;
  for (let i = 0; i <= outWords.length - 3; i++) {
    const trigram = ` ${outWords[i]} ${outWords[i + 1]} ${outWords[i + 2]} `;
    if (promptNorm.includes(trigram)) return true;
  }

  const promptSet = new Set(promptWords);
  let shared = 0;
  for (const w of outWords) {
    if (promptSet.has(w)) shared++;
  }
  return outWords.length >= 4 && (shared / outWords.length) >= 0.65;
}

export function sanitizeLLMResponse(rawText, systemPrompt = '', userPrompt = '') {
  const clean = String(rawText || '')
    .replace(/<\|im_end\|>|<\|im_start\|>(?:assistant|system|user)?/gi, '')
    .replace(/^(?:system|user|assistant)\s*:\s*/gim, '')
    .trim();
  if (!clean || clean.length < 3 || PROMPT_LEAK_RE.test(clean)) return null;
  if (hasPromptOverlap(clean, systemPrompt)) return null;
  if (hasPromptOverlap(clean, userPrompt) && clean.length > 24) return null;
  return clean;
}

export async function runLocalTextPrompt({ systemPrompt, userPrompt, maxTokens = 140, preferLLM = true }) {
  let offscreenStatus = null;
  if (preferLLM) {
    try {
      const nano = sanitizeLLMResponse(await promptGeminiNano(systemPrompt, userPrompt), systemPrompt, userPrompt);
      if (nano) return { text: nano, source: 'gemini-nano' };
    } catch (_) {}

    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        const status = await Promise.race([
          chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_LLM_STATUS' }),
          new Promise((r) => setTimeout(() => r(null), 500))
        ]).catch(() => null);
        offscreenStatus = status;
        if (status?.state === 'ready') {
          const tiny = sanitizeLLMResponse(await promptOffscreenTinyLLM(systemPrompt, userPrompt, maxTokens), systemPrompt, userPrompt);
          if (tiny) return { text: tiny, source: 'tiny-llm' };
        } else if (status?.state === 'idle' || status?.state === 'error') {
          chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_LLM_WARMUP' }).catch(() => {});
        }
      }
    } catch (_) {}
  }
  return { text: null, source: 'heuristic', llmStatus: offscreenStatus };
}

export async function generateAutonomousQuip({
  species = 'cat',
  hat = 'tie',
  where = '',
  pageTitle = '',
  headings = [],
  pageSnippet = '',
  elementText = '',
  elementKind = 'page'
}) {
  const cleanWhere = String(where || pageTitle || 'this page').replace(/\s+/g, ' ').trim().slice(0, 65);
  const cleanEl = String(elementText || '').replace(/\s+/g, ' ').trim().slice(0, 48);
  const cleanHeadings = (headings || []).join(' | ').slice(0, 90);
  const cleanSnippet = String(pageSnippet || '').replace(/\s+/g, ' ').trim().slice(0, 220);

  // Only invoke Gemini Nano for ambient quips; tiny 135M models tend to parrot instructions on idle loops
  const nanoAvail = await detectBuiltInAI();
  if (nanoAvail === 'available' || nanoAvail === 'readily') {
    const systemPrompt = `Act as a curious ${species}. Output 1 tiny casual phrase under 8 words.`;
    const userPrompt = `Page: "${cleanWhere}". Element: "${cleanEl || cleanHeadings || cleanSnippet}".`;
    const rawNano = await promptGeminiNano(systemPrompt, userPrompt);
    const cleanLine = sanitizeLLMResponse(rawNano, systemPrompt, userPrompt);
    if (cleanLine) {
      const line = cleanLine.replace(/^["']|["']$/g, '').split('\n')[0].trim().slice(0, 68);
      if (line.length > 2) return { text: line, source: 'gemini-nano' };
    }
  }

  // Grounded fallback anchored to real page location & hovered element
  if (cleanEl && cleanEl.length >= 3 && cleanEl.length <= 28 && !/^\d+\s+notification|no pending/i.test(cleanEl)) {
    if (elementKind === 'button') return { text: `should i click "${cleanEl.toLowerCase()}"?`, source: 'heuristic' };
    if (elementKind === 'input') return { text: `waiting to type in "${cleanEl.toLowerCase()}"`, source: 'heuristic' };
    return { text: `checking out "${cleanEl.toLowerCase()}"`, source: 'heuristic' };
  }
  if (cleanHeadings) {
    return { text: `exploring "${headings[0].slice(0, 28).toLowerCase()}"`, source: 'heuristic' };
  }
  return { text: `exploring ${cleanWhere.toLowerCase()}`, source: 'heuristic' };
}

export async function runLocalVisionPrompt({ imageDataUrl, prompt }) {
  if (!imageDataUrl) return { text: null, source: 'none' };
  try {
    if (typeof LanguageModel !== 'undefined' && typeof LanguageModel.create === 'function') {
      const avail = typeof LanguageModel.availability === 'function' ? await LanguageModel.availability() : 'available';
      if (avail && avail !== 'unavailable') {
        const blob = await (await fetch(imageDataUrl)).blob();
        const session = await LanguageModel.create({
          expectedInputs: [{ type: 'image' }, { type: 'text' }]
        });
        const out = await session.prompt([
          {
            role: 'user',
            content: [
              { type: 'text', value: prompt || 'Describe this image concisely and transcribe any visible text.' },
              { type: 'image', value: blob }
            ]
          }
        ]);
        const clean = String(out || '').trim();
        if (clean) return { text: clean, source: 'gemini-nano-vision' };
      }
    }
  } catch (_) {}

  // Try offscreen extension context if running in background/service-worker
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage({ type: 'PAWPLY_ENSURE_OFFSCREEN' }).catch(() => {});
      const offRes = await Promise.race([
        chrome.runtime.sendMessage({
          target: 'offscreen',
          type: 'OFFSCREEN_ANALYZE_IMAGE',
          imageDataUrl,
          prompt
        }).catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 2400))
      ]);
      if (offRes?.text) return { text: offRes.text, source: offRes.source || 'offscreen-vision' };
    }
  } catch (_) {}

  return { text: null, source: 'heuristic' };
}
