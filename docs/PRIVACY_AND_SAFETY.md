# ATTUNE — Privacy and Safety Specification

## 1. Three-Tier Signal Classification

1. **Explicit Signals:** Notification consent, OS notification permission, requested reminders, user-selected goals, preferred activities, preferred windows, quiet hours, explicit requests for space, category opt-outs, reminder opt-outs, schedule conflicts, and direct feedback.
2. **Implicit Signals:** Engagement frequency, elapsed time since last activity, completed or unfinished exercises, notification open/dismiss outcomes, recent notification count, and previous activity duration. Implicit signals carry `nonDiagnosticNote` metadata and are **never** treated as proof of emotional state or distress.
3. **Protected Information (Strictly Excluded):** Unsent message content, deleted drafts, keystrokes, typing speed, draft abandonment history, clipboard content, and undisclosed information.

## 2. Rejection of Unsent Message & Draft-Abandonment Analysis

During product design, analysing unsent messages, deleted drafts, typing speed, or draft abandonment was **explicitly evaluated and rejected**:
- Typing and clearing a draft is a private boundary; inspecting it creates surveillance harm and erodes trust in mental-health tools.
- **Architectural & Browser Enforcement:**
  - `UnspokenMomentPanel` isolates `draftText` inside transient React `useState`; nothing is persisted to `localStorage`, logged to console, or sent over `fetch` while typing or when clicking `Clear Draft`.
  - Reloading the page never restores cleared drafts.
  - `privacyGuard.ts` and `api/extract-context.ts` reject `submitted !== true` or any payload carrying protected keys.
  - Browser-level DOM tests (`tests/privacyBrowser.test.tsx`) verify these invariants in a `jsdom` environment.

## 3. The Unspoken Moment (Low-Pressure Alternative)

Permanent non-typing alternatives work independently without monitoring typing behaviour:
- **Choose how I'm feeling**
- **Try a quiet activity**
- **Take a moment**
- **Continue later**

## 4. Safety & Clinical Scope Boundaries

- ATTUNE is **not** a mental-health diagnosis system, crisis detection service, emergency monitor, or therapeutic intervention engine.
- Any `safety_sensitive_context` signal acts strictly as a conservative routing/exclusion flag so ordinary engagement nudges are suppressed (`SAFETY_SENSITIVE_EXCLUDED`).
- Lock-screen templates never leak raw conversation text and are flagged `requires_clinical_and_content_review`.
