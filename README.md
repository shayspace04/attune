# ATTUNE

**Support that listens before it acts.**

ATTUNE is an independent Phase 1 product prototype for **Problem 2 — Personalised Nudges** (Wysa Product & Insights Intern recruitment assignment), exploring context-aware support intelligence and notification orchestration between conversations.

> **Disclaimer:** ATTUNE is an independent prototype using synthetic demonstration data exclusively. It does not imply affiliation with Wysa, access to proprietary Wysa systems, or that the explored capabilities are absent from Wysa's existing product. All scoring weights and frequency caps are prototype assumptions, not clinically validated parameters.

---

## Core Architecture

```text
Permitted Events
  → Context Observer (src/engine/contextObserver.ts)
  → Support Opportunity Detector (src/engine/opportunityDetector.ts)
  → Consent & Safety Governor (src/engine/consentGovernor.ts)
  → Relevance & Attention Budget (src/engine/relevanceScorer.ts, attentionBudget.ts)
  → Opportunity Scheduling (src/engine/scheduler.ts)
  → Pre-delivery Revalidation (src/engine/deliveryRevalidator.ts)
  → Validated Decision (SEND / SCHEDULE / DEFER / SUPPRESS / CANCEL / EXPIRE / ABSTAIN)
  → Adaptive Feedback (src/engine/feedbackProcessor.ts)
```

## Scripts

```bash
npm install
npm run typecheck   # Strict TypeScript check across src/ and tests/
npm test            # Run Vitest unit + property-based test suite
npm run build       # TypeScript check + Vite production bundle
npm run dev         # Start local Phase 1 development playground
```

## Documentation

- [Product Brief](docs/PRODUCT_BRIEF.md)
- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Decision Policy & Scoring](docs/DECISION_POLICY.md)
- [Privacy and Safety](docs/PRIVACY_AND_SAFETY.md)
- [Assumptions & Limitations](docs/ASSUMPTIONS.md)
- [Test Plan](docs/TEST_PLAN.md)
- [Decision Log](docs/DECISION_LOG.md)
