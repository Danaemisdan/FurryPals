/**
 * Shared Tier 2 Zero-Browser HTTP Form Submitter (`runner/http-submitter.mjs`)
 *
 * Parses plain server-rendered ATS HTML forms (<form method="POST">), maps candidate
 * profile fields + PDF attachment into multipart/form-data, refuses to submit or
 * bypass if any CAPTCHA / Turnstile / unmapped required field exists, submits via
 * native fetch(), and strictly verifies confirmation before returning success.
 */

export function isSafeTargetUrl(rawUrl, allowLocalTest = false) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!allowLocalTest) {
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.startsWith('169.254.') ||
        host.startsWith('10.') ||
        /^192\.168\./.test(host)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function resolveFieldValue(hint, tagName, type, { profile = {}, prefs = {}, coverPitch = '', mappedAnswers = [] }) {
  const cleanHint = String(hint || '').toLowerCase();
  if (!cleanHint) return null;

  if (/\b(?:preferred[\s_-]*)?(?:first[\s_-]*name|firstname|fname|given[\s_-]*name)\b/.test(cleanHint)) return profile.firstName || profile.name?.split(' ')[0] || null;
  if (/\b(?:last[\s_-]*name|lastname|lname|surname|family[\s_-]*name)\b/.test(cleanHint)) return profile.lastName || profile.name?.split(' ').slice(1).join(' ') || null;
  if (/\bfull[\s_-]*name\b|^name\b|\bname\b/.test(cleanHint) && !/\bcompany|file|user\b/.test(cleanHint)) return profile.name || null;
  if (/\bemail\b/.test(cleanHint) || type === 'email') return profile.email || null;
  if (/\bphone|mobile|tel\b/.test(cleanHint) || type === 'tel') return profile.phone || null;
  if (/\blinkedin\b/.test(cleanHint)) return profile.linkedin || null;
  if (/\bgithub|gitlab\b/.test(cleanHint)) return profile.github || null;
  if (/\bportfolio|website|personal[\s_-]*site|urls?\b/.test(cleanHint)) return profile.portfolio || profile.linkedin || null;
  if (/\bauthori[sz]ed|eligible|legally\s+permitted\b/.test(cleanHint)) return 'Yes';
  if (/\bsponsor|visa\b/.test(cleanHint)) return 'No';
  if (/\bhow\s+did\s+you\s+hear\b/.test(cleanHint)) return 'Company Careers Page / FurryPals';
  if (/\bcountry\b/.test(cleanHint)) {
    const c = prefs.geo?.country || prefs.country || '';
    if (c) return c;
    return /\b(india|kolkata|bengaluru|bangalore|mumbai|hyderabad|delhi|pune|chennai)\b/i.test(prefs.location || '')
      ? 'India'
      : (/\b(uk|london|manchester)\b/i.test(prefs.location || '') ? 'United Kingdom' : 'United States');
  }
  if (/\b(location|city|where\s+are\s+you\s+based)\b/.test(cleanHint)) return prefs.location || null;
  if (/\byears?\b/.test(cleanHint)) return String(profile.yearsExp ?? 2);
  if (tagName === 'TEXTAREA' && /\bwhy|cover|note|about|summary|additional|comments?\b/.test(cleanHint)) return coverPitch || null;

  if (Array.isArray(mappedAnswers)) {
    const matched = mappedAnswers.find((m) => {
      const ml = String(m.label || m.name || '').toLowerCase();
      return ml && (cleanHint.includes(ml.slice(0, 24)) || ml.includes(cleanHint.slice(0, 24)));
    });
    if (matched?.answer && matched.answer !== '—') return String(matched.answer);
  }
  return null;
}

function extractAttr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function decodeHtml(s = '') {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function base64ToUint8Array(b64 = '') {
  const clean = String(b64).replace(/^data:[^;]+;base64,/, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function tryDirectHttpSubmit({
  applyUrl,
  profile = {},
  prefs = {},
  savedPdf = null,
  coverPitch = '',
  mappedAnswers = [],
  allowLocalTest = false
}) {
  if (!isSafeTargetUrl(applyUrl, allowLocalTest)) {
    return { supported: false, reason: 'invalid_url' };
  }

  let html = '';
  let pageRes = null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    pageRes = await fetch(applyUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        Accept: 'text/html,application/xhtml+xml'
      },
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!pageRes.ok) return { supported: false, reason: `http_${pageRes.status}` };
    const ct = pageRes.headers.get('content-type') || '';
    if (!ct.includes('html')) return { supported: false, reason: 'non_html_target' };
    html = await pageRes.text();
  } catch (err) {
    return { supported: false, reason: err?.message || 'fetch_failed' };
  }

  // Never attempt HTTP POST if the page embeds a CAPTCHA / anti-bot challenge
  if (/cf-turnstile|g-recaptcha|h-captcha|turnstile\.js|recaptcha\/api\.js|hcaptcha\.com\/1\/api\.js|data-sitekey/i.test(html)) {
    return { supported: false, reason: 'captcha_present' };
  }

  // Locate a real application <form method="POST"> (not newsletter/search forms)
  const formRegex = /<form([^>]*)>([\s\S]*?)<\/form>/gi;
  let chosenForm = null;
  for (const m of html.matchAll(formRegex)) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    const method = (extractAttr(attrs, 'method') || 'GET').toUpperCase();
    const classId = `${extractAttr(attrs, 'id')} ${extractAttr(attrs, 'class')}`.toLowerCase();
    if (method !== 'POST') continue;
    if (/newsletter|search|subscribe|login/i.test(classId)) continue;
    if (/<input[^>]+name\s*=\s*["']?(?:email|name|first_name|resume)/i.test(inner)) {
      chosenForm = { attrs, inner };
      break;
    }
  }

  if (!chosenForm) {
    return { supported: false, reason: 'no_static_post_form' };
  }

  const finalPageUrl = pageRes.url || applyUrl;
  const rawAction = decodeHtml(extractAttr(chosenForm.attrs, 'action') || finalPageUrl);
  const actionUrl = new URL(rawAction || finalPageUrl, finalPageUrl).toString();
  if (!isSafeTargetUrl(actionUrl, allowLocalTest)) {
    return { supported: false, reason: 'unsafe_form_action' };
  }

  // Collect labels by `for="..."`
  const labelMap = new Map();
  for (const lm of chosenForm.inner.matchAll(/<label[^>]*for\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/label>/gi)) {
    labelMap.set(lm[1], lm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }

  const fd = new FormData();
  const filledFields = [];

  // Preserve hidden fields (CSRF / authenticity tokens) and map text/email/tel/file inputs
  for (const im of chosenForm.inner.matchAll(/<(input|textarea)\b([^>]*)>/gi)) {
    const tagName = im[1].toUpperCase();
    const tag = im[2];
    const name = decodeHtml(extractAttr(tag, 'name'));
    if (!name) continue;
    const type = (extractAttr(tag, 'type') || (tagName === 'TEXTAREA' ? 'textarea' : 'text')).toLowerCase();
    const id = extractAttr(tag, 'id');
    const isRequired = /\brequired\b|aria-required\s*=\s*["']true["']/i.test(tag);

    if (type === 'submit' || type === 'button' || type === 'reset' || type === 'checkbox' || type === 'radio') {
      continue;
    }
    if (type === 'hidden') {
      fd.append(name, decodeHtml(extractAttr(tag, 'value')));
      continue;
    }
    if (type === 'file') {
      const rawB64 = savedPdf?.base64 || (savedPdf?.dataUrl?.includes(',') ? savedPdf.dataUrl.split(',')[1] : '');
      if (rawB64) {
        const bytes = base64ToUint8Array(rawB64);
        const blob = new Blob([bytes], { type: savedPdf.mimeType || 'application/pdf' });
        fd.append(name, blob, savedPdf.fileName || 'Resume.pdf');
        filledFields.push('Resume PDF');
      } else if (isRequired) {
        return { supported: false, reason: 'missing_required_file' };
      }
      continue;
    }

    const placeholder = decodeHtml(extractAttr(tag, 'placeholder'));
    const aria = decodeHtml(extractAttr(tag, 'aria-label'));
    const lbl = labelMap.get(id) || '';
    const hint = [name, id, placeholder, aria, lbl].filter(Boolean).join(' ');
    const val = resolveFieldValue(hint, tagName, type, { profile, prefs, coverPitch, mappedAnswers });

    if (val) {
      fd.set(name, String(val));
      filledFields.push((lbl || placeholder || name).trim());
    } else if (isRequired) {
      return { supported: false, reason: `unmapped_required:${name}` };
    }
  }

  // Handle required <select> controls cleanly if present
  for (const sm of chosenForm.inner.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const tag = sm[1];
    const body = sm[2];
    const name = decodeHtml(extractAttr(tag, 'name'));
    if (!name) continue;
    const id = extractAttr(tag, 'id');
    const isRequired = /\brequired\b|aria-required\s*=\s*["']true["']/i.test(tag);
    const lbl = labelMap.get(id) || '';
    const val = resolveFieldValue([name, id, lbl].filter(Boolean).join(' '), 'SELECT', 'select', {
      profile,
      prefs,
      coverPitch,
      mappedAnswers
    });

    let chosenOpt = null;
    if (val) {
      for (const om of body.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)) {
        const optText = om[2].replace(/<[^>]+>/g, '').trim();
        const optVal = decodeHtml(extractAttr(om[1], 'value') || optText);
        if (optVal && optText.toLowerCase().includes(String(val).toLowerCase())) {
          chosenOpt = optVal;
          break;
        }
      }
    }
    if (chosenOpt) {
      fd.set(name, chosenOpt);
      filledFields.push((lbl || name).trim());
    } else if (isRequired) {
      return { supported: false, reason: `unmapped_required_select:${name}` };
    }
  }

  if (filledFields.length < 2) {
    return { supported: false, reason: 'insufficient_mappable_fields' };
  }

  // Forward cookies received on GET (for CSRF session validation)
  const setCookie = pageRes.headers.get('set-cookie');
  const cookieHeader = setCookie
    ? setCookie
        .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
        .map((c) => c.split(';')[0].trim())
        .filter(Boolean)
        .join('; ')
    : '';

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const postHeaders = {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      Referer: finalPageUrl,
      Origin: new URL(finalPageUrl).origin
    };
    if (cookieHeader) postHeaders.Cookie = cookieHeader;

    const postRes = await fetch(actionUrl, {
      method: 'POST',
      headers: postHeaders,
      body: fd,
      redirect: 'follow',
      signal: ctrl.signal
    });
    clearTimeout(timer);

    const postText = (await postRes.text().catch(() => '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const hasConfirm =
      /thank\s+you|application\s+(?:submitted|received)|successfully\s+submitted|we['’]?ve\s+received\s+your\s+application|confirmation\s+(?:number|code)/i.test(
        postText
      );
    const hasErr = /please\s+fill|is\s+required|invalid\s+(?:email|phone)|error\s+submitting|captcha/i.test(postText);

    if (postRes.ok && hasConfirm && !hasErr) {
      return {
        supported: true,
        ok: true,
        verifiedSubmitted: true,
        status: 'submitted_confirmed',
        channel: 'http_direct',
        stepsCompleted: 1,
        filledFields,
        filledCount: filledFields.length,
        confirmationSnippet: postText.slice(0, 140) || 'Submitted directly via HTTP form ✓'
      };
    }

    return { supported: false, reason: hasErr ? 'post_validation_or_captcha' : `unconfirmed_http_${postRes.status}` };
  } catch (err) {
    return { supported: false, reason: err?.message || 'post_failed' };
  }
}
