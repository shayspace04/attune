# ATTUNE — Phase 1 & Phase 2 Test Plan

## 1. Automated Verification Suites

| Suite File | Environment | Focus |
|---|---|---|
| `tests/decisionEngine.test.ts` | `node` | 20 Phase 1 core decision engine, governance, lifecycle, feedback & privacy-guard tests |
| `tests/invariants.property.test.ts` | `node` | 3 `fast-check` property-based invariants (consent/disabled never deliver, quiet hours never deliver, privacy & copy safety) |
| `tests/semanticAndReconciliation.test.ts` | `node` | 13 Phase 2 tests: schema validation, verbatim evidence grounding, mocked LLM failure/fallback modes, data minimization, prompt injection, 10+ semantic intent classes & paraphrases, sequential preference reconciliation, simultaneous contradiction abstention |
| `tests/timezoneScheduling.test.ts` | `node` | 4 Phase 2 tests: IANA timezone quiet hours & daily rollups, cross-timezone differentiation, user timezone change revalidation, DST spring-forward & fall-back transitions |
| `tests/privacyBrowser.test.tsx` | `jsdom` | 3 Phase 2 browser/DOM tests: typing without submitting, clearing unsent draft (no opportunity, no `fetch`, no `localStorage`, no console logs), reload non-restoration, explicit submission, and independent low-pressure alternatives |

## 2. Mock Disclosure Policy

- All LLM HTTP tests in `tests/semanticAndReconciliation.test.ts` use mocked `fetch` implementations to deterministically validate error handling, schema checking, and grounding.
- Mocked tests do **not** claim live third-party LLM accuracy; live provider verification requires configured server-side credentials.
