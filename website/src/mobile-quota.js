// Mobile App Quota Ledger: First 5 Applications Free -> Rs. 25 for 100 Applications

export const MOBILE_FREE_LIMIT = 5;
export const MOBILE_PACK_CREDITS = 100;
export const MOBILE_PACK_PRICE_INR = 25;
const STORAGE_KEY = 'pawplyMobileQuotaV1';

export const DEFAULT_MOBILE_QUOTA = {
  freeUsed: 0,
  freeLimit: MOBILE_FREE_LIMIT,
  paidCredits: 0,
  totalApplied: 0,
  packsPurchased: 0,
  unlockedAt: null
};

export function loadMobileQuota() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOBILE_QUOTA };
    return { ...DEFAULT_MOBILE_QUOTA, ...JSON.parse(raw) };
  } catch (_) {
    return { ...DEFAULT_MOBILE_QUOTA };
  }
}

export function saveMobileQuota(q) {
  const next = { ...DEFAULT_MOBILE_QUOTA, ...(q || {}) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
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

export function consumeMobileCredit() {
  const cur = loadMobileQuota();
  const sum = summarizeMobileQuota(cur);
  if (!sum.canApply) {
    return { allowed: false, summary: sum };
  }
  if (sum.freeRemaining > 0) {
    cur.freeUsed = (cur.freeUsed || 0) + 1;
  } else {
    cur.paidCredits = Math.max(0, (cur.paidCredits || 0) - 1);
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
