import { describe, expect, it } from 'vitest';
import {
  handleExtractContextHttp,
  resetEndpointRateLimitsForTest,
} from '../api/extract-context.ts';
import { SCENARIO_LIBRARY } from '../src/data/scenarioLibrary.ts';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import {
  dispatchSimulationEvent,
  replayEventTimeline,
} from '../src/engine/eventDispatcher.ts';
import { compareOrchestrationStrategies } from '../src/engine/strategyComparison.ts';

describe('ATTUNE Phase 3 — Seeded Scenario Library, Analytics, Comparison & Unseen User Acceptance', () => {
  it('replays all 8 seeded scenarios (A–H) chronologically through the real engine without hardcoded decisions', () => {
    const anchorIso = '2026-12-13T18:30:00.000Z';
    expect(SCENARIO_LIBRARY).toHaveLength(8);

    const outcomes = new Map<string, ReturnType<typeof replayEventTimeline>>();
    for (const scen of SCENARIO_LIBRARY) {
      const { initialState, events } = scen.build(anchorIso);
      expect(initialState.opportunities).toHaveLength(0);
      expect(
        initialState.notificationEvents.filter((n) => n.origin !== 'imported_history'),
      ).toHaveLength(0);
      expect(scen.historySpanDays).toBeGreaterThanOrEqual(7);
      expect(scen.historySpanDays).toBeLessThanOrEqual(30);

      const replayed = replayEventTimeline(initialState, events);
      outcomes.set(scen.code, replayed);
    }

    // Scenario F: Activity completed before delivery -> cancelled
    const scenF = outcomes.get('F')!;
    expect(scenF.state.notificationEvents).toHaveLength(0);
    expect(scenF.state.opportunities.some((o) => o.status === 'CANCELLED')).toBe(true);

    // Scenario G: Taking a break -> zero delivered notifications
    const scenG = outcomes.get('G')!;
    expect(scenG.state.notificationEvents).toHaveLength(0);

    // Scenario H: Insufficient context -> zero opportunities, zero notifications
    const scenH = outcomes.get('H')!;
    expect(scenH.state.opportunities).toHaveLength(0);
    expect(scenH.state.notificationEvents).toHaveLength(0);
  });

  it('computes product analytics strictly from recorded events and flags insufficient feedback honestly', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    const emptyUser = createCustomUserState({
      id: 'u_analytics_empty',
      displayName: 'Empty',
      nowIso: t0,
    });
    const emptyReport = computeProductAnalytics(emptyUser, t0);
    expect(emptyReport.hasData).toBe(false);
    expect(emptyReport.hasFeedbackData).toBe(false);
    expect(emptyReport.feedbackResponseRate).toBeNull();
    expect(emptyReport.dismissalRate).toBeNull();

    // Replay Scenario C (fatigued user with feedback & dismissals)
    const scenC = SCENARIO_LIBRARY.find((s) => s.code === 'C')!;
    const { initialState, events } = scenC.build('2026-12-13T18:30:00.000Z');
    const replayed = replayEventTimeline(initialState, events);
    const reportC = computeProductAnalytics(replayed.state, replayed.clockIso);

    expect(reportC.hasData).toBe(true);
    expect(reportC.hasFeedbackData).toBe(true);
    expect(reportC.totalEvaluatedOpportunities).toBeGreaterThanOrEqual(1);
    expect(reportC.unhelpfulFeedbackCount).toBe(1);
    expect(reportC.attentionBudgetViolations).toBe(0);
  });

  it('evaluates three orchestration strategies dynamically from identical synthetic inputs', () => {
    const scenD = SCENARIO_LIBRARY.find((s) => s.code === 'D')!;
    const { initialState, events } = scenD.build('2026-12-13T18:30:00.000Z');
    const replayed = replayEventTimeline(initialState, events);

    const report = compareOrchestrationStrategies(replayed.state, replayed.clockIso);
    expect(report.isSimulationOnly).toBe(true);
    expect(report.strategies).toHaveLength(3);
    expect(report.strategies[2].attentionBudgetExceedances).toBe(0);
    expect(report.strategies[2].deliveriesDuringUncertainOrSupersededContext).toBe(0);
  });

  it('enforces payload size cap (413) and sliding-window rate limits (429) on /api/extract-context', async () => {
    resetEndpointRateLimitsForTest();
    const bigText = 'x'.repeat(17_000);
    const oversizedRes = await handleExtractContextHttp(
      'POST',
      {
        events: [
          {
            id: 'ev_big',
            userId: 'u',
            submitted: true,
            timestamp: '2026-12-13T12:00:00.000Z',
            text: bigText,
          },
        ],
        evaluatedAt: '2026-12-13T12:00:00.000Z',
      },
      {},
      'rate_test_client_1',
    );
    expect(oversizedRes.statusCode).toBe(413);

    // Exhaust 30-request window on a dedicated test client key
    for (let i = 0; i < 30; i++) {
      const okRes = await handleExtractContextHttp(
        'POST',
        { events: [], evaluatedAt: '2026-12-13T12:00:00.000Z' },
        {},
        'rate_test_client_2',
      );
      expect(okRes.statusCode).toBe(200);
    }
    const blockedRes = await handleExtractContextHttp(
      'POST',
      { events: [], evaluatedAt: '2026-12-13T12:00:00.000Z' },
      {},
      'rate_test_client_2',
    );
    expect(blockedRes.statusCode).toBe(429);
    resetEndpointRateLimitsForTest();
  });

  it('Acceptance Test (Section 18): unseen custom user journey changes dynamically when one variable changes', () => {
    const startIso = '2026-12-14T09:00:00.000Z';
    const baseUser = createCustomUserState({
      id: 'unseen_acceptance_user_404',
      displayName: 'Unseen Journey User',
      nowIso: startIso,
      selectedGoals: ['calm focus'],
      preferredActivities: ['grounding'],
    });
    baseUser.user.timezone = 'Europe/London';
    baseUser.preferences.preferredWindows = [{ startHour: 13, endHour: 17 }];

    // Run A: User submits explicit reminder request + goal activity -> delivers in afternoon
    let runA = dispatchSimulationEvent(baseUser, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: 'Could you remind me about grounding tomorrow afternoon?',
    }).state;
    runA = dispatchSimulationEvent(runA, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-14T10:05:00.000Z',
      feedbackType: 'helpful',
      category: 'requested_reminder',
    }).state;
    runA = dispatchSimulationEvent(runA, {
      type: 'TIME_ADVANCED',
      timestamp: '2026-12-15T14:15:00.000Z', // Tomorrow afternoon in London
    }).state;

    const deliveredReqA = runA.opportunities.find((o) => o.category === 'requested_reminder');
    expect(deliveredReqA?.status).toBe('DELIVERED');
    expect(runA.notificationEvents.length).toBeGreaterThanOrEqual(1);

    // Run B: Identical journey with ONE changed variable — user completes grounding before delivery
    let runB = dispatchSimulationEvent(baseUser, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-14T10:00:00.000Z',
      text: 'Could you remind me about grounding tomorrow afternoon?',
    }).state;
    runB = dispatchSimulationEvent(runB, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-14T10:05:00.000Z',
      feedbackType: 'helpful',
      category: 'requested_reminder',
    }).state;
    runB = dispatchSimulationEvent(runB, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-15T12:00:00.000Z', // Changed variable: completed before 14:00 delivery
      activityName: 'grounding',
      associatedGoal: 'calm focus',
      relatedCategory: 'requested_reminder',
    }).state;
    runB = dispatchSimulationEvent(runB, {
      type: 'TIME_ADVANCED',
      timestamp: '2026-12-15T14:15:00.000Z',
    }).state;

    const cancelledReqB = runB.opportunities.find((o) => o.category === 'requested_reminder');
    expect(cancelledReqB?.status).toBe('CANCELLED');
    expect(
      cancelledReqB?.decisionHistory.at(-1)?.reasons[0].code,
    ).toBe('ACTIVITY_ALREADY_COMPLETED');
  });
});
