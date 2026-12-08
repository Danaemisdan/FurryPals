(() => {
  // src/shared/ats-portal-autofill.js
  (function initPawplyPortalAutofill(globalObj) {
    function setNativeInputValue(el, value) {
      if (!el || value == null) return false;
      const str = String(value);
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
      if (descriptor?.set) descriptor.set.call(el, str);
      else el.value = str;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));
      return true;
    }
    function setSelectMatch(selectEl, targetText) {
      if (!selectEl || !targetText) return false;
      const want = String(targetText).toLowerCase();
      const opts = [...selectEl.options || []];
      const hit = opts.find((o) => o.textContent.toLowerCase().includes(want) || o.value.toLowerCase().includes(want));
      if (!hit) return false;
      selectEl.value = hit.value;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    function attachPdfToFileInput(fileInput, savedPdf) {
      if (!fileInput || !savedPdf?.dataUrl && !savedPdf?.base64) return false;
      try {
        let b64 = savedPdf.base64 || "";
        let mime = savedPdf.mimeType || "application/pdf";
        if (!b64 && savedPdf.dataUrl) {
          const parts = String(savedPdf.dataUrl).split(",");
          if (parts.length < 2) return false;
          mime = (parts[0].match(/:(.*?);/) || [])[1] || mime;
          b64 = parts[1];
        }
        if (!b64) return false;
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const file = new File([bytes], savedPdf.fileName || "Resume.pdf", { type: mime });
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      } catch (_) {
        return false;
      }
    }
    function notifyHost(payload) {
      try {
        globalObj.webkit?.messageHandlers?.pawplyBridge?.postMessage?.(payload);
      } catch (_) {
      }
      try {
        globalObj.AndroidPawply?.postMessage?.(JSON.stringify(payload));
      } catch (_) {
      }
      try {
        globalObj.ReactNativeWebView?.postMessage?.(JSON.stringify(payload));
      } catch (_) {
      }
      try {
        if (globalObj.parent && globalObj.parent !== globalObj) {
          globalObj.parent.postMessage({ source: "pawply-portal", ...payload }, "*");
        }
      } catch (_) {
      }
      try {
        globalObj.dispatchEvent(new CustomEvent("pawply:portal-event", { detail: payload }));
      } catch (_) {
      }
    }
    function detectHumanChallenge(doc = document) {
      const isVisibleEl = (el) => {
        if (!el) return false;
        const st = globalObj.getComputedStyle ? globalObj.getComputedStyle(el) : null;
        if (st && (st.display === "none" || st.visibility === "hidden" || Number(st.opacity || 1) === 0)) return false;
        return el.offsetWidth > 12 || el.offsetHeight > 12;
      };
      const captchaSelectors = [
        '.cf-turnstile:not([data-size="invisible"])',
        '.g-recaptcha:not([data-size="invisible"])',
        '.h-captcha:not([data-size="invisible"])',
        '[data-sitekey]:not([data-size="invisible"])'
      ];
      for (const sel of captchaSelectors) {
        const el = doc.querySelector(sel);
        if (isVisibleEl(el)) {
          return {
            kind: "captcha",
            element: el,
            petPrompt: "Ooh, quick human check! Tap this box for me pls \u2665"
          };
        }
      }
      const frameSelectors = [
        'iframe[src*="turnstile"]',
        'iframe[src*="hcaptcha"]',
        'iframe[src*="recaptcha"]',
        'iframe[src*="captcha-delivery"]',
        'iframe[src*="datadome"]',
        'iframe[src*="arkoselabs"]'
      ];
      for (const sel of frameSelectors) {
        for (const el of doc.querySelectorAll(sel)) {
          if (!isVisibleEl(el)) continue;
          const src = String(el.getAttribute?.("src") || "");
          const r = el.getBoundingClientRect?.() || { height: 0 };
          if (/recaptcha\/enterprise\/anchor|size=invisible/i.test(src) && r.height <= 68) continue;
          return {
            kind: "captcha",
            element: el,
            petPrompt: "Ooh, quick human check! Tap this box for me pls \u2665"
          };
        }
      }
      const otpEl = doc.querySelector('input[name*="security_code"], input[id*="security_code"], input[placeholder*="verification code" i]');
      if (otpEl && otpEl.offsetParent !== null) {
        return {
          kind: "otp",
          element: otpEl,
          petPrompt: "Check your email for the 6-digit code & pop it in pls \u2665"
        };
      }
      return null;
    }
    function findNextStepButton(doc = document) {
      const candidates = [...doc.querySelectorAll('button:not([disabled]), input[type="button"]:not([disabled]), input[type="submit"]:not([disabled]), a[role="button"]')];
      for (const btn of candidates) {
        const r = btn.getBoundingClientRect?.();
        if (!r || r.width < 12 || r.height < 12) continue;
        const lbl = (btn.textContent || btn.value || btn.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
        if (!lbl) continue;
        if (/^(?:next|continue|save\s*&\s*continue|save\s+and\s+continue|proceed|review|step\s+\d+)$/i.test(lbl) || /\b(?:next\s+step|continue\s+to)\b/i.test(lbl)) {
          return { btn, label: lbl };
        }
      }
      return null;
    }
    function runPortalAutofill(payload = {}) {
      const profile = payload.profile || globalObj.__PAWPLY_PROFILE__ || {};
      const prefs = payload.prefs || globalObj.__PAWPLY_PREFS__ || {};
      const savedPdf = payload.savedPdf || globalObj.__PAWPLY_SAVED_PDF__ || null;
      const coverPitch = payload.coverPitch || "";
      const doc = document;
      const filledFields = [];
      const controls = [...doc.querySelectorAll("input, textarea, select")];
      for (const el of controls) {
        if (el.disabled || el.type === "hidden" || el.dataset?.pawplyFilled === "1") continue;
        if (el.type === "file") {
          if ((savedPdf?.dataUrl || savedPdf?.base64) && attachPdfToFileInput(el, savedPdf)) {
            if (el.dataset) el.dataset.pawplyFilled = "1";
            filledFields.push("resume_pdf");
          }
          continue;
        }
        const labelEl = el.id ? doc.querySelector(`label[for="${CSS.escape(el.id)}"]`) : el.closest("label");
        const hint = [
          el.name,
          el.id,
          el.placeholder,
          el.getAttribute("aria-label"),
          labelEl?.textContent
        ].filter(Boolean).join(" ").toLowerCase();
        let val = null;
        if (/\bfirst[\s_-]*name\b/.test(hint)) val = profile.firstName || profile.name?.split(" ")[0];
        else if (/\blast[\s_-]*name\b/.test(hint)) val = profile.lastName || profile.name?.split(" ").slice(1).join(" ");
        else if (/\bfull[\s_-]*name\b|^name\b/.test(hint)) val = profile.name;
        else if (/\bemail\b/.test(hint) || el.type === "email") val = profile.email;
        else if (/\bphone|mobile|tel\b/.test(hint) || el.type === "tel") val = profile.phone;
        else if (/\blinkedin\b/.test(hint)) val = profile.linkedin;
        else if (/\bgithub|gitlab\b/.test(hint)) val = profile.github;
        else if (/\bportfolio|website|url\b/.test(hint)) val = profile.portfolio || profile.linkedin;
        else if (/\bauthori[sz]ed|eligible\b/.test(hint)) val = "Yes";
        else if (/\bsponsor|visa\b/.test(hint)) val = "No";
        else if (/\b(location|city|address)\b/.test(hint)) val = prefs.location;
        else if (/\byears?\b/.test(hint)) val = String(profile.yearsExp ?? 2);
        else if (el.tagName === "TEXTAREA" && /\bwhy|cover|note|about|summary\b/.test(hint)) val = coverPitch;
        if (!val) continue;
        if (el.tagName === "SELECT") {
          if (setSelectMatch(el, val)) {
            if (el.dataset) el.dataset.pawplyFilled = "1";
            filledFields.push(el.name || el.id || "select");
          }
        } else if (setNativeInputValue(el, val)) {
          if (el.dataset) el.dataset.pawplyFilled = "1";
          filledFields.push(el.name || el.id || el.type || "input");
        }
      }
      const challenge = detectHumanChallenge(doc);
      if (challenge) {
        try {
          challenge.element.scrollIntoView({ behavior: "smooth", block: "center" });
          challenge.element.style.outline = "3px solid #2563eb";
          challenge.element.style.outlineOffset = "4px";
          challenge.element.style.borderRadius = "10px";
        } catch (_) {
        }
        notifyHost({
          type: "PAWPLY_HUMAN_NEEDED",
          kind: challenge.kind,
          message: challenge.petPrompt,
          filledCount: filledFields.length
        });
        return { ok: true, filledFields, pausedFor: challenge.kind, message: challenge.petPrompt };
      }
      const nextStep = findNextStepButton(doc);
      notifyHost({
        type: "PAWPLY_PORTAL_FILLED",
        filledCount: filledFields.length,
        filledFields,
        hasNextStep: Boolean(nextStep),
        nextStepLabel: nextStep?.label || ""
      });
      return { ok: true, filledFields, pausedFor: null, hasNextStep: Boolean(nextStep), nextStepLabel: nextStep?.label || "" };
    }
    function verifyStepRequiredFields(doc = document) {
      const reqs = [...doc.querySelectorAll('input[required], textarea[required], select[required], [aria-required="true"]')];
      for (const el of reqs) {
        if (el.disabled || el.type === "hidden") continue;
        const r = el.getBoundingClientRect?.();
        if (!r || r.width < 4 || r.height < 4) continue;
        let missing = false;
        if (el.type === "file") missing = !(el.files && el.files.length > 0);
        else if (el.type === "checkbox" || el.type === "radio") {
          missing = el.name ? !doc.querySelector(`input[name="${CSS.escape(el.name)}"]:checked`) : !el.checked;
        } else {
          missing = !String(el.value || "").trim();
        }
        if (missing) {
          const labelEl = el.id ? doc.querySelector(`label[for="${CSS.escape(el.id)}"]`) : el.closest("label");
          const label = (labelEl?.textContent || el.placeholder || el.name || "Required field").replace(/\s+/g, " ").trim();
          return { ok: false, element: el, label };
        }
      }
      return { ok: true };
    }
    async function runMultiStepPortalAutofill(payload = {}) {
      const allFilled = [];
      for (let step = 1; step <= 5; step++) {
        const res = runPortalAutofill(payload);
        allFilled.push(...res.filledFields || []);
        if (res.pausedFor) {
          return { ...res, filledFields: allFilled, step, verified: false };
        }
        const stepCheck = verifyStepRequiredFields(document);
        if (!stepCheck.ok) {
          try {
            stepCheck.element.scrollIntoView({ behavior: "smooth", block: "center" });
            stepCheck.element.style.outline = "3px solid #f59e0b";
          } catch (_) {
          }
          const msg = `Step ${step}: "${stepCheck.label}" is still required \u2014 fill it pls \u2665`;
          notifyHost({ type: "PAWPLY_HUMAN_NEEDED", kind: "missing_required", message: msg, filledCount: allFilled.length });
          return { ok: false, filledFields: allFilled, pausedFor: "missing_required", message: msg, step, verified: false };
        }
        const nextStep = findNextStepButton(document);
        if (!nextStep || payload.autoAdvance === false) {
          return { ok: true, filledFields: allFilled, pausedFor: null, step, verified: true };
        }
        nextStep.btn.click();
        await new Promise((r) => setTimeout(r, 650));
      }
      return { ok: true, filledFields: allFilled, pausedFor: null, step: 5, verified: true };
    }
    globalObj.__PAWPLY_PORTAL_API__ = {
      runPortalAutofill,
      runMultiStepPortalAutofill,
      verifyStepRequiredFields,
      detectHumanChallenge
    };
  })(typeof window !== "undefined" ? window : globalThis);
})();
