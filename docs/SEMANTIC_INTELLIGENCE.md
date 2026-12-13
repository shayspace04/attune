# ATTUNE — Semantic Intelligence & Context Reconciliation

## 1. Role in the Architecture

Semantic intelligence in ATTUNE translates explicitly submitted synthetic conversations into structured, evidence-grounded signals:

```text
Submitted ConversationEvent(s)
  → Minimized Payload ({ id, timestamp, text })
  → SemanticExtractor (Server-side OpenAI-compatible LLM Adapter OR Local Baseline)
  → Schema & Evidence Grounding Validator (src/engine/semanticSchema.ts)
  → Context Reconciliation (src/engine/contextReconciler.ts)
  → Consent & Safety Governor (src/engine/consentGovernor.ts)
```

**Core boundary:** The semantic layer interprets submitted context only. It **never** decides whether to send a notification and **cannot** override deterministic consent, quiet-hours, safety-exclusion, or attention-budget policies.

---

## 2. Provider-Independent Adapter & Modes

- **Server-side OpenAI-compatible adapter (`src/server/llmSemanticAdapter.ts` & `api/extract-context.ts`):**
  - Configured strictly via server-side environment variables: `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL`.
  - Never exposed in browser bundles (`VITE_` prefixes are prohibited for credentials).
  - Returns `mode: 'llm_live'` only when a real provider call succeeds and passes strict schema + verbatim source-text grounding validation.
- **Limited Local Baseline (`LocalBaselineSemanticExtractor` in `src/engine/semanticExtractor.ts`):**
  - Uses deterministic lexical/compositional pattern rules (`mode: 'local_baseline'`).
  - Operates with zero external API keys.
- **Transparent Fallback (`mode: 'local_fallback'`):**
  - When credentials are missing (`MISSING_CREDENTIALS`) or a provider call fails (`INVALID_CREDENTIALS`, `NETWORK_ERROR`, `TIMEOUT`, `RATE_LIMITED`, `INVALID_JSON`, `SCHEMA_VALIDATION_FAILED`, `HALLUCINATED_EVIDENCE`), ATTUNE falls back transparently to the limited local baseline (or abstains for `INPUT_TOO_LONG`) and exposes `errorCode` + `fallbackReason` in the UI and state summary. Fallback outputs are never disguised as LLM results.

---

## 3. Structured Extraction Schema (`SemanticSignalExtraction`)

Every validated signal includes:
- `signalId`, `sourceConversationEventId`
- `signalType` (`requested_reminder`, `user_goal`, `preferred_activity`, `activity_interest`, `schedule_conflict`, `stop_reminders`, `activity_discontinued`, `completed_exercise`, `request_for_space`, `safety_sensitive_context`, `ambiguous_or_hypothetical`, `direct_feedback`)
- `supportingTextEvidence` (verified as a verbatim substring of the source event's text)
- `userIntent`, `associatedActivityOrGoal`
- `explicitOrInferred`, `temporalContext` (`past | present | future | hypothetical | unspecified`)
- `relevantTimingPreference`, `negationOrContradictionStatus` (`affirmative | negated | stopped | opt_out_reminders | contradictory`)
- `uncertaintyLevel` (heuristic indicator in `[0, 1]`, not calibrated clinical confidence)
- `updatesExistingPreference`, `requiresUserConfirmation`
- `extractionMethod`, `provenance`

---

## 4. Context Reconciliation (`src/engine/contextReconciler.ts`)

Sequential messages for the same user are reconciled chronologically:
- Later `stop_reminders` or `activity_discontinued` signals supersede earlier positive `requested_reminder`, `preferred_activity`, `activity_interest`, or `user_goal` signals for the matching topic (or wildcard when unspecified), recording `SupersededSignalRecord` provenance.
- Pending `SCHEDULED` or `DEFERRED` opportunities linked to superseded signals are cancelled immediately (`PREFERENCE_SUPERSEDED`).
- `schedule_conflict` updates timing eligibility (e.g., deferring tonight or shifting away from evening windows when work schedules change).
- Simultaneous unresolved contradictions (`contradictory`) flag `ReconciliationConflict` and abstain (`CONTRADICTORY_CONTEXT`) rather than inventing a resolution.

---

## 5. Limitations

- **Local baseline:** Deterministic lexical patterns only; cannot resolve novel idioms, sarcasm, or complex multi-clause prose outside supported patterns, returning `insufficient_evidence` instead of guessing.
- **LLM adapter:** Subject to provider availability, latency, and model phrasing variance; mitigated via `temperature: 0`, untrusted-data prompt framing, strict JSON schema validation, verbatim evidence grounding, and deterministic downstream governance.
