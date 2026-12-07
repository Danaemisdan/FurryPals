# FurryPals Playwright Live Browser Runner

This service runs headless Chromium via Playwright and streams the live mobile-sized browser viewport over WebSocket directly into `https://www.furrypals.xyz/jobs` — so **any phone browser (iOS Safari, Android Chrome, zero app, zero extension)** watches the pet:
1. Open the real company ATS form (`boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `workday`, etc.)
2. Scroll smoothly down to each field (`scrollIntoViewIfNeeded`) and fill answers + attach the saved `.pdf` resume (`setInputFiles`)
3. Pause cleanly if a CAPTCHA (`Turnstile`, `reCAPTCHA`, `hCaptcha`) or OTP prompt appears and forward phone taps/scrolls right onto the live stream
4. Click Submit and confirm the real `"Application Submitted / Thank you"` screen before advancing to the next job

## Deploy (Railway / Fly.io / Render / Any Docker VPS)

```bash
cd runner
docker build -t furrypals-live-runner .
docker run -d -p 8787:8787 -e ALLOWED_ORIGIN=https://www.furrypals.xyz furrypals-live-runner
```

Then connect `/jobs` using either `?runner=wss://your-runner-host` or setting `localStorage.pawplyRunnerUrl = "wss://your-runner-host"`.
