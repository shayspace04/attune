# ATTUNE — Pre-Redesign UX & Functional Audit

**Conducted against:** Running application at `http://localhost:5173/` (`ba6bfde`) across Desktop (`1280×900`), Tablet (`768×1024`), and Mobile (`390×844`) viewports in Chromium.

---

## 1. Observed Defects & Experience Friction

| Area | Observed Defect / Friction | Impact on First-Time Reviewer / User |
|---|---|---|
| **Default Entry (`Journey Studio`)** | Application opens directly into an engineering dashboard with 36 buttons, dense instructional paragraphs, raw `UTC` timestamps, and scenario codes (`Synthetic User A (Consistent)`). | Feels like an internal QA console rather than an empathetic mental-wellbeing product; delays experiencing ATTUNE as a user. |
| **Experience Workspace Overload** | Combines lock-screen notification preview, `Submitted Conversation History (1)`, `Prototype Orchestrator Status`, `The Unspoken Moment` privacy banners, consent checkboxes, category pills, and inbox cards with 6 simultaneous feedback buttons on one screen. | High cognitive load; fails to mirror a calm mobile wellness flow (`Home`, `Talk`, `Activities`, `Inbox`, `You`). |
| **Technical Jargon Leakage** | Consumer and top-level cards display `goal_checkin`, `gentle_exercise`, `SUPPRESSED`, `CANCELLED`, `local_baseline`, `opp_syn_scen_a_...`, and UTC ISO strings (`2026-11-30T23:30:00.000Z`). | Obscures human meaning; users should see *"Check-in reminder"*, *"Chose not to send"*, *"Mira"*, and local readable times (`7:30 PM EST`), with raw IDs/codes kept inside optional technical drawers. |
| **Missing Guided Activities** | Activities exist only as one-click simulator triggers (`Complete Activity`, `Try a quiet activity`) with no actual breathing pace timer, short reflection flow, or quiet pause experience. | Users cannot experience completing or leaving a real activity that dynamically cancels a scheduled reminder. |
| **Missing New-User Onboarding** | Creating a new user dumps them into an empty state without choosing interests, quiet hours, preferred times, or explicitly opting into personalised notifications. | Misses an intuitive consent-first onboarding flow (without preselected consent). |
| **Support Intelligence & Decisions Density** | Raw DB-style cards show `goalAlignment`, `explicitPref`, `fatiguePenalty`, and policy flags upfront; Decisions lacks a clear narrative pathway (*What changed? → Considered → Decided → Why?*). | Hard to scan quickly; forces reviewers to parse raw weights before seeing the product decision. |
| **Mobile Responsiveness Defect** | Playwright viewport check (`390×844`) detected horizontal overflow (`scrollWidth > innerWidth + 2`) on the `Decisions` tab. | Breaks mobile layout on narrow screens. |
| **Insights Metric Clarity** | 12 uniform metric cards without visual bars/charts or inline sample-size context (`counts / denominators`), plus methodology text mixed with top-level insights. | Percentages without sample denominators risk overstating tiny simulation samples (e.g., 1 of 1 response = 100%). |
| **Typography & Palette Cohesiveness** | Uses system sans defaults rather than friendly geometric-humanist wellness typography (`Manrope` / `DM Sans`) and lacks original organic illustrations or distinct brand warmth. | Looks like generic Tailwind admin cards rather than a serene wellbeing product. |

---

## 2. Redesign Plan Summary (Preserving All Engine & Privacy Guarantees)

1. **Welcoming Entry Screen:** Concise **ATTUNE** entry (*"Support that listens before it acts"*) with **Enter My Space** and **Explore a Demo Journey**, plus discreet synthetic-data indicator.
2. **Two Connected Modes (Single Authoritative State):**
   - **Mode A — My Space:** `Home`, `Talk`, `Activities`, `Inbox`, `You` (responsive bottom nav on mobile, restrained top/sidebar + optional live desktop side-peek on desktop).
   - **Mode B — Behind the Nudge:** `Journey Studio`, `Support Opportunities`, `Decisions`, `Insights`.
3. **Human-Readable Mapping Layer:** Maps internal identifiers (`goal_checkin` → *Check-in reminder*, `SUPPRESSED` → *Chose not to send*, etc.) and formats times in the user's local IANA timezone (`Intl.DateTimeFormat`), keeping raw IDs, ISO strings, and reason codes inside expandable technical drawers.
4. **4-Step Lightweight Onboarding** for newly created synthetic users (name/timezone → optional interests → schedule/quiet hours → explicit unchecked notification consent).
5. **Interactive Activities Library:** Guided **Two-Minute Breathing** (live pace timer + Start / Finish / Leave early), **Short Reflection** (guided prompt + complete/leave), and **Quiet Pause** (timed calm rest) wired directly to `ACTIVITY_STARTED`, `ACTIVITY_COMPLETED`, and `ACTIVITY_ABANDONED`.
6. **Natural Talk & Unspoken Moment:** Friendly conversational bubbles with prototype acknowledgments (reflecting live semantic extraction & scheduling), subtle `"Your words stay yours until you choose to share them."` note, and zero popups/events when clearing a draft.
7. **Compact Collapsible Reviewer Toolbar** across modes + desktop side-by-side live intelligence peek (optional toggle).
8. **Updated Visual Language:** Deep forest `#254A42`, Sage `#9CB9A3`, Ivory `#F7F5EF`, Peach `#E8C9B5`, Lilac `#DCD8EC`, `Manrope` / `DM Sans` typography, and original organic SVG illustrations.
