# ATTUNE — Decision Policy & Scoring Specification

## 1. Supported Decision Actions

- `SEND` — Deliver validated notification (`DELIVERED`)
- `SCHEDULE` — Queue opportunity for an eligible future window (`SCHEDULED`)
- `DEFER` — Postpone evaluation/delivery due to local quiet hours, temporary schedule conflict, cooldown, or competition (`DEFERRED`, storing the checkpoint in `nextEvaluationAt` while keeping `scheduledFor = null`)
- `SUPPRESS` — Decline interruption due to policy constraint, space request, superseded preference, budget limit, or reprioritisation (`SUPPRESSED`)
- `CANCEL` — Terminate a previously scheduled opportunity after consent withdrawal, preference supersession, activity completion, or category opt-out (`CANCELLED`)
- `EXPIRE` — Close stale opportunity whose expiry timestamp passed (`EXPIRED`)
- `ABSTAIN` — Intentional silence when evidence is insufficient, tentative/hypothetical (`requiresUserConfirmation`), contradictory, permissions are disabled, or timing requires user clarification (`AWAITING_CLARIFICATION`)

## 2. Deterministic Governance Precedence

Governance checks run before and override any relevance score or semantic extraction:
1. Opportunity expiration (`evaluatedAt >= expiresAt` → `EXPIRE`)
2. Safety-sensitive context exclusion (`safety_sensitive_context` → exclude ordinary engagement nudges)
3. Notification consent withdrawn (`!notificationConsent` → `CANCEL` / `SUPPRESS`)
4. Notifications disabled (`!notificationsEnabled` → `CANCEL` / `ABSTAIN`)
5. Context observation consent disabled (`!contextObservationConsent` for optional nudges → `CANCEL` / `ABSTAIN`)
6. Reconciled preference supersession / discontinuation (`PREFERENCE_SUPERSEDED`) and simultaneous contradictions (`CONTRADICTORY_CONTEXT` → `CANCEL` / `ABSTAIN`)
7. Optional nudges paused or explicit space request (`EXPLICIT_SPACE_REQUESTED`)
8. Category disabled (`CATEGORY_DISABLED`)
9. Matching activity already completed via `ActivityEvent` or same-day submitted conversation (`ACTIVITY_ALREADY_COMPLETED` → `CANCEL`)
10. Insufficient evidence or unconfirmed tentative/passive signals (`REQUIRES_USER_CONFIRMATION` / `INSUFFICIENT_EVIDENCE` → `ABSTAIN`)
11. Temporal clarification checks (`AMBIGUOUS_TIMING_CLARIFICATION`, `REQUESTED_TIME_PAST` → `AWAITING_CLARIFICATION` without inventing delivery times)
12. Temporary schedule conflict (`SCHEDULE_CONFLICT_DEFERRED` → `DEFER` when target time precedes conflict boundary)
13. Local IANA timezone quiet hours evaluated against **target delivery time** (`scheduledFor` / `requestedFor` / future `earliestEligibleAt`), not request time (`evaluatedAt`):
    - An explicit `requestedFor` falling inside quiet hours transitions to `AWAITING_CLARIFICATION` (`REQUESTED_TIME_IN_QUIET_HOURS`) rather than silently substituting a morning slot.
    - Future eligible requests made during quiet hours (e.g., requesting 7 PM at midnight) preserve `requestedFor` and schedule for 7 PM.
    - Optional nudges or immediate requests falling in quiet hours `DEFER` with `nextEvaluationAt = nextQuietHoursEndIso` and `scheduledFor = null`.

## 3. Dynamic Relevance Scoring Formula (Prototype Assumptions)

> **Disclaimer:** All weights, uncertainty levels, caps, and thresholds below are configurable **prototype defaults** for exploratory simulation and are **not clinically validated parameters**.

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

- Maximum optional nudges per local calendar day (`user.timezone`): `1`
- Maximum optional nudges per rolling 7 days: `3`
- Minimum cooldown between optional nudges: `24 hours` (`48 hours` after dismissal fatigue)
- Explicitly requested reminders (`requested_reminder`) and `essential_care` are separated from optional engagement budgets while still respecting consent, preference supersession, local quiet hours, and completion cancellation.
