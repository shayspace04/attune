# ATTUNE — Product Assumptions & Limitations

All scoring parameters, heuristic indicators, and default boundaries in ATTUNE are **exploratory prototype assumptions**, not clinically validated or empirically calibrated standards.

## 1. Core Submission Assumptions

1. **Synthetic users only:** All user profiles, event histories, conversations, notifications, and feedback records in the prototype represent fictional demonstration scenarios (`Mira`, `Noah`, `Priya`, `Sam`, `Elena`, `Arjun`, `Maya`, `Leo`, plus `Theo` & `Sam` Little Moments play comparison profiles) or reviewer-entered synthetic sessions. Never submit real sensitive personal or mental-health data.
2. **Independence from Wysa:** Wysa's proprietary notification systems, clinical safety protocols, and backend data architecture are not accessible. ATTUNE is an independent architectural exploration and does not imply affiliation with Wysa or claim that similar orchestration is absent from Wysa's product.
3. **Orchestration focus:** ATTUNE explores a bounded product architecture separating semantic context interpretation from deterministic consent, budget, timing, and lifecycle governance.
4. **Explicit user control over permissions:** Notification consent is never preselected (`false` by default in onboarding). Users can disable reminders, toggle categories, set quiet hours, shift preferred hours, reduce cadence, or pause optional nudges at any time.
5. **No clinical inference or diagnosis:** Observable inactivity, unfinished exercises, boredom, session cadence, play duration, and submitted conversation patterns never establish loneliness, psychological conditions, emotional distress, or clinical diagnosis. Inactivity is treated explicitly as ambiguous, and **Little Moments** is strictly an optional wellbeing play break—never a treatment for loneliness or a substitute for human relationships.
6. **Unreviewed prototype copy:** All notification templates (`src/data/templates.ts`, including Little Moments play invitations in `nudgeComposer.ts`) and activity/game prompts (`src/components/myspace/ActivitiesScreen.tsx`, `LittleMomentsGames.tsx`) are illustrative placeholders only and have not received editorial, clinical, or safety review prior to any production use.
7. **Unvalidated weights and frequency caps:** Relevance scoring weights and prototype optional frequency caps (`maxOptionalPerDay = 1`, `maxOptionalRolling7Days = 3`, `cooldownHours = 24h`, tightened to `48h` and `2/wk` after dismissal fatigue) are configurable prototype assumptions.
8. **Simulated clock & delivery:** Notification delivery occurs strictly into a simulated in-app inbox controlled by a simulation clock (`clockIso`) for demonstration replayability rather than actual mobile operating-system push services.
9. **Imperfect AI interpretation bounded by policy:** Live semantic extraction (`openai/gpt-oss-120b` via OpenAI-compatible server endpoint) may misclassify subtle phrasing, fail, or rate-limit; therefore schema validation, evidence grounding, abstention, fallback to limited local pattern matching, and deterministic consent/safety checks always constrain output.
10. **Non-generalizability of synthetic outcomes:** Simulation metrics, strategy comparisons, and feedback tallies verify software mechanics only and cannot prove real-world user helpfulness, engagement lift, retention improvement, or clinical effectiveness.

## 2. Prototype Configuration Reference

| Parameter | Default Value | Status |
|---|---|---|
| `goalAlignment` | `0.28` | Prototype assumption |
| `explicitPreferenceAlignment` | `0.25` | Prototype assumption |
| `evidenceRecency` | `0.17` | Prototype assumption |
| `priorHelpfulness` | `0.15` | Prototype assumption |
| `timingSuitability` | `0.15` | Prototype assumption |
| `notificationFatiguePenalty` | `0.25` | Prototype assumption |
| `contextUncertaintyPenalty` | `0.20` | Prototype assumption |
| `minRelevanceThreshold` | `0.38` | Prototype assumption |
| `maxOptionalPerDay` | `1` | Prototype default |
| `maxOptionalRolling7Days` | `3` (tightened after dismissals) | Prototype default |
| `cooldownHours` | `24h` (`48h` after dismissals) | Prototype default |

## 3. Timezone & Daylight-Saving Handling

- Windows, quiet hours (including overnight intervals such as 10 PM – 7 AM), daily limits, and scheduled deliveries evaluate in each user's configured IANA timezone via `Intl.DateTimeFormat`. Ambiguous repeated local hours on DST fall-back advance conservatively past quiet hours.
