# FurryPals Mobile Shell & Cloudflare Worker Deploy Guide

This folder wraps `https://www.furrypals.xyz/jobs` inside a native **iOS / Android WebView** (Capacitor) so FurryPals can open real ATS pages (`boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.smartrecruiters.com`, Workday) inside an on-device WebView — where browser `X-Frame-Options` / cross-origin iframe blocks do not apply — and run [`portal-autofill.js`](../website/portal-autofill.js) directly inside the page.

If a CAPTCHA (`Turnstile`, `reCAPTCHA`, `hCaptcha`) or 6-digit email OTP gate appears, `portal-autofill.js` pauses immediately without attempting to bypass anything and asks the user cutely via the pet bubble (`PAWPLY_HUMAN_NEEDED`).

---

## 1. Deploy the $0-VPS Cloudflare Worker + D1 + Resend Backend

Mail sent through `/api/apply-email` is sent via **Resend from `apply@furrypals.xyz`** (your verified domain in Resend + Cloudflare DNS) with `Reply-To` set to the candidate's own email address — **never** from a `cloudflare` domain.

```bash
cd ../workers

# 1) Create the D1 database and paste the returned database_id into workers/wrangler.toml
npx wrangler d1 create furrypals_db

# 2) Initialize schema (quota_ledger, jobs_cache, applications_log)
npx wrangler d1 execute furrypals_db --remote --file=./schema.sql

# 3) Add your API secrets (stored encrypted in Cloudflare)
npx wrangler secret put ADZUNA_APP_ID
npx wrangler secret put ADZUNA_APP_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put UNLOCK_ADMIN_SECRET

# 4) Deploy the Worker (e.g. https://api.furrypals.xyz)
npx wrangler deploy
```

> **DNS setup for `furrypals.xyz`:** In Resend → Domains → Add `furrypals.xyz` and accept Cloudflare's automatic DKIM/SPF TXT records so applications delivered via Resend pass DMARC and show up cleanly from `FurryPals on behalf of <Candidate> <apply@furrypals.xyz>` with `Reply-To: <candidate@email>`.

---

## 2. Build the Mobile App (Android APK / iOS IPA)

```bash
cd mobile-app
npm install
npx cap add android
npx cap add ios

# Sync config and open native IDE to build APK / IPA
npm run android
npm run ios
```
