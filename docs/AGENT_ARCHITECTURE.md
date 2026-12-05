# FurryPals Agent Architecture: Scalable Rules, Popup Handling & Cross-Site Form Algorithms

This document specifies how FurryPals structures website rules, handles unpredictable popups/obstacles safely, and executes reliable autonomous loops across diverse websites and Applicant Tracking Systems (ATS) such as LinkedIn Easy Apply, Greenhouse, Lever, Wellfound, Workday, and Ashby.

It maps directly onto the current modules under `src/agent/`:
- Taxonomy & Site Rules: `src/agent/site-knowledge.js`
- Continuous Loops & Watchers: `src/agent/loop-engine.js`
- DOM Intent & Input Discovery: `src/agent/dom-intent-map.js`
- Checkpoint State Machine: `src/agent/dom-checkpoints.js`
- Action Executor & Runtime Bridge: `src/agent/agent-runner.js`
- Persistence & Tab Lifecycle: `src/background.js`

---

## 1. End-to-End Execution Pipeline

Every autonomous loop runs on a single unified cycle instead of ad-hoc scripts:

```
Observe DOM -> Classify Site Rule -> Guard / Resolve Popups -> Determine Stage -> Plan Field/Action -> Act & Verify Diff
```

```mermaid
flowchart TD
  A["Observe Live DOM + Shadow Roots"] --> B["Resolve Site Playbook Chain<br/>(Global -> Category -> SubCategory -> Domain -> Path)"]
  B --> C["Run Priority Obstacle Classifier"]
  C -->|"security_gate (2FA / CAPTCHA / Paywall)"| H["PAUSE Loop & Notify User"]
  C -->|"application_nudge / consent / promo_nag"| D["Safe Dismiss + Mark in WeakSet"]
  D --> A
  C -->|"No blocking obstacle"| E["Compute Page Stage / Intent Snapshot"]
  E -->|"apply_available / next / submit"| F["Execute Stage Transition + Wait Settlement"]
  E -->|"form_open / inputs unfilled"| G["Semantic Field Matcher -> Profile / QA Memory / LLM"]
  G -->|"Validation Error Visible?"| R["Read Error Text -> Repair Field Value"]
  G -->|"All Required Valid"| F
  F --> V["Verify State Hash Changed (Prevent Infinite Loops)"]
  V -->|"Progress Verified"| A
  V -->|"Stuck Twice"| H
```

---

## 2. How Website Rules Are Written (Declarative Schema & Inheritance)

Hardcoded rules remain fast (`< 2ms`), deterministic, and offline-safe **as long as they are strict data structures with inheritance**, never nested `if/else` chains.

### 2.1 Inheritance Chain
Resolution follows **5 cascading levels**, where child keys merge over parent defaults:

1. **Global Defaults (`general_web`)** — universal cookie/consent regexes, generic textbox discovery, safety-gate rules.
2. **Base Category (`SITE_CATEGORIES`)** — `video_media`, `messaging_inbox`, `jobs_ats`, `social_community`.
3. **Sub-Category Specialization** — e.g., `short_form_feed` inherits `video_media` (`ads: true` + `shorts: true`).
4. **Domain Playbook (`SITE_PLAYBOOKS`)** — host-level specifics (`linkedin.com`, `youtube.com`, `greenhouse.io`, `myworkdayjobs.com`).
5. **Path Sub-Surface (`subSurfaces`) + Dynamic Probes (`detectDynamicCapabilities`)** — overrides based on URL path and live DOM signals (e.g., `linkedin.com/messaging` -> `messaging_inbox`, whereas `linkedin.com/jobs` + open DM drawer exposes both `jobs` and `replies`).

### 2.2 Standard Playbook Rule Schema
Any new website or ATS adapter is authored as one declarative object:

```js
{
  domainId: 'workday',
  hosts: ['myworkdayjobs.com'],
  category: 'jobs_ats',
  label: 'Workday',
  // Custom form & widget quirks without modifying loop-engine.js
  formProfile: {
    multiStep: true,
    customDropdownSelector: '[data-automation-id*="dropdown"], [aria-haspopup="listbox"]',
    fileInputSelector: 'input[type="file"][data-automation-id*="file-upload"]',
    nextButtonPatterns: [/^save and continue$/i, /^next$/i],
    errorSelector: '[data-automation-id="errorMessage"], [aria-invalid="true"]'
  },
  // Site-specific modal nudges / blockers beyond global taxonomy
  obstacles: [
    {
      category: 'application_nudge',
      policy: 'auto_dismiss',
      priority: 85,
      containers: ['[role="dialog"]'],
      buttonMatch: /^(continue|skip for now|use my last application)$/i
    }
  ],
  subSurfaces: [
    {
      siteId: 'workday_auth',
      category: 'general_web',
      pathMatch: (p) => /\/login|\/signin/.test(p)
    }
  ]
}
```

---

## 3. Obstacle & Popup Handling Algorithms

Websites throw **5 distinct classes of popups** during automation. Treating them all alike either breaks user privacy/security or causes loops to stall.

### 3.1 Categorized Obstacle Taxonomy & Policy Matrix

| Priority | Category (`obstacleCategory`) | Examples | Policy | Action Rule |
|---:|---|---|---|---|
| **100** | `security_gate` | 2FA/OTP codes, CAPTCHA/Turnstile/reCAPTCHA, password prompts, credit card/CVV checkout | `pause_for_human` | **Hard stop immediately.** Focus element, bubble message, await user completion. |
| **90** | `destructive_confirm` | "Delete account?", "Discard application?", "Unsubscribe all" | `pause_for_human` | **Never auto-click** destructive confirmations unless user explicitly commanded it. |
| **80** | `application_nudge` | LinkedIn `"This job may not be the best fit"`, `"Profile completeness reminder"` | `auto_dismiss` | Click safe progression trigger (`Continue applying`, `Proceed`). |
| **60** | `consent_privacy` | GDPR cookie banners, analytics consent bars | `auto_dismiss` | Prefer neutral/minimal options (`Reject non-essential`, `Essential only`), fallback `Accept`. |
| **40** | `promo_nag` | YouTube Premium trial, newsletter signups, "Get the app", rate-us popups | `auto_dismiss` | Click `No thanks`, `Not now`, `Maybe later`, `Dismiss`, `×`. |

### 3.2 Unknown Popup Scoring Algorithm (Zero-Selector Fallback)
When an unknown modal blocks the screen on a site without a domain rule:

1. **Structural Surface Scan:** Walk main DOM + open `shadowRoot` trees (`collectSearchRoots` in `dom-intent-map.js`). Detect visible candidates matching ANY of:
   - `role="dialog"` or `aria-modal="true"`
   - Fixed/sticky container (`position: fixed | sticky`) with `z-index >= 100` AND covering `>= 18%` of viewport area or intercepting `document.elementFromPoint(vw/2, vh/2)`.
2. **Safety-First Pre-Check:** Scan inner text + descendants (`input[type="password"]`, `iframe[src*="captcha"]`). If any security or payment token matches, classify as `security_gate` and abort immediately.
3. **Overlay Trap Heuristic (Anti-Recursion):** Store handled popup DOM elements + text fingerprints in a `WeakSet` (`handledPopups`) + per-label cooldown (`3s`). If the exact same popup re-mounts within 3 seconds of closing, stop clicking and escalate/switch strategy so the agent cannot enter an infinite close-reopen loop.
4. **LLM Tie-Breaker (Optional):** If a visible fixed overlay blocks >40% of the screen and has >=2 ambiguous buttons (`"Continue"` vs `"Update"`), pass compact button labels + snippet to the active LLM (`runLocalTextPrompt`) returning `{ action: "click" | "pause", targetLabel }`.

---

## 4. Adaptive Job Application & Form-Filling Algorithms

Job portals differ in 4 main ways: **single-page vs multi-step wizards**, **standard HTML inputs vs custom React/ARIA widgets**, **file upload mechanics**, and **domain screener questions**.

### 4.1 6-Signal Semantic Field Resolution
Instead of fragile `input[name="first_name"]` hardcoding, every visible interactive control (`input`, `textarea`, `select`, `[role="combobox"]`, `[role="radiogroup"]`, `[contenteditable]`) builds a weighted label vector:

1. Explicit `<label for="...">` text *(weight 1.0)*
2. `aria-label` / `aria-labelledby` referenced text *(weight 0.95)*
3. Ancestor form-group header / nearest preceding `<label>`, `<span>`, or `<legend>` *(weight 0.85)*
4. `placeholder` / custom `data-placeholder` *(weight 0.7)*
5. `name` / `id` / `data-automation-id` tokens *(weight 0.6)*
6. Section context heading (`Work History`, `Voluntary Self-ID`, `Sponsorship`) *(weight 0.4)*

### 4.2 Value Resolution Waterfall (Fast -> Memory -> Intelligent)
For each normalized question (`normalizedKey = normalize(labelVector)`):

1. **Tier 1 — Exact Deterministic Profile Map (< 1ms):**
   - Identity & contact (`name`, `firstName`, `lastName`, `email`, `phone`, `city`, `country`, `linkedin`, `github`, `portfolio`).
2. **Tier 2 — Learned User Q&A Memory (`chrome.storage.local -> pawplyQaMemory`):**
   - Stores fuzzy-matched answers the user previously typed or approved (e.g., `"Are you legally authorized to work?" -> "Yes"`, `"Will you require visa sponsorship?" -> "No"`, `"Desired salary" -> "..."`).
   - Every time the user edits an auto-filled field manually or completes a pause, record the `(normalizedKey, answer)` pair so future ATS portals auto-fill faster.
3. **Tier 3 — Structured Enum / Boolean Matchers (`select`, `radio`, `checkbox`):**
   - Computes token overlap between available `<option>` / `[role="option"]` labels and the candidate target (`"Yes"` vs `"Yes, I am authorized"`, `"San Francisco, CA"` vs `"SF Bay Area"`).
4. **Tier 4 — Contextual LLM Generator (Open-ended questions / "Why us?"):**
   - Triggered ONLY when Tiers 1–3 miss on free-text questions (`length >= 3 words`, e.g., `"Why are you excited about this role?"`).
   - Sends `{ resumeProfile, jobHeadline, questionLabel, maxLength }` to LLM -> populates concise tailored response.
   - If the field is marked `required` (`*` or `required` or `aria-required="true"`) and confidence `< threshold` (e.g. unknown custom EEO / compensation preference), **pause cleanly on that field** instead of inventing bad data.

### 4.3 Widget Dispatch Algorithms (Beyond `.value = ...`)
Modern React/Vue ATS sites ignore raw `.value = x` assignments. Use widget-specific drivers:

- **React/Controlled `<input>` & `<textarea>`:** Invoke native property descriptor setter (`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val)`) followed by `input` and `change` events.
- **Custom Combobox / Typeahead (`[role="combobox"]`, React-Select, Workday):**
  1. Click trigger to open listbox.
  2. Type search prefix (`value.slice(0, 12)`).
  3. Wait for `[role="listbox"] [role="option"]` to render (`MutationObserver` settle `<= 600ms`).
  4. Score best matching `[role="option"]` and dispatch click.
- **Silent Resume PDF Attachment (`<input type="file">`):**
  1. Convert stored base64/binary resume PDF (`pawplyProfile.fileBytes`) to a `File([bytes], fileName, { type: 'application/pdf' })`.
  2. Attach via `const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;`.
  3. Dispatch `input` + `change` bubbles `true` (bypasses native OS file dialog safely).

### 4.4 Multi-Step Progression & Anti-Stuck Verification
Before advancing (`Next`, `Continue`, `Review`, `Submit`):

1. Capture `beforeSnapshot = hash(url + unfilledCount + errorText + modalTitle)`.
2. Click primary progression trigger.
3. Wait via `waitForPageReady` (DOM quiet window `400ms..3200ms`).
4. Check for validation errors (`[aria-invalid="true"]`, `.artdeco-inline-feedback--error`, `[data-automation-id="errorMessage"]`).
   - **If errors found:** Read exact error text next to offending field, run targeted repair (Tier 2/4 LLM with error feedback), retry once.
   - **If confirmation screen detected (`application submitted`, `thank you for applying`):** Log `awaiting_reply` in `story-quest-engine.js`, award XP, advance to next unapplied listing.
   - **If `afterSnapshot === beforeSnapshot` twice in a row:** Pause cleanly and highlight the blocking element rather than spamming clicks.

### 4.5 Cross-Reload Mission Persistence (`background.js`)
When sites navigate across full page reloads (e.g., LinkedIn -> external Lever/Greenhouse tab, or multi-URL ATS steps):
- Save mission state per `tabId` in `chrome.storage.session`:
  `{ loopId, siteId, stepIndex, companyTitle, startedAt, maxSteps: 12 }`
- On `tabs.onUpdated` (`status === 'complete'`), inject/message the tab if `!isTabInDnd()` to call `resumePendingWorkflow()` automatically until submitted, paused for human input, or stopped.

---

## 5. Inbox & Messaging Reply Loop (`watch_reply_loop`)

1. **Sender vs Self Disambiguation:** Inspect bubble classes/alignment/author nodes so your own sent messages NEVER trigger a reply loop.
2. **Idempotent Fingerprinting:** Compute `hash(threadId + sender + normalizedLastIncomingText)`. Store handled hashes in a session `Set` so active views can be polled continuously without double-sending.
3. **Intent + Meeting Scheduler Prompting:**
   - Extract last incoming message + active user resume summary.
   - If intent touches scheduling/interview/intro/lead follow-up (or `autoProposeMeeting === true`), generate a concise response offering concrete windows and asking for a calendar link.
4. **Safety Mode Toggle:** Support `"Auto-Send"` vs `"Draft & Highlight Send"` (lets users verify high-stakes emails/DMs visually before hitting Send).

---

## 6. Toggleable Voice Command Pipeline

When voice is toggled **ON** in the dock (`Mic` button -> `src/agent/voice-controller.js`), FurryPals runs an interactive speech-to-action loop using `SpeechRecognition` / `webkitSpeechRecognition`:

1. **Explicit Toggle Control:** Off by default; never listens when muted/off or on DND tabs.
2. **Instant Tab-Local & Navigation Grammar (`task-parser.js`):**
   - Navigation: `"open youtube"`, `"go to linkedin jobs"`, `"open stripe.com in new tab"`
   - Viewport / Media Control: `"scroll up"`, `"scroll down"`, `"scroll top"`, `"pause video"`, `"skip ad"`, `"next short"`
   - Asset Capture: `"save this pic"` / `"download image"` (`PAWPLY_DOWNLOAD_IMAGE` via `chrome.downloads`)
   - Loops & Modes: `"turn on career mode"`, `"watch and reply messages"`, `"start applying"`, `"stop loop"`
3. **Feedback:** Displays recognized transcript (`"🎤 heard: save this pic"`), jumps the 3D pet to the target element when relevant, and speaks concise confirmation.

---

## 7. Universal Career Mode (`careerMode`)

Beyond dedicated job sites, toggling **Career Mode** focuses FurryPals across **any domain**:

1. **Startup / Company Root Detection:** If enabled on a non-ATS company page (e.g. `stripe.com`, `linear.app`), `findCareerEntryLink()` scans nav/footer links for `Careers`, `Jobs`, `We're Hiring`, or `Open Roles` and opens the career board automatically.
2. **Listing -> Form -> Submit Loop:** Once on an ATS or job listing, runs the adaptive Obstacle + Form pipeline (`auto_apply_loop`) cleanly step by step, pausing for 2FA/CAPTCHAs or missing required answers.

---

## 8. Application Quota Ledger & Plan Gate (`10 Free` ➔ `₹20 / 100 Applications`)

General browsing automations (YouTube ad-skip, Shorts scroll, popup clearing, voice scroll/navigation/save-pic, and inbox reply watching) stay **unlimited & free**. Career / Job Application submissions are metered cleanly in `src/agent/quota-engine.js`:

- **Initial Allocation:** `10 Free Job Applications` (`freeLimit: 10`, `freeUsed: 0`).
- **Consumption Point:** Deducted on verified application submission (never charges on failed clicks, pauses, or browsed listings).
- **Zero-Credit Gate:** Once `remaining === 0`, `auto_apply_loop` & single-click submit pause and open the **₹20 Career Pack (`+100 Applications`)** upgrade prompt (`pawplyQuota` synced locally).

---

## 9. Recommended ATS & Deep-Form Integration Roadmap

| Phase | Target Module | Upgrade |
|---|---|---|
| **P1 (Quick Win)** | `src/agent/site-knowledge.js` & `dom-intent-map.js` | Add `formProfile` adapters for **Greenhouse, Lever, Ashby, Workday** + 6-signal semantic label scorer + native React value setter. |
| **P2 (Reliability)** | `src/agent/agent-runner.js` & `src/resume/pdf-parser.js` | Persist resume PDF bytes for `DataTransfer` `<input type="file">` auto-upload + add `pawplyQaMemory` Q&A learning store. |
| **P3 (Intelligence)** | `src/ai/ai-brain.js` & `src/sidepanel.js` | Add optional **BYO API Key / Local Ollama bridge** alongside `Gemini Nano` + validation-error repair pass in `auto_apply_loop`. |
| **P4 (Cross-Page)** | `src/background.js` & `src/agent/loop-engine.js` | Persist per-tab `auto_apply_loop` missions in `chrome.storage.session` across full-page external ATS redirects. |
