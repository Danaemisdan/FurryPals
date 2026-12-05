// Application Quota & Billing Ledger: First 10 Job Applications Free, then ₹20 for 100 Applications.

const STORAGE_KEY = 'pawplyQuota';

export const FREE_APP_TRIAL_LIMIT = 10;
export const PAID_PACK_PRICE_INR = 20;
export const PAID_PACK_CREDITS = 100;

export const DEFAULT_QUOTA = {
  freeLimit: FREE_APP_TRIAL_LIMIT,
  freeUsed: 0,
  paidCredits: 0,
  totalApplied: 0,
  packHistory: []
};

export function summarizeQuota(raw = DEFAULT_QUOTA) {
  const q = { ...DEFAULT_QUOTA, ...(raw || {}) };
  const freeRemaining = Math.max(0, (q.freeLimit || FREE_APP_TRIAL_LIMIT) - (q.freeUsed || 0));
  const paidRemaining = Math.max(0, q.paidCredits || 0);
  const remaining = freeRemaining + paidRemaining;
  return {
    freeLimit: q.freeLimit || FREE_APP_TRIAL_LIMIT,
    freeUsed: q.freeUsed || 0,
    freeRemaining,
    paidCredits: paidRemaining,
    remaining,
    totalApplied: q.totalApplied || 0,
    canApply: remaining > 0,
    tierLabel: paidRemaining > 0
      ? `Career Pack (${remaining} apps left)`
      : freeRemaining > 0
        ? `Free Trial (${freeRemaining}/${q.freeLimit || FREE_APP_TRIAL_LIMIT} left)`
        : 'Trial Ended (₹20 / 100 apps)'
  };
}

export async function loadQuota() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      if (res?.[STORAGE_KEY]) return { ...DEFAULT_QUOTA, ...res[STORAGE_KEY] };
    }
  } catch (_) {}
  return { ...DEFAULT_QUOTA };
}

export async function saveQuota(nextQuota) {
  const clean = { ...DEFAULT_QUOTA, ...(nextQuota || {}) };
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: clean });
    }
  } catch (_) {}
  return clean;
}

export async function consumeApplicationCredit() {
  const cur = await loadQuota();
  const sum = summarizeQuota(cur);
  if (!sum.canApply) {
    return { allowed: false, quota: cur, summary: sum };
  }

  const next = { ...cur, totalApplied: (cur.totalApplied || 0) + 1 };
  if ((next.freeUsed || 0) < (next.freeLimit || FREE_APP_TRIAL_LIMIT)) {
    next.freeUsed = (next.freeUsed || 0) + 1;
  } else {
    next.paidCredits = Math.max(0, (next.paidCredits || 0) - 1);
  }
  await saveQuota(next);
  return { allowed: true, quota: next, summary: summarizeQuota(next) };
}

export async function activateCareerPack20() {
  const cur = await loadQuota();
  const next = {
    ...cur,
    paidCredits: (cur.paidCredits || 0) + PAID_PACK_CREDITS,
    packHistory: [
      ...(Array.isArray(cur.packHistory) ? cur.packHistory : []),
      { pack: 'career_100', priceInr: PAID_PACK_PRICE_INR, credits: PAID_PACK_CREDITS, activatedAt: Date.now() }
    ]
  };
  await saveQuota(next);
  return { quota: next, summary: summarizeQuota(next) };
}
