import type {
  ConsentSettings,
  ConversationEvent,
  FeedbackType,
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../types/models.ts';
import { parseIsoMs } from '../utils/time.ts';
import {
  applyUserFeedback,
  type EvaluationCycleOptions,
  recordActivityEvent,
  runDeliveryRevalidation,
  runEvaluationCycle,
  runEvaluationCycleAsync,
  submitConversationEvent,
  updateUserConsent,
  updateUserPreferences,
  updateUserTimezone,
} from './simulationEngine.ts';
import type { AsyncSemanticExtractor } from './semanticExtractor.ts';

export type SimulationActionEvent =
  | {
      type: 'CONVERSATION_SUBMITTED';
      id?: string;
      timestamp: string;
      text: string;
      selectedActionChip?: ConversationEvent['selectedActionChip'];
      selectedFeelingTag?: string;
    }
  | {
      type: 'REMINDER_REQUESTED';
      id?: string;
      timestamp: string;
      text: string;
      category?: OpportunityCategory;
      delayHours?: number;
    }
  | {
      type: 'ACTIVITY_STARTED';
      id?: string;
      timestamp: string;
      activityName: string;
      associatedGoal?: string;
    }
  | {
      type: 'ACTIVITY_COMPLETED';
      id?: string;
      timestamp: string;
      activityName: string;
      associatedGoal?: string;
      durationMinutes?: number;
      relatedCategory?: OpportunityCategory;
    }
  | {
      type: 'ACTIVITY_ABANDONED';
      id?: string;
      timestamp: string;
      activityName: string;
      associatedGoal?: string;
      durationMinutes?: number;
      pausedRemainingSeconds?: number;
    }
  | {
      type: 'ACTIVITY_THREAD_RELEASED';
      id?: string;
      timestamp: string;
      activityName: string;
      associatedGoal?: string;
    }
  | {
      type: 'CONSENT_UPDATED';
      timestamp: string;
      partial: Partial<ConsentSettings>;
    }
  | {
      type: 'PREFERENCE_UPDATED';
      timestamp: string;
      partial: Partial<UserPreferences>;
    }
  | {
      type: 'TIMEZONE_UPDATED';
      timestamp: string;
      timezone: string;
    }
  | {
      type: 'NOTIFICATION_DELIVERED';
      timestamp: string;
    }
  | {
      type: 'NOTIFICATION_OPENED';
      timestamp: string;
      notificationId?: string;
      opportunityId?: string;
    }
  | {
      type: 'NOTIFICATION_DISMISSED';
      timestamp: string;
      notificationId?: string;
      opportunityId?: string;
    }
  | {
      type: 'FEEDBACK_SUBMITTED';
      id?: string;
      timestamp: string;
      feedbackType: FeedbackType;
      opportunityId?: string;
      category?: OpportunityCategory;
      note?: string;
    }
  | {
      type: 'TIME_ADVANCED';
      timestamp: string;
    };

export interface DispatchResult {
  state: SimulationState;
  clockIso: string;
}

function makeEventId(prefix: string, timestamp: string, count: number): string {
  return `${prefix}_${Date.parse(timestamp)}_${count}`;
}

function applyEventWithoutEvaluation(
  state: SimulationState,
  event: SimulationActionEvent,
): { nextState: SimulationState; targetClockIso: string; revalidationOnly: boolean } {
  switch (event.type) {
    case 'CONVERSATION_SUBMITTED': {
      const conv: ConversationEvent = {
        id: event.id ?? makeEventId('conv', event.timestamp, state.conversationEvents.length),
        userId: state.user.id,
        submitted: true,
        timestamp: event.timestamp,
        text: event.text,
        selectedActionChip: event.selectedActionChip,
        selectedFeelingTag: event.selectedFeelingTag,
      };
      return {
        nextState: submitConversationEvent(state, conv),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'REMINDER_REQUESTED': {
      const conv: ConversationEvent = {
        id: event.id ?? makeEventId('rem', event.timestamp, state.conversationEvents.length),
        userId: state.user.id,
        submitted: true,
        timestamp: event.timestamp,
        text: event.text,
        requestedReminderCategory: event.category ?? 'requested_reminder',
        requestedReminderDelayHours: event.delayHours,
      };
      return {
        nextState: submitConversationEvent(state, conv),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'ACTIVITY_STARTED': {
      return {
        nextState: recordActivityEvent(state, {
          id: event.id ?? makeEventId('act_start', event.timestamp, state.activityEvents.length),
          userId: state.user.id,
          type: 'exercise_started',
          timestamp: event.timestamp,
          activityName: event.activityName,
          associatedGoal: event.associatedGoal,
        }),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'ACTIVITY_COMPLETED': {
      return {
        nextState: recordActivityEvent(state, {
          id: event.id ?? makeEventId('act_done', event.timestamp, state.activityEvents.length),
          userId: state.user.id,
          type: 'exercise_completed',
          timestamp: event.timestamp,
          activityName: event.activityName,
          associatedGoal: event.associatedGoal,
          durationMinutes: event.durationMinutes,
          relatedCategory: event.relatedCategory,
        }),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'ACTIVITY_ABANDONED': {
      return {
        nextState: recordActivityEvent(state, {
          id: event.id ?? makeEventId('act_unfin', event.timestamp, state.activityEvents.length),
          userId: state.user.id,
          type: 'exercise_unfinished',
          timestamp: event.timestamp,
          activityName: event.activityName,
          associatedGoal: event.associatedGoal,
          durationMinutes: event.durationMinutes,
          pausedRemainingSeconds: event.pausedRemainingSeconds,
        }),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'ACTIVITY_THREAD_RELEASED': {
      return {
        nextState: recordActivityEvent(state, {
          id: event.id ?? makeEventId('act_rel', event.timestamp, state.activityEvents.length),
          userId: state.user.id,
          type: 'thread_released',
          timestamp: event.timestamp,
          activityName: event.activityName,
          associatedGoal: event.associatedGoal,
        }),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'CONSENT_UPDATED': {
      return {
        nextState: updateUserConsent(state, event.partial, event.timestamp),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'PREFERENCE_UPDATED': {
      return {
        nextState: updateUserPreferences(state, event.partial),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'TIMEZONE_UPDATED': {
      return {
        nextState: updateUserTimezone(state, event.timezone),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'NOTIFICATION_OPENED': {
      const targetNotifId =
        event.notificationId ?? state.notificationEvents.at(-1)?.id;
      const updatedNotifs = state.notificationEvents.map((n) =>
        n.id === targetNotifId || (event.opportunityId && n.opportunityId === event.opportunityId)
          ? { ...n, outcome: 'opened' as const }
          : n,
      );
      return {
        nextState: { ...state, notificationEvents: updatedNotifs },
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'NOTIFICATION_DISMISSED': {
      const targetNotifId =
        event.notificationId ?? state.notificationEvents.at(-1)?.id;
      const updatedNotifs = state.notificationEvents.map((n) =>
        n.id === targetNotifId || (event.opportunityId && n.opportunityId === event.opportunityId)
          ? { ...n, outcome: 'dismissed' as const }
          : n,
      );
      return {
        nextState: { ...state, notificationEvents: updatedNotifs },
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'FEEDBACK_SUBMITTED': {
      return {
        nextState: applyUserFeedback(state, {
          id: event.id ?? makeEventId('fb', event.timestamp, state.feedbackEvents.length),
          userId: state.user.id,
          timestamp: event.timestamp,
          type: event.feedbackType,
          opportunityId: event.opportunityId,
          category: event.category,
          note: event.note,
        }),
        targetClockIso: event.timestamp,
        revalidationOnly: false,
      };
    }
    case 'NOTIFICATION_DELIVERED':
    case 'TIME_ADVANCED': {
      return {
        nextState: state,
        targetClockIso: event.timestamp,
        revalidationOnly: true,
      };
    }
  }
}

/**
 * Advances simulated time chronologically across intermediate scheduled deliveries,
 * deferred re-evaluation checkpoints, and expiry boundaries up to `targetClockIso`.
 * Ensures step-size consistency (+1h x 24, +6h x 4, +24h x 1) and accurate timestamps.
 */
function advanceClockChronologically(
  initialState: SimulationState,
  targetClockIso: string,
  options: EvaluationCycleOptions,
): SimulationState {
  const toMs = parseIsoMs(targetClockIso);
  const startIso = initialState.lastEvaluatedAt ?? initialState.user.createdAt;
  let currentMs = parseIsoMs(startIso);
  if (toMs <= currentMs) {
    return runDeliveryRevalidation(initialState, targetClockIso, options);
  }

  let workingState = initialState;
  let iterations = 0;
  const MAX_CHECKPOINTS = 48;

  while (iterations < MAX_CHECKPOINTS) {
    let earliestCpIso: string | null = null;
    let earliestCpMs = Infinity;

    for (const opp of workingState.opportunities) {
      if (opp.status !== 'SCHEDULED' && opp.status !== 'DEFERRED') {
        continue;
      }
      const candidates: Array<string | null | undefined> = [
        opp.status === 'SCHEDULED' ? opp.scheduledFor : null,
        opp.status === 'DEFERRED' ? opp.nextEvaluationAt : null,
        opp.expiresAt,
      ];
      for (const cpIso of candidates) {
        if (!cpIso) continue;
        const cpMs = parseIsoMs(cpIso);
        if (cpMs > currentMs && cpMs <= toMs && cpMs < earliestCpMs) {
          earliestCpMs = cpMs;
          earliestCpIso = cpIso;
        }
      }
    }

    if (!earliestCpIso) {
      break;
    }

    workingState = runDeliveryRevalidation(workingState, earliestCpIso, options);
    currentMs = earliestCpMs;
    iterations += 1;
  }

  if (currentMs < toMs || iterations === 0) {
    workingState = runDeliveryRevalidation(workingState, targetClockIso, options);
  }

  return workingState;
}

/**
 * Unified synchronous event dispatch: updates authoritative SimulationState and
 * runs the real ATTUNE decision/revalidation pipeline.
 */
export function dispatchSimulationEvent(
  state: SimulationState,
  event: SimulationActionEvent,
  options: EvaluationCycleOptions = {},
): DispatchResult {
  const { nextState, targetClockIso, revalidationOnly } = applyEventWithoutEvaluation(
    state,
    event,
  );

  const evaluated = revalidationOnly
    ? advanceClockChronologically(nextState, targetClockIso, options)
    : runEvaluationCycle(nextState, targetClockIso, options);

  return {
    state: evaluated,
    clockIso: targetClockIso,
  };
}

/**
 * Unified asynchronous event dispatch supporting live server semantic extraction
 * when CONVERSATION_SUBMITTED / REMINDER_REQUESTED arrives.
 */
export async function dispatchSimulationEventAsync(
  state: SimulationState,
  event: SimulationActionEvent,
  asyncExtractor: AsyncSemanticExtractor,
  options: Omit<EvaluationCycleOptions, 'precomputedExtraction'> = {},
): Promise<DispatchResult> {
  const { nextState, targetClockIso, revalidationOnly } = applyEventWithoutEvaluation(
    state,
    event,
  );

  if (revalidationOnly) {
    return {
      state: advanceClockChronologically(nextState, targetClockIso, options),
      clockIso: targetClockIso,
    };
  }

  // Only call external/async semantic extractor when a conversation or reminder event arrives
  const requiresSemanticCall =
    event.type === 'CONVERSATION_SUBMITTED' || event.type === 'REMINDER_REQUESTED';

  const evaluated = requiresSemanticCall
    ? await runEvaluationCycleAsync(nextState, targetClockIso, asyncExtractor, options)
    : runEvaluationCycle(nextState, targetClockIso, options);

  return {
    state: evaluated,
    clockIso: targetClockIso,
  };
}

/**
 * Replays a chronological sequence of raw synthetic events through the real engine.
 * Never skips or hardcodes opportunities, scores, or decisions.
 */
export function replayEventTimeline(
  initialState: SimulationState,
  events: readonly SimulationActionEvent[],
  options: EvaluationCycleOptions = {},
): DispatchResult {
  const sorted = [...events].sort(
    (a, b) => parseIsoMs(a.timestamp) - parseIsoMs(b.timestamp),
  );
  let current = initialState;
  let clockIso = initialState.user.createdAt;

  for (const ev of sorted) {
    const out = dispatchSimulationEvent(current, ev, options);
    current = out.state;
    clockIso = out.clockIso;
  }

  return {
    state: current,
    clockIso,
  };
}
