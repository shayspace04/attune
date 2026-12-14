# ATTUNE — AI Usage Disclosure & Validation Boundary

This document separates AI tooling used to build ATTUNE, AI operating inside ATTUNE at runtime, deterministic policy logic, rejected product ideas, and what has been verified programmatically vs. what awaits final manual inspection by the applicant.

---

## A. AI Tools Used During Development

Agentic coding assistance (**Antigravity**) supported the engineering lifecycle inside the workspace:

- **Architecture exploration:** Structuring the pipeline separating semantic extraction (`src/engine/semanticExtractor.ts`, `api/extract-context.ts`) from deterministic governance (`src/engine/consentGovernor.ts`, `src/engine/deliveryRevalidator.ts`).
- **Code & UI implementation:** Scaffolding and refactoring TypeScript engine modules, React + Tailwind interfaces (`My Space` and `Behind the Nudge`), organic illustrations, and IANA timezone scheduling utilities (`src/utils/time.ts`).
- **Test generation:** Writing Vitest unit, integration, property-based (`fast-check`), jsdom DOM, and Playwright Chromium E2E test suites.
- **Debugging & refinement:** Diagnosing and resolving issues discovered during test runs (e.g., future-day requested reminders vs. same-day completions, onboarding minute-zero push suppression, focus-opportunity alignment, and comparison uniform re-evaluation).
- **Documentation drafting:** Structuring product briefs, decision logs, UX/button audits, compliance traceability, and walkthrough scripts.

---

## B. AI Used Inside ATTUNE at Runtime

When configured with server-side credentials (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` in `.env` — never exposed to browser bundles):

- **Model & Endpoint:** Live OpenAI-compatible semantic extraction (`openai/gpt-oss-120b` via Groq endpoint) exposed behind serverless/Vite middleware `POST /api/extract-context`.
- **Capabilities exercised:**
  - Extracting structured context (`requested_reminder`, `preferred_activity`, `schedule_conflict`, `request_for_space`, `stop_reminders`, `continue_thread_intent`, `reported_accomplishment`, `ambiguous_or_hypothetical`, `safety_sensitive_context`) from explicitly submitted synthetic messages.
  - Verbatim text evidence grounding (`supportingTextEvidence`) verified against submitted strings before acceptance.
  - Distinguishing tentative interest, past discontinued habits, schedule conflicts, negation, mixed emotion, routine completions vs. grounded accomplishments, and context supersession across turns.
- **Strict containment:** The LLM returns *structured observations and uncertainty heuristics only*; it **cannot schedule or authorize a notification**, access unsent composer drafts, or bypass consent, safety exclusions, quiet hours, or attention budgets. When credentials are missing or the provider errors/times out, ATTUNE falls back transparently to a labeled local pattern baseline or abstains.

---

## C. Deterministic Product Logic (Non-AI)

All delivery authority lives in deterministic, unit-tested TypeScript functions:

- **Deterministic Game Logic (`littleMomentsGames.ts`):** Pure TypeScript rules for Tic-Tac-Toe (`chooseDeterministicBotMove`, win/draw detection) and Fisher-Yates Memory Match card shuffling with zero rigged outcomes, zero streaks, and zero forced timers.
- **Deterministic Open Thread & Local Small Wins (`openThread.ts`, `SmallWinsPanel.tsx`):** Pure chronological unfinished-activity derivation (`exercise_unfinished` / `thread_released` / `exercise_completed`), honest partial-vs-restart explanations, and strictly transient local note handling (`Finish without writing`).
- **Consent & Safety Enforcement** (`consentGovernor.ts`): Opt-in check, device notification check, explicit pause / request-for-space suppression, disabled category blocking (including independent `little_moments`, `open_thread`, and `small_wins` opt-outs while keeping Intentional Silence permanent), safety-sensitive exclusion from optional nudges.
- **Opportunity Lifecycle** (`opportunityDetector.ts`, `scheduler.ts`): Creation of bounded, expiring opportunities; deduplication; multi-opportunity prioritization.
- **Attention Budget** (`attentionBudget.ts`): Per-day cap (1 optional), 7-day rolling cap (3 optional), 24h cooldown, automatic tightening after repeated dismissals.
- **Pre-Delivery Revalidation** (`deliveryRevalidator.ts`): Cancels reminders when matching activities are completed before delivery or consent is withdrawn; defers during quiet hours; expires stale items.
- **Preferences, Feedback & Metrics** (`feedbackProcessor.ts`, `analyticsEngine.ts`, `strategyComparison.ts`, `dailyQuietComparison.ts`): Direct preference updates, non-causal metric calculation with exact denominators, fair comparison across strategies.

---

## D. Product Ideas Checked, Revised, or Rejected

| Idea Evaluated | Decision | Rationale |
|---|---|---|
| Analyzing typed-and-deleted messages (*draft hesitation inference*) | **Rejected** | Unsent text is not consent to disclose; hesitation does not reliably reflect distress; monitoring drafts erodes user trust. Replaced with **The Unspoken Moment** zero-tracking options. |
| Inferring loneliness from inactivity or offering play as a relationship replacement | **Rejected** | Inactivity, browsing, or boredom never establish loneliness or emotional distress. **Little Moments** is strictly scoped as an optional light-hearted break—not therapy, a gaming platform, streaks/leaderboards, or a simulated human relationship. |
| Treating inactivity alone as a signal of emotional distress | **Rejected** | Inactivity is ambiguous (travel, improvement, routine shift, fatigue). Same inactivity duration yields different decisions depending on preferences & space requests. |
| Optimizing strictly for notification opens / app engagement | **Rejected** | High notification volume can burn attention budget and cause annoyance or opt-outs. Intentional silence is treated as a valid successful decision. |
| Allowing LLM JSON output to directly fire notifications | **Rejected** | Unsafe & non-deterministic; hallucinations or prompt injection could violate consent or clinical caution. LLM outputs must pass schema + evidence checks and deterministic governance. |
| Static dashboard tables, fabricated helpfulness %, scripted user branches | **Rejected** | Removed hardcoded fixtures/percentages; replaced with dynamic replay engines, `"Insufficient data"` zero-sample guards, and unified state. |
| Engineering inspection console as initial landing screen | **Revised / Replaced** | First UX audit showed excessive cognitive load and technical jargon upfront. Redesigned into welcoming `ATTUNE` entry, 4-step unchecked-consent onboarding, and calm `My Space` consumer mode paired with `Behind the Nudge`. |

---

## E. Separation of Automated vs. Manual Applicant Verification

### Automated & Live Tool Verification Completed Using Antigravity
- Static linting (`oxlint`), strict TypeScript compilation (`tsc -b --noEmit`), and production bundling (`vite build` + client secret scan verifying 0 secrets in `dist/` and Vercel `/assets/index-*.js`).
- Unit, property-based (`fast-check`), and jsdom privacy/voice tests (`vitest run`: `84` tests across `13` files).
- Real-browser Chromium Playwright end-to-end walkthroughs across Desktop (`1440×900`, `1280×900`), Tablet (`768×1024`), and Mobile (`390×844`, `360×740`) viewports, executed both in CI (`7/7` specs) and directly against live Vercel production **https://attune-omega-one.vercel.app**.
- Live Groq `openai/gpt-oss-120b` + Upstash Redis (`attune:rl:*`) verification executed directly against `POST https://attune-omega-one.vercel.app/api/extract-context` (confirming `llm_live`, verbatim evidence grounding, atomic quota increment across concurrent calls, `400`/`413`/`405` safeguards, and discovering/fixing the `P1-3` multi-word lock-screen clamp bug in [`src/engine/nudgeComposer.ts`](../src/engine/nudgeComposer.ts)).

### Manual Validation Items Reserved for the Applicant to Personally Confirm Before Submission
Before submitting or presenting ATTUNE as their own assignment deliverable, the applicant should personally open **https://attune-omega-one.vercel.app/** and confirm:
- [ ] Personally walkthrough Entry → Onboarding → `My Space` → `Behind the Nudge` using [`DEMO_WALKTHROUGH.md`](DEMO_WALKTHROUGH.md) to verify tone, visual pacing, and narrative fit for Wysa's brief.
- [ ] Personally read and approve the notification templates ([`src/data/templates.ts`](../src/data/templates.ts), [`NOTIFICATION_VOICE_GUIDE.md`](NOTIFICATION_VOICE_GUIDE.md)) and activity prompts ([`ActivitiesScreen.tsx`](../src/components/myspace/ActivitiesScreen.tsx)), recognizing they are unreviewed prototype copy.
- [ ] Personally record the 3.5–4 minute walkthrough following [`VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md) and update [`SUBMISSION.md`](SUBMISSION.md).
- [ ] Personally type original synthetic messages into `Talk` (including a preference change, reminder request, and clear-draft action) and verify how `Decisions` and `Insights` explain them.
- [ ] Review [ONE_PAGE_WRITEUP.md](ONE_PAGE_WRITEUP.md) and [DEMO_WALKTHROUGH.md](DEMO_WALKTHROUGH.md) to ensure every argument matches what they plan to defend in interviews.
- [ ] Confirm `.env` credentials are not committed if uploading to GitHub or configuring Vercel environment variables separately.
