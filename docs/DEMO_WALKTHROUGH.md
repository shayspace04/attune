# ATTUNE — Video Demo Walkthrough (Aligned to Wysa Brief)

> **Assignment Question Answered:** How ATTUNE turns chats + engagement into relevant, timely notifications, differentiates a quiet user from a daily user, prevents annoyance, and measures helpfulness rather than just opens.
> **Disclaimer:** Synthetic demonstration profiles (`Mira`, `Noah`, `Priya`, `Maya`, etc.) and simulated notification delivery only.

---

## Pre-Recording Setup
1. Open `http://localhost:5173/`.
2. Confirm header/Talk displays **`Live AI understanding active`** (Groq `openai/gpt-oss-120b`) or clear limited local mode if offline.
3. If needed, go to **`You → Reset demo data`** so recording starts cleanly on the **ATTUNE** welcome screen.

---

## Verified Recording Sequence (~3.5 – 4 minutes)

### Part 1 — Welcome, Consent-First Onboarding & Consumer Space (0:00 – 0:45)
1. **Entry Screen (`ATTUNE — Support that listens before it acts.`):** Click **`Enter My Space`**.
2. **Onboarding Steps 1–4:** Enter a fictional name (e.g. `Nadia`), choose a timezone, optionally select **`Short reflection`**, pick reminder hours, and highlight Step 4 where **personalised reminders start unchecked by default** (opt-in only). Click **`Enter My Space`**.
3. **Calm Home Empty State:** Point out zero unsolicited push notifications on signup (`Nothing scheduled right now`).

### Part 2 — Chats + Engagement → Support Opportunity → Timing & Lock-Screen Copy (0:45 – 1:45)
4. Expand **`Reviewer Walkthrough Tools`** at bottom → select **`A. Consistent daily reflection`** (**Mira**) → collapse tools.
5. In **`Home`**, note Mira's recent activity (`Completed journaling`) and click **`Start a conversation`**.
6. In **`Talk`**, check **`Synthetic data only`** confirmation box, type an original message: `Could you remind me to journal tomorrow evening?`, and click **`Send`**.
7. Switch to **`Behind the Nudge → Support Opportunities`**: inspect **`Requested reminder — journal`** (`Scheduled`, local timezone timestamp, expandable **`Technical details & provenance`**).
8. Switch to **`Decisions`**: trace **`1. What changed?`** → **`2. What ATTUNE considered`** → **`3. What ATTUNE decided`** → **`4. Why`**, plus the **`Lock-Screen Preview`** (showing gentle optional phrasing with zero private conversation text).

### Part 3 — Pre-Delivery Revalidation, Simulated Delivery & Feedback Adaptation (1:45 – 2:30)
9. Switch to **`My Space`**, open **`Reviewer Walkthrough Tools`**, and click **`+24h`** (`+6h` if needed to reach window).
10. Open **`Inbox`**, click **`Why this reminder?`**, click **`Open activity`**, and complete it (`Mark Complete`).
11. Return to **`Inbox`** and click **`Helpful`**.
12. Return to **`Talk`**, submit `Please remind me to journal tomorrow evening.`, immediately open **`Activities`**, click **`Start Short reflection` → `Mark Complete`** before advancing time — point out the live cancellation notice (`ATTUNE cancelled the pending reminder since you've already completed this activity`).

### Part 4 — Daily User vs. Quiet User Comparison, Guardrail Metrics & Unspoken Moment (2:30 – 3:45)
13. Go to **`Behind the Nudge → Insights`**:
    - Show **1. Primary Value & Helpfulness** (`Helpful / 100 delivered`, respondents numerator/denominator, observational non-causal completion count), **2. Decision Quality** (delivered, withheld/cancelled/expired, duplicates prevented), and **3. Annoyance & Trust Guardrails** (`Dismissal rate`, `Fewer reminders`, `Opt-outs / pauses`, `0 privacy violations`).
    - Scroll to **Daily User vs. Quiet User Comparison (Runtime-Derived)**: compare **Mira** (daily), **Noah** (quiet 6d due to travel — no distress assumed), **Maya** (quiet + requested space → `Chose not to send`), and **Priya** (fatigue → suppressed).
    - Click **`Compare Equal 6d Inactivity`** and **`Noah asks for space`** to show live runtime differentiation under identical inactivity duration, then click **`Open Noah's Space`** cleanly if desired.
    - Review **5. Experimentation Plan & Strategy Comparison** (`Generic Scheduled` vs `Behaviour-Based` vs `ATTUNE` — highlighting `"Unknown (simulation only)"` counterfactuals).
14. Return to **`My Space → Talk`**: type a private draft without sending, click **`Clear Draft`** (zero pop-ups, zero network/storage trace), and click **`I don't know what to say`** or **`Take a quiet moment`** to conclude on **The Unspoken Moment**.
