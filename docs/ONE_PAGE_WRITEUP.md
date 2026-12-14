# ATTUNE — One-Page Product Write-Up (Wysa Assignment: Personalised Nudges)

**Live Prototype:** https://attune-omega-one.vercel.app • **Public Repository:** https://github.com/shayspace04/attune

**Problem Statement:** How should a conversational mental-wellbeing product decide **what** to send, **when** to send it, how to **avoid intrusiveness**, how nudges should adapt for a **quiet user vs. a daily user**, and **how to measure whether nudges actually help rather than annoy**?

---

## 1. What ATTUNE Solves
Most re-engagement engines treat silence as a churn risk to ping aggressively. In mental wellbeing, **inactivity is ambiguous**: a user may feel steadier, be traveling, prefer evenings over mornings, or simply want space. ATTUNE asks one central question before interrupting: ***"Does this moment deserve an interruption?"*** — treating **intentional silence** as an explicit, successful product outcome.

## 2. What Was Built — Unified Five Moments Architecture
ATTUNE is a working React + TypeScript full-stack prototype with two synchronized modes over a **single event-sourced engine**:
- **`My Space` (Consumer Experience):** Guided unchecked-consent onboarding, warm `Home`, natural `Talk`, interactive `Activities`, simulated `Inbox`, and granular autonomy settings (`You`). Supports **five distinct support concepts**:
  1. **The Unspoken Moment** (*Support without the pressure to explain*): zero-typing low-pressure choices while unsent text stays strictly transient.
  2. **Little Moments** (*Interaction without the pressure to reflect*): optional **Tic-Tac-Toe** and **Memory Match** play breaks, governed under independent category controls without claiming to treat loneliness or measure wellbeing via duration.
  3. **The Open Thread** (*Continuity without the pressure to start over*): resumes unfinished activities with preserved countdown progress (or clear restart explanations) or lets the user click **`Let this go`** to clear the thread and cancel related reminders.
  4. **Small Wins** (*Appreciation without the pressure to achieve more*): responds only to grounded user-reported progress (distinct from routine completions; guarded against negation and mixed distress) with local-only optional reflection (`Finish without writing`) and lock-screen-safe copy.
  5. **Intentional Silence** (*Support without the pressure to respond*): cross-cutting governance outcome withholding optional nudges during consent gaps, pauses, quiet hours, fatigue cooldowns, superseded threads, or budget competition.
- **`Behind the Nudge` (Product & Governance Intelligence):** Scenario replay & Five Moments quick-launch (`Journey Studio`), visual opportunity lifecycles with support-format tags (`Support Opportunities`), explainable policy trace + Lock-Screen Preview (`Decisions`), and runtime-computed metrics + comparisons (`Insights`).
- **Two-Layer Intelligence:** Live LLM extraction (`openai/gpt-oss-120b` behind server-side `/api/extract-context`, with transparent local fallback) translates explicitly submitted chat into evidence-grounded context; **deterministic policy logic** owns all consent, safety, budget, scheduling, and delivery decisions.

## 3. Signals, Content, Timing & Intrusiveness Prevention
- **Signals:** Combines **Explicit signals** (consent, requested reminders, goals, schedule shifts, space requests, direct feedback) and **Implicit signals** (session cadence, completions, unfinished activities, notification dismissals) while strictly excluding **Protected data** (unsent drafts, deleted text, keystrokes).
- **Content Quality:** Templates adapt by validated category (*requested reminder, goal check-in, gentle activity, reflection prompt*) using neutral, optional language free of guilt, streaks, diagnoses, or lock-screen conversation leaks. Opening a notification navigates directly to the matching activity.
- **Timing & Pre-Delivery Revalidation:** Evaluated in each user's **IANA timezone** (`Intl.DateTimeFormat`), respecting preferred windows, overnight quiet hours, cooldowns (`24h`), expiration windows, and daily/7-day caps (`1/day`, `3/7d`). Scheduled opportunities **revalidate right before delivery**: completing an activity early, pausing optional nudges, or withdrawing consent cancels pending notifications automatically.
- **Intrusiveness Prevention:** Deduplicates overlapping opportunities, tightens cooldowns/caps (`48h` / `2/wk`) after repeated dismissals, abstains on ambiguity/contradictions, and excludes safety-sensitive context from ordinary engagement nudges.

## 4. Daily User vs. Quiet User Personalisation
Controlled tests and the live comparisons in `Insights` prove that **identical inactivity periods never trigger identical nudges**:
- **Consistent Daily User (`Mira`):** Opted in cleanly with helpful evening check-ins → eligible check-in delivers inside her evening window unless she finishes reflection first.
- **Previously Active, Now Quiet (`Noah`, 6d travel):** Inactivity does not imply distress → respects his morning preference with a light optional activity invitation (or pauses immediately if he asks for space).
- **Quiet + Request for Space (`Maya`, 6d):** Space signal supersedes past engagement → all optional nudges receive **Intentional Silence** (`Chose not to send`).
- **Notification Fatigue (`Priya`):** Repeated dismissals + `not_helpful` feedback tighten frequency caps and withhold further reminders.
- **Open Thread Equal 4d Inactivity (`Iris` vs `Dana`):** Both paused `Short reflection` 4 days ago, yet Iris keeps her goal active (`Pick up where you left off?` with `1:55` saved), while Dana clicked **`Let this go`** (`Intentional Silence`). Same-cadence play preferences (`Theo` vs `Sam`, 5d) diverge similarly.

## 5. Measuring Helpfulness vs. Annoyance & Experimentation Plan
Insights avoids vanity open rates and separates four measurement groups (with exact denominators and `"Insufficient data"` guards):
1. **Primary Success Metric:** **Helpful responses per 100 delivered notifications**.
2. **Supporting Value Metrics:** Helpfulness among respondents (`x/y`), feedback participation, explicit relevance votes, and observational 24h post-delivery activity completion (explicitly non-causal).
3. **Annoyance & Trust Guardrails:** Dismissal rate, fewer-reminder requests, opt-outs/pauses, category disables, 7-day burden per user, and budget/privacy violations.
4. **Decision Quality:** Opportunities withheld, stale/completed cancelled, duplicates prevented, and quiet-hours deferrals.

**Experimentation Proposal:** A longitudinal controlled rollout comparing **Generic Scheduled**, **Behaviour-Based**, and **ATTUNE Opportunity Lifecycle** under identical consent/safety policies, testing whether context lifecycle awareness improves *helpful/100 deliveries* while holding *dismissals* and *opt-outs* below guardrail thresholds.

## 6. Key Trade-Offs, Assumptions & Validation Boundaries
- **Rejected Analysis of Unsent Drafts:** Hesitation/deletion was explicitly rejected in favor of **The Unspoken Moment** (never persisted, logged, or sent over network).
- **Implemented vs. Simulated vs. Proposed:**
  - *Implemented & production-verified (`https://attune-omega-one.vercel.app`):* Consent-first onboarding, live Groq (`openai/gpt-oss-120b`) semantic extraction with Upstash atomic quota limits, Five Moments unified lifecycle, timezone & revalidation checks, and curated lock-screen voice rules (`84/84` Vitest, `7/7` Playwright).
  - *Simulated outcomes:* Notification delivery enters an in-app simulated inbox using synthetic user profiles and a controllable clock (`clockIso`); no OS push alerts (`APNs`/`FCM`) are sent.
  - *Product hypotheses & unvalidated defaults:* Scoring weights, frequency caps (`1/day`, `3/7d`, `24h` cooldown), and comparative experiment hypotheses await live randomized controlled testing.
- **AI Transparency & Remaining Review:** Antigravity assisted with code architecture, UI implementation, test generation, and documentation; deterministic TypeScript enforces all notification gates. Personal applicant walkthrough/copy approval plus external clinical/editorial review remain outside prototype scope before real-world use.
