# ATTUNE — Prototype Assumptions & Limitations

All parameters, heuristic uncertainty values, and baseline behaviours listed below are **prototype assumptions** for exploratory simulation and are **not clinically validated**.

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
| Semantic `uncertaintyLevel` | `0.05–0.90` | Heuristic indicator only |

## 2. Semantic Extraction Limitations

- **Local Baseline (`LocalBaselineSemanticExtractor`):** Deterministic lexical & compositional pattern baseline. Cannot interpret arbitrary novel phrasing outside covered syntactic structures and returns `insufficient_evidence` when uncertain.
- **Server LLM Adapter (`extractWithOpenAiCompatibleAdapter`):** Requires server-side `LLM_API_KEY` (plus optional `LLM_BASE_URL` and `LLM_MODEL`). Falls back transparently to the local baseline if credentials are absent or provider/validation errors occur. Never claims live LLM verification from mocked tests.

## 3. Timezone & DST Handling

- Phase 2 evaluates all windows, quiet hours, and daily budgets in each user's configured IANA timezone via `Intl.DateTimeFormat`, handling midnight crossings, timezone shifts, and DST transitions. Local wall-clock ambiguity during the repeated 1-hour fall-back window resolves conservatively forward past quiet hours.

## 4. Relationship to Wysa

- ATTUNE is an independent prototype using synthetic data exclusively. It does not imply affiliation with Wysa or claim these capabilities are absent from Wysa's existing product.
