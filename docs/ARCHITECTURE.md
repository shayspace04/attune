# ATTUNE — System Architecture

## 1. End-to-End Orchestration Pipeline

```text
Permitted Submitted Events (conversations, activity logs, consent, preferences, feedback)
  │
  ▼
[Semantic Extraction Layer]     (src/server/llmSemanticAdapter.ts, api/extract-context.ts, semanticExtractor.ts)
  │  ├─ schema validation & verbatim evidence grounding (src/engine/semanticSchema.ts)
  │  └─ transparent fallback to LocalBaselineSemanticExtractor on missing keys/errors
  ▼
[Context Observer & Reconciler] (src/engine/contextObserver.ts, contextReconciler.ts)
  │  └─ reconciles supersessions, conflicts, schedule changes & completions chronologically
  ▼
[Support Opportunity Detector]  (src/engine/opportunityDetector.ts)
  │  └─ emits deduplicated SupportOpportunity candidates from actionable signals only
  ▼
[Consent & Safety Governor]     (src/engine/consentGovernor.ts)
  │  └─ enforces hard policy constraints (consent, pause, superseded prefs, safety exclusion, IANA quiet hours)
  ▼
[Relevance & Attention Budget]  (src/engine/relevanceScorer.ts, attentionBudget.ts)
  │  └─ dynamically scores candidates & selects highest-priority within caps in user timezone
  ▼
[Opportunity Scheduling]        (src/engine/scheduler.ts)
  │  └─ assigns eligible slot in user's IANA timezone (DST-aware)
  ▼
[Pre-delivery Revalidation]     (src/engine/deliveryRevalidator.ts)
  │  └─ re-checks latest consent, activities, timezone/quiet hours, expiry & competition
  ▼
[Validated Support Decision]    (SEND / SCHEDULE / DEFER / SUPPRESS / CANCEL / EXPIRE / ABSTAIN)
```

## 2. Separation of Semantic Interpretation and Policy Enforcement

- **Semantic layer (`SemanticExtractor`, `api/extract-context.ts`):** Interprets explicitly submitted text into structured, schema-validated, evidence-grounded signals (`SemanticSignalExtraction`). It **never** authorises notifications.
- **Deterministic policy layer (`consentGovernor.ts`, `contextReconciler.ts`, `attentionBudget.ts`, `deliveryRevalidator.ts`):** Pure TypeScript policy enforcement overrides any semantic interpretation or relevance score.

## 3. Timezone-Aware Scheduling

All calendar-day rollups (`isSameCalendarDay`), quiet hours (`isWithinQuietHours`, `nextQuietHoursEndIso`), preferred windows, and semantic timing hints (`resolveTimingHintToEarliestIso`) evaluate UTC ISO timestamps in the user's configured IANA timezone (`user.timezone`) using `Intl.DateTimeFormat`, handling midnight crossings, timezone shifts, and Daylight Saving Time transitions.
