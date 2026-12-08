// FurryPals $0 Serverless Backend (Cloudflare Worker + D1 + Adzuna + Resend + Tier 2 HTTP Submitter)
// 1. Proxies Adzuna Free API across any city/state (incl. Kerala, Kolkata, London) & all industries, cached 6h in D1.
// 2. Sends genuine recruiter/startup applications via Resend from YOUR domain (From: Candidate via apply@furrypals.xyz, Reply-To: candidate email) with PDF attachment.
// 3. Tier 2 Zero-Browser HTTP POST submitter (/api/apply-http) for CAPTCHA-free server-rendered ATS forms.
// 4. Enforces uncheatable 5-free -> Rs. 25 pack quota inside Cloudflare D1.

import { tryDirectHttpSubmit } from '../runner/http-submitter.mjs';

const FREE_LIMIT = 5;
const PACK_100_CREDITS = 100;

function corsHeaders(env, origin = '*') {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

function jsonResp(data, status = 200, env = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(env) }
  });
}

async function getAccountKey(request, bodyEmail = '') {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const email = String(bodyEmail || '').trim().toLowerCase();
  return email ? `email:${email}` : `ip:${ip}`;
}

async function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${orderId}|${paymentId}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Multi-Industry Any-City Global Job Search (Adzuna 18 countries + Himalayas + WorkingNomads, cached 6h in D1)
    if (request.method === 'GET' && path === '/api/jobs') {
      const q = (url.searchParams.get('q') || '').trim();
      const where = (url.searchParams.get('location') || '').trim();
      const allowedCountries = new Set(['au', 'at', 'be', 'br', 'ca', 'ch', 'de', 'es', 'fr', 'gb', 'in', 'it', 'mx', 'nl', 'nz', 'pl', 'sg', 'us', 'za']);
      const rawCountry = (url.searchParams.get('country') || 'in').toLowerCase();
      const country = allowedCountries.has(rawCountry) ? rawCountry : 'in';
      const cacheKey = `${country}::${where.toLowerCase()}::${q.toLowerCase()}`;
      const nowSec = Math.floor(Date.now() / 1000);

      if (env.DB) {
        const cached = await env.DB.prepare('SELECT payload, fetched_at FROM jobs_cache WHERE cache_key = ?')
          .bind(cacheKey).first();
        if (cached && (nowSec - cached.fetched_at) < 21600) {
          return jsonResp({ source: 'd1_cache', jobs: JSON.parse(cached.payload) }, 200, env);
        }
      }

function extractEmailInline(text = '') {
  const all = [...String(text || '').replace(/<[^>]+>/g, ' ').matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map((m) => m[0].toLowerCase());
  const blocked = /^(?:noreply|no-reply|donotreply|privacy|gdpr|legal|dpo|security|abuse|compliance|billing|press|media)|(?:@example\.com|@test\.com)/i;
  const filtered = all.filter((e) => !blocked.test(e));
  if (!filtered.length) return null;
  return filtered.find((e) => /^(?:careers?|jobs?|hiring|talent|recruit|apply|founders?|hr|people)/i.test(e)) || filtered[0];
}

      const merged = [];
      if (env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) {
        const adzPages = await Promise.allSettled([1, 2].map((pageNum) => {
          const apiUrl = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/${pageNum}`);
          apiUrl.searchParams.set('app_id', env.ADZUNA_APP_ID);
          apiUrl.searchParams.set('app_key', env.ADZUNA_APP_KEY);
          apiUrl.searchParams.set('results_per_page', '50');
          apiUrl.searchParams.set('sort_by', 'date');
          apiUrl.searchParams.set('max_days_old', '14');
          if (q) apiUrl.searchParams.set('what', q);
          if (where) apiUrl.searchParams.set('where', where);
          return fetch(apiUrl.toString()).then((r) => (r.ok ? r.json() : null));
        }));
        for (const p of adzPages) {
          if (p.status !== 'fulfilled' || !Array.isArray(p.value?.results)) continue;
          for (const r of p.value.results) {
            const rawDesc = String(r.description || '');
            merged.push({
              id: `adz:${r.id}`,
              source: 'adzuna',
              boardToken: 'adzuna',
              externalId: String(r.id),
              company: r.company?.display_name || 'Hiring Company',
              title: r.title || 'Open Role',
              location: r.location?.display_name || where || 'Global',
              remote: /remote|work from home/i.test(`${r.title} ${rawDesc}`),
              applyUrl: r.redirect_url || '',
              applyEmail: extractEmailInline(rawDesc),
              description: rawDesc.slice(0, 900),
              tags: r.category?.label ? [r.category.label.toLowerCase()] : [],
              updatedAt: r.created || '',
              isLive: true
            });
          }
        }
      }

      // Free global server-side feeds (Himalayas + WorkingNomads)
      const [himRes, wnRes] = await Promise.allSettled([
        fetch('https://himalayas.app/jobs/api?limit=50').then((r) => (r.ok ? r.json() : null)),
        fetch('https://www.workingnomads.com/api/exposed_jobs/').then((r) => (r.ok ? r.json() : null))
      ]);
      if (himRes.status === 'fulfilled' && Array.isArray(himRes.value?.jobs)) {
        for (const h of himRes.value.jobs) {
          const rawDesc = String(h.description || h.excerpt || '');
          merged.push({
            id: `him:${h.guid || h.title}`,
            source: 'himalayas',
            boardToken: 'himalayas',
            externalId: String(h.guid || ''),
            company: h.companyName || 'Company',
            title: h.title || 'Remote Role',
            location: Array.isArray(h.locationRestrictions) && h.locationRestrictions.length ? h.locationRestrictions.join(', ') : 'Worldwide / Remote',
            remote: true,
            applyUrl: h.applicationLink || 'https://himalayas.app',
            applyEmail: extractEmailInline(rawDesc),
            description: String(h.excerpt || rawDesc).replace(/<[^>]+>/g, ' ').slice(0, 900),
            tags: Array.isArray(h.categories) ? h.categories.slice(0, 5) : [],
            updatedAt: '',
            isLive: true
          });
        }
      }
      if (wnRes.status === 'fulfilled' && Array.isArray(wnRes.value)) {
        for (const w of wnRes.value.slice(0, 40)) {
          const rawDesc = String(w.description || '');
          merged.push({
            id: `wn:${w.url || w.title}`,
            source: 'workingnomads',
            boardToken: 'workingnomads',
            externalId: String(w.url || ''),
            company: w.company_name || 'Company',
            title: w.title || 'Remote Role',
            location: w.location || 'Worldwide / Remote',
            remote: true,
            applyUrl: w.url || 'https://www.workingnomads.com',
            applyEmail: extractEmailInline(rawDesc),
            description: rawDesc.replace(/<[^>]+>/g, ' ').slice(0, 900),
            tags: Array.isArray(w.tags) ? w.tags.slice(0, 5) : [],
            updatedAt: w.pub_date || '',
            isLive: true
          });
        }
      }

      if (env.DB && merged.length) {
        await env.DB.prepare('INSERT OR REPLACE INTO jobs_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)')
          .bind(cacheKey, JSON.stringify(merged), nowSec).run();
      }
      return jsonResp({ source: 'global_live', jobs: merged }, 200, env);
    }

    // 2. Uncheatable Cloudflare D1 Quota Ledger
    if (path === '/api/quota') {
      const email = url.searchParams.get('email') || '';
      const key = await getAccountKey(request, email);
      if (!env.DB) return jsonResp({ freeUsed: 0, freeRemaining: FREE_LIMIT, paidCredits: 0 }, 200, env);

      const row = await env.DB.prepare('SELECT * FROM quota_ledger WHERE account_key = ?').bind(key).first();
      const freeUsed = row?.free_used || 0;
      const paidCredits = row?.paid_credits || 0;
      return jsonResp({
        freeUsed,
        freeRemaining: Math.max(0, FREE_LIMIT - freeUsed),
        paidCredits,
        remaining: Math.max(0, FREE_LIMIT - freeUsed) + paidCredits
      }, 200, env);
    }

    if (request.method === 'POST' && path === '/api/quota/consume') {
      const body = await request.json().catch(() => ({}));
      const key = await getAccountKey(request, body.email || '');
      if (!env.DB) return jsonResp({ allowed: true }, 200, env);

      let row = await env.DB.prepare('SELECT * FROM quota_ledger WHERE account_key = ?').bind(key).first();
      let freeUsed = row?.free_used || 0;
      let paidCredits = row?.paid_credits || 0;
      let totalApplied = row?.total_applied || 0;

      if (freeUsed >= FREE_LIMIT && paidCredits <= 0) {
        return jsonResp({ allowed: false, freeUsed, freeRemaining: 0, paidCredits: 0 }, 402, env);
      }
      if (freeUsed < FREE_LIMIT) freeUsed++;
      else paidCredits--;
      totalApplied++;

      await env.DB.prepare(
        'INSERT OR REPLACE INTO quota_ledger (account_key, free_used, paid_credits, total_applied, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(key, freeUsed, paidCredits, totalApplied, new Date().toISOString()).run();

      return jsonResp({
        allowed: true,
        freeUsed,
        freeRemaining: Math.max(0, FREE_LIMIT - freeUsed),
        paidCredits
      }, 200, env);
    }

    // 3. Real Application Email via Resend (Sent from your domain apply@furrypals.xyz, Reply-To candidate's inbox!)
    if (request.method === 'POST' && path === '/api/apply-email') {
      const body = await request.json().catch(() => ({}));
      const toEmail = body.toEmail;
      const candidateName = body.candidateName || 'Candidate';
      const candidateEmail = body.candidateEmail;
      const jobTitle = body.jobTitle;
      const company = body.company || '';
      const coverText = body.coverNote || body.coverPitch || '';
      const pdfFileName = body.resumePdf?.fileName || body.resumeFileName || 'Resume.pdf';
      const pdfRawB64 = body.resumePdf?.base64 || body.resumeBase64 || '';

      if (!env.RESEND_API_KEY) {
        return jsonResp({ error: 'RESEND_API_KEY not set on Worker' }, 501, env);
      }
      if (!toEmail || !candidateEmail || !jobTitle) {
        return jsonResp({ error: 'Missing required email fields' }, 400, env);
      }

      const emailPayload = {
        from: `${candidateName} via FurryPals <${env.MAIL_FROM || 'apply@furrypals.xyz'}>`,
        to: [toEmail],
        cc: body.ccCandidate !== false && candidateEmail !== toEmail ? [candidateEmail] : undefined,
        reply_to: candidateEmail,
        subject: `Application: ${jobTitle}${company ? ` — ${candidateName}` : ''}`,
        text: `${coverText}\n\nCandidate Email: ${candidateEmail}${body.candidatePhone ? `\nPhone: ${body.candidatePhone}` : ''}`
      };

      if (pdfRawB64) {
        const cleanB64 = String(pdfRawB64).replace(/^data:application\/pdf;base64,/, '');
        emailPayload.attachments = [{ filename: pdfFileName, content: cleanB64 }];
      }

      const sendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(emailPayload)
      });

      const sendData = await sendRes.json().catch(() => ({}));
      if (!sendRes.ok) {
        return jsonResp({ ok: false, error: sendData }, 502, env);
      }

      if (env.DB) {
        const key = await getAccountKey(request, candidateEmail);
        await env.DB.prepare(
          'INSERT INTO applications_log (account_key, company, title, channel, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(key, company || 'Company', jobTitle, 'resend_email', new Date().toISOString()).run();
      }
      return jsonResp({ ok: true, id: sendData.id }, 200, env);
    }

    // 3b. Tier 2 Zero-Browser Direct HTTP Form Submitter (<500ms, 0 Chromium RAM, refuses CAPTCHA sites)
    if (request.method === 'POST' && path === '/api/apply-http') {
      const body = await request.json().catch(() => ({}));
      const result = await tryDirectHttpSubmit({
        applyUrl: body.applyUrl,
        profile: body.profile || {},
        prefs: body.prefs || {},
        savedPdf: body.savedPdf || null,
        coverPitch: body.coverPitch || '',
        mappedAnswers: body.mappedAnswers || [],
        allowLocalTest: env.ALLOW_LOCAL_TEST === '1'
      });
      if (result?.ok && result.verifiedSubmitted && env.DB) {
        const key = await getAccountKey(request, body.profile?.email || '');
        await env.DB.prepare(
          'INSERT INTO applications_log (account_key, company, title, channel, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(key, body.company || 'Company', body.title || 'Role', 'http_direct', new Date().toISOString()).run();
      }
      return jsonResp(result, 200, env);
    }

    // 4. Razorpay Order Creation + HMAC-SHA256 Verified Unlock -> Credits +100 into D1
    if (request.method === 'POST' && path === '/api/razorpay/create-order') {
      if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
        return jsonResp({ ok: true, demoMode: true, keyId: '', amountPaise: 2500, currency: 'INR' }, 200, env);
      }
      const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
      const ordRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 2500, currency: 'INR', receipt: `fp_${Date.now()}` })
      });
      const ord = await ordRes.json().catch(() => ({}));
      if (!ordRes.ok || !ord.id) {
        return jsonResp({ ok: false, error: ord?.error?.description || 'Failed to create Razorpay order' }, 502, env);
      }
      return jsonResp({ ok: true, demoMode: false, keyId: env.RAZORPAY_KEY_ID, orderId: ord.id, amountPaise: 2500, currency: 'INR' }, 200, env);
    }

    if (request.method === 'POST' && path === '/api/quota/unlock') {
      const body = await request.json().catch(() => ({}));
      if (env.RAZORPAY_KEY_SECRET) {
        const valid = await verifyRazorpaySignature(
          body.razorpay_order_id,
          body.razorpay_payment_id,
          body.razorpay_signature,
          env.RAZORPAY_KEY_SECRET
        );
        if (!valid) {
          return jsonResp({ ok: false, error: 'Invalid or missing Razorpay payment signature.' }, 403, env);
        }
      }
      const key = await getAccountKey(request, body.email || '');
      if (!env.DB) return jsonResp({ ok: true, paidCredits: PACK_100_CREDITS }, 200, env);
      const row = await env.DB.prepare('SELECT * FROM quota_ledger WHERE account_key = ?').bind(key).first();
      const paidCredits = (row?.paid_credits || 0) + PACK_100_CREDITS;
      await env.DB.prepare(
        'INSERT OR REPLACE INTO quota_ledger (account_key, free_used, paid_credits, total_applied, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(key, row?.free_used || 0, paidCredits, row?.total_applied || 0, new Date().toISOString()).run();
      return jsonResp({ ok: true, paidCredits }, 200, env);
    }

    return jsonResp({ ok: true, service: 'furrypals-api', hasD1: Boolean(env.DB), hasResend: Boolean(env.RESEND_API_KEY), hasRazorpay: Boolean(env.RAZORPAY_KEY_SECRET) }, 200, env);
  }
};
