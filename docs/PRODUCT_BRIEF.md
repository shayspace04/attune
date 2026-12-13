# ATTUNE — Product Brief

**Tagline:** Support that listens before it acts.  
**Category:** Context-aware support intelligence and notification orchestration.  
**Context:** Independent prototype built for the Wysa Product & Insights Intern recruitment assignment (Problem 2 — Personalised Nudges).

---

## 1. Independent Prototype Framing

ATTUNE is an independent product prototype exploring how conversational mental-health tools can translate permitted user context into thoughtful, personalised, and timely support decisions between conversations.

- ATTUNE does **not** imply affiliation with Wysa or access to Wysa's proprietary systems.
- ATTUNE does **not** claim that the orchestration capabilities explored here are absent from Wysa's existing product.
- ATTUNE is **not** a mental-health chatbot, a generic notification generator, a static analytics dashboard, or a replacement for clinical care.
- All demonstration presets and tests use **synthetic data exclusively**.

---

## 2. Core Problem Statement

Most engagement engines treat inactivity as a simple trigger for re-engagement. In mental-health products, inactivity is inherently ambiguous: a person may be feeling better, taking an intentional break, experiencing notification fatigue, shifting routines, or preferring silence.

ATTUNE centres every decision around one product question:

> **Does this moment deserve an interruption?**

To answer that responsibly, the system separates:
1. **Observable behaviour** (e.g., elapsed time since last session),
2. **Explicitly expressed preferences and consent** (e.g., goals, quiet hours, requests for space), and
3. **Uncertain interpretations** (never treated as verified emotional facts).

---

## 3. Six Core Product Differentiators

1. **Context Intelligence:** Extracts permitted signals with full provenance (`supportingEventIds`, `evidenceExcerpt`, explicit vs. implicit tag, uncertainty score).
2. **Support Opportunity Lifecycle:** Models structured opportunities (`DETECTED`, `VALIDATED`, `SCHEDULED`, `DEFERRED`, `DELIVERED`, `SUPPRESSED`, `CANCELLED`, `EXPIRED`) rather than firing immediate notifications.
3. **Attention Budget:** Evaluates competing optional nudges together under daily caps, 7-day rolling limits, cooldowns, and dismissal-sensitive tightening.
4. **Intentional Silence:** Treats `ABSTAIN`, `SUPPRESS`, `CANCEL`, and `EXPIRE` as affirmative, successful product outcomes.
5. **The Unspoken Moment:** Respects undisclosed thoughts by keeping unsent drafts strictly in transient input state and offering permanently available low-pressure alternatives (*Choose how I'm feeling*, *Try a quiet activity*, *Take a moment*, *Continue later*).
6. **Adaptive Feedback:** Persists explicit user feedback (*Helpful*, *Not helpful*, *Not now*, *Remind me less often*, *Disable this category*, *Pause optional reminders*) so future orchestration reflects user autonomy.
