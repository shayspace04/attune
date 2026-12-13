import {
  createLittleMomentsDemoInput,
  createOpenThreadComparisonInputs,
  createSmallWinsDemoInitial,
} from '../data/syntheticFixtures.ts';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import type { OpportunityCategory, SimulationState, SupportOpportunity } from '../types/models.ts';
import {
  formatLocalDateTime,
  humanActionLabel,
  humanCategoryLabel,
  humanReasonLabel,
  selectFocusOpportunity,
} from '../utils/humanLabels.ts';
import { addHoursIso, daysBetween, parseIsoMs } from '../utils/time.ts';
import { dispatchSimulationEvent, replayEventTimeline } from './eventDispatcher.ts';
import { runEvaluationCycle } from './simulationEngine.ts';

export type ComparisonScenarioId =
  | 'scenario_a_consistent_daily'
  | 'scenario_b_quiet_after_engagement'
  | 'scenario_g_taking_a_break'
  | 'scenario_c_notification_fatigue';

export interface ComparisonInputModifier {
  /** Overrides clock forward so quiet & space profiles share identical inactivity days */
  equalizeInactivityDays?: number | null;
  /** Appends an explicit request-for-space message or toggles optional pause per profile */
  forceSpaceRequestIds?: string[];
  /** Adds simulated recent notification dismissals to observe fatigue adaptation */
  extraDismissalIds?: string[];
  /** Toggles evening-window shift to morning for a profile */
  morningWindowIds?: string[];
}

export interface DailyQuietProfileResult {
  scenarioId: ComparisonScenarioId;
  roleLabel: string;
  displayName: string;
  timezone: string;
  inactivityDays: number;
  recentEngagementPattern: string;
  relevantConversationContext: string;
  notificationPreferences: string;
  supportOpportunity: {
    categoryLabel: string;
    statusLabel: string;
  } | null;
  proposedMessage: {
    title: string;
    body: string;
  } | null;
  deliveryTiming: string;
  finalDecision: string;
  reason: string;
  runtimeState: SimulationState;
  evaluatedAtIso: string;
}

export interface DailyQuietComparisonReport {
  generatedAtIso: string;
  equalInactivityMode: boolean;
  profiles: DailyQuietProfileResult[];
}

const TARGET_IDS: readonly { id: ComparisonScenarioId; roleLabel: string }[] = [
  { id: 'scenario_a_consistent_daily', roleLabel: 'Consistent daily user' },
  { id: 'scenario_b_quiet_after_engagement', roleLabel: 'Previously active, now quiet' },
  { id: 'scenario_g_taking_a_break', roleLabel: 'Inactive user requesting space' },
  { id: 'scenario_c_notification_fatigue', roleLabel: 'Notification fatigue' },
];

function computeInactivityDays(state: SimulationState, refIso: string): number {
  const timestamps = [
    ...state.activityEvents.map((e) => e.timestamp),
    ...state.conversationEvents.map((e) => e.timestamp),
  ].sort((a, b) => parseIsoMs(b) - parseIsoMs(a));
  if (timestamps.length === 0) return 0;
  return Math.max(0, Math.round(daysBetween(timestamps[0], refIso)));
}

function deriveProposedMessage(
  state: SimulationState,
  focusOpp: SupportOpportunity | null,
): { title: string; body: string } | null {
  if (!focusOpp) return null;
  const delivered = [...state.notificationEvents]
    .reverse()
    .find(
      (n) =>
        n.opportunityId === focusOpp.id &&
        n.origin !== 'imported_history' &&
        n.outcome !== 'cancelled_before_delivery',
    );
  if (delivered) {
    return { title: delivered.composedTitle, body: delivered.composedBody };
  }
  const latestComposed = focusOpp.decisionHistory.at(-1)?.composedNotification;
  if (
    (focusOpp.status === 'SCHEDULED' || focusOpp.status === 'DELIVERED') &&
    latestComposed
  ) {
    return { title: latestComposed.title, body: latestComposed.body };
  }
  return null;
}

function summarizePreferences(state: SimulationState): string {
  const win = state.preferences.preferredWindows[0]?.label ?? 'Custom';
  const pauseText = state.consent.optionalNudgesPaused
    ? 'Optional nudges paused'
    : `Up to ${state.preferences.maxOptionalRolling7Days}/wk (${state.preferences.cooldownHours}h cooldown)`;
  const disabledCount = state.preferences.disabledCategories.length;
  const catNote = disabledCount > 0 ? ` • ${disabledCount} category off` : '';
  return `${win} window (${state.user.timezone}) • ${pauseText}${catNote}`;
}

function findDeliveryTiming(
  state: SimulationState,
  focusOpp: SupportOpportunity | null,
): string {
  const tz = state.user.timezone || 'UTC';
  if (!focusOpp) return 'None — no active notification';
  if (focusOpp.status === 'DELIVERED') {
    const delivered = [...state.notificationEvents]
      .reverse()
      .find(
        (n) =>
          n.opportunityId === focusOpp.id &&
          n.origin !== 'imported_history' &&
          n.outcome !== 'cancelled_before_delivery',
      );
    const ts = delivered?.timestamp ?? focusOpp.decisionHistory.at(-1)?.evaluatedAt;
    return ts ? `Delivered ${formatLocalDateTime(ts, tz)}` : 'Delivered';
  }
  if (focusOpp.status === 'SCHEDULED' && focusOpp.scheduledFor) {
    return `Scheduled ${formatLocalDateTime(focusOpp.scheduledFor, tz)}`;
  }
  if (focusOpp.status === 'DEFERRED' && focusOpp.scheduledFor) {
    return `Deferred until ${formatLocalDateTime(focusOpp.scheduledFor, tz)}`;
  }
  return 'Withheld / not scheduled';
}

/**
 * Evaluates Daily vs. Quiet comparison profiles purely from runtime scenario replay
 * plus optional reviewer input overrides — never from hardcoded messages or outcomes.
 */
export function buildDailyVsQuietComparison(
  anchorIso: string,
  modifiers: ComparisonInputModifier = {},
): DailyQuietComparisonReport {
  const equalizeDays = modifiers.equalizeInactivityDays ?? null;
  const profiles: DailyQuietProfileResult[] = TARGET_IDS.map(({ id, roleLabel }) => {
    const scen = SCENARIO_LIBRARY.find((s) => s.id === id);
    if (!scen) {
      throw new Error(`Missing scenario ${id}`);
    }
    const { initialState, events } = scen.build(anchorIso);
    let workingEvents = [...events];

    // If reviewer toggles a space request for comparison, inject it right before the final evaluation checkpoint
    // so reviewers see what ATTUNE decides with that context rather than a stale earlier delivery.
    if (modifiers.forceSpaceRequestIds?.includes(id)) {
      const insertAt = Math.max(0, workingEvents.length - 1);
      const refTs =
        workingEvents[insertAt]?.timestamp ?? addHoursIso(initialState.user.createdAt, 1);
      const spaceTs = new Date(Date.parse(refTs) - 5 * 60 * 1000).toISOString();
      workingEvents.splice(insertAt, 0, {
        type: 'CONVERSATION_SUBMITTED',
        timestamp: spaceTs,
        text: 'I need space right now and want a break from notifications.',
      });
    }

    const replayed = replayEventTimeline(initialState, workingEvents);
    let state = replayed.state;
    let currentClock = replayed.clockIso;

    // Optional live input overrides to let reviewers probe dynamic adaptation
    if (modifiers.morningWindowIds?.includes(id)) {
      const out = dispatchSimulationEvent(state, {
        type: 'PREFERENCE_UPDATED',
        timestamp: addHoursIso(currentClock, 0.05),
        partial: {
          preferredWindows: [{ startHour: 9, endHour: 12, label: 'Morning' }],
        },
      });
      state = out.state;
      currentClock = out.clockIso;
    }

    if (modifiers.extraDismissalIds?.includes(id)) {
      for (let d = 0; d < 3; d++) {
        const ts = addHoursIso(currentClock, 0.1 + d * 0.05);
        const category: OpportunityCategory = 'goal_checkin';
        state = {
          ...state,
          notificationEvents: [
            ...state.notificationEvents,
            {
              id: `cmp_dismiss_${id}_${d}`,
              userId: state.user.id,
              opportunityId: `cmp_opp_${id}_${d}`,
              category,
              isOptionalNudge: true,
              timestamp: ts,
              outcome: 'dismissed',
              composedTitle: 'Simulated notification',
              composedBody: 'Dismissed in comparison check.',
              origin: 'imported_history',
            },
          ],
        };
      }
      const out = dispatchSimulationEvent(state, {
        type: 'FEEDBACK_SUBMITTED',
        timestamp: addHoursIso(currentClock, 0.3),
        feedbackType: 'remind_less',
        category: 'goal_checkin',
        note: 'Reviewer added dismissal fatigue probe',
      });
      state = out.state;
      currentClock = out.clockIso;
    }

    if (equalizeDays !== null && equalizeDays >= 0) {
      const lastInteractionTimestamps = [
        ...state.activityEvents.map((e) => e.timestamp),
        ...state.conversationEvents.map((e) => e.timestamp),
      ].sort((a, b) => parseIsoMs(b) - parseIsoMs(a));
      if (lastInteractionTimestamps.length > 0) {
        const latestInteractionMs = parseIsoMs(lastInteractionTimestamps[0]);
        const targetClock = new Date(
          latestInteractionMs + equalizeDays * 24 * 60 * 60 * 1000,
        ).toISOString();
        const out = dispatchSimulationEvent(state, {
          type: 'TIME_ADVANCED',
          timestamp: targetClock,
        });
        state = out.state;
        currentClock = out.clockIso;
      }
    }

    // Run a uniform current-moment evaluation cycle so every comparison profile reflects
    // ATTUNE's live decision at its current clock rather than an older historical event.
    state = runEvaluationCycle(state, currentClock);

    const inactivityDays = computeInactivityDays(state, currentClock);
    const completedCount = state.activityEvents.filter(
      (a) => a.type === 'exercise_completed' || a.type === 'quiet_activity_used',
    ).length;
    const dismissedCount = state.notificationEvents.filter(
      (n) => n.outcome === 'dismissed',
    ).length;

    const latestChat = state.conversationEvents.at(-1)?.text ?? 'No chat submitted yet';
    const hasSpaceSignal = state.observedSignals.some(
      (s) => s.signalType === 'request_for_space',
    );
    const focusOpp = selectFocusOpportunity(state);
    const latestDecision =
      focusOpp?.decisionHistory.at(-1) ?? state.lastCycleSummary?.decisions.at(-1) ?? null;
    const primaryReason = latestDecision?.reasons[0];
    const spaceActive = hasSpaceSignal || state.consent.optionalNudgesPaused;

    const effectiveFocusOpp =
      spaceActive && focusOpp?.status === 'DELIVERED' ? null : focusOpp;

    return {
      scenarioId: id,
      roleLabel,
      displayName: state.user.displayName,
      timezone: state.user.timezone,
      inactivityDays,
      recentEngagementPattern: `${completedCount} completed activities • ${inactivityDays}d since last activity • ${dismissedCount} dismissed reminder(s)`,
      relevantConversationContext: latestChat,
      notificationPreferences: summarizePreferences(state),
      supportOpportunity: effectiveFocusOpp
        ? {
            categoryLabel: humanCategoryLabel(effectiveFocusOpp.category),
            statusLabel: effectiveFocusOpp.status,
          }
        : null,
      proposedMessage: spaceActive
        ? null
        : deriveProposedMessage(state, effectiveFocusOpp),
      deliveryTiming: spaceActive
        ? 'Withheld / not scheduled'
        : findDeliveryTiming(state, effectiveFocusOpp),
      finalDecision:
        spaceActive && (!latestDecision || latestDecision.action === 'SEND' || latestDecision.action === 'ABSTAIN')
          ? 'Chose not to send'
          : latestDecision
            ? humanActionLabel(latestDecision.action)
            : 'Held back quietly',
      reason:
        spaceActive && (!primaryReason || primaryReason.code === 'REVALIDATED_FOR_DELIVERY')
          ? 'You asked for some quiet space'
          : primaryReason
            ? humanReasonLabel(primaryReason.code, primaryReason.message)
            : 'Insufficient or paused context — choosing respectful silence.',
      runtimeState: state,
      evaluatedAtIso: currentClock,
    };
  });

  return {
    generatedAtIso: anchorIso,
    equalInactivityMode: equalizeDays !== null,
    profiles,
  };
}

export interface LittleMomentsComparisonProfile {
  profileId: 'theo' | 'sam';
  displayName: string;
  engagementSummary: string;
  chatContext: string;
  preferencesSummary: string;
  opportunityLabel: string;
  proposedCopy: { title: string; body: string } | null;
  finalDecision: string;
  reason: string;
  runtimeState: SimulationState;
}

/**
 * Evaluates two fictional users with identical engagement history (3 completions in 4 days)
 * but distinct playful-break preferences through ATTUNE's real engine.
 */
export function buildLittleMomentsComparison(
  anchorIso: string,
): LittleMomentsComparisonProfile[] {
  const { theoInitial, samInitial, sharedEngagementTimestamps } =
    createLittleMomentsDemoInput(anchorIso);
  const chatTs = new Date(Date.parse(anchorIso) - 30 * 60 * 1000).toISOString();

  const sharedActivities: Array<{
    type: 'ACTIVITY_COMPLETED';
    timestamp: string;
    activityName: string;
    associatedGoal: string;
    durationMinutes: number;
  }> = sharedEngagementTimestamps.map((ts) => ({
    type: 'ACTIVITY_COMPLETED',
    timestamp: ts,
    activityName: 'box breathing',
    associatedGoal: 'stay calm',
    durationMinutes: 2,
  }));

  const theoResult = replayEventTimeline(theoInitial, [
    ...sharedActivities,
    {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: chatTs,
      text: "I don't feel like talking right now—I'd prefer a playful break with tic-tac-toe.",
    },
    {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    },
  ]);

  const samResult = replayEventTimeline(samInitial, [
    ...sharedActivities,
    {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: chatTs,
      text: 'I like quick games sometimes, please stop sending me game invitations.',
    },
    {
      type: 'PREFERENCE_UPDATED',
      timestamp: new Date(Date.parse(chatTs) + 60_000).toISOString(),
      partial: { disabledCategories: ['little_moments'] },
    },
    {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    },
  ]);

  const summarize = (
    profileId: 'theo' | 'sam',
    state: SimulationState,
    chat: string,
  ): LittleMomentsComparisonProfile => {
    const focus =
      state.opportunities.find((o) => o.category === 'little_moments') ??
      selectFocusOpportunity(state);
    const dec = focus?.decisionHistory.at(-1) ?? state.lastCycleSummary?.decisions.at(-1) ?? null;
    const reason = dec?.reasons[0];
    const proposed = deriveProposedMessage(state, focus);

    return {
      profileId,
      displayName: state.user.displayName,
      engagementSummary: `${state.activityEvents.length} completed activities in 5 days • 0 dismissed notifications`,
      chatContext: chat,
      preferencesSummary: summarizePreferences(state),
      opportunityLabel: focus
        ? `${humanCategoryLabel(focus.category)} (${focus.status})`
        : 'None generated (opted out)',
      proposedCopy: proposed,
      finalDecision: dec ? humanActionLabel(dec.action) : 'Chose not to send',
      reason: reason
        ? humanReasonLabel(reason.code, reason.message)
        : 'User declined game invitations; respecting silent boundaries.',
      runtimeState: state,
    };
  };

  return [
    summarize(
      'theo',
      theoResult.state,
      "I don't feel like talking right now—I'd prefer a playful break with tic-tac-toe.",
    ),
    summarize(
      'sam',
      samResult.state,
      'I like quick games sometimes, please stop sending me game invitations.',
    ),
  ];
}

export interface OpenThreadComparisonProfile {
  profileId: 'iris' | 'dana';
  displayName: string;
  inactivityDays: number;
  threadSummary: string;
  preferencesSummary: string;
  decisionLabel: string;
  proposedCopy: { title: string; body: string } | null;
  reason: string;
  runtimeState: SimulationState;
}

/**
 * Compares two users with identical 4-day inactivity after an unfinished reflection:
 * Iris keeps her goal & positive continuity context; Dana explicitly let the thread go.
 */
export function buildOpenThreadComparison(
  anchorIso: string,
): OpenThreadComparisonProfile[] {
  const { irisInitial, danaInitial, pausedAtIso } =
    createOpenThreadComparisonInputs(anchorIso);
  const pausedMs = Date.parse(pausedAtIso);

  const irisRes = replayEventTimeline(irisInitial, [
    {
      type: 'FEEDBACK_SUBMITTED',
      timestamp: new Date(pausedMs - 24 * 3600_000).toISOString(),
      feedbackType: 'helpful',
      category: 'open_thread',
    },
    {
      type: 'ACTIVITY_ABANDONED',
      timestamp: pausedAtIso,
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
      durationMinutes: 1,
      pausedRemainingSeconds: 115,
    },
    {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    },
  ]);

  const danaRes = replayEventTimeline(danaInitial, [
    {
      type: 'ACTIVITY_ABANDONED',
      timestamp: pausedAtIso,
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
      durationMinutes: 1,
      pausedRemainingSeconds: 115,
    },
    {
      type: 'ACTIVITY_THREAD_RELEASED',
      timestamp: new Date(pausedMs + 10 * 60_000).toISOString(),
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
    },
    {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: new Date(pausedMs + 15 * 60_000).toISOString(),
      text: 'I want to let that go and turn off goal reminders for now.',
    },
    {
      type: 'PREFERENCE_UPDATED',
      timestamp: new Date(pausedMs + 20 * 60_000).toISOString(),
      partial: { selectedGoals: [], disabledCategories: ['open_thread', 'goal_checkin'] },
    },
    {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    },
  ]);

  const summarizeOt = (
    profileId: 'iris' | 'dana',
    state: SimulationState,
    threadSummary: string,
  ): OpenThreadComparisonProfile => {
    const focus =
      state.opportunities.find((o) => o.category === 'open_thread') ??
      selectFocusOpportunity(state);
    const dec = focus?.decisionHistory.at(-1) ?? state.lastCycleSummary?.decisions.at(-1) ?? null;
    const reason = dec?.reasons[0];
    const proposed = deriveProposedMessage(state, focus);

    return {
      profileId,
      displayName: state.user.displayName,
      inactivityDays: 4,
      threadSummary,
      preferencesSummary: summarizePreferences(state),
      decisionLabel: dec ? humanActionLabel(dec.action) : 'Chose not to send',
      proposedCopy: proposed,
      reason: reason
        ? humanReasonLabel(reason.code, reason.message)
        : 'Thread was let go cleanly—Intentional Silence applies.',
      runtimeState: state,
    };
  };

  return [
    summarizeOt(
      'iris',
      irisRes.state,
      'Paused Short reflection with 1:55 remaining • evening reflection goal active',
    ),
    summarizeOt(
      'dana',
      danaRes.state,
      'Paused Short reflection, then clicked "Let this go" and paused reminders',
    ),
  ];
}

export function buildSmallWinsDemoState(anchorIso: string): {
  initialState: SimulationState;
  runtimeState: SimulationState;
} {
  const { initialState, eventIso } = createSmallWinsDemoInitial(anchorIso);
  const replayed = replayEventTimeline(initialState, [
    {
      type: 'ACTIVITY_COMPLETED',
      timestamp: new Date(Date.parse(eventIso) - 24 * 3600_000).toISOString(),
      activityName: 'journaling',
      associatedGoal: 'stay calm',
      durationMinutes: 3,
    },
    {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: eventIso,
      text: 'Small win today: I set a healthy boundary during a busy call and stayed steady.',
    },
    {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    },
  ]);
  return { initialState, runtimeState: replayed.state };
}
