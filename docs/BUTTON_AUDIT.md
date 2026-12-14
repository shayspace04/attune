# ATTUNE — Button-by-Button Functional Interaction Audit

Verified in **Live Production Vercel Chromium (`https://attune-omega-one.vercel.app`)**, **Playwright Chromium** (`tests/e2e/attune.spec.ts`, `7/7`), and **Vitest + jsdom** (`13` files, `83/83` tests including `tests/notificationVoiceAndCopy.test.tsx`, `tests/fiveMoments.test.tsx`, `tests/redesignPrivacyAndFlows.test.tsx`, `tests/privacyBrowser.test.tsx`, `tests/exhaustiveAuditRegression.test.tsx`).

> For the exhaustive release-candidate interaction matrix, P1–P3 defect log (`13` defects fixed incl. live `P1-3` multi-word lock-screen clamp fix), live Groq/Upstash checks, and viewport counts, see **[FINAL_INTERACTION_AUDIT.md](./FINAL_INTERACTION_AUDIT.md)**.

## Summary of Fixes Found During UX & Real-Browser Audits

1. **Scenario ID mismatch on Entry screen:** `AttuneShell.tsx` previously passed `'scenario_consistent_daily'` instead of `SCENARIO_LIBRARY[0].id` (`'scenario_a_consistent_daily'`). Fixed to reference `SCENARIO_LIBRARY[0].id`.
2. **Immediate notification on Onboarding completion:** `useAttuneStore.completeOnboarding` previously triggered a synchronous evaluation cycle upon finishing Step 4, generating a welcome notification immediately when UTC time fell inside a newly selected Evening window. Updated to initialize newly onboarded users in a calm neutral Home state until their first conversation, activity, preference update, or clock advance.
3. **Future-day `requested_reminder` blocked by same-day completion:** Completing journaling today put `'journaling'` in `completedTodayActivities`, inadvertently blocking an explicit request for *"tomorrow evening"*. Scoped `completedTodayActivities` in `opportunityDetector.ts` and `consentGovernor.ts` to same-day/optional nudges while keeping `blockedActivitiesOrGoals`, `discontinuedActivitiesOrGoals`, and post-request completions intact.
4. **Activities goal matching:** `ActivitiesScreen` previously overwrote template `associatedGoal` with `user.selectedGoals[0]`, preventing reflection completions from cancelling reflection reminders if the user's primary profile goal differed. Updated to pass template `associatedGoal`.
5. **Focus opportunity selection across Decisions / Live Peek / Reviewer Toolbar:** Extracted `selectFocusOpportunity` in `src/utils/humanLabels.ts` to highlight the latest cycle decision (`DELIVERED`/`SCHEDULED`/`CANCELLED`/`DEFERRED`/`EXPIRED`/`SUPPRESSED`) consistently across `DecisionsScreen`, `ReviewerToolbar`, and `Live Peek`, replacing `.find('DELIVERED')` / `.at(-1)` drift.
6. **Onboarding progress bar lag & Insights breakdown clarity:** Removed transition fade delay on Onboarding step segments and added expired count (`cancelled • held back • expired`) alongside withheld totals in `InsightsScreen`.

---

## Complete Control Inventory

| Screen / Shell | Button or Control | Handler Invoked | State Affected | Expected Visible Result | Verified |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Shell Header** | `ATTUNE` wordmark | `setAppView('entry')` | `appView` | Returns to Entry screen cleanly without losing stored state | Pass (Unit/Visual) |
| **Shell Header** | `My Space` / `Behind the Nudge` | `setProductMode` | `productMode` | Switches workspace tabs cleanly; shared state preserved | Pass (E2E Tests 1, 2, 3, 4) |
| **Shell Header** | `Live Peek` (lg+ My Space) | `setSidePeekOpen` | `sidePeekOpen` | Toggles side panel with live cycle outcome & budget | Pass (E2E Test 1) |
| **Shell Nav** | `Home` / `Talk` / `Activities` / `Inbox` / `You` | `setMySpaceTab` | `mySpaceTab` | Switches My Space view (desktop top nav & mobile bottom bar) | Pass (E2E Tests 1, 3, 4) |
| **Shell Nav** | `Journey Studio` / `Support Opportunities` / `Decisions` / `Insights` | `setBehindTab` | `behindTab` | Switches Intelligence workspace | Pass (E2E Tests 1, 2, 3, 4) |
| **Entry Screen** | `Enter My Space` | `onStartOnboarding` | `appView = 'onboarding'` | Opens Step 1 of guided onboarding | Pass (E2E Tests 1, 4 & Vitest) |
| **Entry Screen** | `Explore a Demo Journey` | `onExploreDemoJourney` | `simulation`, `behind_nudge` | Loads Scenario A and enters Journey Studio | Pass (E2E Test 2) |
| **Entry Screen** | `Or jump straight into Mira's existing space` | `onEnterMiraSpace` | `simulation`, `my_space` | Enters Mira's My Space Home directly | Pass (E2E Tests 3, 4 & Vitest) |
| **Onboarding** | `Exit setup` / `Back` / `Skip` / `Continue` | step & cancel navigation | `step`, `selectedInterestIds`, `appView` | Navigates steps 1–4 cleanly; `Exit setup` returns to Entry; `Skip` clears selected interests | Pass (E2E Tests 1, 4 & Vitest) |
| **Onboarding** | Step 4 consent checkbox | `setNotificationConsent` | `notificationConsent` | Starts unchecked (`false`); user must opt in | Pass (E2E Test 1 & Vitest) |
| **Onboarding** | Final `Enter My Space` | `completeOnboarding` | `simulation`, `appView='app'` | Creates custom user in neutral Home state | Pass (E2E Test 1 & Vitest) |
| **Home** | `Start a conversation` | `onNavigateTab('talk')` | `mySpaceTab` | Opens Talk composer & history | Pass (E2E Test 1) |
| **Home** | `Inbox (n new)` / `Manage` | `onNavigateTab('inbox')` | `mySpaceTab` | Opens Inbox | Pass (E2E Test 4) |
| **Home** | `See all` / Activity cards | `onNavigateTab` / `onOpenActivity` | `mySpaceTab`, `highlightedActivityId` | Opens Activities (pre-selecting chosen activity) | Pass (E2E Test 4 & Vitest) |
| **Talk** | `I don't know what to say` | `setQuietNote` | Local UI state | Displays gentle reassurance; no event created | Pass (E2E Test 1 & Vitest) |
| **Talk** | `Choose how I'm feeling` + Feeling chips | `setShowFeelings` / `CONVERSATION_SUBMITTED` | `conversationEvents` | Submits chosen tag quietly; prompts gentle options | Pass (E2E Test 4) |
| **Talk** | `Take a quiet moment` / `Continue later` | `logActivity` (`took_a_moment`/`continued_later`) | `activityEvents`, `signals` | Respects explicit request for space | Pass (E2E Tests 1, 4) |
| **Talk** | `Try a short activity` | `onOpenActivity('breathing')` | `mySpaceTab='activities'` | Opens breathing activity | Pass (E2E Test 4) |
| **Talk** | Message textarea + `Clear Draft` | `setDraftText('')` | Local React state only | Silently clears input; 0 pop-ups, 0 API/LS trace | Pass (E2E Test 1 & Vitest) |
| **Talk** | `Synthetic data only` ack checkbox | `setExternalSendAcknowledged` | Boolean session state | Unchecked by default; unlocks `Send` only after explicit confirmation | Pass (E2E Tests 1, 2, 4) |
| **Talk** | `Send` / Enter key | `submitMessage` -> `/api/extract-context` | `conversationEvents`, `opportunities` | Runs real semantic extraction & engine cycle | Pass (E2E Tests 1, 2, 4) |
| **Activities** | `Start ...` / `Pause timer` / `Resume timer` | `ACTIVITY_STARTED`, local timer | `activityEvents`, timer | Runs activity countdown timer & saves paused seconds for Open Thread | Pass (E2E Tests 1, 4, 7) |
| **Activities** | `Mark Complete` / `Complete now` | `ACTIVITY_COMPLETED` | `activityEvents`, revalidates opps | Logs completion and cancels matching scheduled reminders | Pass (E2E Tests 1, 4) |
| **Activities** | `Leave for now` | `ACTIVITY_ABANDONED` | `activityEvents` | Logs partial exit + `pausedRemainingSeconds` without penalty | Pass (E2E Tests 4, 7) |
| **Activities (Open Thread)** | `Continue` / `Start again` / `Not now` / `Let this go` | Resume timer or `ACTIVITY_THREAD_RELEASED` | `activityEvents`, pending `open_thread` opp | Resumes saved countdown or releases thread cleanly & cancels continuation nudges | Pass (E2E Test 7 & Vitest) |
| **Activities (Little Moments)** | `Play Tic-Tac-Toe` / `Play Memory Match` / board tiles & cards / `Restart` / `Play again` / `Mark Complete` / `Leave for now` | Game turn logic + `ACTIVITY_STARTED` / `ACTIVITY_COMPLETED` / `ACTIVITY_ABANDONED` | Game board state, `activityEvents` | Real deterministic computer opponent & shuffled 6-pair memory match without streaks/clocks | Pass (E2E Test 6 & Vitest) |
| **Activities (Small Wins)** | `Reflect on a small win` / 3 prompts / `#small-win-local-note` / `Finish without writing` / `Skip / Leave` | Local state + `ACTIVITY_COMPLETED` | `activityEvents` | Keeps typed appreciation reflection strictly transient/local; never hits semantic API or lock screen | Pass (E2E Test 7 & Vitest) |
| **Inbox** | `Why this reminder?` | `setExpandedWhyId` | Local accordion | Displays plain-language revalidation/goal reason | Pass (E2E Test 1) |
| **Inbox** | `Open activity` / `Let's play` / `Continue` / `Start again` / `Take a moment to reflect` + `Let this go` | `NOTIFICATION_OPENED` / `ACTIVITY_THREAD_RELEASED`, nav to Activities | `notificationEvents`, `highlightedActivityId` | Marks opened and launches matched activity, game, Open Thread, or Small Wins card | Pass (E2E Tests 1, 6, 7) |
| **Inbox** | `Helpful` / `Not helpful` | `FEEDBACK_SUBMITTED` | `feedbackEvents`, future relevance | Updates Insights denominators & future scoring without double-counting | Pass (E2E Tests 1, 4 & Vitest) |
| **Inbox** | `Dismiss` | `NOTIFICATION_DISMISSED` | `notificationEvents`, fatigue budget | Marks dismissed and updates fatigue tracking | Pass (E2E Test 4) |
| **Inbox** | `More options` → `Not relevant` / `Bad timing` / `Not now` / `Remind me less often (too many)` / `I enjoyed this` / `Not for me` / `Disable ...` / `Pause optional reminders` | `FEEDBACK_SUBMITTED` | `feedbackEvents`, `preferences`, `consent` | `Bad timing` shifts `avoidTimingHours` without penalizing activity relevance; `Not relevant` lowers topic weight; opt-outs & pauses cancel pending opps | Pass (E2E Tests 4, 6, 7 & Vitest) |
| **You** | 3 consent & pause switches | `CONSENT_UPDATED` | `consent` + cancels pending opps | Immediately disables/pauses & cancels affected reminders | Pass (E2E Test 2 & Audit) |
| **You** | Preferred window / Cadence / Quiet hours / Timezone / `Preferred reminder tone` (`Warm & brief`, `Minimal`, `Light & playful`) / Interests / 6 Category pills | `PREFERENCE_UPDATED` / `TIMEZONE_UPDATED` | `preferences` / `user.timezone` | Updates schedule rules, communication tone, & revalidates queued reminders | Pass (E2E Tests 1, 4, 7 & Vitest) |
| **You** | `Reset demo data` | `resetAllDemoData` | Clears storage, loads clean Entry | Returns safely to initial Entry screen | Pass (E2E Test 4) |
| **Journey Studio** | `Guided New User` / `Quick create custom user` -> `Create User` | `setAppView('onboarding')` / `createNewUserInstant` | `simulation` | Creates custom user with 0 seeded history | Pass (E2E Test 2) |
| **Journey Studio** | `Open Space` / `Step Playback` | `loadScenario` | `simulation`, `playback` | Loads full replay or step-by-step cursor at `0` | Pass (E2E Test 2) |
| **Journey Studio** | `Play` / `Pause` / `Next Event` / `Reset` | `togglePlayback` / `stepNextEvent` / `resetPlayback` | `playback.cursorIndex`, `simulation` | Replays events chronologically through real engine | Pass (E2E Test 2) |
| **Journey Studio** | `+15 min` / `+1 hour` / `+6 hours` / `+1 day` / `Jump to time` | `TIME_ADVANCED` | `clockIso`, revalidates opps | Triggers scheduled delivery / expiry / quiet-hours checks | Pass (E2E Tests 1, 4) |
| **Support Opps** | `Technical details & provenance` toggle | `setExpandedId` | Local drawer state | Expands IDs, timestamps, factor inputs, raw decision log | Pass (E2E Test 1) |
| **Decisions** | `Advanced technical details` & `Extraction mode preference` | `setShowAdvanced` / `setExtractionModePref` | `extractionModePref`, drawer | Switches auto server vs local only; shows latency/mode | Pass (E2E Test 4) |
| **Insights** | `Methodology, assumptions & limitations` toggle | `setShowMethodology` | Local drawer state | Reveals unvalidated prototype defaults & causal caveats | Pass (E2E Test 4) |
| **Reviewer Toolbar** | Toggle / Mode switch / Scenario select / `New User` / `+1h` `+6h` `+24h` / `Trace` / `Reset` | Direct store dispatchers | `reviewerToolbarOpen`, mode, clock, trace | Compact walkthrough control bar synchronized with state | Pass (E2E Tests 1, 4) |
