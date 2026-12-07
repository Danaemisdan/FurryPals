# FurryPals Playwright Live Browser Runner ($0 Dual-Node Guide)

Runs headless Chromium (`390×680` mobile viewport) with built-in FIFO concurrency queueing (`MAX_CONCURRENT=12`) and live `/health` telemetry so FurryPals `/jobs` works on **iPhone Safari & every Android browser** with zero app or extension installation.

---

## Option 1: Hugging Face Docker Space (16 GB RAM, $0/month, No Credit Card)

1. Create a **new Space** on Hugging Face → select **Docker (Blank)**.
2. Put this YAML block at the very top of your Space `README.md`:
   ```yaml
   ---
   title: FurryPals Live Runner
   emoji: 🐾
   sdk: docker
   app_port: 7860
   ---
   ```
3. Push `runner/Dockerfile`, `runner/package.json`, `runner/server.mjs`, and `runner/http-submitter.mjs`.
4. Your WSS endpoint is **`wss://<your-username>-<space-name>.hf.space`**.

---

## Option 2: Oracle Cloud Always-Free ARM64 VM (24 GB RAM, $0/month Forever)

```bash
git clone https://github.com/Danaemisdan/FurryPals.git
cd FurryPals/runner
docker build -t furrypals-live-runner .
docker run -d --restart unless-stopped -p 7860:7860 \
  -e PORT=7860 -e MAX_CONCURRENT=20 -e ALLOWED_ORIGIN=https://www.furrypals.xyz \
  furrypals-live-runner
```

Point Cloudflare SSL proxy at your Oracle IP (e.g. `wss://runner.furrypals.xyz`).

---

## Dual-Node Load Balancing in `/jobs`

Pass **both** nodes comma-separated so `/jobs` pings `/health` on each and picks the least-busy node automatically:

`https://www.furrypals.xyz/jobs?runner=wss://runner.furrypals.xyz,wss://<your-user>-furrypals-live-runner.hf.space`
