/**
 * Native WebView Runner for FurryPals Mobile (Capacitor / WKWebView / Android WebView).
 *
 * Bridges window.PawplyNativeBridge so /jobs opens real company ATS URLs in a
 * native WebView, injects /portal-autofill.js inside the ATS origin (bypassing
 * browser iframe X-Frame-Options/SOP while remaining 100% on the user's device),
 * and forwards CAPTCHA / OTP pauses (`PAWPLY_HUMAN_NEEDED`) back to the pet UI.
 */
(function initPawplyNativeBridge() {
  if (typeof window === 'undefined') return;

  const DEFAULT_PORTAL_SCRIPT_URL = 'https://www.furrypals.xyz/portal-autofill.js';
  let cachedScriptSource = '';

  async function loadPortalScriptSource(scriptUrl = DEFAULT_PORTAL_SCRIPT_URL) {
    if (cachedScriptSource) return cachedScriptSource;
    const res = await fetch(scriptUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Failed to fetch portal-autofill.js (${res.status})`);
    cachedScriptSource = await res.text();
    return cachedScriptSource;
  }

  function dispatchPortalEvent(detail) {
    window.dispatchEvent(new CustomEvent('pawply:native-portal-event', { detail }));
  }

  function parseBridgePayload(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try {
      return JSON.parse(String(raw));
    } catch {
      return null;
    }
  }

  /**
   * Opens a real ATS portal in Capacitor InAppBrowser WebView and injects the
   * on-device autofiller. If a CAPTCHA or 6-digit OTP challenge appears, the
   * WebView stays visible and notifies the pet UI to ask the user cutely.
   */
  async function openPortalInWebView(payload) {
    const cap = window.Capacitor;
    const iab = cap?.Plugins?.InAppBrowser;
    if (!iab?.openInWebView) {
      return {
        ok: false,
        reason: 'NO_NATIVE_INAPPBROWSER',
        message: 'Native Capacitor InAppBrowser plugin is not attached in this browser tab.',
      };
    }

    const portalScript = await loadPortalScriptSource(payload?.portalScriptUrl);
    const autofillCall = `
      (async function() {
        try {
          ${portalScript}
          if (window.__PAWPLY_PORTAL_API__?.runPortalAutofill) {
            await window.__PAWPLY_PORTAL_API__.runPortalAutofill(${JSON.stringify({
              profile: payload.profile || {},
              prefs: payload.prefs || {},
              savedPdf: payload.savedPdf || null,
              coverPitch: payload.coverPitch || '',
            })});
          }
        } catch (err) {
          console.error('[FurryPals WebView Autofill]', err);
        }
      })();
    `;

    let finishedListener = null;
    let messageListener = null;
    let closedListener = null;

    const cleanup = () => {
      try { finishedListener?.remove?.(); } catch {}
      try { messageListener?.remove?.(); } catch {}
      try { closedListener?.remove?.(); } catch {}
    };

    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      if (typeof iab.addListener === 'function') {
        finishedListener = iab.addListener('browserPageLoaded', async () => {
          try {
            await iab.executeScript({ code: autofillCall });
          } catch (err) {
            dispatchPortalEvent({ type: 'PAWPLY_PORTAL_ERROR', message: String(err?.message || err) });
          }
        });

        messageListener = iab.addListener('browserMessage', (ev) => {
          const msg = parseBridgePayload(ev?.data || ev);
          if (!msg?.type) return;
          dispatchPortalEvent(msg);
          if (msg.type === 'PAWPLY_PORTAL_FILLED') {
            done({ ok: true, status: 'filled', ...msg });
          } else if (msg.type === 'PAWPLY_HUMAN_NEEDED') {
            // Keep WebView open so the user can tap the CAPTCHA or type their OTP code.
            dispatchPortalEvent(msg);
          }
        });

        closedListener = iab.addListener('browserClosed', () => {
          done({ ok: true, status: 'closed_by_user' });
        });
      }

      iab.openInWebView({
        url: payload.applyUrl,
        options: {
          showURL: true,
          showToolbar: true,
          clearCache: false,
          clearSessionCache: false,
          closeButtonText: 'Done',
          toolbarColor: '#ffffff',
          showNavigationButtons: true,
          isPresentAfterPageLoad: false,
        },
      }).catch((err) => {
        done({ ok: false, reason: 'WEBVIEW_OPEN_FAILED', message: String(err?.message || err) });
      });
    });
  }

  window.PawplyNativeBridge = {
    isNative: () => Boolean(window.Capacitor?.isNativePlatform?.()),
    openPortal: openPortalInWebView,
  };
})();
