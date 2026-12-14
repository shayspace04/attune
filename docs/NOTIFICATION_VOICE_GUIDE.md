# ATTUNE — Human-Centred Notification Voice & Microcopy Guide

> **Core Standard:** A technically valid notification with irritating, generic, or robotic wording is still a product failure. ATTUNE's goal is not to sound clever—it is to write invitations that feel worth receiving.
> **Clinical & Editorial Caveat:** All notification copy below is **unreviewed prototype content** running over synthetic users and simulated inbox delivery. It has not been clinically validated or reviewed by editorial/clinical specialists, and automated copy checks do not establish real-world user satisfaction.

---

## 1. ATTUNE Voice Principles

ATTUNE should write the way a considerate person phrases a small invitation:
- **Warm, never overwhelming:** calm conversational phrasing without artificial therapeutic lecturing.
- **Brief and natural:** short title, one concise body sentence when needed, one clear action.
- **Optional rather than demanding:** always leaves easy room to skip, let go, or stay quiet.
- **Playful only when context fits:** light casual tone strictly for `Little Moments`, never forced into serious check-ins.
- **Never a companion or therapist:** ATTUNE never implies emotional need, personal attachment, or clinical diagnosis.

---

## 2. Prohibited Copy & Automated Enforcement

[`validateNotificationCopy`](../src/engine/nudgeComposer.ts) deterministically rejects:
- **Generic wellness clichés & AI-article phrasing:** *"Your wellness journey"*, *"Prioritise your mental wellbeing"*, *"Nurture your inner peace"*, *"Let's embark on this journey together"*, *"Don't forget to take care of yourself"*, *"Gentle reminder"*.
- **Guilt, absence references, or urgency:** *"We noticed you haven't been active"*, *"We miss you"*, *"You're falling behind"*, *"Haven't checked in for…"*, streaks, *"Must reply"*, *"Act now"*.
- **Artificial intimacy or loneliness/distress claims:** *"I'm always here for you"*, *"You seem lonely"*, *"We noticed you're struggling"*.
- **Clutter & over-familiarity:** Emojis, repeated exclamation marks (`!!`), repeated user display name in a single notification, titles > 65 chars, bodies > 160 chars.
- **Unsupported progress claims & privacy leaks:** Claims of `"right where you left it"` or `"paused spot"` when `hasPreservedProgress === false`, plus any multi-word private chat phrase (`>= 4` words, `>= 18` chars) or `Small Wins` specific accomplishment detail.

### Approved vs. Rejected Examples

| Rejected Copy | Reason Rejected | Approved ATTUNE Voice |
|---|---|---|
| *"Gentle reminder: Just checking in on your wellness journey today!"* | Overused phrase (`gentle reminder`, `wellness journey`) | **`Two minutes for calm?`** / *"A short step is ready if it fits your day—feel free to skip."* |
| *"We noticed you haven't been active for 4 days. We miss you!!"* | Absence guilt, artificial attachment, `!!` spam | **`Pick up where you left off?`** / *"Your short reflection is right where you left it—continue anytime or let it go."* *(only when progress is genuinely saved)* |
| *"You seem lonely—I'm always here for you 🎉"* | Unsupported clinical/loneliness claim, companionship claim, emoji | **`X or O?`** / *"Fancy a quick round of tic-tac-toe? Open only if a short game sounds nice."* *(only after explicit play interest)* |
| *"Great job handling that tense boundary call! Keep achieving more!"* | Lock-screen accomplishment leak, forced achievement pressure | **`A moment to appreciate yourself.`** / *"A minute to notice what went well? Optional, anytime."* |

---

## 3. Distinct Voice Across the Five Support Concepts

1. **The Unspoken Moment *(always in-app, zero-typing)*:** Simple, undemanding reassurance (*"Not in the mood to talk? No words needed—we can do a quiet activity instead or simply pause."*). Never triggers notifications from unsent drafts.
2. **Little Moments:** Light, casual invitations matched strictly to the specific eligible game (**Tic-Tac-Toe:** `"X or O?"` / `"Fancy a quick round of tic-tac-toe?"` → Action **`Let's play`**; **Memory Match:** `"A little play break?"` / `"Have a minute for a memory game?"` → Action **`Let's play`**).
3. **The Open Thread:** Familiarity and continuity without nagging. Truthfully distinguishes preserved timer progress (**`Continue`** / *"Your short reflection is right where you left it..."*) from un-timerable clean restarts (**`Start again`** / *"Feel like starting a clean round of memory match, or letting it go for now?"*).
4. **Small Wins:** Understated appreciation without forced positivity (**`"A moment to appreciate yourself."`** / **`"The little things count, too."`** → Action **`Take a moment to reflect`**). Never triggered from routine activity completions alone, and never leaks personal accomplishment specifics onto lock screens.
5. **Intentional Silence:** **Zero notification.** ATTUNE never sends a push alert saying *"We decided to give you space today."*

---

## 4. Context-Based Hybrid Composition & Repetition Prevention

Implemented in [`src/data/templates.ts`](../src/data/templates.ts) and [`src/engine/nudgeComposer.ts`](../src/engine/nudgeComposer.ts):
- **Grounded Context Inputs ([`buildCompositionContext`](../src/engine/nudgeComposer.ts)):** User communication style preference (`Warm & brief`, `Minimal`, `Light & playful` configurable in [`YouScreen.tsx`](../src/components/myspace/YouScreen.tsx)), sanitized placeholder activity label (`<= 2` words / canonical topic mapping so multi-word LLM goal phrases never echo verbatim onto lock screens), scheduled local hour in the user's IANA timezone, preserved step progress truth, feedback history, and recent non-imported notification wording.
- **Anti-Repetition & Crash-Resilient Fallback Check:** Recent delivered titles, bodies, and `templateVariantId` values penalize matching optional variants (`-100`) so consecutive optional nudges naturally pick an alternate curated phrasing (e.g., Day 1 `"X or O?"` → Day 2 `"Up for a quick game?"`). By policy, **explicitly requested reminders** (`requested_reminder`) prefer familiar clarity over forced novelty. If a curated template overlaps an arbitrary user chat snippet, `composeNotification` falls back gracefully across generic placeholders and non-leaky fallback variants rather than crashing the UI.
- **Constrained Hybrid AI Path ([`composeNotificationWithOptionalAi`](../src/engine/nudgeComposer.ts)):** Deterministic curated composition runs first. Optional AI variation runs *only* if an explicit refiner is passed, receives strictly minimal non-sensitive metadata (never private conversation logs), preserves existing Groq & Upstash rate/quota limits by making zero unnecessary live calls, validates schema/length/prohibited terms/privacy/progress truth, and falls back to curated copy on any violation.

---

## 5. Lock-Screen Privacy & Adaptive Feedback Mapping

- **Public vs. In-App Split:** Lock-screen cards (`InboxScreen` header/body & `DecisionsScreen` Lock-Screen Preview) show only safe summary invitations; optional rationale stays behind **`Why this reminder?`**.
- **Granular Non-Survey Feedback ([`feedbackProcessor.ts`](../src/engine/feedbackProcessor.ts) & [`relevanceScorer.ts`](../src/engine/relevanceScorer.ts)):** Users are never forced through a survey after delivery. Optional feedback options map to distinct system dimensions:
  - **`Helpful` / `I enjoyed this`** (`helpful`): Raises category prior helpfulness and marks notification opened.
  - **`Not for me`** (`not_helpful`) & **`Not relevant`** (`not_relevant`): Lower future topic/category relevance (`priorHelpfulness -> 0.05`) without implying a scheduling error.
  - **`Bad timing`** (`bad_timing`): Extends cooldown (`>= 36h`), records the local hour in `avoidTimingHours` so [`scheduler.ts`](../src/engine/scheduler.ts) steps away from that hour cleanly, and lowers timing score (`0.25`) **without penalising the activity itself** (`priorHelpfulness` stays neutral/positive).
  - **`Remind me less often (too many)`** (`remind_less`): Reduces 7-day rolling budget, increases cooldown to `48h`, and enables low-pressure mode.
  - **Dismissals alone:** Never interpreted as definitive emotional or activity dislike (historical ratio stays floored at `0.35`).

---

## 6. Actual Runtime Notification Copy Audit (35 Contexts Executed)

Every row below is verbatim runtime output executed against ATTUNE's engine (`anchor = 2026-12-13T18:30:00.000Z`) and verified by [`tests/notificationVoiceAndCopy.test.tsx`](../tests/notificationVoiceAndCopy.test.tsx). Each example was inspected across **10 audit criteria**: naturalness, contextual relevance, brevity, privacy, calm tone, non-repetition, autonomy, action clarity, schedule consistency, and absence of unsupported claims.

| # | Synthetic Context | Outcome | Category | Rendered Title | Rendered Body / Reason Code | Primary CTA |
|---:|---|---|---|---|---|---|
| 1 | Daily active (`Scenario A: Mira`) | `DELIVERED` | `goal_checkin` | `Checking in on your pace` | `If you have a minute for evening reflection, a short step is ready—or feel free to skip.` | `Open activity` |
| 2 | Quiet travel (`Scenario B: Noah`) | `DELIVERED` | `goal_checkin` | `Checking in on your pace` | `If you have a minute for stay calm, a short step is ready—or feel free to skip.` | `Open activity` |
| 3 | Notification fatigue (`Scenario C: Priya`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `ROLLING_7D_BUDGET_REACHED` | `—` |
| 4 | Changed prefs (`Scenario D: Sam`) | `DELIVERED` | `gentle_exercise` | `Two quiet minutes?` | `A short breathing break, if you've got the time.` | `Take a break` |
| 5 | Competing opps (`Scenario E: Elena`) | `DELIVERED` | `reflection_prompt` | `Space for a brief note` | `One quiet prompt is ready if you feel like noting a thought down.` | `Open activity` |
| 6 | Completed early (`Scenario F: Arjun`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `INTENTIONAL_SILENCE` *(matched completion cancelled reminder)* | `—` |
| 7 | Requesting space (`Scenario G: Maya`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(space preserved; zero push)* | `—` |
| 8 | New sparse user (`Scenario H: Leo`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(zero context, zero guessing)* | `—` |
| 9 | Equal 6d: Daily evening repeat (`Mira`) | `DELIVERED` | `goal_checkin` | `Winding down tonight?` | `A short journaling step for evening reflection is here if evening feels open.` | `Open activity` |
| 10 | Equal 6d: Travel quiet (`Noah`) | `DELIVERED` | `gentle_exercise` | `Two quiet minutes?` | `A short breathing break, if you've got the time.` | `Take a break` |
| 11 | Equal 6d: Space request (`Maya`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` | `—` |
| 12 | Equal 6d: Fatigue (`Priya`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `ROLLING_7D_BUDGET_REACHED` | `—` |
| 13 | Play 5d: Playful opt-in (`Theo`) | `DELIVERED` | `little_moments` | `X or O?` | `Fancy a quick round of tic-tac-toe? Open only if a short game sounds nice.` | `Let's play` |
| 14 | Play 5d: Games opted out (`Sam`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` | `—` |
| 15 | Open Thread 4d: Saved timer `1:55` (`Iris`) | `DELIVERED` | `open_thread` | `Pick up where you left off?` | `Your short reflection is right where you left it—continue anytime or let it go.` | `Continue` |
| 16 | Open Thread 4d: Released (`Dana`) | `CANCELLED` | `open_thread` | *(none)* | `PREFERENCE_SUPERSEDED` | `—` |
| 17 | Small Wins: Grounded progress (`Hannah`) | `DELIVERED` | `small_wins` | `A moment to appreciate yourself.` | `A minute to notice what went well? Optional, anytime.` | `Take a moment to reflect` |
| 18 | Style `minimal` (`Reva`) | `DELIVERED` | `goal_checkin` | `Quick check-in` | `A short focus step is ready whenever now works.` | `Open activity` |
| 19 | Explicit requested reminder morning (`Liam`) | `SCHEDULED` | `requested_reminder` | `A reminder you asked for` | `You asked for a check-in about grounding. Does now still suit you?` | `Open activity` |
| 20 | Explicit requested reminder evening (`MiraReq`) | `DELIVERED` | `requested_reminder` | `A reminder you asked for` | `You asked for an evening check-in around journaling. Open whenever ready.` | `Open activity` |
| 21 | Little Moments Memory Match (`Kavi`) | `DELIVERED` | `little_moments` | `A little play break?` | `Have a minute for a memory game? Calm nature cards are ready when you want.` | `Let's play` |
| 22 | Little Moments repeat Day 2 (`Theo2`) | `DELIVERED` | `little_moments` | `Up for a quick game?` | `Still up for tic-tac-toe tonight? Two quiet minutes, no scores tracked.` | `Let's play` |
| 23 | Open Thread clean restart (`Tara`) | `DELIVERED` | `open_thread` | `Pick up where you left off?` | `Feel like starting a clean round of memory match, or letting it go for now?` | `Start again` |
| 24 | Small Wins repeat + `minimal` (`Hana2`) | `DELIVERED` | `small_wins` | `Pause for something steady` | `Would a quiet minute to mark what went well feel nice today?` | `Take a moment to reflect` |
| 25 | Changed prefs: Stop reminders (`Omar`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(prior goal superseded)* | `—` |
| 26 | Changed timing: No evenings (`Zara`) | `SCHEDULED` | `goal_checkin` | `Checking in on your pace` | `If you have a minute for stay calm, a short step is ready—or feel free to skip.` | `Open activity` |
| 27 | Ambiguous tentative text (`Mina`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(requires explicit confirmation first)* | `—` |
| 28 | Mixed/exhausted Small Win (`Ken`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(held for confirmation rather than pushed)* | `—` |
| 29 | Feedback: `Bad timing` 18:15 (`Kai`) | `DELIVERED` | `goal_checkin` | `Checking in on your pace` | `If you have a minute for stay calm, a short step is ready—or feel free to skip.` | `Open activity` |
| 30 | Feedback: `Not relevant` (`Ria`) | `DELIVERED` | `goal_checkin` | `Quick check-in` | `A short stay calm step is ready whenever now works.` | `Open activity` |
| 31 | Safety-sensitive input (`Rohan`) | `SUPPRESSED` | `goal_checkin` | *(none)* | `SAFETY_SENSITIVE_EXCLUDED` | `—` |
| 32 | Consent withdrawn (`Eva`) | `SUPPRESSED` | `goal_checkin` | *(none)* | `CONSENT_WITHDRAWN` | `—` |
| 33 | Quiet hours overlap (`Vik`) | `DEFERRED` | `gentle_exercise` | *(none)* | `QUIET_HOURS_ACTIVE` | `—` |
| 34 | Competing moments (`Devon`, 1/day cap) | `DELIVERED` | `small_wins` | `A moment to appreciate yourself.` | `A minute to notice what went well? Optional, anytime.` | `Take a moment to reflect` |
| 35 | Passive interest ("like X, no reminders") (`Jia`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` | `—` |

> **Observations from audit:**
> - Across all 35 runs, `0` privacy leaks, `0` disallowed platitudes/guilt phrases, `0` fake progress claims (`#15` says *"right where you left it"*, `#23` says *"clean round"*), and clear tone/timing variation (`#9` `"Winding down tonight?"` vs `#18` `"Quick check-in"` vs `#22` `"Up for a quick game?"` on repeat).
> - Note on row `#30` (`Not relevant`): In that synthetic probe, `not_relevant` lowered future relevance (`0.05`) AND shifted voice to minimal; if a category scores below `minRelevanceThreshold` or is explicitly toggled `Not for me` alongside low alignment/timing, it is held back quietly (`RELEVANCE_BELOW_THRESHOLD`).

---

## 7. Remaining Limitations & Applicant Review Checklist

- Automated regex, length, and substring checks cannot measure whether human readers perceive a notification as genuinely warm or welcome in everyday life.
- Before final submission, the applicant should **personally inspect representative notification cards in `My Space → Inbox` and `Behind the Nudge → Decisions`** across Theo (`X or O?`), Iris (`Pick up where you left off?`), Hannah (`A moment to appreciate yourself.`), Noah (`Two quiet minutes?`), and Mira (`Checking in on your pace` / `Winding down tonight?`) to confirm tone and clarity.
