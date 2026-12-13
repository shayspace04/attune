import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import { buildDailyVsQuietComparison } from '../src/engine/dailyQuietComparison.ts';
import { dispatchSimulationEvent } from '../src/engine/eventDispatcher.ts';
import { validateNotificationCopy } from '../src/engine/nudgeComposer.ts';

describe('ATTUNE — Wysa Assignment Compliance Audit', () => {
  const ANCHOR = '2026-12-14T18:30:00.000Z';

  it('Controlled Test A: Identical conversation context produces different outcomes when engagement history changes', () => {
    const sharedChat = 'I want to focus on a short evening wind-down routine.';

    // 1. Consistent helpful engagement history -> delivers or schedules in evening window
    let happyState = createCustomUserState({
      id: 'usr_ctrl_a1',
      displayName: 'CtrlA1',
      nowIso: '2026-12-07T09:00:00.000Z',
      selectedGoals: ['evening wind-down'],
      preferredActivities: ['journaling'],
    });
    happyState.user.timezone = 'UTC';
    happyState.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];
    happyState = dispatchSimulationEvent(happyState, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-12T18:00:00.000Z',
      text: sharedChat,
    }).state;
    happyState = dispatchSimulationEvent(happyState, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-12T19:00:00.000Z',
      feedbackType: 'helpful',
      category: 'goal_checkin',
    }).state;
    const happyEval = dispatchSimulationEvent(happyState, {
      type: 'TIME_ADVANCED',
      timestamp: '2026-12-14T19:00:00.000Z',
    }).state;

    // 2. Identical chat, but heavy recent dismissal engagement history -> suppressed by fatigue / reduced budget
    let fatiguedState = createCustomUserState({
      id: 'usr_ctrl_a2',
      displayName: 'CtrlA2',
      nowIso: '2026-12-07T09:00:00.000Z',
      selectedGoals: ['evening wind-down'],
      preferredActivities: ['journaling'],
    });
    fatiguedState.user.timezone = 'UTC';
    fatiguedState.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];
    fatiguedState.notificationEvents = [
      0, 1, 2,
    ].map((i) => ({
      id: `hist_dismiss_${i}`,
      userId: 'usr_ctrl_a2',
      opportunityId: `hist_opp_${i}`,
      category: 'goal_checkin',
      isOptionalNudge: true,
      timestamp: `2026-12-1${1 + i}T18:30:00.000Z`,
      outcome: 'dismissed',
      composedTitle: 'Prior check-in',
      composedBody: 'Simulated prior dismissal.',
      origin: 'imported_history',
    }));
    fatiguedState = dispatchSimulationEvent(fatiguedState, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-12T18:00:00.000Z',
      text: sharedChat,
    }).state;
    const fatiguedEval = dispatchSimulationEvent(fatiguedState, {
      type: 'TIME_ADVANCED',
      timestamp: '2026-12-14T19:00:00.000Z',
    }).state;

    // 3. Identical chat in morning, then matching activity ALREADY completed BEFORE evening window -> withheld / cancelled
    let completedTodayState = createCustomUserState({
      id: 'usr_ctrl_a3',
      displayName: 'CtrlA3',
      nowIso: '2026-12-07T09:00:00.000Z',
      selectedGoals: ['evening wind-down'],
      preferredActivities: ['journaling'],
    });
    completedTodayState.user.timezone = 'UTC';
    completedTodayState.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];
    completedTodayState = dispatchSimulationEvent(completedTodayState, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: sharedChat,
    }).state;
    completedTodayState = dispatchSimulationEvent(completedTodayState, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-14T15:00:00.000Z',
      activityName: 'journaling',
      associatedGoal: 'evening wind-down',
      relatedCategory: 'goal_checkin',
      durationMinutes: 5,
    }).state;
    const completedEval = dispatchSimulationEvent(completedTodayState, {
      type: 'TIME_ADVANCED',
      timestamp: '2026-12-14T19:00:00.000Z',
    }).state;

    const happyDelivered = happyEval.notificationEvents.filter(
      (n) => n.origin !== 'imported_history',
    ).length;
    const fatiguedDelivered = fatiguedEval.notificationEvents.filter(
      (n) => n.origin !== 'imported_history',
    ).length;
    const completedDelivered = completedEval.notificationEvents.filter(
      (n) => n.origin !== 'imported_history',
    ).length;

    expect(happyDelivered).toBeGreaterThan(0);
    expect(fatiguedDelivered).toBe(0);
    expect(completedDelivered).toBe(0);
    expect(completedEval.opportunities.some((o) => o.status === 'CANCELLED')).toBe(true);
  });

  it('Controlled Test B: Identical engagement history produces different outcomes when conversational preferences change', () => {
    const buildWithSameEngagement = (id: string) => {
      let base = createCustomUserState({
        id,
        displayName: id,
        nowIso: '2026-12-07T09:00:00.000Z',
        selectedGoals: ['stay calm'],
        preferredActivities: ['box breathing'],
      });
      base.user.timezone = 'UTC';
      base.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];
      base = dispatchSimulationEvent(base, {
        type: 'ACTIVITY_COMPLETED',
        timestamp: '2026-12-10T18:30:00.000Z',
        activityName: 'box breathing',
        associatedGoal: 'stay calm',
        durationMinutes: 3,
      }).state;
      return base;
    };

    // Case 1: User asks for an explicit morning reminder
    const remUser = dispatchSimulationEvent(buildWithSameEngagement('usr_ctrl_b1'), {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: 'Could you remind me to do box breathing tomorrow morning?',
    }).state;

    // Case 2: Same engagement, user explicitly asks for space
    const spaceUser = dispatchSimulationEvent(buildWithSameEngagement('usr_ctrl_b2'), {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: 'I need space this week and prefer no notifications right now.',
    }).state;

    // Case 3: Same engagement, user disables check-in reminders via conversation
    const stopUser = dispatchSimulationEvent(buildWithSameEngagement('usr_ctrl_b3'), {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: 'Please stop sending me stay calm reminders.',
    }).state;

    expect(
      remUser.opportunities.some(
        (o) => o.category === 'requested_reminder' && o.status === 'SCHEDULED',
      ),
    ).toBe(true);
    expect(spaceUser.opportunities.every((o) => o.status === 'SUPPRESSED' || o.status === 'CANCELLED')).toBe(true);
    expect(
      spaceUser.observedSignals.some((s) => s.signalType === 'request_for_space'),
    ).toBe(true);
    expect(stopUser.opportunities.every((o) => o.status !== 'SCHEDULED' && o.status !== 'DELIVERED')).toBe(true);
  });

  it('Daily vs. Quiet Comparison: Equal 6-day inactivity durations yield different runtime decisions without inferring distress', () => {
    const report = buildDailyVsQuietComparison(ANCHOR, { equalizeInactivityDays: 6 });
    expect(report.equalInactivityMode).toBe(true);
    expect(report.profiles).toHaveLength(4);

    const mira = report.profiles.find((p) => p.scenarioId === 'scenario_a_consistent_daily')!;
    const noah = report.profiles.find((p) => p.scenarioId === 'scenario_b_quiet_after_engagement')!;
    const maya = report.profiles.find((p) => p.scenarioId === 'scenario_g_taking_a_break')!;
    const priya = report.profiles.find((p) => p.scenarioId === 'scenario_c_notification_fatigue')!;

    // Equal inactivity confirmed across quiet & space profiles (6 days)
    expect(noah.inactivityDays).toBe(6);
    expect(maya.inactivityDays).toBe(6);

    // Maya (space requested) and Priya (fatigue) do NOT deliver optional nudges
    expect(maya.proposedMessage).toBeNull();
    expect(priya.proposedMessage).toBeNull();

    // Mira (consistent daily) differs cleanly from Maya (space) & Priya (fatigue)
    expect(mira.finalDecision).not.toBe(maya.finalDecision);
    expect(noah.reason).not.toContain('distress');

    // Interactive override check: Noah asking for space updates his comparison outcome dynamically
    const modified = buildDailyVsQuietComparison(ANCHOR, {
      equalizeInactivityDays: 6,
      forceSpaceRequestIds: ['scenario_b_quiet_after_engagement'],
    });
    const noahWithSpace = modified.profiles.find(
      (p) => p.scenarioId === 'scenario_b_quiet_after_engagement',
    )!;
    expect(noahWithSpace.proposedMessage).toBeNull();
    expect(noahWithSpace.finalDecision).toBe('Chose not to send');

    // Verify any proposed copy adheres strictly to lock-screen and non-guilt policy
    for (const prof of [...report.profiles, ...modified.profiles]) {
      if (prof.proposedMessage) {
        const check = validateNotificationCopy(
          prof.proposedMessage.title,
          prof.proposedMessage.body,
          [prof.relevantConversationContext],
        );
        expect(check.valid).toBe(true);
      }
    }
  });

  it('Analytics tracks all 4 Wysa metric categories and refuses fake percentages when feedback is absent', () => {
    let state = createCustomUserState({
      id: 'usr_metrics_audit',
      displayName: 'MetricsAudit',
      nowIso: ANCHOR,
      selectedGoals: ['evening reflection'],
      preferredActivities: ['journaling'],
    });
    // Zero deliveries, zero feedback -> rates must be null
    const emptyMetrics = computeProductAnalytics(state, ANCHOR);
    expect(emptyMetrics.helpfulPer100Delivered).toBeNull();
    expect(emptyMetrics.helpfulnessAmongRespondents).toBeNull();
    expect(emptyMetrics.dismissalRate).toBeNull();
    expect(emptyMetrics.privacyViolationCount).toBe(0);

    // Trigger remind_less & pause_optional feedback -> guardrails increment accurately
    state = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: ANCHOR,
      feedbackType: 'remind_less',
      category: 'goal_checkin',
    }).state;
    state = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: ANCHOR,
      feedbackType: 'pause_optional',
    }).state;

    const updated = computeProductAnalytics(state, ANCHOR);
    expect(updated.remindLessCount).toBe(1);
    expect(updated.optOutOrPauseCount).toBeGreaterThanOrEqual(1);
    expect(updated.privacyViolationCount).toBe(0);
  });
});
