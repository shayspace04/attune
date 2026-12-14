# ATTUNE — Final Submission Index

> **Product Name:** **ATTUNE**  
> **Tagline:** *Support that listens before it acts.*  
> **Assignment Context:** Wysa Product & Insights Intern Assignment — Problem 2: Personalised Nudges *(independent prototype using fictional synthetic data exclusively; no affiliation with Wysa).*

---

## Live Links & Media

| Deliverable | Location | Status |
|---|---|---|
| **Live Deployed Prototype (Vercel)** | https://attune-omega-one.vercel.app | **Live & Verified (`HTTP 200`, `llm_live` Groq + Upstash active)** |
| **Public GitHub Repository** | https://github.com/shayspace04/attune | **Published (`main`)** |
| **Video Walkthrough Recording (3.5–4 min)** | `[TBD — Record using docs/VIDEO_SCRIPT.md and insert Loom / unlisted video URL here before submitting]` | **Ready to record** |

---

## Short Product Overview

ATTUNE explores how conversational mental-wellbeing products can decide **whether a moment deserves an interruption** between chats. It pairs server-side evidence-grounded semantic interpretation (`openai/gpt-oss-120b` with transparent local baseline fallback) with **deterministic policy governance** across one unified event-sourced pipeline supporting **Five Moments of Support**:
1. **The Unspoken Moment** — zero-typing low-pressure options while unsent drafts remain strictly transient.
2. **Little Moments** — playable Tic-Tac-Toe and Memory Match breaks governed under independent opt-outs.
3. **The Open Thread** — resumes paused activities (`Continue`), clarifies fresh restarts (`Start again`), or cancels cleanly (`Let this go`).
4. **Small Wins** — optional local-only appreciation from user-reported progress without lock-screen detail leaks.
5. **Intentional Silence** — first-class abstention, cancellation, deferral, and fatigue suppression outcome.

---

## Core Submission Documents

- **[One-Page Product Write-Up](ONE_PAGE_WRITEUP.md):** Concise executive answer to every prompt in Wysa's Personalised Nudges assignment (signals, content, timing, intrusiveness prevention, daily vs. quiet comparison, measurement & experiment design, trade-offs).
- **[Wysa Assignment Traceability & Compliance Audit](WYSA_ASSIGNMENT_COMPLIANCE.md):** Requirement-by-requirement verification matrix separating prototype-verified behavior from outside-scope clinical/production work.
- **[AI Usage Disclosure & Validation Split](AI_USAGE_DISCLOSURE.md):** Explicit breakdown of AI dev assistance, runtime Groq extraction boundaries, deterministic rules, rejected surveillance/loneliness ideas, and automated vs. manual verification.
- **[Product Assumptions & Limitations](ASSUMPTIONS.md):** Complete parameter table (`1/day`, `3/7d`, `24h` cooldown, scoring weights), simulated inbox boundaries, and zero-diagnosis guarantees.
- **[Human-Centred Notification Voice Guide](NOTIFICATION_VOICE_GUIDE.md):** Voice rules, prohibited platitudes, anti-repetition weighting, and 35 audited runtime copy outputs.
- **[Personal Interactive Demo Walkthrough](DEMO_WALKTHROUGH.md):** Exact step-by-step live walkthrough on https://attune-omega-one.vercel.app for personal testing or screen recording.
- **[Video Recording Script](VIDEO_SCRIPT.md):** Timestamped 3.5–4 minute narration & click script aligned directly to the production app.
- **[Final Production Interaction Audit](FINAL_INTERACTION_AUDIT.md)** & **[Button-by-Button Functional Audit](BUTTON_AUDIT.md):** Chromium control verification across `1440×900`, `1280×900`, `768×1024`, `390×844`, and `360×740`.

---

## Pre-Submission Checklist for the Applicant

### Verified Programmatically (Production + CI Checks)
- [x] Vercel production URL (`https://attune-omega-one.vercel.app`) serves `main` cleanly (`HTTP 200`, `0` console/page errors).
- [x] Browser-to-production Groq semantic extraction (`llm_live`) and Upstash Redis atomic quota enforcement (`attune:rl:*`) verified live.
- [x] Security, `.env` exclusion, zero bundled secrets, and clean `npm ci` dependency installation verified.
- [x] `oxlint` (`0` warnings/errors), `tsc -b --noEmit` (`0` errors), Vitest (`84/84`), Playwright (`7/7`), and `vite build` (`dist/`) passed cleanly.

### Remaining Manual Confirmation Reserved for You (the Applicant)
- [ ] Walk through https://attune-omega-one.vercel.app personally using [`DEMO_WALKTHROUGH.md`](DEMO_WALKTHROUGH.md) to verify flow and copy fit in your own words.
- [ ] Review [`NOTIFICATION_VOICE_GUIDE.md`](NOTIFICATION_VOICE_GUIDE.md), [`ONE_PAGE_WRITEUP.md`](ONE_PAGE_WRITEUP.md), and [`ASSUMPTIONS.md`](ASSUMPTIONS.md) so you are comfortable defending every prototype assumption in interviews.
- [ ] Record the 3.5–4 minute video walkthrough following [`VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md) and replace the video link placeholder at the top of this file before sharing with Wysa.
