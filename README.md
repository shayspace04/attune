# ATTUNE

**Support that listens before it acts.**

ATTUNE is an independent Phase 2 product prototype for **Problem 2 — Personalised Nudges** (Wysa Product & Insights Intern recruitment assignment), exploring context-aware support intelligence, semantic context reconciliation, IANA timezone scheduling, and strict privacy boundaries between conversations.

> **Disclaimer:** ATTUNE is an independent prototype using synthetic demonstration data exclusively. It does not imply affiliation with Wysa, access to proprietary Wysa systems, or that the explored capabilities are absent from Wysa's existing product. All scoring weights, uncertainty heuristics, and frequency caps are prototype assumptions, not clinically validated parameters.

---

## Core Architecture

```text
Permitted Submitted Events
  → Semantic Extraction (Server LLM Adapter or Local Baseline)
  → Schema & Evidence Grounding Validator
  → Context Observer & Chronological Reconciliation
  → Support Opportunity Detector
  → Deterministic Consent & Safety Governor
  → Relevance & Attention Budget Evaluation (Timezone-aware)
  → Opportunity Scheduling & Pre-delivery Revalidation
  → Validated Support Decision (SEND / SCHEDULE / DEFER / SUPPRESS / CANCEL / EXPIRE / ABSTAIN)
  → Adaptive Feedback & Preference Updates
```

## Scripts

```bash
npm install
npm run lint        # Run oxlint across src/, api/, and tests/
npm run typecheck   # Strict TypeScript check across app, server/api, and tests
npm test            # Run Vitest unit, semantic, timezone, property & DOM privacy tests
npm run build       # TypeScript check + Vite production bundle
npm run dev         # Start local Phase 2 playground + /api/extract-context dev middleware
```

## Optional Server-Side LLM Configuration

See `.env.example` for optional `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL` server-side variables. When unset, ATTUNE runs transparently in limited local baseline mode with zero credentials.

## Documentation

- [Product Brief](docs/PRODUCT_BRIEF.md)
- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Semantic Intelligence](docs/SEMANTIC_INTELLIGENCE.md)
- [AI Usage & Validation](docs/AI_USAGE_AND_VALIDATION.md)
- [Decision Policy & Scoring](docs/DECISION_POLICY.md)
- [Privacy and Safety](docs/PRIVACY_AND_SAFETY.md)
- [Assumptions & Limitations](docs/ASSUMPTIONS.md)
- [Test Plan](docs/TEST_PLAN.md)
- [Decision Log](docs/DECISION_LOG.md)
