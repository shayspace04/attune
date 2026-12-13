# ATTUNE — One-Page Product Write-Up (Wysa Assignment: Personalised Nudges)

**Problem Statement:** How should a conversational mental-wellbeing product decide **what** to send, **when** to send it, how to **avoid intrusiveness**, how nudges should adapt for a **quiet user vs. a daily user**, and **how to measure whether nudges actually help rather than annoy**?

---

## 1. What ATTUNE Solves
Most re-engagement engines treat silence as a churn risk to ping aggressively. In mental wellbeing, **inactivity is ambiguous**: a user may feel steadier, be traveling, prefer evenings over mornings, or simply want space. ATTUNE asks one central question before interrupting: ***"Does this moment deserve an interruption?"*** — treating **intentional silence** as an explicit, successful product outcome.

## 2. What Was Built
ATTUNE is a working React + TypeScript full-stack prototype with two synchronized modes over a single event-sourced engine:
- **`My Space` (Consumer Experience):** Guided unchecked-consent onboarding, warm `Home`, natural `Talk` with zero-surveillance low-pressure alternatives (**The Unspoken Moment**), timed interactive self-care `Activities`, a simulated `Inbox`, and granular autonomy settings (`You`).
- **`Behind the Nudge` (Product & Governance Intelligence):** Scenario replay (`Journey Studio`), visual opportunity lifecycles (`Support Opportunities`), explainable policy trace + Lock-Screen Preview (`Decisions`), and runtime-computed metrics + strategy comparisons (`Insights`).
- **Two-Layer Intelligence:** Live LLM extraction (`openai/gpt-oss-120b` behind server-side `/api/extract-context`, with transparent local fallback) translates explicitly submitted chat into evidence-grounded context; **deterministic policy logic** owns all consent, safety, budget, scheduling, and delivery decisions.

## 3. Signals, Content, Timing & Intrusiveness Prevention
- **Signals:** Combines **Explicit signals** (consent, requested reminders, goals, schedule shifts, space requests, direct feedback) and **Implicit signals** (session cadence, completions, unfinished activities, notification dismissals) while strictly excluding **Protected data** (unsent drafts, deleted text, keystrokes).
- **Content Quality:** Templates adapt by validated category (*requested reminder, goal check-in, gentle activity, reflection prompt*) using neutral, optional language free of guilt, streaks, diagnoses, or lock-screen conversation leaks. Opening a notification navigates directly to the matching activity.
- **Timing & Pre-Delivery Revalidation:** Evaluated in each user's **IANA timezone** (`Intl.DateTimeFormat`), respecting preferred windows, overnight quiet hours, cooldowns (`24h`), expiration windows, and daily/7-day caps (`1/day`, `3/7d`). Scheduled opportunities **revalidate right before delivery**: completing an activity early, pausing optional nudges, or withdrawing consent cancels pending notifications automatically.
- **Intrusiveness Prevention:** Deduplicates overlapping opportunities, tightens cooldowns/caps (`48h` / `2/wk`) after repeated dismissals, abstains on ambiguity/contradictions, and excludes safety-sensitive context from ordinary engagement nudges.

## 4. Daily User vs. Quiet User Personalisation
Controlled tests and the live **Daily vs. Quiet User Comparison** prove that **identical inactivity periods never trigger identical nudges**:
- **Consistent Daily User (`Mira`):** Opted in cleanly with helpful evening check-ins → eligible check-in delivers inside her evening window unless she finishes reflection first.
- **Previously Active, Now Quiet (`Noah`, busy travel):** Inactivity does not imply distress → respects his morning preference with a light optional activity invitation (or pauses immediately if he asks for space).
- **Quiet + Request for Space (`Maya`):** Space signal supersedes past engagement → all optional nudges suppressed immediately (`Chose not to send`).
- **Notification Fatigue (`Priya`):** Repeated dismissals + `not_helpful` feedback tighten frequency caps and withhold further reminders.

## 5. Measuring Helpfulness vs. Annoyance & Experimentation Plan
Insights avoids vanity open rates and separates four measurement groups (with exact denominators and `"Insufficient data"` guards):
1. **Primary Success Metric:** **Helpful responses per 100 delivered notifications**.
2. **Supporting Value Metrics:** Helpfulness among respondents (`x/y`), feedback participation, explicit relevance votes, and observational 24h post-delivery activity completion (explicitly non-causal).
3. **Annoyance & Trust Guardrails:** Dismissal rate, fewer-reminder requests, opt-outs/pauses, category disables, 7-day burden per user, and budget/privacy violations.
4. **Decision Quality:** Opportunities withheld, stale/completed cancelled, duplicates prevented, and quiet-hours deferrals.

**Experimentation Proposal:** A longitudinal controlled rollout comparing **Generic Scheduled**, **Behaviour-Based**, and **ATTUNE Opportunity Lifecycle** under identical consent/safety policies, testing whether context lifecycle awareness improves *helpful/100 deliveries* while holding *dismissals* and *opt-outs* below guardrail thresholds.

## 6. Key Trade-Offs, Assumptions & AI Disclosure
- **Rejected Analysis of Unsent Drafts:** Hesitation/deletion was explicitly rejected in favor of **The Unspoken Moment** (never persisted, logged, or sent over network).
- **Assumptions:** Synthetic users only; unvalidated scoring weights/caps (`1/day`, `3/7d`); simulated inbox delivery; unreviewed placeholder copy; zero clinical diagnosis or distress claims.
- **AI Transparency:** Antigravity assisted with software architecture, UI scaffolding, test generation, and documentation; Groq `openai/gpt-oss-120b` executes runtime semantic extraction on submitted synthetic chat; deterministic TypeScript code enforces every notification rule. Real-world user helpfulness, clinical/editorial review, and longitudinal A/B testing remain next-step validations beyond this prototype.
