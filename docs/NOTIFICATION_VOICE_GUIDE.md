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
| *"Gentle reminder: Just checking in on your wellness journey today!"* | Overused phrase (`gentle reminder`, `wellness journey`) | **`Have a quiet minute?`** / *"Here if you want a moment to stay calm."* |
| *"We noticed you haven't been active for 4 days. We miss you!!"* | Absence guilt, artificial attachment, `!!` spam | **`Pick up where you left off?`** / *"Your short reflection is right where you left it."* *(only when progress is genuinely saved)* |
| *"You seem lonely—I'm always here for you 🎉"* | Unsupported clinical/loneliness claim, companionship claim, emoji | **`X or O?`** / *"Fancy a quick round of tic-tac-toe?"* *(only after explicit play interest)* |
| *"Great job handling that tense boundary call! Keep achieving more!"* | Lock-screen accomplishment leak, forced achievement pressure | **`A moment to appreciate yourself.`** / *"Want a minute to notice what went well today?"* |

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

## 6. Actual Runtime Notification Copy Audit (Verified Live Samples)

Every row below reflects actual runtime output executed against ATTUNE's updated grammar-aware composer (`npm test` runs `tests/notificationVoiceAndCopy.test.tsx` with `84/84` total tests passing). Each example was inspected for naturalness, grammatical fit across verb/noun goals, contextual relevance, brevity, privacy, calm tone, non-repetition, autonomy, action clarity, and absence of unsupported claims or preachy "optional" disclaimers.

| # | Synthetic Context | Outcome | Category | Rendered Title | Rendered Body / Reason Code | Primary CTA |
|---:|---|---|---|---|---|---|
| 1 | Daily active (`Scenario A: Mira`) | `DELIVERED` | `goal_checkin` | `Winding down tonight?` | `Here for journaling when tonight feels quiet.` | `Open activity` |
| 2 | Quiet travel (`Scenario B: Noah`) | `DELIVERED` | `goal_checkin` | `Starting slow this morning?` | `Here whenever you want a minute to stay calm.` | `Open activity` |
| 3 | Notification fatigue (`Scenario C: Priya`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `ROLLING_7D_BUDGET_REACHED` | `—` |
| 4 | Changed prefs (`Scenario D: Sam`) | `DELIVERED` | `gentle_exercise` | `Two quiet minutes?` | `A short breathing break, if you've got the time.` | `Take a break` |
| 5 | Competing opps (`Scenario E: Elena`) | `DELIVERED` | `reflection_prompt` | `Space for a brief note` | `One quiet prompt, if you feel like writing something down.` | `Open activity` |
| 6 | Completed early (`Scenario F: Arjun`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `INTENTIONAL_SILENCE` *(matched completion cancelled reminder)* | `—` |
| 7 | Requesting space (`Scenario G: Maya`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(space preserved; zero push)* | `—` |
| 8 | New sparse user (`Scenario H: Leo`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` *(zero context, zero guessing)* | `—` |
| 9 | Equal 6d: Daily evening (`Mira`) | `DELIVERED` | `goal_checkin` | `Have a quiet minute?` | `Here if you want a moment for evening reflection.` | `Open activity` |
| 10 | Equal 6d: Travel quiet (`Noah`) | `DELIVERED` | `gentle_exercise` | `Two quiet minutes?` | `A short breathing break, if you've got the time.` | `Take a break` |
| 11 | Equal 6d: Space request (`Maya`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` | `—` |
| 12 | Equal 6d: Fatigue (`Priya`) | `SUPPRESSED` | `gentle_exercise` | *(none)* | `ROLLING_7D_BUDGET_REACHED` | `—` |
| 13 | Play 5d: Playful opt-in (`Theo`) | `DELIVERED` | `little_moments` | `X or O?` | `Fancy a quick round of tic-tac-toe?` | `Let's play` |
| 14 | Play 5d: Games opted out (`Sam`) | `SILENCE` | `none` | *(none)* | `NO_SIGNAL` | `—` |
| 15 | Open Thread 4d: Saved timer `1:55` (`Iris`) | `DELIVERED` | `open_thread` | `Pick up where you left off?` | `Your short reflection is right where you left it.` | `Continue` |
| 16 | Open Thread 4d: Released (`Dana`) | `CANCELLED` | `open_thread` | *(none)* | `PREFERENCE_SUPERSEDED` | `—` |
| 17 | Small Wins: Grounded progress (`Hannah`) | `DELIVERED` | `small_wins` | `A moment to appreciate yourself.` | `Want a minute to notice what went well today?` | `Take a moment to reflect` |
| 18 | Style `minimal` (`Reva`) | `DELIVERED` | `goal_checkin` | `Quick check-in` | `Ready to focus whenever you want.` | `Open activity` |
| 19 | Morning stress check (`Liam`) | `DELIVERED` | `goal_checkin` | `Starting slow this morning?` | `Here whenever you want a minute to manage stress.` | `Open activity` |
| 20 | Requested stretch reminder (`warm`) | `DELIVERED` | `requested_reminder` | `A reminder you asked for` | `You asked for a reminder to stretch. Does now suit?` | `Open activity` |
| 21 | Requested stress reminder (`minimal`) | `DELIVERED` | `requested_reminder` | `A reminder you asked for` | `You asked for a reminder to manage stress.` | `Open activity` |
| 22 | Requested evening reflection (`evening`) | `DELIVERED` | `requested_reminder` | `A reminder you asked for` | `You asked for a reminder for evening reflection tonight.` | `Open activity` |
| 23 | Little Moments Memory Match (`minimal`) | `DELIVERED` | `little_moments` | `Up for a quick game?` | `A few calm card pairs whenever you want a break.` | `Let's play` |
| 24 | Open Thread clean restart (`Tara`) | `DELIVERED` | `open_thread` | `Pick up where you left off?` | `Want to start memory match fresh from the top?` | `Start again` |
| 25 | Open Thread verb goal (`stay calm`) | `DELIVERED` | `open_thread` | `Pick up where you left off?` | `Your calm break is right where you left it.` | `Continue` |
| 26 | Unfamiliar reading activity (`warm`) | `DELIVERED` | `gentle_exercise` | `A brief pause?` | `Time for reading whenever you want a short reset.` | `Open activity` |
| 27 | Changed timing: No evenings (`Zara`) | `SCHEDULED` | `goal_checkin` | `Starting slow this morning?` | `Here whenever you want a minute to stay calm.` | `Open activity` |
| 28 | Unfamiliar goal (`untangle worried thoughts`) | `DELIVERED` | `goal_checkin` | `Starting slow this morning?` | `Here whenever you want a minute to check in.` | `Open activity` |
| 29 | Feedback: `Bad timing` (`Kai`) | `DELIVERED` | `goal_checkin` | `Winding down tonight?` | `Here for a short break when tonight feels quiet.` | `Open activity` |
| 30 | Competing moments (`Devon`, 1/day cap) | `DELIVERED` | `small_wins` | `A moment to appreciate yourself.` | `Want a minute to notice what went well today?` | `Take a moment to reflect` |
| 31 | Ambiguous / Mixed / Safety / Consent (`Mina`/`Ken`/`Rohan`/`Eva`) | `SUPPRESSED` / `SILENCE` | `none` / `goal_checkin` | *(none)* | Held for confirmation or suppressed cleanly (`SAFETY_SENSITIVE_EXCLUDED` / `CONSENT_WITHDRAWN`) | `—` |

> **Observations from final microcopy audit:**
> - Grammatical slot resolution ([`buildGrammarSlots`](../src/engine/nudgeComposer.ts)) renders verb-leading goals (`"to stay calm"`, `"to manage stress"`, `"to focus"`, `"to wind down"`) cleanly alongside noun phrases (`"for evening reflection"`), eliminates `"Your a ..."` or duplicate words, clamps multi-word unfamiliar goals cleanly (`"to check in"`), and strips generic `"feel free to skip"` / `"optional, anytime"` disclaimers across all 27 curated variants.

---

## 7. Remaining Limitations & Applicant Review Checklist

- Automated regex, grammar, and substring checks cannot measure whether human readers perceive a notification as genuinely warm or welcome in everyday life.
- Before final submission, the applicant should **personally inspect representative notification cards in `My Space → Inbox` and `Behind the Nudge → Decisions`** across Theo (`X or O?`), Iris (`Pick up where you left off?`), Hannah (`A moment to appreciate yourself.`), Noah (`Two quiet minutes?`), and Mira (`Winding down tonight?` / `Have a quiet minute?`) to confirm tone and clarity.
