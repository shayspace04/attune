# ATTUNE — Product Decisions & Analytics Guide (Reviewer Overview)

This guide explains ATTUNE's core product and measurement decisions in plain language.

---

## 1. Key Product Decisions

### Why is inactivity ambiguous?
In typical engagement apps, silence is treated as churn risk and triggers a re-engagement push. In mental-health support, a quiet period can mean someone is feeling steadier, taking an intentional break, feeling overloaded by notifications, or shifting their routine. Treating inactivity as proof of distress risks sending intrusive nudges at the wrong moment.

### Why does a signal not automatically justify a notification?
Noticing that a user mentioned journaling or left an exercise unfinished is an observation—not permission to interrupt. Every signal passes through deterministic consent checks, safety exclusions, quiet hours, and the user's attention budget before any interruption is authorised.

### Why do support opportunities expire?
An evening wind-down suggestion created on Tuesday loses relevance by Thursday. Expiring stale opportunities prevents the system from delivering out-of-date reminders long after the moment has passed.

### Why are scheduled notifications revalidated before delivery?
Circumstances change between scheduling and delivery: a user may complete the activity independently, toggle quiet hours, withdraw consent, or request space. Pre-delivery revalidation checks the latest state right before sending and cancels or defers when appropriate.

### Why do user preferences override engagement objectives?
In a wellbeing product, user trust and autonomy outweigh short-term open rates. If a user asks for fewer reminders, opts out of a category, or withdraws consent, ATTUNE enforces those boundaries immediately—even if a relevance score looks high.

### Why was unsent-message analysis rejected?
Analysing half-typed or deleted chat drafts turns a private space into surveillance and penalises hesitation. ATTUNE isolates unsent drafts strictly in transient input state and instead offers **The Unspoken Moment**—four permanently available, non-typing options (*Choose how I'm feeling*, *Try a quiet activity*, *Take a moment*, *Continue later*).

### Why does notification helpfulness matter more than click-through rate alone?
A notification can earn a tap out of habit or obligation while leaving the user annoyed. Separating explicit helpfulness feedback (`Helpful` vs. `Not helpful`), dismissal rates, and opt-out rates reveals whether interruptions actually felt supportive.

### What assumptions would require real-world validation?
All scoring weights (`0.28` goal alignment, `0.25` explicit preference alignment, etc.), uncertainty heuristics, and default optional budgets (`1/day`, `3/7 days`, `24h` cooldown) are exploratory prototype assumptions. Production use would require clinical/editorial copy review, IRB/ethics-approved user research, and longitudinal field evaluation.

---

## 2. ATTUNE vs. Publicly Documented Wysa Capabilities

- **Publicly documented context:** Wysa is a conversational mental-health support platform offering AI-guided wellbeing conversations, self-care exercises, and structured tools.
- **ATTUNE's scope:** ATTUNE is an independent portfolio prototype exploring *between-conversation notification orchestration* (explicit vs. implicit signal separation, support opportunity lifecycles, attention budgets, and unsent-draft privacy).
- **Important note:** ATTUNE does **not** claim affiliation with Wysa, does **not** use proprietary Wysa data, and does **not** claim that any capability explored here is absent from Wysa's existing product.

---

## 3. Product Analytics Definitions (`src/engine/analyticsEngine.ts`)

| Metric | Numerator | Denominator | Inclusion / Exclusion | Empty-State Behaviour |
|---|---|---|---|---|
| **ATTUNE Delivered Notifications** | `notificationEvents` with `origin !== 'imported_history'` and `outcome !== 'cancelled_before_delivery'` | N/A (count) | Excludes pre-existing imported historical notifications and pre-delivery cancellations | `0` |
| **Imported Historical Notifications** | `notificationEvents` with `origin === 'imported_history'` | N/A (count) | Pre-seeded background history only | `0` |
| **Helpful per 100 Delivered** | `(unique helpful feedback count / ATTUNE delivered notifications) × 100` | `ATTUNE delivered notifications` | Deduplicated per `(opportunityId, type)`; excludes imported history | `"Insufficient data"` (`null`) when `0` delivered or `0` feedback |
| **Helpfulness (Respondents)** | `unique helpful feedback count` | `unique helpful + unique not_helpful feedback count` | Measures polarity strictly among explicit helpful/unhelpful responses | `"Insufficient data"` (`null`) when `0` polarity responses |
| **Feedback Response Rate** | Distinct delivered opportunities receiving feedback (capped at delivered count) | `ATTUNE delivered notifications` | Prevents >100% inflation from repeated taps | `"Insufficient data"` (`null`) when `0` delivered or `0` feedback |
| **Dismissal Rate** | Dismissed ATTUNE-delivered notifications | `ATTUNE delivered notifications` | Excludes imported historical dismissals | `"Insufficient data"` (`null`) when `0` delivered |
| **Activity Completion After Delivery** | `exercise_completed` / `quiet_activity_used` within `0–24h` after an ATTUNE delivery | N/A (count) | Strictly observational co-occurrence; never implies causation | `0` |
| **Attention Budget Violations** | Delivered optional notifications exceeding daily, 7-day rolling, or cooldown limits | N/A (count) | Optional nudges only (`isOptionalNudge === true`) | `0` |
