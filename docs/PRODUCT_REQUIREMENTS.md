# ATTUNE — Product Requirements (Phase 1)

## 1. Functional Requirements

| ID | Requirement | Phase 1 Status |
|---|---|---|
| FR-01 | Observe permitted explicit and implicit signals with provenance and uncertainty | Implemented in `src/engine/contextObserver.ts` |
| FR-02 | Provider-independent semantic extraction interface with local deterministic baseline | Implemented in `src/engine/semanticExtractor.ts` |
| FR-03 | Return `insufficient_evidence` when context is ambiguous or unsupported | Implemented in `LocalBaselineSemanticExtractor` |
| FR-04 | Maintain full Support Opportunity lifecycle with creation, eligibility, expiry, and decision history | Implemented in `src/engine/opportunityDetector.ts`, `scheduler.ts`, `deliveryRevalidator.ts` |
| FR-05 | Enforce deterministic Consent & Safety Governor ahead of any relevance scoring | Implemented in `src/engine/consentGovernor.ts` |
| FR-06 | Distinguish explicitly requested / essential notifications from optional engagement nudges | Implemented via `isOptionalNudge` flag |
| FR-07 | Calculate dynamic relevance scores using configurable prototype weights | Implemented in `src/engine/relevanceScorer.ts` |
| FR-08 | Arbitrate competing opportunities under daily/weekly attention budgets and cooldowns | Implemented in `src/engine/attentionBudget.ts` |
| FR-09 | Perform pre-delivery revalidation against latest state before sending | Implemented in `src/engine/deliveryRevalidator.ts` |
| FR-10 | Compose neutral, lock-screen-safe prototype notification copy | Implemented in `src/engine/nudgeComposer.ts` |
| FR-11 | Persist adaptive feedback and immediately update preferences/pending nudges | Implemented in `src/engine/feedbackProcessor.ts` |
| FR-12 | Provide "The Unspoken Moment" transient composer & low-pressure alternatives | Implemented in `src/components/UnspokenMomentPanel.tsx` |
| FR-13 | Provide minimal development playground for state/decision inspection | Implemented in `src/pages/PlaygroundPage.tsx` |

## 2. Non-Negotiable Constraints

- Zero persona-specific or scenario-specific hardcoded branches.
- Zero analysis, persistence, or telemetry on unsent drafts, deleted drafts, keystrokes, or clipboard content.
- Zero clinical crisis detection, diagnosis, or emergency intervention claims.
- Zero API credentials required or exposed in frontend code.
