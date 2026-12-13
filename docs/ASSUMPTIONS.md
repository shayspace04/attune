# ATTUNE — Prototype Assumptions & Limitations

All parameters and baseline behaviours listed below are **prototype assumptions** for Phase 1 exploration and have **not** been clinically validated.

## 1. Scoring & Budget Prototype Defaults

| Parameter | Default Value | Status |
|---|---|---|
| `goalAlignment` weight | `0.28` | Prototype assumption |
| `explicitPreferenceAlignment` weight | `0.25` | Prototype assumption |
| `evidenceRecency` weight | `0.17` | Prototype assumption |
| `priorHelpfulness` weight | `0.15` | Prototype assumption |
| `timingSuitability` weight | `0.15` | Prototype assumption |
| `notificationFatiguePenalty` | `0.25` | Prototype assumption |
| `contextUncertaintyPenalty` | `0.20` | Prototype assumption |
| `minRelevanceThreshold` | `0.38` | Prototype assumption |
| `maxOptionalPerDay` | `1` | Prototype default |
| `maxOptionalRolling7Days` | `3` | Prototype default |
| `cooldownHours` | `24h` (`48h` after dismissal fatigue) | Prototype default |
| Opportunity default expiry | `18h–48h` by category | Prototype default |

## 2. Semantic Extraction Baseline Limitations

- `LocalBaselineSemanticExtractor` uses deterministic regular-expression phrase matching.
- It **does not** provide general semantic understanding, sarcasm/negation resolution beyond explicit rules, or multilingual support.
- Ambiguous, nuanced, or unsupported statements intentionally return `insufficient_evidence` rather than guessing.

## 3. Timezone Simplification

- Phase 1 evaluates clock minutes from ISO timestamps deterministically so tests remain timezone-independent across developer machines; production deployments would evaluate in the user's verified IANA timezone.

## 4. Relationship to Wysa

- ATTUNE is an independent prototype exploring orchestration trade-offs using synthetic data only. It does not claim these capabilities are absent from Wysa's existing product.
