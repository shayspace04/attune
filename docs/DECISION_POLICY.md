# ATTUNE — Decision Policy & Scoring Specification

## 1. Supported Decision Actions

- `SEND` — Deliver validated notification (`DELIVERED`)
- `SCHEDULE` — Queue opportunity for an eligible future window (`SCHEDULED`)
- `DEFER` — Postpone evaluation/delivery due to quiet hours, cooldown, or higher-priority competition (`DEFERRED`)
- `SUPPRESS` — Decline interruption due to policy constraint, space request, budget limit, or reprioritisation (`SUPPRESSED`)
- `CANCEL` — Terminate a previously scheduled opportunity after consent withdrawal, activity completion, or category opt-out (`CANCELLED`)
- `EXPIRE` — Close stale opportunity whose expiry timestamp passed (`EXPIRED`)
- `ABSTAIN` — Intentional silence when evidence is insufficient or permissions are disabled (`SUPPRESSED` / no notification)

## 2. Deterministic Governance Precedence

Governance checks run before and override any relevance score:
1. Opportunity expiration (`evaluatedAt >= expiresAt` → `EXPIRE`)
2. Safety-sensitive context exclusion (`safety_sensitive_context` → exclude ordinary engagement nudges)
3. Notification consent withdrawn (`!notificationConsent` → `CANCEL` / `SUPPRESS`)
4. Notifications disabled (`!notificationsEnabled` → `CANCEL` / `ABSTAIN`)
5. Context observation consent disabled (`!contextObservationConsent` for optional nudges → `CANCEL` / `ABSTAIN`)
6. Optional nudges paused (`optionalNudgesPaused` or `pausedUntil > evaluatedAt`) or explicit space request → `CANCEL` / `SUPPRESS`
7. Category disabled (`disabledCategories` contains `opportunity.category`) → `CANCEL` / `SUPPRESS`
8. Matching activity already completed since creation → `CANCEL`
9. Insufficient evidence or high-uncertainty implicit signals without explicit backing → `ABSTAIN`
10. Quiet hours active (supporting midnight-crossing windows such as `22:00` to `07:00`) → `DEFER` or `EXPIRE`

## 3. Dynamic Relevance Scoring Formula (Prototype Assumptions)

> **Disclaimer:** All weights, caps, and thresholds below are configurable **prototype defaults** for exploratory simulation and are **not clinically validated parameters**.

```text
positive = 0.28 * goalAlignment
         + 0.25 * explicitPreferenceAlignment
         + 0.17 * evidenceRecency
         + 0.15 * priorHelpfulness
         + 0.15 * timingSuitability

penalty  = 0.25 * notificationFatigue
         + 0.20 * contextUncertainty

relevanceScore = clamp(positive - penalty, 0, 1)
minRelevanceThreshold = 0.38
```

Explicit negative feedback (`not_helpful`, `disable_category`) sets `priorHelpfulness = 0.05`, overriding any historical positive engagement.

## 4. Attention Budget Defaults (Prototype Assumptions)

- Maximum optional nudges per day: `1`
- Maximum optional nudges per rolling 7 days: `3`
- Minimum cooldown between optional nudges: `24 hours`
- Dismissal fatigue tightening: when recent dismissals (`>= 2` in 7 days), `remind_less` / `not_now` (`>= 2`), or `lowPressureMode` is active, rolling 7-day cap tightens by 1 (floor `1`) and cooldown increases to `48 hours`.
- Explicitly requested reminders (`requested_reminder`) and `essential_care` are separated from optional engagement budgets while still respecting consent, quiet hours, and completion cancellation.
