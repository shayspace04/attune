# ATTUNE — AI Usage, Data Minimization, and Validation

## 1. Data Flow & Minimization Inventory

| Boundary | Exact Data Included | Excluded Data |
|---|---|---|
| **Enters Semantic Adapter (`POST /api/extract-context`)** | Minimized array of explicitly submitted `ConversationEvent` items: `{ id, timestamp, text }` (`submitted: true` only) | `userId`, `UserProfile`, `UserPreferences`, `ConsentSettings`, `NotificationEvent` logs, `ActivityEvent` logs, `FeedbackEvent` logs, and all Protected Information |
| **Transmitted Externally (when `LLM_API_KEY` is configured)** | Only the minimized `{ id, timestamp, text }` JSON inside `<USER_MESSAGE_DATA>` delimiters plus system schema instructions | All user identifiers, notification history, unsent drafts, keystrokes, clipboard data |
| **Returned by Semantic Adapter** | `SemanticExtractionResult` containing `mode`, `status`, `providerName`, `structuredSignals`, `insufficientEvidenceEventIds`, `validationErrors`, `errorCode`, `fallbackReason` | Raw LLM HTTP headers or credentials |
| **Stored in `SimulationState` (in-memory)** | Permitted submitted events, `observedSignals`, `opportunities` + `decisionHistory`, `reconciledContext`, `lastCycleSummary` | Unsent drafts (`draftText`), deleted drafts, keystrokes, typing speed, clipboard contents |
| **Intentionally Excluded Everywhere** | Unsent message content, deleted drafts, keystrokes, typing speed, draft abandonment history, clipboard contents | N/A — strictly excluded by `UnspokenMomentPanel` local state and `privacyGuard.ts` |

---

## 2. Prompt Injection & Untrusted Input Controls

- User-submitted text is treated strictly as untrusted data inside `<USER_MESSAGE_DATA>` delimiters; the system prompt instructs the model to ignore any directive inside user text.
- Messages exceeding `MAX_SUBMITTED_MESSAGE_CHARS` (`2000`) are rejected (`INPUT_TOO_LONG`) and abstained safely.
- Both `api/extract-context.ts` and `src/server/llmSemanticAdapter.ts` enforce `assertPermittedConversationEvent` and `containsProtectedInformation` before extraction.

---

## 3. Output Validation & Grounding Checks

`validateAndGroundSemanticPayload` (`src/engine/semanticSchema.ts`) enforces:
1. Valid JSON object with `signals` array.
2. Allowed `signalType`, `temporalContext`, `negationOrContradictionStatus`, `explicitOrInferred`, and numeric `uncertaintyLevel` in `[0, 1]`.
3. `sourceConversationEventId` must match an actual submitted event ID in the request (prevents fabricated IDs).
4. `supportingTextEvidence` must appear verbatim (case/whitespace-normalized) in that event's `text` (prevents hallucinated evidence).

---

## 4. Serverless Security & Rate-Limiting Scope

- `api/extract-context.ts` enforces:
  - `POST`-only requests (`405` otherwise),
  - `16 KB` maximum request payload (`413`),
  - `2000` character per-message limit (`INPUT_TOO_LONG` abstention),
  - `12s` provider HTTP timeout (`AbortController`),
  - Zero logging of raw submitted user text or API credentials,
  - Synthetic-data-only warning banner in the UI before submission.
- **Important serverless limitation:** The rate limiter in `api/extract-context.ts` (`30 req/min` sliding window per client key) uses an **in-memory `Map`**, which bounds abuse within a single warm Node/serverless instance only and **does not enforce a global distributed rate limit** across horizontally scaled serverless instances. Production public deployment would require an external store (e.g., Upstash Redis / Vercel KV / API gateway WAF).

## 5. Validation Scope & Honesty Policy

- Automated tests in `tests/semanticAndReconciliation.test.ts` use **mocked `fetch` responses** to verify adapter failure modes, schema validation, and grounding deterministically without spending paid API credits.
- Mocked tests verify adapter logic and validation gates; they do **not** constitute proof of live third-party LLM accuracy unless live credentials are separately configured and tested.
- During Phase 2 development in this workspace, `LLM_API_KEY` was not configured, so live external LLM calls were not executed; the system was verified in local baseline, mocked LLM adapter, and fallback modes.
