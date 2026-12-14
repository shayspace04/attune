# <img src="public/attune-logo.svg" alt="ATTUNE logo" width="32" height="32" align="absmiddle" /> ATTUNE

**Support that listens before it acts.**

> **Wysa Product & Insights Intern Assignment — Problem 2: Personalised Nudges**
> *Independent exploratory product prototype using fictional synthetic data and simulated notification delivery.*

---

## Live Demonstration

- **Live Deployed Prototype (Vercel):** https://attune-omega-one.vercel.app
- **Public GitHub Repository:** https://github.com/shayspace04/attune
- **Important:** Do not submit real personal or mental-health information into the prototype. Use fictional synthetic messages only.

---

## The Problem

Most digital engagement engines treat user silence as churn risk and push harder to bring people back.

In mental wellbeing, **inactivity is ambiguous**: someone may feel better, be traveling, be busy at work, feel tired of notifications, or intentionally want space. Simply pinging every quiet user risks eroding trust, causing annoyance, or pressuring people at the wrong moment.

ATTUNE asks one product question before interrupting anyone:

> **Does this moment deserve an interruption?**

---

## What ATTUNE Does

ATTUNE separates **semantic understanding** (what a user explicitly asked for or shared in submitted chats) from **deterministic policy governance** (whether consent, quiet hours, frequency limits, and recency actually justify a notification).

The prototype connects two live views over one authoritative state:

1. **`My Space` (Consumer Wellbeing Experience):** Consent-first onboarding, calm daily check-ins, conversational `Talk`, timed `Activities` (breathing, short reflection, quiet pause), a simulated `Inbox`, and full `You` privacy/frequency controls.
2. **`Behind the Nudge` (Product & Decision Intelligence):** Dynamic scenario playback (`Journey Studio`), visual opportunity lifecycles (`Support Opportunities`), explainable policy & lock-screen checks (`Decisions`), and runtime-computed metrics + comparisons (`Insights`).

---

## Product Screenshots

| Welcome Entry | My Space (Home) | Talk & The Unspoken Moment |
| :---: | :---: | :---: |
| ![Entry](docs/screenshots/entry.png) | ![Home](docs/screenshots/home.png) | ![Talk](docs/screenshots/talk.png) |

| Decision Explainability | Insights & Daily vs. Quiet Comparison | Mobile Space (390×844) | Little Moments Play Breaks |
| :---: | :---: | :---: | :---: |
| ![Decisions](docs/screenshots/decisions.png) | ![Insights](docs/screenshots/insights_comparison.png) | ![Mobile](docs/screenshots/mobile_home.png) | ![Little Moments](docs/screenshots/little_moments.png) |

| The Open Thread | Small Wins | Five Moments Insights | Five Moments Mobile (390×844) |
| :---: | :---: | :---: | :---: |
| ![Open Thread](docs/screenshots/five_moments_open_thread.png) | ![Small Wins](docs/screenshots/five_moments_small_wins.png) | ![Five Moments Insights](docs/screenshots/five_moments_insights.png) | ![Five Moments Mobile](docs/screenshots/five_moments_mobile.png) |

| Support Opportunities Lifecycle | Adaptive Feedback Controls | Communication Voice Preferences |
| :---: | :---: | :---: |
| ![Support Opportunities](docs/screenshots/support_opportunities.png) | ![Inbox Feedback](docs/screenshots/voice_inbox_more_options.png) | ![Voice Preferences](docs/screenshots/voice_you_tone.png) |

---

## Core Product Differentiators — Five Moments of Support (Single Unified Engine)

Every moment routes through the **exact same consent, safety, attention-budget (`1 optional/day`, `3 optional/7 days`, `24h` cooldown), and pre-delivery revalidation engine**:

1. **The Unspoken Moment** *(Support without the pressure to explain)*: Permanently available zero-typing alternatives (`I don't know what to say`, `Choose how I'm feeling`, `Take a quiet moment`, `Try a short activity`, `Continue later`). **Unsent drafts remain strictly transient in browser state—never read, logged, stored, or sent over network.**
2. **Little Moments** *(Interaction without the pressure to reflect)*: Users who explicitly prefer light-hearted or non-conversational breaks can play **Tic-Tac-Toe** (deterministic opponent) or **Memory Match** (6 calm pairs) anytime in `Activities`, or receive optional invitations (`"Fancy a quick round of tic-tac-toe?"`) via independent `Little Moments` controls—never inferring loneliness or treating play duration as clinical improvement.
3. **The Open Thread** *(Continuity without the pressure to start over)*: Preserves unfinished activity timer progress (`Continue`) or explains cleanly when restarting from scratch (`Start again`), supports **Let this go** (`ACTIVITY_THREAD_RELEASED`) to clear the item and cancel pending reminders, and differentiates equal 4-day inactivity (`Iris` vs `Dana`) without guilt copy (`"We miss you"` / `"You're falling behind"` are explicitly blocked).
4. **Small Wins** *(Appreciation without the pressure to achieve more)*: Triggers optional appreciation prompts only from grounded user-reported progress (distinct from routine activity completions, with negation and mixed-distress guards). Lock-screen copy (`"A moment to appreciate yourself."`) never exposes specific private accomplishments, and optional reflection notes stay strictly local in `Finish without writing`.
5. **Intentional Silence** *(Support without the pressure to respond)*: Cross-cutting governance outcome (not a toggleable category) surfaced in `Behind the Nudge` and `Insights` whenever consent is absent, space is requested, fatigue caps trigger, preferences supersede, or opportunities compete.

Additional system guarantees:
- **Signals from Chat AND Engagement:** Combines explicitly stated goals, reminder requests, schedule changes, space requests, accomplishment reports, and feedback with session cadence, completed/unfinished activities, and notification dismissals—never equating inactivity with distress.
- **Human-Centred Notification Voice & Anti-Repetition:** Curated context-aware microcopy tailored by concept, communication style (`Warm & brief`, `Minimal`, `Light & playful`), time of day, preserved progress truth, and recent wording history—banning wellness platitudes, emoji/exclamation spam, guilt, and raw chat leaks (see [`docs/NOTIFICATION_VOICE_GUIDE.md`](docs/NOTIFICATION_VOICE_GUIDE.md)).
- **Lock-Screen Privacy:** Notification templates never quote raw private conversation snippets, diagnose mental health, infer loneliness, or rely on streaks or pressure.

---

## Daily User vs. Quiet User Comparison

Inside **`Behind the Nudge → Insights`**, ATTUNE evaluates four fictional profiles dynamically from event histories (with a toggle to hold quiet and space users at an **identical 6-day inactivity duration**):

| Persona | Engagement Pattern | Runtime Context & Preferences | Resulting Decision |
|---|---|---|---|
| **Mira** *(Consistent daily)* | Regular evening reflections, positive feedback | Active goal + evening window | **Delivers** gentle reflection check-in inside her evening window |
| **Noah** *(Quiet 6d)* | Previously regular, quiet 6d during travel | Morning preference, no space request | **Offers** light optional breathing activity (zero distress assumed) |
| **Maya** *(Quiet 6d + space)* | Completed activity earlier, paused optional | Explicitly asked for space this week | **Intentional Silence** (`You asked for some quiet space`) |
| **Priya** *(Notification fatigue)* | Dismissed prior nudges, `not helpful` feedback | Tightened cooldown & 7-day cap | **Intentional Silence** (`Weekly gentle-reminder limit reached`) |
| **Iris** vs **Dana** *(Equal 4d pause)* | Both paused `Short reflection` 4d ago | Iris kept goal active; Dana clicked `Let this go` | **Iris:** `"Pick up where you left off?"` • **Dana:** **Intentional Silence** |

---

## Architecture & Runtime Data Flow

```text
Submitted Chat + Activity + Consent/Preference Events
  │
  ├─► Protected Boundary Guard (rejects/excludes unsent drafts & clipboard/keystrokes)
  │
  ├─► Semantic Context Layer (`/api/extract-context` LLM adapter or Local Fallback)
  │     └─► Schema validation & verbatim evidence grounding (abstain if uncertain)
  │
  ├─► Context Observer & Preference Reconciler (latest explicit preference supersedes older notes)
  │
  ├─► Opportunity Detector + Consent & Safety Governor (consent, space, quiet hours, completion check)
  │
  ├─► Relevance Scorer + Attention Budget (configurable prototype weights; 1/day, 3/7d)
  │
  └─► Scheduler & Pre-Delivery Revalidator ─► Simulated Inbox / Cancelled / Suppressed ─► Insights & Feedback
```

An LLM never autonomously sends notifications; deterministic TypeScript policy owns every gate.

---

## Privacy Boundaries

- **Explicit signals used:** Consent switches, requested reminders, user-chosen goals, preferred windows, quiet hours, category toggles, space requests, and helpfulness feedback.
- **Implicit signals used (non-diagnostic):** Session cadence, elapsed inactivity duration, completed/unfinished activities, and notification opens/dismissals.
- **Protected & excluded:** Unsent composer text, deleted drafts, keystrokes, typing cadence, and undisclosed background text. Clicking **`Clear Draft`** resets React state silently with zero pop-ups, network requests, or storage persistence.
- **Before External AI Calls:** Users must check an inline **Synthetic data only** acknowledgment checkbox in `Talk` before clicking `Send`.

---

## Local Setup & Testing

```bash
git clone <your-repo-url> attune
cd attune
npm install
npm run dev         # App + /api/extract-context middleware at http://localhost:5173
```

### Verification Commands

```bash
npm run lint        # oxlint across src/, api/, and tests/
npm run typecheck   # Strict TypeScript compilation check
npm test            # Vitest suite (unit, semantic, timezone, property invariants & DOM tests)
npm run test:e2e    # Playwright Chromium real-browser tests across Desktop/Tablet/Mobile
npm run build       # Production client bundle (dist/)
```

---

## Optional Semantic Provider Configuration

ATTUNE runs cleanly offline with zero credentials using a limited lexical baseline (`LocalBaselineSemanticExtractor`). To enable live OpenAI-compatible semantic extraction on **`/api/extract-context`**:

1. Copy `.env.example` to `.env` locally (never commit `.env`, and never use `VITE_` prefixes for API keys).
2. Set server-side variables:
   ```ini
   LLM_API_KEY=your_server_side_api_key
   LLM_BASE_URL=https://api.groq.com/openai/v1
   LLM_MODEL=openai/gpt-oss-120b
   ```
3. **Public Deployment Quota Safeguards:** `api/extract-context.ts` enforces POST-only, 16 KB max request size, 12s timeout, `max_tokens: 2048`, privacy validation, and trusted-edge IP + Upstash Redis rate limiting (`30/min per IP`, `150/day global`). On multi-instance Vercel (`VERCEL=1`), ATTUNE **fails closed to quota-protected local mode** unless shared Upstash Redis limits (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) are configured (and fails closed if Upstash is unavailable) or `LIVE_AI_ENABLED=false` is explicitly set.

---

## Documentation, Assumptions & Known Limitations

- [Submission Index](docs/SUBMISSION.md)
- [One-Page Product Write-Up](docs/ONE_PAGE_WRITEUP.md)
- [Wysa Assignment Traceability & Compliance Matrix](docs/WYSA_ASSIGNMENT_COMPLIANCE.md)
- [AI Usage Disclosure & Validation Split](docs/AI_USAGE_DISCLOSURE.md)
- [Product Assumptions & Defaults](docs/ASSUMPTIONS.md)
- [Notification Voice & Microcopy Guide (with Verified Runtime Samples)](docs/NOTIFICATION_VOICE_GUIDE.md)
- [Personal Interactive Demo Walkthrough](docs/DEMO_WALKTHROUGH.md)
- [Video Recording Script (3.5–4 Minutes)](docs/VIDEO_SCRIPT.md)
- [Final Interaction & Journey Audit](docs/FINAL_INTERACTION_AUDIT.md)
- [Button-by-Button Functional Audit](docs/BUTTON_AUDIT.md)
- [Decision Policy & Scoring](docs/DECISION_POLICY.md) • [Privacy & Safety](docs/PRIVACY_AND_SAFETY.md) • [Semantic Intelligence](docs/SEMANTIC_INTELLIGENCE.md)

### Known Limitations
- Simulated notification inbox and controllable simulation clock only (no mobile OS `APNs`/`FCM` push integration).
- Scoring weights, uncertainty values, and budget limits (`1/day`, `3/7d`, `24h` cooldown) are unvalidated prototype assumptions.
- Notification templates and exercise copy have not received clinical or editorial review.
- Counterfactual real-world user outcomes (actual retention, longitudinal helpfulness elasticity) cannot be inferred from synthetic simulation alone.
- ATTUNE does not diagnose mental-health conditions or perform clinical crisis detection.
