// Mobile App Quota Ledger: First 5 Applications Free -> Rs. 25 for 100 Applications
// Hardened with multi-layer persistence (localStorage + Cookie + IndexedDB + CacheStorage + per-email ledger)
// so casual cache/localStorage clears don't reset used free trial credits.

export const MOBILE_FREE_LIMIT = 5;
export const MOBILE_PACK_CREDITS = 100;
export const MOBILE_PACK_PRICE_INR = 25;
const STORAGE_KEY = 'pawplyMobileQuotaV1';
const COOKIE_KEY = 'fp_mq_v1';
const IDB_NAME = 'FurryPalsLedgerDB';
const IDB_STORE = 'quota';
const CACHE_NAME = 'furrypals-ledger-v1';

export const DEFAULT_MOBILE_QUOTA = {
  freeUsed: 0,
  freeLimit: MOBILE_FREE_LIMIT,
  paidCredits: 0,
  totalApplied: 0,
  packsPurchased: 0,
  unlockedAt: null,
  emailUsed: {}
};

function mergeQuotaRecords(a = {}, b = {}) {
  const emailUsed = { ...(a.emailUsed || {}), ...(b.emailUsed || {}) };
  for (const k of new Set([...Object.keys(a.emailUsed || {}), ...Object.keys(b.emailUsed || {})])) {
    emailUsed[k] = Math.max(Number(a.emailUsed?.[k] || 0), Number(b.emailUsed?.[k] || 0));
  }
  const freeUsed = Math.min(
    MOBILE_FREE_LIMIT,
    Math.max(Number(a.freeUsed || 0), Number(b.freeUsed || 0))
  );
  const totalApplied = Math.max(Number(a.totalApplied || 0), Number(b.totalApplied || 0));
  const packsPurchased = Math.max(Number(a.packsPurchased || 0), Number(b.packsPurchased || 0));
  // If packsPurchased matches one source, preserve paidCredits accurately
  const paidCredits = (b.packsPurchased || 0) > (a.packsPurchased || 0)
    ? Number(b.paidCredits || 0)
    : ((a.packsPurchased || 0) > (b.packsPurchased || 0)
      ? Number(a.paidCredits || 0)
      : Math.min(Number(a.paidCredits ?? b.paidCredits ?? 0), Number(b.paidCredits ?? a.paidCredits ?? 0)));

  return {
    ...DEFAULT_MOBILE_QUOTA,
    freeUsed,
    paidCredits: Math.max(0, Number.isFinite(paidCredits) ? paidCredits : 0),
    totalApplied,
    packsPurchased,
    unlockedAt: a.unlockedAt || b.unlockedAt || null,
    emailUsed
  };
}

function readCookieQuota() {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_KEY}=([^;]+)`));
    if (!m) return null;
    return JSON.parse(decodeURIComponent(m[1]));
  } catch (_) {
    return null;
  }
}

function writeCookieQuota(q) {
  try {
    const slim = {
      freeUsed: q.freeUsed || 0,
      paidCredits: q.paidCredits || 0,
      totalApplied: q.totalApplied || 0,
      packsPurchased: q.packsPurchased || 0,
      unlockedAt: q.unlockedAt || null
    };
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(JSON.stringify(slim))}; path=/; max-age=31536000; SameSite=Lax`;
  } catch (_) {}
}

function openLedgerIdb() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function readIdbQuota() {
  const db = await openLedgerIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get('ledger');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function writeIdbQuota(q) {
  const db = await openLedgerIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(q, 'ledger');
  } catch (_) {}
}

async function readCacheQuota() {
  try {
    if (typeof caches === 'undefined') return null;
    const c = await caches.open(CACHE_NAME);
    const res = await c.match('/__fp_quota__');
    return res ? await res.json() : null;
  } catch (_) {
    return null;
  }
}

async function writeCacheQuota(q) {
  try {
    if (typeof caches === 'undefined') return;
    const c = await caches.open(CACHE_NAME);
    await c.put('/__fp_quota__', new Response(JSON.stringify(q), { headers: { 'Content-Type': 'application/json' } }));
  } catch (_) {}
}

export function loadMobileQuota(candidateEmail = '') {
  let lsData = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) lsData = JSON.parse(raw);
  } catch (_) {}
  const cookieData = readCookieQuota();
  let merged = mergeQuotaRecords(lsData || DEFAULT_MOBILE_QUOTA, cookieData || {});
  const emailKey = String(candidateEmail || '').trim().toLowerCase();
  if (emailKey && merged.emailUsed?.[emailKey]) {
    merged.freeUsed = Math.min(MOBILE_FREE_LIMIT, Math.max(merged.freeUsed, merged.emailUsed[emailKey]));
  }
  return merged;
}

export function saveMobileQuota(q) {
  const next = { ...DEFAULT_MOBILE_QUOTA, ...(q || {}) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (_) {}
  writeCookieQuota(next);
  writeIdbQuota(next);
  writeCacheQuota(next);
  return next;
}

export async function hydrateQuotaFromPersistentLayers(candidateEmail = '') {
  const syncCur = loadMobileQuota(candidateEmail);
  const [idbData, cacheData] = await Promise.all([readIdbQuota(), readCacheQuota()]);
  let combined = mergeQuotaRecords(syncCur, idbData || {});
  combined = mergeQuotaRecords(combined, cacheData || {});
  const emailKey = String(candidateEmail || '').trim().toLowerCase();
  if (emailKey && combined.emailUsed?.[emailKey]) {
    combined.freeUsed = Math.min(MOBILE_FREE_LIMIT, Math.max(combined.freeUsed, combined.emailUsed[emailKey]));
  }
  saveMobileQuota(combined);
  return summarizeMobileQuota(combined);
}

export function summarizeMobileQuota(q = loadMobileQuota()) {
  const freeRemaining = Math.max(0, (q.freeLimit || MOBILE_FREE_LIMIT) - (q.freeUsed || 0));
  const paidCredits = Math.max(0, q.paidCredits || 0);
  const remaining = freeRemaining + paidCredits;
  return {
    ...q,
    freeRemaining,
    paidCredits,
    remaining,
    canApply: remaining > 0,
    tierLabel: paidCredits > 0
      ? `Starter Pack (₹${MOBILE_PACK_PRICE_INR})`
      : (freeRemaining > 0 ? `Free Trial (${freeRemaining}/${MOBILE_FREE_LIMIT})` : 'Trial Used (5/5)')
  };
}

export function consumeMobileCredit(candidateEmail = '') {
  const cur = loadMobileQuota(candidateEmail);
  const sum = summarizeMobileQuota(cur);
  if (!sum.canApply) {
    return { allowed: false, summary: sum };
  }
  if (sum.freeRemaining > 0) {
    cur.freeUsed = (cur.freeUsed || 0) + 1;
  } else {
    cur.paidCredits = Math.max(0, (cur.paidCredits || 0) - 1);
  }
  const emailKey = String(candidateEmail || '').trim().toLowerCase();
  if (emailKey) {
    cur.emailUsed = { ...(cur.emailUsed || {}), [emailKey]: Math.max(cur.emailUsed?.[emailKey] || 0, cur.freeUsed) };
  }
  cur.totalApplied = (cur.totalApplied || 0) + 1;
  const saved = saveMobileQuota(cur);
  return { allowed: true, summary: summarizeMobileQuota(saved) };
}

export function activateMobilePack25() {
  const cur = loadMobileQuota();
  cur.paidCredits = (cur.paidCredits || 0) + MOBILE_PACK_CREDITS;
  cur.packsPurchased = (cur.packsPurchased || 0) + 1;
  cur.unlockedAt = new Date().toISOString();
  const saved = saveMobileQuota(cur);
  return { ok: true, summary: summarizeMobileQuota(saved) };
}

export async function syncQuotaWithWorker(workerUrl = '', candidateEmail = '') {
  if (!workerUrl) return null;
  try {
    const u = new URL(`${workerUrl}/api/quota`);
    if (candidateEmail) u.searchParams.set('email', candidateEmail);
    const res = await fetch(u.toString());
    if (!res.ok) return null;
    const srv = await res.json();
    const cur = loadMobileQuota(candidateEmail);
    const merged = {
      ...cur,
      freeUsed: Math.max(cur.freeUsed || 0, Math.min(MOBILE_FREE_LIMIT, MOBILE_FREE_LIMIT - Number(srv.freeRemaining ?? MOBILE_FREE_LIMIT))),
      paidCredits: Math.max(cur.paidCredits || 0, Number(srv.paidCredits || 0))
    };
    const saved = saveMobileQuota(merged);
    return summarizeMobileQuota(saved);
  } catch {
    return null;
  }
}

export async function consumeServerCredit(workerUrl = '', candidateEmail = '') {
  if (!workerUrl) return null;
  try {
    const res = await fetch(`${workerUrl}/api/quota/consume`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: candidateEmail || '' })
    });
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
}
