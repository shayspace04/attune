# ATTUNE — Verified Demo Walkthroughs (End-to-End & Submission Cut)

> **Product Question:** *Does this moment deserve an interruption?*  
> **Assignment Context:** Wysa Product & Insights Intern Assignment — Problem 2: Personalised Nudges.  
> **Safety & Simulation Notice:** All profiles (`Mira`, `Noah`, `Maya`, `Priya`, `Elena`, `Arjun`, plus custom users) use fictional synthetic data. Notifications deliver to a simulated inbox via a controllable clock—no mobile OS push notifications are dispatched, and no real mental-health information should be typed into the app.

---

## Pre-Launch & Reset Checklist
1. Start or open `http://localhost:5173/` (after `npm run dev` inside `C:\Users\SHAYEL\OneDrive\Documents\ATTUNE`).
2. Look for **`Live AI understanding active`** inside **`My Space → Talk`** (Groq `openai/gpt-oss-120b` via `/api/extract-context`), or transparent local fallback mode if credentials/network are unavailable.
3. If resuming an older session, open **`You → Reset demo data`** (or click **`ATTUNE`** header → reset) so Step 1 opens cleanly on the welcome entry screen.

---

## Version A — Complete End-to-End Product Walkthrough (10–12 min Full Exploration)

Covers every mode, workspace, adaptive feedback control, scenario comparison, privacy boundary, and edge case in sequence.

| Step | Starting Screen | Exact Control Clicked | Synthetic Input / Action | Resulting Screen / View | Runtime Decision Observed | PM Significance | Next Action |
|---|---|---|---|---|---|---|---|
| **A1** | Entry (`ATTUNE`) | **`Enter My Space`** | None | Onboarding Step 1 | Starts blank session (`appView='onboarding'`) | Avoids trapping users in static marketing copy; goes straight to product | Leave blank & test **`Continue`** |
| **A2** | Onboarding Step 1 | **`Continue`** -> fill **`Display name`** | First click blank -> shows `"Please enter a fictional display name to continue."` Then enter `Nadia`, timezone `UTC` | Onboarding Step 2 | Enforces explicit valid name & user-local IANA timezone | Scheduling and quiet hours respect *the user's* timezone, not server time | Select **`Short reflection`** |
| **A3** | Onboarding Step 2–3 | **`Short reflection`**, **`Continue`**, window + quiet preset | Pick **`Evening (6 PM – 9 PM)`** & **`10:00 PM – 7:00 AM`** | Onboarding Step 4 | Stores explicit schedule window & crossing-midnight quiet hours | Distinguishes routine preferences before any nudge can fire | Inspect consent checkbox |
| **A4** | Onboarding Step 4 | Check **`Allow optional personalised reminders`** → **`Enter My Space`** | Verify checkbox starts **unchecked**, check it manually | Nadia's **`Home`** | `Nothing scheduled right now` (`0` push spam on onboarding) | Consent is never preselected; zero unsolicited welcome nudges | Open **`Reviewer Walkthrough Tools`** |
| **A5** | Nadia's **`Home`** | **`Reviewer Walkthrough Tools`** → select **`A. Consistent daily reflection (Mira)`** | Select `scenario_a_consistent_daily`, then **`Hide Reviewer Tools`** | Mira's **`Home`** | Replays Mira's seeded daily reflections cleanly | Demonstrates rich state populated dynamically from history, never hardcoded | Click **`Start a conversation`** |
| **A6** | Mira's **`Home`** | **`Start a conversation`** | Opens `Talk` composer | Mira's **`Talk`** | Displays conversation history & Unspoken Moment options | Smooth transition from ambient space to intentional conversation | Check box & submit draft |
| **A7** | Mira's **`Talk`** | Check **`Synthetic data only:`**, type text, click **`Clear Draft`** | Type `I am unsure how to phrase this`, then **`Clear Draft`** | Mira's **`Talk`** (silent reset) | **Zero** network requests, **zero** pop-ups, **zero** storage trace | **The Unspoken Moment:** unsent hesitation is never analyzed or logged | Test low-pressure chips |
| **A8** | Mira's **`Talk`** | **`Choose how I'm feeling`** → **`Calm`** -> **`I don't know what to say`** -> **`Continue later`** | Low-pressure interaction without typing | Mira's **`Talk`** | Calm structured acknowledgment without demanding text | Offers dignity and support when users don't want to write | Submit real request |
| **A9** | Mira's **`Talk`** | **`Send`** (with checkbox checked) | Type `Could you remind me to journal tomorrow evening?` | Mira's **`Talk`** + live bubble | Groq `llm_live` extracts explicit `requested_reminder` (`journaling`, `tomorrow evening`) | Separates explicitly asked reminders from optional engagement nudges | Inspect **`Behind the Nudge`** |
| **A10** | **`Talk`** | **`Behind the Nudge`** → **`Support Opportunities`** | Expand **`Technical details & provenance`** on top card | **`Support Opportunities`** | Status **`Scheduled`** with grounded span + Opportunity ID + expiry window | Proves decisions track real provenance, expiry (`36h`), and deterministic rules | Switch to **`Decisions`** |
| **A11** | **`Support Opportunities`** | **`Decisions`** tab | Expand **`Advanced technical details`** & toggle **`Extraction mode preference`** | **`Decisions`** | Shows *What changed → Considered → Decided → Why* + **`Lock-Screen Preview`** | Lock-screen copy stays calm and hides private chat specifics | Test tentative phrasing cleanly |
| **A12** | **`Decisions`** | **`My Space`** → **`Talk`** (or **`Journey Studio`** → **`Quick create custom user`** `Sora`) | Submit `Maybe I will try journaling sometime.` | **`Talk`** | Detects tentative signal (`requiresUserConfirmation=true`), asks **`Yes, set a reminder`** / **`Keep things quiet`** | Prevents turning vague hesitation ("maybe sometime") into uninvited pushes | Click **`Yes, set a reminder`** -> **`My Space → Inbox`** |
| **A13** | **`My Space`** | **`Reviewer Walkthrough Tools`** → **`+24h`** (`+6h` if outside window) → **`Inbox`** | Advance simulated clock | **`Inbox`** (`Delivered reminders`) | Pre-delivery revalidator passes -> simulates Inbox delivery (badge updates) | Clock-driven revalidation instead of blind fixed timers | Expand **`Why this reminder?`** |
| **A14** | **`Inbox`** | **`Why this reminder?`** → **`Open activity`** | Click through from delivered reminder | **`Activities`** (pre-selected) | Records `NOTIFICATION_OPENED` and highlights matched activity | Connecting a nudge directly to its action, never a dead generic screen | Complete or pause activity |
| **A15** | **`Activities`** | **`Start Two-minute breathing`** → **`Pause timer`** → **`Resume timer`** → **`Mark Complete`** | Live timer control | **`Activities`** banner | Logs completion cleanly (double-click locked), feeds engagement signal | Non-judgmental completion & pause ("no pressure to finish") | Rate reminder in **`Inbox`** |
| **A16** | **`Inbox`** | **`Helpful`** (then toggle **`Not helpful`** or use **`More options`** → **`Not now`** / **`Remind me less often`**) | Explicit feedback adaptation | **`Inbox`** confirmation + `Insights` | Supersedes polarity vote cleanly (no double-count); `Not now` adds `36h` cooldown honestly | Users directly tune frequency, category opt-outs & pauses | Demonstrate early cancellation |
| **A17** | **`Talk`** → **`Activities`** | Submit reminder -> complete **`Short reflection`** before advancing clock | Send `Please remind me to journal tomorrow evening.`, open `Activities` → **`Start Short reflection`** → **`Mark Complete`** | **`Activities`** banner + **`Support Opportunities`** | Live cancellation (`cancelled the pending reminder`, reason `ACTIVITY_ALREADY_COMPLETED`) | Avoids nagging users to do something they already did | Inspect **`You & Preferences`** |
| **A18** | **`You`** | Change **`Morning (9 AM – 12 PM)`**, **`Gentle (1/wk)`**, **`Quiet hours 23:00–08:00`**, toggle **`Optional personalised reminders`** off & back on | Live autonomy controls | **`You`** notice + revalidation | Immediately cancels pending optional reminders when paused/off; stays safe on re-enable | User autonomy overrides engagement optimization | Open **`Behind the Nudge → Journey Studio`** |
| **A19** | **`Journey Studio`** | Compare **`Arjun (F)`**, **`Elena (E)`**, **`Maya (G)`**, **`Priya (C)`**, **`Noah (B)`** via **`Step Playback`** (`Next Event` / `Play` / `Reset`) | Chronological replay of 7–30 day histories | **`Journey Studio`** & **`Support Opportunities`** | Replays raw events dynamically: `Elena` picks top relevance & defers lower priority; `Maya` silences on space request; `Priya` throttles on dismissals | Shows all scenarios derive from live rules rather than persona hardcoding | Open **`Insights`** |
| **A20** | **`Insights`** | Inspect metrics, click **`Compare Equal 6d Inactivity`**, click **`Noah asks for space`**, expand **`Methodology, assumptions & limitations`** | Interactive Daily vs. Quiet runtime comparison | **`Insights`** | Proves equal `6d` inactivity diverges cleanly: Noah (travel) offers light breathing, Maya (space requested) stays silent; Strategy table marks counterfactuals `"Unknown (simulation only)"` | Answers Wysa's core helpfulness vs. annoyance & Daily vs. Quiet prompt without fabricated uplift | Test Little Moments play flow |
| **A21** | **`Journey Studio`** | Click **`Play Demo (Theo)`** → open **`Inbox`** → **`Let's play`** → make moves in **`Tic-Tac-Toe`** → **`Mark Complete`** → **`I enjoyed this`** → check **`You`** **`Little Moments: On`** & **`Insights`** | Full interactive play nudge journey + **`Theo`** vs **`Sam`** same-cadence comparison | **`Activities`** & **`Insights`** | `Inbox` deep-links directly into **Tic-Tac-Toe** (`"Fancy a quick round of tic-tac-toe?"`), logs start/completion cleanly, never auto-schedules another game, updates `Little Moments Telemetry`, and contrasts `Theo` vs `Sam` (who opted out of games despite equal 5d cadence) | Proves non-conversational play nudges reuse exact consent, cancellation & feedback governance without inferring loneliness | Open **`You → Reset demo data`** |

---

## Version B — Concise Submission Recording Script (3.5 – 4 Minutes)

Designed tightly around **Wysa's Personalised Nudges prompt**: combining chats + engagement, timing/copy quality, preventing fatigue, differentiating daily vs. quiet users, and measuring helpfulness vs. annoyance.

### 0:00 – 0:45 | Consent-First Product Experience (`Entry` → `Onboarding` → `Mira's Space`)
1. Open `http://localhost:5173/`. Point briefly to the Entry tagline: *"ATTUNE — Support that listens before it acts."* Click **`Enter My Space`**.
2. Quickly step through **`Onboarding`** (Name: `Nadia`, Timezone: `UTC` -> **`Short reflection`** -> **`Evening`** + quiet hours -> pause on Step 4 to highlight **`Allow optional personalised reminders`** starts **unchecked by default**). Check it and click **`Enter My Space`** to show a calm neutral home (`Nothing scheduled right now`—no forced welcome spam).
3. Open **`Reviewer Walkthrough Tools`** (bottom footer) → select **`A. Consistent daily reflection (Mira)`** → click **`Hide Reviewer Tools`**.

### 0:45 – 1:45 | Chat + Engagement → Contextual Opportunity, Timing & Lock-Screen Copy
4. Click **`Start a conversation`** on Mira's `Home`.
5. Check **`Synthetic data only:`**, type **`Could you remind me to journal tomorrow evening?`**, and click **`Send`**. Show **`Live AI understanding active`**.
6. Switch header toggle to **`Behind the Nudge`** → **`Support Opportunities`**: show **`Requested reminder — journal`** (`Scheduled`, user-local window, `36h` expiry) and expand **`Technical details & provenance`**.
7. Click **`Decisions`**: trace **`1. What changed?`** → **`2. Considered`** → **`3. Decided`** → **`4. Why`**, plus the **`Lock-Screen Preview`** (calm copy, zero leaked conversation details).

### 1:45 – 2:35 | Pre-Delivery Revalidation, Feedback & Activity Completion Cancellation
8. Switch to **`My Space`**, expand **`Reviewer Walkthrough Tools`**, and click **`+24h`** (`+6h` if outside delivery window).
9. Open **`Inbox`**: show **`A reminder you asked for`**, click **`Why this reminder?`**, click **`Open activity`**, click **`Mark Complete`**, return to **`Inbox`**, and click **`Helpful`**.
10. Switch to **`Talk`**, submit **`Please remind me to journal tomorrow evening.`**, then immediately go to **`Activities`** → **`Start Short reflection`** → **`Mark Complete`** *before* delivery time arrives. Point out the cancellation banner (`ATTUNE cancelled the pending reminder since you've already completed this activity`).

### 2:35 – 3:45 | Daily vs. Quiet User Comparison, Measurement Guardrails & Unspoken Moment
11. Open **`Behind the Nudge → Insights`**:
    - Highlight **1. Primary Value (`Helpful / 100 delivered` & respondent denominator)** vs. **3. Annoyance & Trust Guardrails (`Dismissal rate`, `Fewer reminders`, `Opt-outs`, `0 privacy violations`)**, noting non-causal completion caveats.
    - Scroll to **Daily User vs. Quiet User Comparison (Runtime-Derived)**: contrast **Mira** (daily), **Noah** (quiet 6d — light check-in without assuming distress), **Maya** (quiet + asked for space → `Chose not to send`), and **Priya** (fatigue → suppressed).
    - Click **`Compare Equal 6d Inactivity`**, then **`Noah asks for space`** to show same inactivity length immediately produces a different governed decision from live user context.
    - Point briefly to **Same Engagement Pattern, Different Play Preferences (Theo vs. Sam)**: click **`Open Theo's Space`** → **`Inbox → Let's play`** to demonstrate **Little Moments** (interactive **Tic-Tac-Toe** / **Memory Match**, `"Fancy a quick round of tic-tac-toe?"`, optional **`I enjoyed this`** feedback, and `You` independent category opt-out).
    - Briefly note **Experimentation Plan & Strategy Comparison** (`Generic Scheduled` vs. `Behaviour-Based` vs. `ATTUNE`) with explicit `"Unknown (simulation only)"` counterfactual labeling.
12. End on **`My Space → Talk`**: type a private draft **`I don't know if I want to share this`**, click **`Clear Draft`** cleanly (zero pop-ups, zero network/storage logs), and click **`I don't know what to say`** or **`Take a quiet moment`** to close on **The Unspoken Moment**.
