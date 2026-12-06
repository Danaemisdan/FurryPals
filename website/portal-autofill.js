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
      const captchaSelectors = [
        ".cf-turnstile",
        ".g-recaptcha",
        ".h-captcha",
        'iframe[src*="turnstile"]',
        'iframe[src*="recaptcha"]',
        'iframe[src*="hcaptcha"]',
        'iframe[src*="arkoselabs"]',
        "[data-sitekey]"
      ];
      for (const sel of captchaSelectors) {
        const el = doc.querySelector(sel);
        if (el && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.tagName === "IFRAME")) {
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
    function runPortalAutofill(payload = {}) {
      const profile = payload.profile || globalObj.__PAWPLY_PROFILE__ || {};
      const prefs = payload.prefs || globalObj.__PAWPLY_PREFS__ || {};
      const savedPdf = payload.savedPdf || globalObj.__PAWPLY_SAVED_PDF__ || null;
      const coverPitch = payload.coverPitch || "";
      const doc = document;
      const filledFields = [];
      const controls = [...doc.querySelectorAll("input, textarea, select")];
      for (const el of controls) {
        if (el.disabled || el.type === "hidden") continue;
        if (el.type === "file") {
          if ((savedPdf?.dataUrl || savedPdf?.base64) && attachPdfToFileInput(el, savedPdf)) {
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
        else if (/\blocation|city|address\b/.test(hint)) val = prefs.location;
        else if (/\byears?\b/.test(hint)) val = String(profile.yearsExp ?? 2);
        else if (/\bauthori[sz]ed|eligible\b/.test(hint)) val = "Yes";
        else if (/\bsponsor|visa\b/.test(hint)) val = "No";
        else if (el.tagName === "TEXTAREA" && /\bwhy|cover|note|about|summary\b/.test(hint)) val = coverPitch;
        if (!val) continue;
        if (el.tagName === "SELECT") {
          if (setSelectMatch(el, val)) filledFields.push(el.name || el.id || "select");
        } else if (setNativeInputValue(el, val)) {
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
      notifyHost({
        type: "PAWPLY_PORTAL_FILLED",
        filledCount: filledFields.length,
        filledFields
      });
      return { ok: true, filledFields, pausedFor: null };
    }
    globalObj.__PAWPLY_PORTAL_API__ = {
      runPortalAutofill,
      detectHumanChallenge
    };
  })(typeof window !== "undefined" ? window : globalThis);
})();
