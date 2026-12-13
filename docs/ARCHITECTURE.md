# ATTUNE — System Architecture

## 1. End-to-End Orchestration Pipeline

```text
Permitted Events (submitted conversations, activity logs, consent, preferences, feedback)
  │
  ▼
[Context Observer]              (src/engine/contextObserver.ts)
  │  ├─ invokes SemanticExtractor interface (src/engine/semanticExtractor.ts)
  │  └─ outputs explicit & non-diagnostic implicit ContextSignals with provenance
  ▼
[Support Opportunity Detector]  (src/engine/opportunityDetector.ts)
  │  └─ emits deduplicated SupportOpportunity candidates
  ▼
[Consent & Safety Governor]     (src/engine/consentGovernor.ts)
  │  └─ enforces hard policy constraints (consent, pause, safety exclusion, quiet hours, completion)
  ▼
[Relevance & Attention Budget]  (src/engine/relevanceScorer.ts, attentionBudget.ts)
  │  └─ dynamically scores candidates & selects highest-priority within caps
  ▼
[Opportunity Scheduling]        (src/engine/scheduler.ts)
  │  └─ assigns eligible slot respecting preferred windows, quiet hours & cooldowns
  ▼
[Pre-delivery Revalidation]     (src/engine/deliveryRevalidator.ts)
  │  └─ re-checks latest consent, activities, quiet hours, expiry & competition at delivery time
  ▼
[Validated Support Decision]    (SEND / SCHEDULE / DEFER / SUPPRESS / CANCEL / EXPIRE / ABSTAIN)
  │
  ▼
[Feedback & Preference Updates] (src/engine/feedbackProcessor.ts)
```

## 2. Separation of Semantic Interpretation and Policy Enforcement

- **Semantic layer (`SemanticExtractor`):** Accepts submitted `ConversationEvent` items and returns structured context items with `supportingEventId`, `evidenceExcerpt`, `isExplicit`, and `uncertainty`. It **cannot** authorize a notification.
- **Deterministic policy layer (`consentGovernor.ts`, `attentionBudget.ts`, `deliveryRevalidator.ts`):** Pure, side-effect-free TypeScript functions enforce consent, quiet hours, cooldowns, rolling limits, and safety exclusions regardless of relevance score.

## 3. Privacy Boundary Architecture

Protected information (`unsentDraft`, `draftText`, `deletedDraft`, `keystrokes`, `clipboardContent`) exists **only** inside transient UI component state (`useState` in `UnspokenMomentPanel.tsx`). `privacyGuard.ts` verifies that no protected keys enter `ConversationEvent` or `SimulationState`.

## 4. Local Baseline vs. Future Server-Side LLM Integration

`LocalBaselineSemanticExtractor` implements `SemanticExtractor` using explicit pattern rules so Phase 1 runs deterministically with zero API credentials. A future phase can add a server-side LLM adapter implementing `SemanticExtractor` behind an API boundary without altering downstream policy modules.
