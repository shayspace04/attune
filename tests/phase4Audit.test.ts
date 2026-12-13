import { describe, expect, it } from 'vitest';
import { SCENARIO_LIBRARY } from '../src/data/scenarioLibrary.ts';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import {
  dispatchSimulationEvent,
  replayEventTimeline,
} from '../src/engine/eventDispatcher.ts';
import { LocalBaselineSemanticExtractor } from '../src/engine/semanticExtractor.ts';
import { compareOrchestrationStrategies } from '../src/engine/strategyComparison.ts';
import { parseIsoMs } from '../src/utils/time.ts';

describe('ATTUNE Phase 4 — Deep Product, Analytics, Fairness & Extraction Audit', () => {
  it('extracts multiple activities in a single message and handles fewer-reminders & consent-withdrawal phrasing', () => {
    const extractor = new LocalBaselineSemanticExtractor();
    const now = '2026-12-13T14:00:00.000Z';

    const multi = extractor.extract(
      [
        {
          id: 'p4_multi',
          userId: 'u_p4',
          submitted: true,
          timestamp: now,
          text: 'I want to build a routine with box breathing and journaling this week.',
        },
      ],
      now,
    );
    const activities = multi.structuredSignals
      .filter((s) => s.signalType === 'preferred_activity')
      .map((s) => s.associatedActivityOrGoal);
    expect(activities).toContain('box breathing');
    expect(activities).toContain('journaling');

    const fewer = extractor.extract(
      [
        {
          id: 'p4_fewer',
          userId: 'u_p4',
          submitted: true,
          timestamp: now,
          text: 'Please send me fewer reminders for a bit.',
        },
      ],
      now,
    );
    expect(fewer.structuredSignals.some((s) => s.signalType === 'request_for_space')).toBe(true);

    const withdraw = extractor.extract(
      [
        {
          id: 'p4_withdraw',
          userId: 'u_p4',
          submitted: true,
          timestamp: now,
          text: 'I am withdrawing my notification consent now.',
        },
      ],
      now,
    );
    expect(withdraw.structuredSignals.some((s) => s.signalType === 'stop_reminders')).toBe(true);
  });

  it('audits all 8 seeded scenarios for chronological order, determinism, and imported-history separation', () => {
    const anchor = '2026-12-13T18:30:00.000Z';
    for (const scen of SCENARIO_LIBRARY) {
      const build1 = scen.build(anchor);
      const build2 = scen.build(anchor);

      // Verify chronological consistency of raw events
      for (let i = 1; i < build1.events.length; i++) {
        expect(parseIsoMs(build1.events[i].timestamp)).toBeGreaterThanOrEqual(
          parseIsoMs(build1.events[i - 1].timestamp),
        );
      }

      // Replay determinism under identical inputs
      const rep1 = replayEventTimeline(build1.initialState, build1.events);
      const rep2 = replayEventTimeline(build2.initialState, build2.events);
      expect(rep1.state.opportunities.map((o) => [o.id, o.status])).toEqual(
        rep2.state.opportunities.map((o) => [o.id, o.status]),
      );
      expect(rep1.state.notificationEvents.length).toBe(
        rep2.state.notificationEvents.length,
      );
    }

    // Scenario C: imported historical notifications are NOT counted as ATTUNE-generated deliveries
    const scenC = SCENARIO_LIBRARY.find((s) => s.code === 'C')!;
    const { initialState, events } = scenC.build(anchor);
    const replayedC = replayEventTimeline(initialState, events);
    const analyticsC = computeProductAnalytics(replayedC.state, replayedC.clockIso);

    expect(analyticsC.importedHistoricalNotifications).toBe(2);
    expect(analyticsC.deliveredNotifications).toBe(0);
    expect(analyticsC.dismissalRate).toBeNull();
  });

  it('separates helpfulPer100Delivered, helpfulnessAmongRespondents, feedbackResponseRate, and prevents double-counting', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = createCustomUserState({
      id: 'u_analytics_sep',
      displayName: 'Analytics Audit',
      nowIso: '2026-12-10T09:00:00.000Z',
      selectedGoals: ['focus'],
    });
    state.preferences.preferredWindows = [{ startHour: 12, endHour: 18 }];
    state = dispatchSimulationEvent(state, { type: 'TIME_ADVANCED', timestamp: t0 }).state;
    // Note: TIME_ADVANCED runs revalidation only; trigger initial evaluation via PREFERENCE_UPDATED
    state = dispatchSimulationEvent(state, {
      type: 'PREFERENCE_UPDATED',
      timestamp: t0,
      partial: {},
    }).state;

    const deliveredOppId = state.notificationEvents[0].opportunityId;

    // Submit identical helpful feedback twice -> deduplicated!
    state = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-13T14:05:00.000Z',
      feedbackType: 'helpful',
      opportunityId: deliveredOppId,
      category: 'goal_checkin',
    }).state;
    state = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-13T14:06:00.000Z',
      feedbackType: 'helpful',
      opportunityId: deliveredOppId,
      category: 'goal_checkin',
    }).state;

    const report = computeProductAnalytics(state, '2026-12-13T14:10:00.000Z');
    expect(report.deliveredNotifications).toBe(1);
    expect(report.helpfulFeedbackCount).toBe(1); // no double count
    expect(report.helpfulPer100Delivered).toBe(100);
    expect(report.helpfulnessAmongRespondents).toBe(1);
    expect(report.feedbackResponseRate).toBe(1);
  });

  it('ensures strategy comparison excludes interactive counterfactual feedback and marks user reaction Unknown', () => {
    const t0 = '2026-12-13T14:00:00.000Z';
    let state = createCustomUserState({
      id: 'u_fairness',
      displayName: 'Fairness Audit',
      nowIso: '2026-12-10T09:00:00.000Z',
      selectedGoals: ['focus'],
    });
    state = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-13T13:00:00.000Z',
      feedbackType: 'not_helpful',
      category: 'goal_checkin',
    }).state;

    const report = compareOrchestrationStrategies(state, t0);
    expect(report.strategies).toHaveLength(3);
    for (const s of report.strategies) {
      expect(s.counterfactualUserReaction).toContain('Unknown');
    }
  });

  it('reconciles stem variants (meditate vs meditation) and same-event split request+stop contradictions', () => {
    const t0 = '2026-12-13T18:00:00.000Z';
    const state = createCustomUserState({
      id: 'u_stem_contra',
      displayName: 'Stem Contra',
      nowIso: t0,
    });
    state.conversationEvents.push({
      id: 'ev_split_llm',
      userId: state.user.id,
      submitted: true,
      timestamp: t0,
      text: 'Please nudge me to meditate tonight, actually never mind stop sending me meditation reminders.',
    });

    // Simulate the exact 2-signal split returned by live LLM (requested_reminder 'meditate' + stop_reminders 'meditation')
    const out = dispatchSimulationEvent(
      state,
      { type: 'PREFERENCE_UPDATED', timestamp: t0, partial: {} },
      {
        precomputedExtraction: {
          providerName: 'openai-compatible:mock',
          isLocalBaseline: false,
          mode: 'llm_live',
          status: 'extracted',
          items: [
            {
              signalType: 'requested_reminder',
              extractedPreferenceOrGoal: 'meditate',
              supportingEventId: 'ev_split_llm',
              evidenceExcerpt: 'Please nudge me to meditate tonight',
              isExplicit: true,
              uncertainty: 0.1,
              timestamp: t0,
              suggestedOpportunityCategory: 'requested_reminder',
            },
            {
              signalType: 'stop_reminders',
              extractedPreferenceOrGoal: 'meditation',
              supportingEventId: 'ev_split_llm',
              evidenceExcerpt: 'actually never mind stop sending me meditation reminders',
              isExplicit: true,
              uncertainty: 0.05,
              timestamp: t0,
              suggestedOpportunityCategory: null,
            },
          ],
          structuredSignals: [],
          insufficientEvidenceEventIds: [],
          validationErrors: [],
          notes: [],
        },
      },
    ).state;

    expect(out.notificationEvents).toHaveLength(0);
    expect(out.lastCycleSummary?.reconciledContext?.conflicts.length).toBeGreaterThanOrEqual(1);
    expect(out.lastCycleSummary?.reconciledContext?.supersededSignals.length).toBeGreaterThanOrEqual(1);
  });
});
