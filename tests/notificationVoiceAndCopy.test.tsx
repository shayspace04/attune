// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AttuneShell } from '../src/components/AttuneShell.tsx';
import { InboxScreen } from '../src/components/myspace/InboxScreen.tsx';
import { SCENARIO_LIBRARY } from '../src/data/scenarioLibrary.ts';
import {
  createCustomUserState,
  createLittleMomentsDemoInput,
} from '../src/data/syntheticFixtures.ts';
import {
  buildDailyVsQuietComparison,
  buildLittleMomentsComparison,
  buildOpenThreadComparison,
  buildSmallWinsDemoState,
} from '../src/engine/dailyQuietComparison.ts';
import { dispatchSimulationEvent, replayEventTimeline } from '../src/engine/eventDispatcher.ts';
import {
  buildCompositionContext,
  composeNotification,
  composeNotificationWithOptionalAi,
  validateNotificationCopy,
} from '../src/engine/nudgeComposer.ts';
import { runEvaluationCycle } from '../src/engine/simulationEngine.ts';
import type { SimulationState, SupportOpportunity } from '../src/types/models.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function makeBaseOpp(
  overrides: Partial<SupportOpportunity> = {},
): SupportOpportunity {
  return {
    id: 'opp_voice_test',
    userId: 'u_voice',
    category: 'gentle_exercise',
    supportingEventIds: ['ev_1'],
    supportingSignalIds: ['sig_1'],
    associatedGoal: 'stay calm',
    activityHint: 'box breathing',
    isOptionalNudge: true,
    createdAt: '2026-12-13T18:00:00.000Z',
    earliestEligibleAt: '2026-12-13T18:00:00.000Z',
    expiresAt: '2026-12-14T18:00:00.000Z',
    relevanceInputs: {
      goalAlignment: 0.9,
      explicitPreferenceAlignment: 0.9,
      evidenceRecency: 0.9,
      priorHelpfulness: 0.6,
      timingSuitability: 1,
      notificationFatigue: 0,
      contextUncertainty: 0.1,
    },
    relevanceScore: 0.85,
    status: 'VALIDATED',
    scheduledFor: '2026-12-13T18:30:00.000Z',
    decisionHistory: [],
    ...overrides,
  };
}

describe('ATTUNE Human-Centred Notification Voice & Microcopy System', () => {
  it('rejects generic wellness platitudes, emoji/exclamation spam, guilt, leaks, and unsupported progress claims', () => {
    const prohibitedSamples = [
      ['Gentle reminder', 'Just checking in on your wellness journey today!'],
      ['Pause now', 'Prioritise your mental wellbeing and nurture your inner peace.'],
      ['We noticed you haven’t been active', "We noticed you haven't been active for 5 days."],
      ['Caring note', "Don't forget to take care of yourself. I'm always here for you."],
      ['Let’s go!!', 'Take a break today!!'],
      ['Calm break ✨', 'Time for breathing ✨'],
      ['Check in', "Let's embark on this journey together for a high score."],
      ['Hey Mira', 'Mira, have you opened Mira today?'],
    ];

    for (const [title, body] of prohibitedSamples) {
      expect(
        validateNotificationCopy(title, body, [], {
          userDisplayName: 'Mira',
          enforceBrevity: true,
        }).valid,
      ).toBe(false);
    }

    // Unsupported progress claim when partial progress was NOT saved
    expect(
      validateNotificationCopy(
        'Pick up where you left off?',
        'Your memory match is right where you left it.',
        [],
        { hasPreservedProgress: false, enforceBrevity: true },
      ).valid,
    ).toBe(false);

    // Private conversation excerpt & Small Wins accomplishment detail rejection
    expect(
      validateNotificationCopy(
        'Check-in',
        'Thinking about how you spoke with my manager on Tuesday.',
        ['I finally spoke with my manager on Tuesday evening'],
      ).valid,
    ).toBe(false);
  });

  it('produces concept-distinct voice, truthful Open Thread continuity, and style/timing variation', () => {
    // 1. Requested reminder
    const req = composeNotification(
      makeBaseOpp({
        category: 'requested_reminder',
        isOptionalNudge: false,
        associatedGoal: 'evening stretch',
        activityHint: 'breathing',
      }),
    );
    expect(req.title).toBe('A reminder you asked for');
    expect(req.body.toLowerCase()).not.toContain('gentle reminder');
    expect(req.primaryActionLabel).toBe('Open activity');

    // 2. Gentle exercise (breathing)
    const ex = composeNotification(
      makeBaseOpp({ category: 'gentle_exercise', activityHint: 'box breathing' }),
    );
    expect(ex.title).toBe('Two quiet minutes?');
    expect(ex.primaryActionLabel).toBe('Take a break');

    // 3. Little Moments matches Tic-Tac-Toe vs Memory Match explicitly
    const ttt = composeNotification(
      makeBaseOpp({
        category: 'little_moments',
        associatedGoal: 'light-hearted break',
        activityHint: 'tic-tac-toe',
      }),
    );
    expect(ttt.title).toBe('X or O?');
    expect(ttt.body).toContain('tic-tac-toe');
    expect(ttt.primaryActionLabel).toBe("Let's play");

    const mem = composeNotification(
      makeBaseOpp({
        category: 'little_moments',
        associatedGoal: 'light-hearted break',
        activityHint: 'memory match',
      }),
    );
    expect(mem.body).toContain('memory game');
    expect(mem.primaryActionLabel).toBe("Let's play");

    // 4. Open Thread distinguishes genuinely preserved timer progress vs clean restart
    const otPreserved = composeNotification(
      makeBaseOpp({ category: 'open_thread', activityHint: 'short reflection' }),
      undefined,
      { hasPreservedProgress: true },
    );
    expect(otPreserved.body).toContain('right where you left it');
    expect(otPreserved.primaryActionLabel).toBe('Continue');

    const otFresh = composeNotification(
      makeBaseOpp({ category: 'open_thread', activityHint: 'memory match' }),
      undefined,
      { hasPreservedProgress: false },
    );
    expect(otFresh.body).toMatch(/fresh from the top/i);
    expect(otFresh.body).not.toContain('right where you left it');
    expect(otFresh.primaryActionLabel).toBe('Start again');

    // 5. Small Wins hides specific accomplishment detail from lock screen
    const sw = composeNotification(
      makeBaseOpp({
        category: 'small_wins',
        associatedGoal: 'appreciate progress',
        activityHint: 'set a healthy boundary on a tense call',
      }),
    );
    expect(sw.body.toLowerCase()).not.toContain('boundary');
    expect(sw.body.toLowerCase()).not.toContain('tense call');
    expect(sw.primaryActionLabel).toBe('Take a moment to reflect');

    // 6. Minimal communication style shifts wording cleanly
    const minimalGoal = composeNotification(
      makeBaseOpp({ category: 'goal_checkin', associatedGoal: 'sleep wind-down' }),
      undefined,
      {
        preferences: {
          selectedGoals: ['sleep wind-down'],
          preferredActivities: ['breathing'],
          preferredWindows: [{ startHour: 18, endHour: 21 }],
          quietHours: { enabled: true, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0 },
          disabledCategories: [],
          maxOptionalPerDay: 1,
          maxOptionalRolling7Days: 3,
          cooldownHours: 24,
          lowPressureMode: false,
          preferredCommunicationStyle: 'minimal',
        },
      },
    );
    expect(minimalGoal.title).toBe('Quick check-in');
  });

  it('prevents linguistic repetition across consecutive optional deliveries while keeping requested reminders consistent', () => {
    const tttOpp = makeBaseOpp({
      category: 'little_moments',
      activityHint: 'tic-tac-toe',
      associatedGoal: 'light-hearted break',
    });

    const first = composeNotification(tttOpp);
    const second = composeNotification(tttOpp, undefined, {
      localHour: 19,
      recentNotifications: [
        {
          id: 'notif_prev_1',
          userId: 'u_voice',
          opportunityId: 'opp_prev_1',
          category: 'little_moments',
          isOptionalNudge: true,
          timestamp: '2026-12-11T19:00:00.000Z',
          outcome: 'opened',
          composedTitle: first.title,
          composedBody: first.body,
          templateVariantId: first.templateVariantId,
          origin: 'attune_simulated',
        },
      ],
    });

    expect(second.templateVariantId).not.toBe(first.templateVariantId);
    expect(second.body).not.toBe(first.body);

    // Repeated explicit requested reminder prioritizes clarity cleanly without breaking rules
    const reqOpp = makeBaseOpp({
      category: 'requested_reminder',
      isOptionalNudge: false,
      associatedGoal: 'evening reflection',
    });
    const reqFirst = composeNotification(reqOpp);
    const reqRepeat = composeNotification(reqOpp, undefined, {
      localHour: 19,
      recentNotifications: [
        {
          id: 'notif_req_1',
          userId: 'u_voice',
          opportunityId: 'opp_req_1',
          category: 'requested_reminder',
          isOptionalNudge: false,
          timestamp: '2026-12-12T19:00:00.000Z',
          outcome: 'opened',
          composedTitle: reqFirst.title,
          composedBody: reqFirst.body,
          templateVariantId: reqFirst.templateVariantId,
          origin: 'attune_simulated',
        },
      ],
    });
    expect(reqRepeat.title).toBe('A reminder you asked for');
  });

  it('validates optional hybrid AI copy variations strictly and falls back deterministically when unsafe', async () => {
    const opp = makeBaseOpp({
      category: 'open_thread',
      activityHint: 'short reflection',
    });

    // Safe grounded refinement accepted
    const accepted = await composeNotificationWithOptionalAi(
      opp,
      { hasPreservedProgress: true },
      async () => ({
        title: 'Shall we continue?',
        body: 'Your short reflection is right where you left it if now suits you.',
      }),
    );
    expect(accepted.usedAiVariation).toBe(true);
    expect(accepted.composed.title).toBe('Shall we continue?');

    // Unsafe AI output (wellness platitude, false progress claim, or private quote) falls back to curated copy
    const fallbackPlatitude = await composeNotificationWithOptionalAi(
      opp,
      { hasPreservedProgress: false },
      async () => ({
        title: 'Your wellness journey',
        body: 'Right where you left it—nurture your inner peace today!',
      }),
    );
    expect(fallbackPlatitude.usedAiVariation).toBe(false);
    expect(fallbackPlatitude.composed.body).not.toContain('right where you left it');
    expect(fallbackPlatitude.composed.body).not.toContain('inner peace');

    // No refiner provided -> zero external calls
    const noCall = await composeNotificationWithOptionalAi(opp, { hasPreservedProgress: true });
    expect(noCall.usedAiVariation).toBe(false);
  });

  it('distinguishes Bad timing from Not relevant feedback and shifts scheduling without penalising activity affinity', () => {
    const createdIso = '2026-12-10T10:00:00.000Z';
    let state = createCustomUserState({
      id: 'u_fb_dims',
      displayName: 'Kiran',
      nowIso: createdIso,
      selectedGoals: ['stay calm'],
      preferredActivities: ['box breathing'],
      notificationConsent: true,
    });
    state.preferences.preferredWindows = [
      { startHour: 18, endHour: 22, label: 'Evening' },
    ];

    state = dispatchSimulationEvent(state, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-11T18:15:00.000Z',
      text: 'I want to practice box breathing to stay calm.',
    }).state;
    const delivered = state.notificationEvents.find((n) => n.origin !== 'imported_history');
    expect(delivered).toBeDefined();

    // User says "Bad timing" at 18:15 -> local hour 18 added to avoidTimingHours & 36h cooldown,
    // WITHOUT dropping priorHelpfulness below neutral!
    const afterBadTiming = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-11T18:20:00.000Z',
      feedbackType: 'bad_timing',
      opportunityId: delivered!.opportunityId,
      category: delivered!.category,
    }).state;
    expect(afterBadTiming.preferences.avoidTimingHours).toContain(18);
    expect(afterBadTiming.preferences.cooldownHours).toBeGreaterThanOrEqual(36);

    const laterScheduled = dispatchSimulationEvent(afterBadTiming, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-13T18:05:00.000Z',
      text: 'I want to stay calm with box breathing later.',
    }).state;
    const nextOpp = laterScheduled.opportunities.find(
      (o) =>
        (o.status === 'SCHEDULED' || o.status === 'DELIVERED') &&
        o.createdAt === '2026-12-13T18:05:00.000Z',
    );
    if (nextOpp?.scheduledFor) {
      expect(new Date(nextOpp.scheduledFor).getUTCHours()).not.toBe(18);
    }

    // Verify activity affinity itself remained neutral/positive after Bad timing
    const badTimingEval = runEvaluationCycle(afterBadTiming, '2026-12-14T19:30:00.000Z');
    const badTimingOpp = badTimingEval.opportunities
      .filter((o) => o.category === delivered!.category)
      .at(-1);
    expect(badTimingOpp?.relevanceInputs.priorHelpfulness).toBeGreaterThanOrEqual(0.55);

    // By contrast, "Not relevant" lowers future relevance score without blocking schedule hours
    const afterNotRelevant = dispatchSimulationEvent(state, {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: '2026-12-11T18:20:00.000Z',
      feedbackType: 'not_relevant',
      opportunityId: delivered!.opportunityId,
      category: delivered!.category,
    }).state;
    const reEval = runEvaluationCycle(afterNotRelevant, '2026-12-14T18:30:00.000Z');
    const latestCatOpp = reEval.opportunities
      .filter((o) => o.category === delivered!.category)
      .at(-1);
    expect(latestCatOpp?.relevanceInputs.priorHelpfulness).toBeLessThanOrEqual(0.1);
  });

  it('audits 32+ diverse synthetic runtime contexts across all five concepts, feedback dimensions, and silence cases', () => {
    const anchorIso = '2026-12-13T18:30:00.000Z';
    const inspected: Array<{
      label: string;
      status: string;
      title: string | null;
      body: string | null;
    }> = [];

    const recordState = (label: string, state: SimulationState) => {
      const attuneNotifs = state.notificationEvents.filter(
        (n) => n.origin !== 'imported_history' && n.outcome !== 'cancelled_before_delivery',
      );
      for (const n of attuneNotifs) {
        const validation = validateNotificationCopy(
          n.composedTitle,
          n.composedBody,
          state.conversationEvents.map((c) => c.text),
          {
            userDisplayName: state.user.displayName,
            enforceBrevity: true,
          },
        );
        expect(validation.valid).toBe(true);
      }
      const scheduledOrDelivered = state.opportunities.filter(
        (o) => o.status === 'SCHEDULED' || o.status === 'DELIVERED',
      );
      for (const o of scheduledOrDelivered) {
        const ctx = buildCompositionContext(o, state, o.scheduledFor ?? anchorIso);
        const c = composeNotification(o, undefined, ctx);
        expect(
          validateNotificationCopy(
            c.title,
            c.body,
            state.conversationEvents.map((ev) => ev.text),
            {
              userDisplayName: state.user.displayName,
              hasPreservedProgress: o.category === 'open_thread' ? ctx.hasPreservedProgress : undefined,
              enforceBrevity: true,
            },
          ).valid,
        ).toBe(true);
      }
      const last = attuneNotifs.at(-1);
      const lastSched = scheduledOrDelivered.at(-1)?.decisionHistory.at(-1)?.composedNotification;
      inspected.push({
        label,
        status: last ? 'DELIVERED' : scheduledOrDelivered.at(-1)?.status ?? 'SILENCE',
        title: last?.composedTitle ?? lastSched?.title ?? null,
        body: last?.composedBody ?? lastSched?.body ?? null,
      });
    };

    // 1–8. All 8 seeded scenarios
    for (const s of SCENARIO_LIBRARY) {
      const built = s.build(anchorIso);
      const res = replayEventTimeline(built.initialState, built.events);
      recordState(`Scenario:${s.id}`, res.state);
    }

    // 9–12. Daily vs Quiet equal 6d comparison + space override
    const dq = buildDailyVsQuietComparison(anchorIso, { equalizeInactivityDays: 6 });
    for (const p of dq.profiles) {
      recordState(`DailyQuiet6d:${p.displayName}`, p.runtimeState);
    }

    // 13–14. Little Moments Theo vs Sam
    for (const p of buildLittleMomentsComparison(anchorIso)) {
      recordState(`LittleMoments:${p.displayName}`, p.runtimeState);
    }

    // 15–16. Open Thread Iris vs Dana
    for (const p of buildOpenThreadComparison(anchorIso)) {
      recordState(`OpenThread4d:${p.displayName}`, p.runtimeState);
    }

    // 17. Small Wins Hannah
    recordState('SmallWins:Hannah', buildSmallWinsDemoState(anchorIso).runtimeState);

    // 18–32. Targeted variation & silence probes across styles, times, ambiguity, fatigue, completion, competition
    const probes: Array<{ label: string; build: () => SimulationState }> = [
      {
        label: 'Probe:MinimalStyle',
        build: () => {
          const s = createCustomUserState({
            id: 'p1',
            displayName: 'Reva',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['focus'],
            preferredActivities: ['box breathing'],
            notificationConsent: true,
          });
          s.preferences.preferredCommunicationStyle = 'minimal';
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:10:00.000Z',
            text: 'I want to practice box breathing to focus.',
          }).state;
        },
      },
      {
        label: 'Probe:MorningWindow',
        build: () => {
          const s = createCustomUserState({
            id: 'p2',
            displayName: 'Liam',
            nowIso: '2026-12-10T08:00:00.000Z',
            selectedGoals: ['manage stress'],
            preferredActivities: ['grounding'],
            notificationConsent: true,
          });
          s.preferences.preferredWindows = [{ startHour: 8, endHour: 11, label: 'Morning' }];
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T09:00:00.000Z',
            text: 'Could you remind me to try grounding tomorrow morning?',
          }).state;
        },
      },
      {
        label: 'Probe:AmbiguousTentative',
        build: () => {
          const s = createCustomUserState({
            id: 'p3',
            displayName: 'Mina',
            nowIso: '2026-12-10T10:00:00.000Z',
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'Maybe I will try journaling sometime.',
          }).state;
        },
      },
      {
        label: 'Probe:MemoryMatchPlay',
        build: () => {
          const s = createLittleMomentsDemoInput(anchorIso).theoInitial;
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: anchorIso,
            text: 'I would like a quick round of memory match without chatting.',
          }).state;
        },
      },
      {
        label: 'Probe:OpenThreadCleanRestart',
        build: () => {
          const s = createCustomUserState({
            id: 'p5',
            displayName: 'Tara',
            nowIso: '2026-12-08T10:00:00.000Z',
            selectedGoals: ['light-hearted break'],
            preferredActivities: ['memory match'],
            notificationConsent: true,
          });
          const s2 = dispatchSimulationEvent(s, {
            type: 'ACTIVITY_ABANDONED',
            timestamp: '2026-12-09T18:00:00.000Z',
            activityName: 'memory match',
            associatedGoal: 'light-hearted break',
          }).state;
          return dispatchSimulationEvent(s2, {
            type: 'TIME_ADVANCED',
            timestamp: anchorIso,
          }).state;
        },
      },
      {
        label: 'Probe:CompletedBeforeDelivery',
        build: () => {
          const s = createCustomUserState({
            id: 'p6',
            displayName: 'Noor',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['evening reflection'],
            notificationConsent: true,
          });
          const s2 = dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T10:00:00.000Z',
            text: 'Could you remind me to reflect tomorrow evening?',
          }).state;
          return dispatchSimulationEvent(s2, {
            type: 'ACTIVITY_COMPLETED',
            timestamp: '2026-12-13T11:00:00.000Z',
            activityName: 'short reflection',
            associatedGoal: 'evening reflection',
            relatedCategory: 'requested_reminder',
          }).state;
        },
      },
      {
        label: 'Probe:StopReminders',
        build: () => {
          const s = createCustomUserState({
            id: 'p7',
            displayName: 'Omar',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['evening reflection'],
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'Please stop sending me journaling reminders.',
          }).state;
        },
      },
      {
        label: 'Probe:SafetyExcluded',
        build: () => {
          const s = createCustomUserState({
            id: 'p8',
            displayName: 'Rohan',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['stay calm'],
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'I feel hopeless and do not want to be here.',
          }).state;
        },
      },
      {
        label: 'Probe:ScheduleShiftEveningAvoided',
        build: () => {
          const s = createCustomUserState({
            id: 'p9',
            displayName: 'Zara',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['stay calm'],
            preferredActivities: ['box breathing'],
            notificationConsent: true,
          });
          s.preferences.preferredWindows = [
            { startHour: 9, endHour: 12, label: 'Morning' },
            { startHour: 18, endHour: 21, label: 'Evening' },
          ];
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T17:50:00.000Z',
            text: 'My work schedule has changed, so evenings are not convenient.',
          }).state;
        },
      },
      {
        label: 'Probe:QuietHoursDeferral',
        build: () => {
          const s = createCustomUserState({
            id: 'p10',
            displayName: 'Vik',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['sleep wind-down'],
            notificationConsent: true,
          });
          s.preferences.quietHours = { enabled: true, startHour: 21, startMinute: 0, endHour: 8, endMinute: 0 };
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T22:30:00.000Z',
            text: 'Remind me about sleep wind-down.',
          }).state;
        },
      },
      {
        label: 'Probe:ConsentWithdrawn',
        build: () => {
          const s = createCustomUserState({
            id: 'p11',
            displayName: 'Eva',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['stay calm'],
            notificationConsent: false,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'I want to stay calm.',
          }).state;
        },
      },
      {
        label: 'Probe:CompetingMoments',
        build: () => {
          const s = createCustomUserState({
            id: 'p12',
            displayName: 'Devon',
            nowIso: '2026-12-10T10:00:00.000Z',
            selectedGoals: ['evening reflection', 'light-hearted break'],
            preferredActivities: ['short reflection', 'tic-tac-toe'],
            notificationConsent: true,
          });
          const s2 = dispatchSimulationEvent(s, {
            type: 'ACTIVITY_ABANDONED',
            timestamp: '2026-12-13T18:05:00.000Z',
            activityName: 'short reflection',
            associatedGoal: 'evening reflection',
            pausedRemainingSeconds: 95,
          }).state;
          return dispatchSimulationEvent(s2, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:15:00.000Z',
            text: 'Small win today: I handled a tense moment calmly, and maybe tic-tac-toe too.',
          }).state;
        },
      },
      {
        label: 'Probe:PassiveInterestNoAutoPush',
        build: () => {
          const s = createCustomUserState({
            id: 'p13',
            displayName: 'Jia',
            nowIso: '2026-12-10T10:00:00.000Z',
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'I like breathing exercises, but I do not want reminders.',
          }).state;
        },
      },
      {
        label: 'Probe:MixedSmallWinHeld',
        build: () => {
          const s = createCustomUserState({
            id: 'p14',
            displayName: 'Ken',
            nowIso: '2026-12-10T10:00:00.000Z',
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: '2026-12-13T18:00:00.000Z',
            text: 'I finished the presentation but I feel exhausted and overwhelmed.',
          }).state;
        },
      },
      {
        label: 'Probe:CompletedRoutineNoSmallWin',
        build: () => {
          const s = createCustomUserState({
            id: 'p15',
            displayName: 'Asha',
            nowIso: '2026-12-10T10:00:00.000Z',
            notificationConsent: true,
          });
          return dispatchSimulationEvent(s, {
            type: 'ACTIVITY_COMPLETED',
            timestamp: '2026-12-13T18:00:00.000Z',
            activityName: 'box breathing',
            durationMinutes: 2,
          }).state;
        },
      },
      {
        label: 'Probe:UnspokenDraftIgnored',
        build: () =>
          createCustomUserState({
            id: 'p16',
            displayName: 'Sia',
            nowIso: anchorIso,
            notificationConsent: true,
          }),
      },
    ];

    for (const p of probes) {
      recordState(p.label, p.build());
    }

    expect(inspected.length).toBeGreaterThanOrEqual(32);
    expect(inspected.some((r) => r.status === 'DELIVERED')).toBe(true);
    expect(inspected.some((r) => r.status === 'SILENCE')).toBe(true);
  });

  it('exposes Bad timing / Not relevant feedback cleanly in Inbox and voice tone selector in You without forcing surveys', () => {
    const base = createCustomUserState({
      id: 'u_ui_fb',
      displayName: 'Amina',
      nowIso: '2026-12-10T10:00:00.000Z',
      selectedGoals: ['stay calm'],
      preferredActivities: ['box breathing'],
      notificationConsent: true,
    });
    const state = dispatchSimulationEvent(base, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-13T18:10:00.000Z',
      text: 'I want to practice box breathing to stay calm.',
    }).state;

    const captured: string[] = [];
    render(
      <InboxScreen
        simulation={state}
        onRespondNotification={() => {}}
        onSubmitFeedback={(type) => captured.push(type)}
      />,
    );

    // Secondary granular options live behind "More options" (never forced as a mandatory survey)
    expect(screen.queryByRole('button', { name: 'Bad timing' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bad timing' }));
    expect(captured).toContain('bad_timing');

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not relevant' }));
    expect(captured).toContain('not_relevant');

    // Full shell check: YouScreen exposes communication tone controls
    cleanup();
    render(<AttuneShell />);
    fireEvent.click(screen.getByRole('button', { name: /jump straight into Mira/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /^You$/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Minimal/i }));
    expect(screen.getByText(/Preferred reminder voice set to Minimal/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Minimal/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Warm & brief/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('never echoes multi-word LLM goal phrases or throws when user chat overlaps curated template phrases', () => {
    const longGoalOpp = makeBaseOpp({
      id: 'opp_long_phrase',
      userId: 'u_long',
      category: 'goal_checkin',
      supportingEventIds: ['ev_long'],
      associatedGoal: 'evening reflection using journaling',
      activityHint: 'evening reflection using journaling',
    });

    const composed = composeNotification(longGoalOpp, undefined, {
      preferences: {
        selectedGoals: ['evening reflection using journaling'],
        preferredActivities: [],
        preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
        quietHours: { enabled: true, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0 },
        disabledCategories: [],
        maxOptionalPerDay: 1,
        maxOptionalRolling7Days: 3,
        cooldownHours: 24,
        lowPressureMode: false,
        preferredCommunicationStyle: 'minimal',
      },
      submittedConversationTexts: [
        'I want to build a routine for evening reflection using journaling.',
      ],
      localHour: 18,
    });

    expect(composed.body).not.toContain('evening reflection using journaling');
    expect(
      validateNotificationCopy(
        composed.title,
        composed.body,
        ['I want to build a routine for evening reflection using journaling.'],
        { enforceBrevity: true },
      ).valid,
    ).toBe(true);

    // Even if submitted text deliberately contains exact template 4-grams, composeNotification
    // falls back safely instead of crashing UI evaluation.
    const adversarial = composeNotification(longGoalOpp, undefined, {
      submittedConversationTexts: [
        'Here for evening reflection when tonight feels quiet. Here if you want a moment for your goal.',
      ],
      localHour: 13,
    });
    expect(adversarial.title.length).toBeGreaterThan(0);
    expect(adversarial.body.length).toBeGreaterThan(0);
  });

  it('prevents ungrammatical dynamic copy across verb-leading goals, noun phrases, and unfamiliar goal inputs', () => {
    // 1. Validation directly catches malformed grammar patterns
    expect(
      validateNotificationCopy(
        'Checking in',
        'If you have a minute for stay calm, a step is ready.',
      ).valid,
    ).toBe(false);
    expect(
      validateNotificationCopy(
        'Pick up where you left off?',
        'Your a calm break is waiting for you.',
      ).valid,
    ).toBe(false);
    expect(
      validateNotificationCopy('Pause', 'Short calm break break whenever you want.').valid,
    ).toBe(false);

    // 2. Dynamic composition produces natural phrasing across verb, noun, and unfamiliar goals
    const cases: Array<{
      goal: string;
      activity: string;
      category: SupportOpportunity['category'];
      style: 'warm' | 'minimal' | 'light_playful';
      hour: number;
      preserved?: boolean;
      forbidden?: RegExp;
    }> = [
      { goal: 'stay calm', activity: 'stay calm', category: 'goal_checkin', style: 'warm', hour: 13, forbidden: /\bfor stay calm\b|\bshort.*step\b/i },
      { goal: 'stay calm', activity: 'box breathing', category: 'goal_checkin', style: 'minimal', hour: 14, forbidden: /\bfor stay calm\b/i },
      { goal: 'manage stress', activity: 'quiet pause', category: 'requested_reminder', style: 'warm', hour: 10, forbidden: /\babout manage stress\b|\bfor manage stress\b/i },
      { goal: 'sleep wind-down', activity: 'grounding', category: 'goal_checkin', style: 'minimal', hour: 20, forbidden: /\byour a\b/i },
      { goal: 'evening reflection', activity: 'journaling', category: 'goal_checkin', style: 'warm', hour: 19, forbidden: /\bto evening reflection\b/i },
      { goal: 'stay calm', activity: 'stay calm', category: 'open_thread', style: 'warm', hour: 14, preserved: true, forbidden: /\byour a\b/i },
      { goal: 'calm my mind before commuting', activity: 'reading before lights out', category: 'gentle_exercise', style: 'minimal', hour: 21, forbidden: /\bshort.*break break\b|\byour a\b/i },
      { goal: 'untangle worried thoughts before presentations', activity: 'stretch', category: 'requested_reminder', style: 'warm', hour: 9, forbidden: /presentations|\bfor stretch\b/i },
      { goal: 'play break', activity: 'tic-tac-toe', category: 'little_moments', style: 'light_playful', hour: 15 },
      { goal: 'recognize progress', activity: 'finished a long tax form', category: 'small_wins', style: 'warm', hour: 18, forbidden: /tax form/i },
    ];

    for (const c of cases) {
      const opp = makeBaseOpp({
        category: c.category,
        associatedGoal: c.goal,
        activityHint: c.activity,
      });
      const composed = composeNotification(opp, undefined, {
        preferences: {
          selectedGoals: [c.goal],
          preferredActivities: [c.activity],
          preferredWindows: [{ startHour: 9, endHour: 21 }],
          quietHours: { enabled: true, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0 },
          disabledCategories: [],
          maxOptionalPerDay: 1,
          maxOptionalRolling7Days: 3,
          cooldownHours: 24,
          lowPressureMode: false,
          preferredCommunicationStyle: c.style,
        },
        hasPreservedProgress: c.preserved,
        localHour: c.hour,
      });

      const validation = validateNotificationCopy(composed.title, composed.body, [], {
        hasPreservedProgress: c.category === 'open_thread' ? c.preserved : undefined,
        enforceBrevity: true,
        forbiddenDetails: c.category === 'small_wins' ? [c.activity] : [],
      });
      expect(validation.valid, `${c.category}/${c.goal}: ${composed.title} | ${composed.body} -> ${validation.violations.join(',')}`).toBe(true);
      if (c.forbidden) {
        expect(`${composed.title} ${composed.body}`).not.toMatch(c.forbidden);
      }
      expect(`${composed.title} ${composed.body}`).not.toMatch(/\b(feel free to skip|optional, anytime|no scores tracked)\b/i);
    }
  });
});
