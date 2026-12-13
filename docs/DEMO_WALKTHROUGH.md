# ATTUNE — Video Demo Walkthrough

> **Product:** ATTUNE — *Support that listens before it acts.*
> **Scope:** Independent product prototype for Wysa Product & Insights Intern Assignment (Problem 2: Personalised Nudges). Uses synthetic demonstration data and simulated notification delivery only. Never enter real sensitive personal or mental-health data.

---

## Pre-Recording Checklist

1. Confirm local dev server is running cleanly (`http://localhost:5173/`).
2. Confirm semantic extraction mode (`Live AI understanding active` when `.env` credentials for an OpenAI-compatible provider are configured, or `Limited local pattern mode` without credentials).
3. Start from a clean browser state (or click **You → Reset demo data** to return cleanly to the welcoming **ATTUNE** entry screen).
4. Keep **Reviewer Walkthrough Tools** collapsed during consumer segments (`My Space`) unless advancing simulated time.

---

## Step-by-Step Recording Sequence (~3–4 minutes)

### 1. Welcoming Entry & Consent-First Onboarding (0:00 – 0:40)
- **Screen:** Entry screen (`ATTUNE` / *"Support that listens before it acts."*).
- **Action:** Click **`Enter My Space`**.
- **Walkthrough:**
  - Step 1: Enter a fictional display name (e.g., `Nadia`) and select a local timezone → click **`Continue`**.
  - Step 2: Select an optional support interest (e.g., **`Short reflection`**) or **`Skip`** → click **`Continue`**.
  - Step 3: Pick preferred reminder hours (e.g., **`Evening (6 PM – 9 PM)`**) and quiet hours → click **`Continue`**.
  - Step 4: Highlight that **the personalised-reminders consent checkbox starts unchecked** (consent is never preselected), check it, and click **`Enter My Space`**.
- **Expected Outcome:** Lands on a calm **Home** screen showing `"Nothing scheduled right now. Your space stays quiet unless a reminder genuinely fits your day."` — zero unsolicited push notifications on signup.

### 2. Switch to an Active Synthetic User (`Mira`) & Request a Reminder (0:40 – 1:25)
- **Action:** Expand **`Reviewer Walkthrough Tools`** at the bottom → select **`A. Consistent daily reflection`** (`Mira`) → collapse reviewer tools (or return via Entry link **`Or jump straight into Mira's existing space`**).
- **In `My Space → Home`:** Show Mira's calm greeting, quick activity tiles, and recent activity (`Completed journaling`). Click **`Start a conversation`**.
- **In `Talk`:**
  - Type an original message: `Could you remind me to journal tomorrow evening?`
  - Click **`Send`**.
- **Expected Outcome:**
  - Status pill indicates **`Live AI understanding active`** (or transparent local mode if offline).
  - ATTUNE replies concisely with the actual scheduled time in Mira's local timezone (e.g., *"I've scheduled a gentle reminder (journal) for around..."*).

### 3. Inspect Intelligence in `Behind the Nudge` (1:25 – 2:00)
- **Action:** Toggle header mode switch to **`Behind the Nudge`**.
- **In `Support Opportunities`:**
  - Locate **`Requested reminder — journal`** with human status **`Scheduled`** and plain-language timing reason (`Timed for your preferred hours`).
  - Expand **`Technical details & provenance`** to reveal evidence excerpt, factor inputs, and decision history — then collapse again.
- **In `Decisions`:**
  - Walk through **`1. What changed?`** → **`2. What ATTUNE considered`** → **`3. What ATTUNE decided`** → **`4. Why`**, plus the four understandable checks (`Permission`, `Safety & Space`, `Timing & Quiet Hours`, `Attention Budget`) and **`Lock-Screen Preview`** (showing no private conversation text leaks onto lock screen).

### 4. Advance Simulated Time → Simulated Inbox Delivery → Activity Completion → Feedback (2:00 – 2:45)
- **Action:** Switch back to **`My Space`**, optionally toggle **`Live Peek`** on desktop, open **`Reviewer Walkthrough Tools`**, and click **`+24h`** (and **`+6h`** if needed to reach the scheduled evening window).
- **In `Inbox`:**
  - Badge increments; **`A reminder you asked for`** arrives in **Delivered reminders** (distinct from **Upcoming scheduled reminders**).
  - Click **`Why this reminder?`** to show the non-intrusive explanation, then click **`Open activity`**.
- **In `Activities`:** Click **`Mark Complete`** (or **`Complete now`**).
- **Back in `Inbox`:** Click **`Helpful`**.
- **In `Behind the Nudge → Insights`:** Point out dynamically updated **`Notifications delivered`**, **`Helpfulness among respondents`** (with exact numerator/denominator), and **`Strategy Comparison`** showing non-causal simulation metrics and `Unknown` counterfactual reactions.

### 5. Pre-Delivery Cancellation When You Complete Early (2:45 – 3:10)
- **In `My Space → Talk`:** Submit `Please remind me to journal tomorrow evening.`
- **In `My Space → Activities`:** Immediately complete **`Short reflection`** (`Start Short reflection` → `Mark Complete`) before advancing time.
- **Expected Outcome:** Banner confirms `"ATTUNE cancelled the pending reminder since you've already completed this activity."`, and **`Support Opportunities`** shows the reminder status updated to **`Reminder cancelled`**.

### 6. The Unspoken Moment & Preference Autonomy (3:10 – 3:45)
- **In `My Space → Talk`:**
  - Type any private sentence into the composer without clicking **Send**.
  - Click **`Clear Draft`** — emphasize that clearing stays completely silent (zero pop-ups, zero events, zero API requests).
  - Point out `"Your words stay yours until you choose to share them."`
  - Click **`I don't know what to say`** or **`Take a quiet moment`** to demonstrate zero-typing support options.
- **In `My Space → You`:**
  - Switch preferred window to **`Morning (9 AM – 12 PM)`**, toggle **`Pause optional reminders`** or turn off **`Check-in reminder`**, showing immediate confirmation and revalidation across the app.
