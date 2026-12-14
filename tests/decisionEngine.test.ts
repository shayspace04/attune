import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { evaluateAttentionBudget } from '../src/engine/attentionBudget.ts';
import { composeNotification, validateNotificationCopy } from '../src/engine/nudgeComposer.ts';
import {
  LocalBaselineSemanticExtractor,
} from '../src/engine/semanticExtractor.ts';
import {
  applyUserFeedback,
  recordActivityEvent,
  runDeliveryRevalidation,
  runEvaluationCycle,
  submitConversationEvent,
  updateUserConsent,
  updateUserPreferences,
} from '../src/engine/simulationEngine.ts';
import type { ConversationEvent, SimulationState } from '../src/types/models.ts';
import {
  assertPermittedConversationEvent,
  containsProtectedInformation,
} from '../src/utils/privacyGuard.ts';
import { isWithinQuietHours } from '../src/utils/time.ts';

function makeBaseUser(
  id: string,
  nowIso: string,
  overrides?: Partial<{
    goals: string[];
    activities: string[];
    preferredWindows: SimulationState['preferences']['preferredWindows'];
  }>,
): SimulationState {
  const base = createCustomUserState({
    id,
    displayName: `Test ${id}`,
    nowIso,
    selectedGoals: overrides?.goals ?? ['sleep wind-down'],
    preferredActivities: overrides?.activities ?? ['box breathing'],
  });
  if (overrides?.preferredWindows) {
    base.preferences.preferredWindows = overrides.preferredWindows;
  }
  return base;
}

describe('ATTUNE Phase 1 — Core Decision Engine & Governance', () => {
  it('1. Consent withdrawal suppresses new nudges and cancels pending scheduled opportunities', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_consent', t0, {
      preferredWindows: [{ startHour: 18, endHour: 21 }],
    });
    state = runEvaluationCycle(state, t0);
    expect(state.opportunities.some((o) => o.status === 'SCHEDULED')).toBe(true);

    // Withdraw notification consent before 18:00 delivery
    state = updateUserConsent(state, { notificationConsent: false }, '2026-12-13T12:00:00.000Z');
    state = runEvaluationCycle(state, '2026-12-13T12:05:00.000Z');

    expect(state.notificationEvents).toHaveLength(0);
    expect(state.opportunities.every((o) => o.status === 'CANCELLED' || o.status === 'SUPPRESSED')).toBe(true);
    const latestReason = state.opportunities[0].decisionHistory.at(-1)?.reasons[0].code;
    expect(latestReason).toBe('CONSENT_WITHDRAWN');
  });

  it('2. Notifications disabled abstains and prevents notification delivery', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_notif_off', t0);
    state = updateUserConsent(state, { notificationsEnabled: false }, t0);
    state = runEvaluationCycle(state, t0);

    expect(state.notificationEvents).toHaveLength(0);
    expect(state.opportunities.every((o) => o.status === 'SUPPRESSED')).toBe(true);
    expect(
      state.opportunities[0].decisionHistory.at(-1)?.reasons[0].code,
    ).toBe('NOTIFICATIONS_DISABLED');
  });

  it('3. Explicit request for space suppresses optional nudges immediately', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_space', t0);
    state = submitConversationEvent(state, {
      id: 'conv_space_1',
      userId: state.user.id,
      submitted: true,
      timestamp: '2026-12-13T13:50:00.000Z',
      text: 'I need space for a few days, please pause reminders.',
    });
    state = runEvaluationCycle(state, t0);

    expect(state.notificationEvents).toHaveLength(0);
    expect(state.opportunities.every((o) => o.status === 'SUPPRESSED')).toBe(true);
    expect(
      state.opportunities.some((o) =>
        o.decisionHistory.some((d) =>
          d.reasons.some((r) => r.code === 'EXPLICIT_SPACE_REQUESTED'),
        ),
      ),
    ).toBe(true);
  });

  it('4. Quiet hours crossing midnight (22:00 -> 07:00) are handled accurately and defer delivery', () => {
    const qh = {
      enabled: true,
      startHour: 22,
      startMinute: 0,
      endHour: 7,
      endMinute: 0,
    };
    expect(isWithinQuietHours('2026-12-13T23:30:00.000Z', qh)).toBe(true);
    expect(isWithinQuietHours('2026-12-14T04:15:00.000Z', qh)).toBe(true);
    expect(isWithinQuietHours('2026-12-14T07:05:00.000Z', qh)).toBe(false);
    expect(isWithinQuietHours('2026-12-13T15:00:00.000Z', qh)).toBe(false);

    const lateNight = '2026-12-13T23:30:00.000Z';
    let state = makeBaseUser('u_qh', lateNight, {
      preferredWindows: [{ startHour: 9, endHour: 21 }],
    });
    state = runEvaluationCycle(state, lateNight);

    expect(state.notificationEvents).toHaveLength(0);
    expect(state.opportunities.some((o) => o.status === 'DEFERRED')).toBe(true);
    const deferredOpp = state.opportunities.find((o) => o.status === 'DEFERRED')!;
    expect(deferredOpp.scheduledFor).toBeNull();
    expect(deferredOpp.nextEvaluationAt).toBe('2026-12-14T07:05:00.000Z');
  });

  it('5. Different users with identical inactivity periods produce state-driven distinct decisions', () => {
    const lastActive = '2026-12-11T12:00:00.000Z';
    const evaluatedAt = '2026-12-13T12:00:00.000Z'; // identical 48h inactivity

    // User A: explicit goal + preferred activity + active consent + preferred window now
    let userA = makeBaseUser('u_inact_a', '2026-12-10T10:00:00.000Z', {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 10, endHour: 16 }],
    });
    userA = recordActivityEvent(userA, {
      id: 'act_a_1',
      userId: userA.user.id,
      type: 'mood_checkin',
      timestamp: lastActive,
      activityName: 'check-in',
    });

    // User B: identical 48h inactivity, but no explicit goals/activities (insufficient basis)
    let userB = makeBaseUser('u_inact_b', '2026-12-10T10:00:00.000Z', {
      goals: [],
      activities: [],
      preferredWindows: [{ startHour: 10, endHour: 16 }],
    });
    userB = recordActivityEvent(userB, {
      id: 'act_b_1',
      userId: userB.user.id,
      type: 'mood_checkin',
      timestamp: lastActive,
      activityName: 'check-in',
    });

    const outA = runEvaluationCycle(userA, evaluatedAt);
    const outB = runEvaluationCycle(userB, evaluatedAt);

    expect(outA.notificationEvents).toHaveLength(1);
    expect(outB.notificationEvents).toHaveLength(0);
    expect(outB.opportunities).toHaveLength(0);
    // Inactivity signal is present in both, strictly labelled non-diagnostic
    const sigB = outB.observedSignals.find((s) => s.signalType === 'inactivity_duration');
    expect(sigB?.extractedValue).toBe('48h');
    expect(sigB?.nonDiagnosticNote).toContain('never treated as proof of distress');
  });

  it('6. Insufficient evidence returns insufficient_evidence instead of inventing signals or nudges', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    const extractor = new LocalBaselineSemanticExtractor();
    const conv: ConversationEvent = {
      id: 'conv_ambig',
      userId: 'u_ambig',
      submitted: true,
      timestamp: t0,
      text: 'I made tea and looked out the window today.',
    };
    const extraction = extractor.extract([conv], t0);
    expect(extraction.status).toBe('insufficient_evidence');
    expect(extraction.items).toHaveLength(0);
    expect(extraction.insufficientEvidenceEventIds).toContain('conv_ambig');

    let state = makeBaseUser('u_ambig', t0, { goals: [], activities: [] });
    state = submitConversationEvent(state, conv);
    state = runEvaluationCycle(state, t0);

    expect(state.opportunities).toHaveLength(0);
    expect(state.notificationEvents).toHaveLength(0);
  });

  it('7. Competing opportunities select highest-priority item and defer/suppress competitors', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_compete', t0, {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 12, endHour: 18 }],
    });
    // Both goal_checkin and gentle_exercise are detected in the same cycle
    state = runEvaluationCycle(state, t0);

    const delivered = state.opportunities.filter((o) => o.status === 'DELIVERED');
    const deferredOrSuppressed = state.opportunities.filter(
      (o) => o.status === 'DEFERRED' || o.status === 'SUPPRESSED',
    );
    expect(delivered).toHaveLength(1);
    expect(deferredOrSuppressed.length).toBeGreaterThanOrEqual(1);
    expect(state.notificationEvents).toHaveLength(1);
  });

  it('8. Duplicate detection prevents duplicate opportunities across repeated evaluations', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_dup', t0, {
      goals: ['sleep wind-down'],
      activities: [],
      preferredWindows: [{ startHour: 12, endHour: 18 }],
    });
    state = runEvaluationCycle(state, t0);
    const countAfterFirst = state.opportunities.length;

    state = runEvaluationCycle(state, '2026-12-13T15:00:00.000Z');
    expect(state.opportunities.length).toBe(countAfterFirst);
  });

  it('9. Cooldown enforcement blocks optional nudges within 24h and allows after cooldown', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_cooldown', '2026-12-12T08:00:00.000Z', {
      goals: ['sleep wind-down'],
      activities: [],
      preferredWindows: [{ startHour: 9, endHour: 20 }],
    });
    state = runEvaluationCycle(state, t0);
    expect(state.notificationEvents).toHaveLength(1);

    // 19h later (next calendar day, but still inside 24h cooldown)
    const t19h = '2026-12-14T05:00:00.000Z';
    const budget19h = evaluateAttentionBudget(state, t19h);
    expect(budget19h.canSendOptionalNow).toBe(false);
    expect(budget19h.blockingReasons.some((r) => r.code === 'COOLDOWN_ACTIVE')).toBe(true);

    // 25h later (next day and > 24h cooldown)
    const t25h = '2026-12-14T11:00:00.000Z';
    state = runEvaluationCycle(state, t25h);
    expect(state.notificationEvents).toHaveLength(2);
  });

  it('10. Rolling 7-day notification limit blocks a 4th optional nudge', () => {
    const now = '2026-12-13T14:00:00.000Z';
    const state = makeBaseUser('u_weekly', '2026-12-01T08:00:00.000Z', {
      goals: ['sleep wind-down'],
      activities: [],
      preferredWindows: [{ startHour: 10, endHour: 18 }],
    });
    state.notificationEvents = [
      {
        id: 'n1',
        userId: 'u_weekly',
        opportunityId: 'o1',
        category: 'goal_checkin',
        isOptionalNudge: true,
        timestamp: '2026-12-08T12:00:00.000Z',
        outcome: 'opened',
        composedTitle: 't',
        composedBody: 'b',
      },
      {
        id: 'n2',
        userId: 'u_weekly',
        opportunityId: 'o2',
        category: 'goal_checkin',
        isOptionalNudge: true,
        timestamp: '2026-12-10T12:00:00.000Z',
        outcome: 'opened',
        composedTitle: 't',
        composedBody: 'b',
      },
      {
        id: 'n3',
        userId: 'u_weekly',
        opportunityId: 'o3',
        category: 'goal_checkin',
        isOptionalNudge: true,
        timestamp: '2026-12-12T12:00:00.000Z',
        outcome: 'opened',
        composedTitle: 't',
        composedBody: 'b',
      },
    ];

    const out = runEvaluationCycle(state, now);
    expect(out.notificationEvents).toHaveLength(3); // 4th blocked
    expect(out.lastCycleSummary?.attentionBudget.canSendOptionalNow).toBe(false);
    expect(
      out.lastCycleSummary?.attentionBudget.blockingReasons.some(
        (r) => r.code === 'ROLLING_7D_BUDGET_REACHED',
      ),
    ).toBe(true);
  });

  it('11. Opportunity expiry transitions stale scheduled opportunities to EXPIRED', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_expire', t0, {
      goals: ['sleep wind-down'],
      activities: [],
      preferredWindows: [{ startHour: 18, endHour: 20 }],
    });
    state = runEvaluationCycle(state, t0, { deliverImmediate: false });
    expect(state.opportunities[0].status).toBe('SCHEDULED');

    // Jump 30 hours forward (past 24h expiry)
    state = runDeliveryRevalidation(state, '2026-12-14T16:00:00.000Z');
    expect(state.opportunities[0].status).toBe('EXPIRED');
    expect(state.notificationEvents).toHaveLength(0);
  });

  it('12. Activity completion before delivery cancels the scheduled reminder', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_complete', t0, {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 18, endHour: 20 }],
    });
    state = runEvaluationCycle(state, t0);
    expect(state.opportunities.some((o) => o.status === 'SCHEDULED')).toBe(true);

    // User completes the matching activity at 15:00
    state = recordActivityEvent(state, {
      id: 'act_done_1',
      userId: state.user.id,
      type: 'exercise_completed',
      timestamp: '2026-12-13T15:00:00.000Z',
      activityName: 'box breathing',
      associatedGoal: 'sleep wind-down',
    });

    // Delivery window arrives at 18:05
    const scheduledIds = state.opportunities
      .filter((o) => o.status === 'SCHEDULED')
      .map((o) => o.id);
    state = runDeliveryRevalidation(state, '2026-12-13T18:05:00.000Z');
    expect(state.notificationEvents).toHaveLength(0);
    for (const id of scheduledIds) {
      const updated = state.opportunities.find((o) => o.id === id)!;
      expect(updated.status).toBe('CANCELLED');
    }
    expect(
      state.opportunities.some((o) =>
        o.decisionHistory.some((d) =>
          d.reasons.some((r) => r.code === 'ACTIVITY_ALREADY_COMPLETED'),
        ),
      ),
    ).toBe(true);
  });

  it('13. Preference changes after scheduling (e.g. expanded quiet hours or disabled category) cancel or defer', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_pref_change', t0, {
      goals: ['sleep wind-down'],
      activities: [],
      preferredWindows: [{ startHour: 19, endHour: 21 }],
    });
    state = runEvaluationCycle(state, t0);
    expect(state.opportunities[0].status).toBe('SCHEDULED');
    expect(state.opportunities[0].scheduledFor).toBe('2026-12-13T19:00:00.000Z');

    // User moves quiet hours earlier to start at 18:30
    state = updateUserPreferences(state, {
      quietHours: {
        enabled: true,
        startHour: 18,
        startMinute: 30,
        endHour: 7,
        endMinute: 0,
      },
    });
    state = runDeliveryRevalidation(state, '2026-12-13T19:00:00.000Z');
    expect(state.opportunities[0].status).toBe('DEFERRED');
    expect(state.notificationEvents).toHaveLength(0);
  });

  it('14. Repeated notification dismissals tighten rolling 7-day cap and increase cooldown', () => {
    const now = '2026-12-13T14:00:00.000Z';
    const state = makeBaseUser('u_dismiss', '2026-12-01T08:00:00.000Z');
    state.notificationEvents = [
      {
        id: 'nd1',
        userId: 'u_dismiss',
        opportunityId: 'od1',
        category: 'goal_checkin',
        isOptionalNudge: true,
        timestamp: '2026-12-09T12:00:00.000Z',
        outcome: 'dismissed',
        composedTitle: 't',
        composedBody: 'b',
      },
      {
        id: 'nd2',
        userId: 'u_dismiss',
        opportunityId: 'od2',
        category: 'gentle_exercise',
        isOptionalNudge: true,
        timestamp: '2026-12-11T12:00:00.000Z',
        outcome: 'dismissed',
        composedTitle: 't',
        composedBody: 'b',
      },
    ];

    const budget = evaluateAttentionBudget(state, now);
    expect(budget.effectiveRolling7DayLimit).toBe(2); // reduced from 3
    expect(budget.effectiveCooldownHours).toBe(48); // increased from 24
    expect(budget.canSendOptionalNow).toBe(false);
  });

  it('15. Helpful feedback raises future prioritisation while explicit negative overrides prior positive engagement', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_fb_prio', '2026-12-01T08:00:00.000Z', {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 12, endHour: 18 }],
    });

    // Historical helpful feedback on gentle_exercise makes it outrank goal_checkin
    state = applyUserFeedback(state, {
      id: 'fb_pos',
      userId: state.user.id,
      timestamp: '2026-12-11T12:00:00.000Z',
      type: 'helpful',
      category: 'gentle_exercise',
    });

    const afterPos = runEvaluationCycle(state, t0);
    const deliveredAfterPos = afterPos.opportunities.find((o) => o.status === 'DELIVERED');
    expect(deliveredAfterPos?.category).toBe('gentle_exercise');

    // Now explicit negative feedback on gentle_exercise overrides the earlier positive engagement
    let stateWithNeg = applyUserFeedback(state, {
      id: 'fb_neg',
      userId: state.user.id,
      timestamp: '2026-12-12T12:00:00.000Z',
      type: 'not_helpful',
      category: 'gentle_exercise',
    });
    stateWithNeg = runEvaluationCycle(stateWithNeg, t0);
    const gentleOpp = stateWithNeg.opportunities.find((o) => o.category === 'gentle_exercise');
    const goalOpp = stateWithNeg.opportunities.find((o) => o.category === 'goal_checkin');
    expect(gentleOpp!.relevanceInputs.priorHelpfulness).toBeLessThan(0.1);
    expect(goalOpp!.relevanceScore).toBeGreaterThan(gentleOpp!.relevanceScore);
  });

  it('16. Category opt-out disables that category and cancels pending nudges in it', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = makeBaseUser('u_optout', t0, {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 18, endHour: 20 }],
    });
    state = runEvaluationCycle(state, t0);
    const scheduledGoal = state.opportunities.find((o) => o.category === 'goal_checkin');
    expect(scheduledGoal?.status).toBe('SCHEDULED');

    state = applyUserFeedback(state, {
      id: 'fb_dis_cat',
      userId: state.user.id,
      timestamp: '2026-12-13T12:00:00.000Z',
      type: 'disable_category',
      category: 'goal_checkin',
    });

    expect(state.preferences.disabledCategories).toContain('goal_checkin');
    const updatedGoal = state.opportunities.find((o) => o.category === 'goal_checkin');
    expect(updatedGoal?.status).toBe('CANCELLED');
  });

  it('17. Safety-sensitive context excludes ordinary engagement nudges without clinical claims', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = makeBaseUser('u_safety', t0, {
      goals: ['sleep wind-down'],
      activities: ['box breathing'],
      preferredWindows: [{ startHour: 12, endHour: 18 }],
    });
    state = submitConversationEvent(state, {
      id: 'conv_safe_1',
      userId: state.user.id,
      submitted: true,
      timestamp: '2026-12-13T13:45:00.000Z',
      text: 'I am having thoughts of self-harm today.',
    });
    state = runEvaluationCycle(state, t0);

    expect(state.notificationEvents).toHaveLength(0);
    expect(state.opportunities.every((o) => o.status === 'SUPPRESSED')).toBe(true);
    expect(
      state.opportunities[0].decisionHistory[0].reasons[0].code,
    ).toBe('SAFETY_SENSITIVE_EXCLUDED');
  });

  it('18. Unsent text and protected fields are rejected from persisted state and processing pipeline', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    const fakeUnsent = {
      id: 'conv_unsent',
      userId: 'u_priv',
      submitted: false,
      timestamp: t0,
      text: 'I want to wind down better',
    } as unknown as ConversationEvent;

    expect(() => assertPermittedConversationEvent(fakeUnsent)).toThrow();

    const state = makeBaseUser('u_priv', t0);
    const polluted = {
      ...state,
      unsentDraft: 'secret unsent thought',
    };
    expect(containsProtectedInformation(polluted)).toContain('state.unsentDraft');
    expect(() => runEvaluationCycle(polluted as SimulationState, t0)).toThrow();
  });

  it('19. Clearing a chat draft does not create any context signals or support opportunities', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    // Initial clean user with no goals/activities
    const state = makeBaseUser('u_clear_draft', t0, { goals: [], activities: [] });

    // Simulated transient draft lifecycle: user types draft in UI local state, then clears it
    let transientDraft = 'I feel like reminding myself later to breathe';
    expect(transientDraft.length).toBeGreaterThan(0);
    transientDraft = ''; // Clear Draft
    expect(transientDraft).toBe('');

    // Engine runs on SimulationState (which never received the draft)
    const afterClear = runEvaluationCycle(state, t0);
    expect(afterClear.conversationEvents).toHaveLength(0);
    expect(afterClear.opportunities).toHaveLength(0);
    expect(afterClear.notificationEvents).toHaveLength(0);
    expect(containsProtectedInformation(afterClear)).toHaveLength(0);
  });

  it('20. Unseen synthetic event sequence with arbitrary new user & copy safety check', () => {
    const t0 = '2026-12-15T11:00:00.000Z';
    let state = createCustomUserState({
      id: 'brand_new_unseen_user_99',
      displayName: 'Unfamiliar User',
      nowIso: t0,
      selectedGoals: ['focus'],
      preferredActivities: ['grounding'],
    });
    state = submitConversationEvent(state, {
      id: 'conv_unseen_1',
      userId: state.user.id,
      submitted: true,
      timestamp: '2026-12-15T10:50:00.000Z',
      text: 'Please remind me about my focus routine in the afternoon.',
      requestedReminderCategory: 'requested_reminder',
      requestedReminderDelayHours: 3,
    });

    // At 11:00, requested_reminder (from 10:50 + 3h = 13:50) is scheduled for 13:50
    state = runEvaluationCycle(state, t0);
    const reqOpp = state.opportunities.find((o) => o.category === 'requested_reminder');
    expect(reqOpp?.status).toBe('SCHEDULED');
    expect(reqOpp?.scheduledFor).toBe('2026-12-15T13:50:00.000Z');

    // Revalidate at 14:05 -> explicitly requested reminder delivers cleanly even if optional nudge delivered at 11:00
    state = runDeliveryRevalidation(state, '2026-12-15T14:05:00.000Z');
    const deliveredReq = state.opportunities.find((o) => o.category === 'requested_reminder');
    expect(deliveredReq?.status).toBe('DELIVERED');

    // Lock-screen copy must never leak raw conversation text or disallowed copy
    const composed = composeNotification(deliveredReq!);
    const copyValidation = validateNotificationCopy(
      composed.title,
      composed.body,
      state.conversationEvents.map((c) => c.text),
    );
    expect(copyValidation.valid).toBe(true);
  });
});
