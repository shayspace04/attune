# ATTUNE — Phase 1, 2 & 3 Test Plan

## 1. Automated Verification Suites

| Suite File | Environment | Focus |
|---|---|---|
| `tests/decisionEngine.test.ts` | `node` | 20 Phase 1 core decision engine, governance, lifecycle, feedback & privacy-guard tests |
| `tests/invariants.property.test.ts` | `node` | 3 `fast-check` property-based invariants (consent/disabled never deliver, quiet hours never deliver, privacy & copy safety) |
| `tests/semanticAndReconciliation.test.ts` | `node` | 13 Phase 2 tests: schema validation, verbatim evidence grounding, mocked LLM failure/fallback modes, data minimization, prompt injection, 10+ semantic intent classes & paraphrases, sequential preference reconciliation, simultaneous contradiction abstention |
| `tests/timezoneScheduling.test.ts` | `node` | 4 Phase 2 tests: IANA timezone quiet hours & daily rollups, cross-timezone differentiation, user timezone change revalidation, DST spring-forward & fall-back transitions |
| `tests/phase3Engines.test.ts` | `node` | 5 Phase 3 tests: 8 seeded scenario replays (A–H), computed product analytics, 3-strategy runtime comparison, endpoint rate/size limits (429/413), and unseen custom user journey with single-variable outcome divergence |
| `tests/phase4Audit.test.ts` | `node` | 4 Phase 4 audit tests: multi-activity extraction, fewer-reminders/consent-withdrawal phrasing, scenario determinism & imported-history separation, metric separation & double-count prevention, strategy fairness |
| `tests/privacyBrowser.test.tsx` | `jsdom` | 3 Phase 2 DOM privacy tests: typing without submitting, clearing unsent draft, reload non-restoration, and independent low-pressure alternatives |
| `tests/e2e/attune.spec.ts` | `Chromium` (Playwright) | 2 comprehensive real-browser end-to-end suites covering all 20 required scenarios: seeded playback, custom user creation, unfamiliar conversation submission, signal extraction, opportunity lifecycle, time advancement, revalidation delivery, activity-completion cancellation, consent withdrawal, preference opt-out, feedback → analytics updates, unsent draft network/LocalStorage privacy, page reload persistence, 390px mobile responsiveness, simulated API failure fallback, and concurrent extraction ordering |

## 2. Mock & Browser Verification Honesty Policy

- `tests/privacyBrowser.test.tsx` runs in `jsdom` and is distinct from real-browser verification.
- `tests/e2e/attune.spec.ts` executes in real headless Chromium via Playwright against the live Vite dev server and `/api/extract-context` middleware.
- LLM unit tests in `tests/semanticAndReconciliation.test.ts` and simulated API failure/concurrency routes in `tests/e2e/attune.spec.ts` use mocks/route interception; they do **not** claim live third-party LLM verification when `LLM_API_KEY` is unconfigured.
