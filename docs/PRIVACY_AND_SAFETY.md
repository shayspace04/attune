# ATTUNE — Privacy and Safety Specification

## 1. Three-Tier Signal Classification

1. **Explicit Signals:** Notification consent, OS notification permission, requested reminders, user-selected goals, preferred activities, preferred windows, quiet hours, explicit requests for space, category opt-outs, and direct feedback.
2. **Implicit Signals:** Engagement frequency, elapsed time since last activity, completed or unfinished exercises, notification open/dismiss outcomes, recent notification count, and previous activity duration. Implicit signals carry `nonDiagnosticNote` metadata and are **never** treated as proof of emotional state or distress.
3. **Protected Information (Strictly Excluded):** Unsent message drafts, deleted drafts, keystrokes, clipboard content, and undisclosed information.

## 2. Rejection of Unsent Message Analysis

During product design, analysing unsent or deleted chat drafts was **explicitly evaluated and rejected**:
- Typing and deleting a draft is a private cognitive boundary; observing it creates surveillance harm and erodes user trust in mental-health tools.
- Even benign "did you mean to finish typing?" prompts penalise hesitation and pressure users to disclose before they are ready.
- **Architectural enforcement:** `ConversationEvent` requires `submitted: true`, `UnspokenMomentPanel` isolates `draftText` inside local transient React state, `Clear Draft` resets local state without creating any event or signal, and `privacyGuard.ts` rejects any state snapshot containing protected field keys.

## 3. The Unspoken Moment (Low-Pressure Alternative)

Instead of inferring emotion from abandoned drafts, ATTUNE permanently offers four low-pressure alternatives:
- **Choose how I'm feeling** (optional structured tag picker)
- **Try a quiet activity** (non-conversational exercise)
- **Take a moment** (records explicit preference for space)
- **Continue later** (acknowledges pausing without guilt or streak penalty)

## 4. Safety & Clinical Scope Boundaries

- **Lock-screen privacy:** Composed templates never include private conversation excerpts.
- **Non-diagnostic copy:** Templates avoid clinical labels, distress assumptions, guilt, urgency, or streak pressure, and are marked `requires_clinical_and_content_review`.
- **Safety-sensitive context:** When safety-sensitive phrases appear in submitted conversations, ATTUNE excludes ordinary engagement nudges (`SAFETY_SENSITIVE_EXCLUDED`). ATTUNE does **not** claim clinical crisis detection, diagnosis, or emergency intervention.
