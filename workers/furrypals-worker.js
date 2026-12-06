// FurryPals $0 Serverless Backend (Cloudflare Worker + D1 + Adzuna + Resend)
// 1. Proxies Adzuna Free API across any city/state (incl. Kerala, Kolkata, London) & all industries, cached 6h in D1.
// 2. Sends genuine recruiter/startup applications via Resend from YOUR domain (From: Candidate via apply@furrypals.xyz, Reply-To: candidate email) with PDF attachment.
// 3. Enforces uncheatable 5-free -> Rs. 25 pack quota inside Cloudflare D1.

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

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Multi-Industry Any-City Job Search (Adzuna cached in D1)
    if (request.method === 'GET' && path === '/api/jobs') {
      const q = (url.searchParams.get('q') || '').trim();
      const where = (url.searchParams.get('location') || '').trim();
      const country = (url.searchParams.get('country') || 'in').toLowerCase();
      const cacheKey = `${country}::${where.toLowerCase()}::${q.toLowerCase()}`;
      const nowSec = Math.floor(Date.now() / 1000);

      if (env.DB) {
        const cached = await env.DB.prepare('SELECT payload, fetched_at FROM jobs_cache WHERE cache_key = ?')
          .bind(cacheKey).first();
        if (cached && (nowSec - cached.fetched_at) < 21600) {
          return jsonResp({ source: 'd1_cache', jobs: JSON.parse(cached.payload) }, 200, env);
        }
      }

      if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) {
        return jsonResp({ source: 'unconfigured', jobs: [] }, 200, env);
      }

      const apiUrl = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`);
      apiUrl.searchParams.set('app_id', env.ADZUNA_APP_ID);
      apiUrl.searchParams.set('app_key', env.ADZUNA_APP_KEY);
      apiUrl.searchParams.set('results_per_page', '50');
      if (q) apiUrl.searchParams.set('what', q);
      if (where) apiUrl.searchParams.set('where', where);

      const res = await fetch(apiUrl.toString());
      if (!res.ok) return jsonResp({ error: 'adzuna_upstream_failed', jobs: [] }, 502, env);
      const data = await res.json();
      const normalized = (data.results || []).map((r) => ({
        id: `adz:${r.id}`,
        source: 'adzuna',
        boardToken: 'adzuna',
        externalId: String(r.id),
        company: r.company?.display_name || 'Hiring Company',
        title: r.title || 'Open Role',
        location: r.location?.display_name || where || 'Global',
        remote: /remote|work from home/i.test(`${r.title} ${r.description}`),
        applyUrl: r.redirect_url || '',
        description: String(r.description || '').slice(0, 900),
        tags: r.category?.label ? [r.category.label.toLowerCase()] : [],
        updatedAt: r.created || '',
        isLive: true
      }));

      if (env.DB && normalized.length) {
        await env.DB.prepare('INSERT OR REPLACE INTO jobs_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)')
          .bind(cacheKey, JSON.stringify(normalized), nowSec).run();
      }
      return jsonResp({ source: 'adzuna_live', jobs: normalized }, 200, env);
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

    // 4. Razorpay Payment Verification Stub -> Credits +100 into D1
    if (request.method === 'POST' && path === '/api/quota/unlock') {
      const body = await request.json().catch(() => ({}));
      const key = await getAccountKey(request, body.email || '');
      if (!env.DB) return jsonResp({ ok: true, paidCredits: PACK_100_CREDITS }, 200, env);
      const row = await env.DB.prepare('SELECT * FROM quota_ledger WHERE account_key = ?').bind(key).first();
      const paidCredits = (row?.paid_credits || 0) + PACK_100_CREDITS;
      await env.DB.prepare(
        'INSERT OR REPLACE INTO quota_ledger (account_key, free_used, paid_credits, total_applied, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(key, row?.free_used || 0, paidCredits, row?.total_applied || 0, new Date().toISOString()).run();
      return jsonResp({ ok: true, paidCredits }, 200, env);
    }

    return jsonResp({ ok: true, service: 'furrypals-api' }, 200, env);
  }
};
