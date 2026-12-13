# ATTUNE

**Support that listens before it acts.**

ATTUNE is an independent product prototype for **Problem 2 — Personalised Nudges** (Wysa Product & Insights Intern recruitment assignment), exploring context-aware support intelligence, semantic context reconciliation, IANA timezone scheduling, and strict privacy boundaries between conversations.

> **Disclaimer:** ATTUNE is an independent prototype using synthetic demonstration data exclusively. It does not imply affiliation with Wysa, access to proprietary Wysa systems, or that the explored capabilities are absent from Wysa's existing product. All scoring weights, uncertainty heuristics, and frequency caps are prototype assumptions, not clinically validated parameters.

---

## Five Workspaces

1. **Journey Studio** *(Primary reviewer entry point)*: 8 seeded synthetic scenarios (7–21 days of raw events replayed dynamically), chronological playback (`Play` / `Pause` / `Next Event` / `Reset`), arbitrary user creation, simulated user clock & DST/timezone controls.
2. **Experience**: Simulated mobile-style application view, conversation history, *The Unspoken Moment* transient composer + 4 low-pressure alternatives, consent/preference toggles, and simulated notification inbox with persistent feedback controls.
3. **Support Intelligence**: Full Support Opportunity lifecycle inspection (`DETECTED → VALIDATED → SCHEDULED / DEFERRED / DELIVERED / SUPPRESSED / CANCELLED / EXPIRED`), evidence provenance, relevance breakdowns, and decision histories.
4. **Decisions**: Explainable governance checks, semantic extraction mode transparency (`llm_live`, `local_baseline`, `local_fallback`, `abstained`), context reconciliation, attention budget, and rejected alternatives.
5. **Insights**: Live computed product analytics from recorded synthetic events, 3-strategy runtime comparison (`Generic Scheduled` vs. `Behaviour-Based` vs. `ATTUNE`), and prototype assumptions/trade-offs.

## Scripts

```bash
npm install
npm run lint        # Run oxlint across src/, api/, and tests/
npm run typecheck   # Strict TypeScript check across app, server/api, and tests
npm test            # Run Vitest unit, semantic, timezone, property & DOM privacy tests
npm run test:e2e    # Run Playwright real-browser Chromium end-to-end tests
npm run build       # TypeScript check + Vite production bundle
npm run dev         # Start local Phase 3 app + /api/extract-context dev middleware
```

## Documentation

- [Product Brief](docs/PRODUCT_BRIEF.md)
- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [Product Decisions & Analytics Guide](docs/PRODUCT_DECISIONS_GUIDE.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Semantic Intelligence](docs/SEMANTIC_INTELLIGENCE.md)
- [AI Usage & Validation](docs/AI_USAGE_AND_VALIDATION.md)
- [Decision Policy & Scoring](docs/DECISION_POLICY.md)
- [Privacy and Safety](docs/PRIVACY_AND_SAFETY.md)
- [Assumptions & Limitations](docs/ASSUMPTIONS.md)
- [Test Plan](docs/TEST_PLAN.md)
- [Decision Log](docs/DECISION_LOG.md)
