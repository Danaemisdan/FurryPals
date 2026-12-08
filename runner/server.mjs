/**
 * FurryPals Playwright Live Browser Runner (`runner/server.mjs`)
 *
 * Works on ANY mobile or desktop browser (iOS Safari, Android Chrome, zero app/extension):
 *  1) Accepts a WebSocket connection from https://www.furrypals.xyz/jobs
 *  2) Opens the target ATS application URL in a mobile-sized Chromium context (390x740)
 *  3) Streams compressed live JPEG viewport frames (`FRAME`) over WebSocket
 *  4) Smoothly scrolls to each visible input/select/textarea/file control and fills it + attaches the user's saved PDF
 *  5) Detects Turnstile / reCAPTCHA / hCaptcha / OTP gates cleanly without attempting bypass, pauses & notifies the pet (`HUMAN_NEEDED`), and forwards user taps/scrolls/typing from the phone canvas directly into the real browser
 *  6) Clicks Submit when ready, confirms the real "Submitted / Thank you" state, and streams the confirmation screen back before returning `JOB_RESULT`.
 */

import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { chromium } from 'playwright-core';
import { isSafeTargetUrl, resolveFieldValue, tryDirectHttpSubmit } from './http-submitter.mjs';

const PORT = Number(process.env.PORT || 7860);
const MAX_CONCURRENT = Math.max(1, Number(process.env.MAX_CONCURRENT || 12));
const HUMAN_PAUSE_TIMEOUT_MS = Math.max(10000, Number(process.env.HUMAN_PAUSE_TIMEOUT_MS || 45000));
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const ALLOW_LOCAL_TEST = process.env.ALLOW_LOCAL_TEST === '1';
const VIEWPORT = { width: 390, height: 680 };

let activeSessions = 0;
const sessionWaitQueue = [];

function acquireSessionSlot(onQueuePos) {
  if (activeSessions < MAX_CONCURRENT) {
    activeSessions++;
    return {
      promise: Promise.resolve(true),
      cancel: () => {}
    };
  }
  let entry = null;
  const promise = new Promise((resolve) => {
    entry = { resolve, cancelled: false };
    sessionWaitQueue.push(entry);
    onQueuePos?.(sessionWaitQueue.length);
  });
  return {
    promise,
    cancel: () => {
      if (!entry || entry.cancelled) return;
      entry.cancelled = true;
      const idx = sessionWaitQueue.indexOf(entry);
      if (idx !== -1) sessionWaitQueue.splice(idx, 1);
      entry.resolve(false);
    }
  };
}

function releaseSessionSlot() {
  activeSessions = Math.max(0, activeSessions - 1);
  while (sessionWaitQueue.length > 0 && activeSessions < MAX_CONCURRENT) {
    const next = sessionWaitQueue.shift();
    if (next && !next.cancelled) {
      activeSessions++;
      next.resolve(true);
      break;
    }
  }
}

function findExecutablePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(macChrome)) return macChrome;
  return undefined; // Uses Playwright's downloaded Chromium in Docker/Linux
}

let sharedBrowser = null;
async function getBrowser() {
  if (sharedBrowser && sharedBrowser.isConnected()) return sharedBrowser;
  const executablePath = findExecutablePath();
  sharedBrowser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled']
  });
  return sharedBrowser;
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      service: 'furrypals-live-runner',
      activeSessions,
      queuedSessions: sessionWaitQueue.length,
      maxConcurrent: MAX_CONCURRENT
    }));
    return;
  }
  if (req.method === 'POST' && req.url === '/apply-http') {
    let rawBody = '';
    for await (const chunk of req) {
      rawBody += chunk;
      if (rawBody.length > 6_000_000) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
        return;
      }
    }
    try {
      const payload = JSON.parse(rawBody || '{}');
      const result = await tryDirectHttpSubmit({ ...payload, allowLocalTest: ALLOW_LOCAL_TEST });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ supported: false, error: String(err?.message || err) }));
    }
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('FurryPals Live Browser Runner WS active.');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  let activeContext = null;
  let activePage = null;
  let aborted = false;
  let streaming = false;
  let humanContinueResolve = null;

  const sendJson = (obj) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  async function pushFrame(force = false) {
    if (!activePage || aborted) return;
    if (streaming && !force) return;
    streaming = true;
    try {
      const buf = await activePage.screenshot({ type: 'jpeg', quality: 68 });
      sendJson({ type: 'FRAME', dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}` });
    } catch {
      // Ignore screenshot races during navigation/close
    } finally {
      streaming = false;
    }
  }

  async function cleanup() {
    aborted = true;
    if (humanContinueResolve) {
      humanContinueResolve('aborted');
      humanContinueResolve = null;
    }
    try { await activeContext?.close(); } catch {}
    activeContext = null;
    activePage = null;
  }

  ws.on('close', cleanup);
  ws.on('error', cleanup);

  ws.on('message', async (raw) => {
    let msg = null;
    try { msg = JSON.parse(String(raw)); } catch { return; }

    if (msg.type === 'ABORT') {
      await cleanup();
      return;
    }

    if (msg.type === 'HUMAN_DONE') {
      if (humanContinueResolve) {
        const fn = humanContinueResolve;
        humanContinueResolve = null;
        fn('done');
      }
      return;
    }

    if (msg.type === 'POINTER_TAP' && activePage) {
      const x = Math.max(0, Math.min(VIEWPORT.width, Number(msg.x || 0)));
      const y = Math.max(0, Math.min(VIEWPORT.height, Number(msg.y || 0)));
      await activePage.mouse.click(x, y).catch(() => {});
      await new Promise((r) => setTimeout(r, 150));
      await pushFrame(true);
      return;
    }

    if (msg.type === 'SCROLL_BY' && activePage) {
      const dy = Number(msg.dy || 0);
      await activePage.mouse.wheel(0, dy).catch(() => {});
      await new Promise((r) => setTimeout(r, 100));
      await pushFrame(true);
      return;
    }

    if (msg.type === 'KEY_TEXT' && activePage && msg.text) {
      await activePage.keyboard.type(String(msg.text), { delay: 35 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 120));
      await pushFrame(true);
      return;
    }

    if (msg.type !== 'RUN_JOB') return;
    if (!isSafeTargetUrl(msg.applyUrl, ALLOW_LOCAL_TEST)) {
      sendJson({ type: 'JOB_ERROR', message: 'Target URL is not a valid public http(s) job link.' });
      return;
    }

    aborted = false;

    // Tier 2 Fast-Path: Attempt direct zero-browser multipart HTTP POST BEFORE consuming any Chromium slot
    if (!msg.forceBrowser && msg.autoSubmit !== false) {
      sendJson({ type: 'STATUS', step: 'http_check', text: `Trying Tier 2 instant HTTP submit on ${msg.company || 'ATS'}...` });
      const httpRes = await tryDirectHttpSubmit({
        applyUrl: msg.applyUrl,
        profile: msg.profile || {},
        prefs: msg.prefs || {},
        savedPdf: msg.savedPdf || null,
        coverPitch: msg.coverPitch || '',
        mappedAnswers: msg.mappedAnswers || [],
        allowLocalTest: ALLOW_LOCAL_TEST
      });
      if (aborted) return;
      if (httpRes?.ok && httpRes.verifiedSubmitted) {
        sendJson({ type: 'JOB_RESULT', ...httpRes });
        return;
      }
    }

    const slotReq = acquireSessionSlot((qPos) => {
      sendJson({ type: 'STATUS', step: 'queued', text: `In live queue (#${qPos}) — starting as soon as slot frees...` });
    });
    const origCleanup = cleanup;
    let slotAcquired = false;
    try {
      slotAcquired = await slotReq.promise;
      if (!slotAcquired || aborted) {
        slotReq.cancel();
        return;
      }

      const browser = await getBrowser();
      activeContext = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 2,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
      });
      await activeContext.route('**/*', (route) => {
        const rType = route.request().resourceType();
        if (rType === 'font' || rType === 'media') {
          return route.abort().catch(() => {});
        }
        return route.continue().catch(() => {});
      });
      activePage = await activeContext.newPage();
      activePage.setDefaultTimeout(3500);

      // Periodic background frame pump while page animates/navigates
      const framePump = setInterval(() => { pushFrame(false); }, 650);

      async function dismissCookieBanners(page) {
        await page.evaluate(() => {
          const btnSels = [
            '[data-ui="cookie-consent"] button',
            '#onetrust-accept-btn-handler',
            '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
            '[aria-label*="cookie" i] button'
          ];
          for (const s of btnSels) {
            const b = document.querySelector(s);
            if (b && b.offsetParent !== null) { try { b.click(); } catch {} }
          }
          const backdrop = document.querySelector('[data-ui="backdrop"]');
          if (backdrop) backdrop.style.display = 'none';
        }).catch(() => {});
      }

      try {
        sendJson({ type: 'STATUS', step: 'navigating', text: `Opening ${msg.company || 'ATS'} portal in live browser...` });
      await activePage.goto(msg.applyUrl, { waitUntil: 'domcontentloaded', timeout: 22000 });
      // Wait for real form inputs (without matching cookie/nav buttons prematurely!)
      await activePage.waitForSelector('input:not([type="hidden"]), textarea, select, [role="combobox"]', { timeout: 4500 }).catch(() => {});
      await dismissCookieBanners(activePage);
      await activePage.waitForTimeout(300);
      await pushFrame(true);

      const filledFields = [];
      let submittedResult = null;

      // Multi-step / multi-page form progression loop (handles Landing Apply CTA -> Step 1 -> Continue -> Step 2 -> Submit)
      for (let formStep = 1; formStep <= 6; formStep++) {
        if (aborted) break;
        sendJson({ type: 'STATUS', step: `step_${formStep}`, text: formStep === 1 ? `Filling ${msg.company || 'ATS'} form...` : `Filling form step ${formStep}...` });

        // Landing-page CTA click (e.g. Workable /j/SHORTCODE has "Apply for this job" before showing inputs)
        const visibleTextInputCount = await activePage.locator('input:not([type="hidden"]):visible, textarea:visible, select:visible').count().catch(() => 0);
        if (visibleTextInputCount < 2) {
          const applyCta = activePage.locator('button:visible, a:visible').filter({ hasText: /^\s*(?:apply|apply\s+now|apply\s+for\s+this\s+job|i'?m\s+interested)\s*$/i }).first();
          if (await applyCta.count()) {
            await dismissCookieBanners(activePage);
            await Promise.allSettled([
              activePage.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 2500 }),
              applyCta.click({ timeout: 3000 }).catch(() => applyCta.click({ force: true, timeout: 2000 }))
            ]);
            await activePage.waitForSelector('input:not([type="hidden"]), textarea, select', { timeout: 5000 }).catch(() => {});
            await dismissCookieBanners(activePage);
            await activePage.waitForTimeout(300);
          }
        }

        // Single-pass DOM metadata scan using stable #id / [name] / domIndex selectors (survives React re-renders!)
        const scannedControls = await activePage.evaluate(() => {
          const all = [...document.querySelectorAll('input, textarea, select')];
          const out = [];
          for (let domIndex = 0; domIndex < all.length; domIndex++) {
            const node = all[domIndex];
            if (node.disabled || node.dataset?.pawplyFilled === '1') continue;
            const type = (node.getAttribute('type') || '').toLowerCase();
            if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset') continue;
            if (/^iti-\d+__search-input$/i.test(node.id || '')) continue;
            const r = node.getBoundingClientRect();
            const isVis = type === 'file' || Boolean(r && r.width > 2 && r.height > 2 && getComputedStyle(node).visibility !== 'hidden');
            if (!isVis) continue;
            const id = node.id ? CSS.escape(node.id) : '';
            const lbl = id ? document.querySelector(`label[for="${id}"]`) : node.closest('label');
            out.push({
              domIndex,
              selector: node.id ? `#${CSS.escape(node.id)}` : (node.name ? `[name="${CSS.escape(node.name)}"]` : ''),
              tag: node.tagName,
              id: node.id || '',
              role: node.getAttribute('role') || '',
              type,
              hint: [node.name, node.id, node.getAttribute('placeholder'), node.getAttribute('aria-label'), lbl?.textContent].filter(Boolean).join(' '),
              prettyLabel: (lbl?.textContent || node.getAttribute('placeholder') || node.name || node.id || 'Field').trim()
            });
          }
          return out;
        });

        let resumeUploadedThisStep = false;
        for (const meta of scannedControls) {
          if (aborted) break;
          const el = meta.selector
            ? activePage.locator(meta.selector).first()
            : activePage.locator('input, textarea, select').nth(meta.domIndex);
          try {
            if (meta.type === 'file') {
              const isCoverFile = /cover/i.test(meta.hint);
              if (isCoverFile || (resumeUploadedThisStep && !/resume|cv/i.test(meta.hint))) continue;
              const pdf = msg.savedPdf;
              const rawB64 = pdf?.base64 || (pdf?.dataUrl?.includes(',') ? pdf.dataUrl.split(',')[1] : '');
              if (rawB64) {
                await el.setInputFiles({
                  name: pdf.fileName || 'Resume.pdf',
                  mimeType: pdf.mimeType || 'application/pdf',
                  buffer: Buffer.from(rawB64, 'base64')
                }, { timeout: 2500 });
                resumeUploadedThisStep = true;
                filledFields.push('Resume PDF');
                sendJson({ type: 'FIELD_FILLED', label: 'Resume PDF', value: pdf.fileName || 'Resume.pdf', count: filledFields.length });
                await activePage.waitForTimeout(70);
              }
              continue;
            }

            const val = resolveFieldValue(meta.hint, meta.tag, meta.type, {
              profile: msg.profile || {},
              prefs: msg.prefs || {},
              coverPitch: msg.coverPitch || '',
              mappedAnswers: msg.mappedAnswers || []
            });
            if (!val) continue;

            await el.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});

            if (meta.tag === 'SELECT') {
              const opts = await el.locator('option').all();
              let chosenVal = null;
              for (const o of opts) {
                const txt = (await o.textContent()) || '';
                if (txt.toLowerCase().includes(val.toLowerCase())) {
                  chosenVal = await o.getAttribute('value');
                  break;
                }
              }
              if (chosenVal != null) await el.selectOption(chosenVal, { timeout: 2000 });
            } else if (meta.role === 'combobox') {
              await el.click({ timeout: 2000 }).catch(() => {});
              await el.fill(val, { timeout: 2000 }).catch(async () => { await el.type(val, { delay: 10 }); });
              await activePage.waitForTimeout(220);
              const opt = activePage.locator('[role="option"]:visible').first();
              if (await opt.count()) {
                await opt.click({ timeout: 1800 }).catch(async () => {
                  await el.press('Enter').catch(() => {});
                });
              } else {
                await el.press('ArrowDown').catch(() => {});
                await el.press('Enter').catch(() => {});
              }
            } else {
              await el.fill(val, { timeout: 2000 }).catch(async () => {
                await el.fill('', { timeout: 1500 }).catch(() => {});
                await el.type(val, { delay: 10 });
              });
            }

            await el.evaluate((node) => { node.style.outline = '2px solid #10b981'; node.dataset.pawplyFilled = '1'; }).catch(() => {});
            filledFields.push(meta.prettyLabel);
            sendJson({ type: 'FIELD_FILLED', label: meta.prettyLabel, value: val, count: filledFields.length });
            await activePage.waitForTimeout(35);
          } catch {
            // Continue cleanly past detached/readonly elements
          }
        }
        await pushFrame(true);

        if (aborted) return;

        // Detect interactive human verification challenges (ignore passive invisible v3 corner badges!) — never bypass!
        const challenge = await activePage.evaluate(() => {
          const isRenderedVisible = (el) => {
            if (!el) return false;
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity || 1) === 0) return false;
            const pSt = el.parentElement ? getComputedStyle(el.parentElement) : null;
            if (pSt && (pSt.display === 'none' || pSt.visibility === 'hidden' || Number(pSt.opacity || 1) === 0)) return false;
            const r = el.getBoundingClientRect();
            return Boolean(r && r.width > 12 && r.height > 12);
          };
          const widgetSels = [
            '.cf-turnstile:not([data-size="invisible"])',
            '.g-recaptcha:not([data-size="invisible"])',
            '.h-captcha:not([data-size="invisible"])',
            '[data-sitekey]:not([data-size="invisible"])'
          ];
          for (const s of widgetSels) {
            const el = document.querySelector(s);
            if (isRenderedVisible(el)) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return { kind: 'captcha', message: 'Ooh, quick human check! Tap the verification box on the screen above pls ♥' };
            }
          }
          const frameSels = [
            'iframe[src*="turnstile"]',
            'iframe[src*="hcaptcha"]',
            'iframe[src*="recaptcha"]',
            'iframe[src*="captcha-delivery"]',
            'iframe[src*="datadome"]',
            'iframe[src*="geetest"]'
          ];
          for (const s of frameSels) {
            for (const el of document.querySelectorAll(s)) {
              if (!isRenderedVisible(el)) continue;
              const src = String(el.getAttribute('src') || '');
              const r = el.getBoundingClientRect();
              if (/recaptcha\/enterprise\/anchor|size=invisible/i.test(src) && r.height <= 68) continue;
              if (/bframe|challenge/i.test(src) && r.height < 140) continue;
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return { kind: 'captcha', message: 'Ooh, quick human check! Tap the verification box on the screen above pls ♥' };
            }
          }
          const otp = document.querySelector('input[name*="security_code"], input[id*="security_code"], input[placeholder*="verification code" i]');
          if (otp && otp.offsetParent !== null) {
            otp.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return { kind: 'otp', message: 'Check your email for the 6-digit code & tap Done after entering it ♥' };
          }
          return null;
        });

        const waitForHumanResume = async (kind, message) => {
          await activePage.waitForTimeout(150);
          await pushFrame(true);
          sendJson({ type: 'HUMAN_NEEDED', kind, message, filledFields });
          const resumeStatus = await new Promise((resolve) => {
            const t = setTimeout(() => {
              if (humanContinueResolve) {
                humanContinueResolve = null;
                resolve('timeout');
              }
            }, HUMAN_PAUSE_TIMEOUT_MS);
            humanContinueResolve = (status) => {
              clearTimeout(t);
              resolve(status);
            };
          });
          if (resumeStatus === 'timeout') {
            sendJson({ type: 'JOB_ERROR', message: 'Human check timed out — slot freed for queue.' });
            return 'stop';
          }
          return (aborted || resumeStatus === 'aborted') ? 'stop' : 'ok';
        };

        if (challenge) {
          if (msg.skipCaptcha) {
            sendJson({
              type: 'JOB_RESULT',
              ok: false,
              verifiedSubmitted: false,
              status: 'captcha_skipped',
              filledFields,
              filledCount: filledFields.length,
              confirmationSnippet: 'Skipped automatically because CAPTCHA appeared.'
            });
            return;
          }
          if ((await waitForHumanResume(challenge.kind, challenge.message)) === 'stop') return;
        }

        // Step Verification Gate: confirm every visible required input/select/textarea/file on this step is filled!
        for (let verifyPass = 0; verifyPass < 2; verifyPass++) {
          const missingReq = await activePage.evaluate(() => {
            const reqEls = [...document.querySelectorAll('input[required], textarea[required], select[required], [aria-required="true"]')];
            for (const node of reqEls) {
              const r = node.getBoundingClientRect();
              if (!r || r.width < 4 || r.height < 4) continue;
              const style = getComputedStyle(node);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              const t = (node.getAttribute('type') || '').toLowerCase();
              let empty = false;
              if (t === 'file') empty = !(node.files && node.files.length > 0);
              else if (t === 'checkbox' || t === 'radio') {
                const nm = node.name ? `input[name="${CSS.escape(node.name)}"]:checked` : '';
                empty = nm ? !document.querySelector(nm) : !node.checked;
              } else {
                const comboShell = node.getAttribute('role') === 'combobox' ? (node.closest('[class*="select"]') || node.parentElement?.parentElement) : null;
                const comboText = comboShell?.querySelector('[class*="single-value"], [class*="singleValue"]')?.textContent || '';
                empty = !String(node.value || comboText || '').trim();
              }
              if (empty) {
                node.scrollIntoView({ behavior: 'smooth', block: 'center' });
                node.style.outline = '3px solid #f59e0b';
                const id = node.id ? CSS.escape(node.id) : '';
                const lbl = id ? document.querySelector(`label[for="${id}"]`) : node.closest('label');
                return {
                  label: (lbl?.textContent || node.getAttribute('placeholder') || node.name || 'Required field').replace(/\s+/g, ' ').trim()
                };
              }
            }
            const errNode = [...document.querySelectorAll('[aria-invalid="true"], .field-error, .error-message, [role="alert"]')]
              .find((n) => n.offsetParent !== null && String(n.textContent || '').trim().length > 2);
            if (errNode) {
              errNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return { label: String(errNode.textContent || 'Validation error').trim().slice(0, 60) };
            }
            return null;
          });

          if (!missingReq) break;
          if ((await waitForHumanResume('missing_required', `Wait — "${missingReq.label}" is still required on step ${formStep}! Fill it above & tap Done ♥`)) === 'stop') return;
        }

        // First check for Next/Continue multi-step progression button BEFORE clicking Submit
        const nextBtnHandle = await activePage.evaluateHandle(() => {
          const btns = [...document.querySelectorAll('button:not([disabled]), input[type="button"]:not([disabled]), input[type="submit"]:not([disabled]), a[role="button"]')];
          for (const b of btns) {
            const r = b.getBoundingClientRect();
            if (!r || r.width < 12 || r.height < 12) continue;
            const lbl = (b.textContent || b.value || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
            if (/^(?:next|continue|save\s*&\s*continue|save\s+and\s+continue|proceed|review|step\s+\d+)$/i.test(lbl) || /\b(?:next\s+step|continue\s+to)\b/i.test(lbl)) {
              return b;
            }
          }
          return null;
        });
        const nextBtnEl = nextBtnHandle.asElement();
        if (nextBtnEl) {
          const urlBeforeStep = activePage.url();
          await nextBtnEl.scrollIntoViewIfNeeded().catch(() => {});
          await nextBtnEl.evaluate((node) => { node.style.outline = '2.5px solid #2563eb'; }).catch(() => {});
          await pushFrame(true);
          await activePage.waitForTimeout(100);
          await Promise.allSettled([
            activePage.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 3500 }),
            nextBtnEl.click()
          ]);
          await activePage.waitForTimeout(250);
          await pushFrame(true);
          sendJson({ type: 'STATUS', step: `step_${formStep}_verified`, text: `Step ${formStep} verified (${activePage.url() !== urlBeforeStep ? 'page advanced' : 'next section loaded'}) ✓` });
          continue;
        }

        // Otherwise check final Submit button
        if (msg.autoSubmit !== false) {
          const submitBtn = activePage.locator('button[type="submit"], input[type="submit"], button:has-text("Submit Application"), button:has-text("Submit")').first();
          if (await submitBtn.count()) {
            const preSubmitUrl = activePage.url();
            await submitBtn.scrollIntoViewIfNeeded().catch(() => {});
            await submitBtn.evaluate((node) => { node.style.outline = '3px solid #059669'; }).catch(() => {});
            await pushFrame(true);
            await activePage.waitForTimeout(100);

            await Promise.allSettled([
              activePage.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 7000 }),
              submitBtn.click()
            ]);
            await activePage.waitForTimeout(350);
            await pushFrame(true);

            const verifyPostSubmit = await activePage.evaluate((prevUrl) => {
              const txt = (document.body?.innerText || '').slice(0, 2000);
              const urlChanged = location.href !== prevUrl;
              const hasConfirmText = /thank\s+you|application\s+(?:submitted|received)|successfully\s+submitted|we['’]?ve\s+received\s+your\s+application|confirmation\s+(?:number|code)/i.test(txt);
              const hasErrorText = /please\s+fill|is\s+required|invalid\s+(?:email|phone)|error\s+submitting/i.test(txt);
              const reqLeft = [...document.querySelectorAll('input[required], textarea[required], select[required]')].filter((n) => n.offsetParent !== null).length;
              const confirmed = hasConfirmText || (urlChanged && reqLeft === 0 && !hasErrorText);
              return { confirmed, snippet: txt.split('\n').filter(Boolean).slice(0, 3).join(' · ').slice(0, 140), urlChanged, hasErrorText };
            }, preSubmitUrl);

            submittedResult = {
              type: 'JOB_RESULT',
              ok: verifyPostSubmit.confirmed,
              verifiedSubmitted: verifyPostSubmit.confirmed,
              status: verifyPostSubmit.confirmed ? 'submitted_confirmed' : 'verification_failed',
              stepsCompleted: formStep,
              filledFields,
              filledCount: filledFields.length,
              confirmationSnippet: verifyPostSubmit.confirmed
                ? (verifyPostSubmit.snippet || 'Application submitted & verified ✓')
                : (verifyPostSubmit.snippet || 'Submission confirmation did not appear — check form manually.')
            };
          }
        }
        break;
      }

      if (submittedResult) {
        sendJson(submittedResult);
        return;
      }

      await pushFrame(true);
      sendJson({
        type: 'JOB_RESULT',
        ok: true,
        status: 'filled_awaiting_submit',
        filledFields,
        filledCount: filledFields.length
      });
    } catch (err) {
      sendJson({ type: 'JOB_ERROR', message: String(err?.message || err) });
    } finally {
      clearInterval(framePump);
      await origCleanup();
    }
    } finally {
      slotReq.cancel();
      if (slotAcquired) releaseSessionSlot();
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`FurryPals Playwright Live Runner listening on http://0.0.0.0:${PORT}`);
});
