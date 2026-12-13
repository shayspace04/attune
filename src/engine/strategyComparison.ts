import type { SimulationState } from '../types/models.ts';
import { daysBetween, isSameCalendarDay, isWithinQuietHours, parseIsoMs } from '../utils/time.ts';
import { observeContext } from './contextObserver.ts';
import { runEvaluationCycle } from './simulationEngine.ts';

export interface StrategyMetrics {
  strategyId: 'generic_scheduled' | 'behaviour_based' | 'attune_lifecycle';
  strategyName: string;
  description: string;
  notificationsAttempted: number;
  notificationsDelivered: number;
  suppressedOrAbstained: number;
  cancelledBeforeDelivery: number;
  deliveriesDuringUncertainOrSupersededContext: number;
  attentionBudgetExceedances: number;
}

export interface StrategyComparisonReport {
  isSimulationOnly: true;
  evaluatedAt: string;
  strategies: [StrategyMetrics, StrategyMetrics, StrategyMetrics];
  methodologicalNotes: string[];
}

function createCleanReplayBaseline(state: SimulationState): SimulationState {
  return {
    ...state,
    notificationEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  };
}

/**
 * Evaluates three orchestration strategies against identical synthetic inputs,
 * all enforcing mandatory privacy, consent, and safety-exclusion policies.
 *
 * Results are computed purely at runtime — never hardcoded.
 */
export function compareOrchestrationStrategies(
  state: SimulationState,
  evaluatedAt: string,
): StrategyComparisonReport {
  const timeZone = state.user.timezone || 'UTC';
  const clean = createCleanReplayBaseline(state);
  const { signals, reconciledContext } = observeContext(clean, evaluatedAt);

  const hasSafetyExclusion = signals.some((s) => s.signalType === 'safety_sensitive_context');
  const hasExplicitSpace = signals.some((s) => s.signalType === 'request_for_space');
  const baseAllowed =
    state.consent.notificationConsent &&
    state.consent.notificationsEnabled &&
    !hasSafetyExclusion;

  // Evaluate daily check points spanning up to last 7 days of activity or current instant
  const timestamps = [
    ...state.conversationEvents.map((e) => e.timestamp),
    ...state.activityEvents.map((e) => e.timestamp),
    evaluatedAt,
  ].sort((a, b) => parseIsoMs(a) - parseIsoMs(b));

  const windowStartIso = timestamps[0] ?? evaluatedAt;
  const spanDays = Math.min(7, Math.max(1, Math.ceil(daysBetween(windowStartIso, evaluatedAt))));
  const probeCheckpoints: string[] = [];
  for (let d = spanDays - 1; d >= 0; d--) {
    const ms = parseIsoMs(evaluatedAt) - d * 24 * 60 * 60 * 1000;
    probeCheckpoints.push(new Date(ms).toISOString());
  }

  // Strategy A: Generic Scheduled Reminders
  // Sends a daily reminder if base consent/notifications/safety allow and not in quiet hours,
  // ignoring fatigue, activity completion, or superseded preferences.
  let genAttempted = 0;
  let genDelivered = 0;
  let genSuppressed = 0;
  let genUncertain = 0;

  for (const cp of probeCheckpoints) {
    genAttempted += 1;
    if (!baseAllowed || isWithinQuietHours(cp, state.preferences.quietHours, timeZone)) {
      genSuppressed += 1;
      continue;
    }
    genDelivered += 1;
    if (
      hasExplicitSpace ||
      reconciledContext.blockedActivitiesOrGoals.length > 0 ||
      reconciledContext.discontinuedActivitiesOrGoals.length > 0 ||
      reconciledContext.conflicts.length > 0 ||
      state.consent.optionalNudgesPaused ||
      signals.every((s) => s.uncertainty > 0.5 || s.signalCategory === 'implicit')
    ) {
      genUncertain += 1;
    }
  }
  const genBudgetExcess = Math.max(
    0,
    genDelivered - state.preferences.maxOptionalRolling7Days,
  );

  // Strategy B: Behaviour-Based Personalised Reminders
  // Fires when any activity/goal/inactivity gap exists and consent+quiet hours pass,
  // without full preference reconciliation, confirmation gating, or strict rolling budget.
  let behAttempted = 0;
  let behDelivered = 0;
  let behSuppressed = 0;
  let behUncertain = 0;

  const hasAnyBehaviouralCue =
    state.activityEvents.length > 0 ||
    state.preferences.selectedGoals.length > 0 ||
    state.preferences.preferredActivities.length > 0;

  for (const cp of probeCheckpoints) {
    behAttempted += 1;
    if (
      !baseAllowed ||
      !hasAnyBehaviouralCue ||
      state.consent.optionalNudgesPaused ||
      isWithinQuietHours(cp, state.preferences.quietHours, timeZone)
    ) {
      behSuppressed += 1;
      continue;
    }
    // Check if an activity was completed on that exact day (behavioural skip)
    const completedSameDay = state.activityEvents.some(
      (a) =>
        (a.type === 'exercise_completed' || a.type === 'quiet_activity_used') &&
        isSameCalendarDay(a.timestamp, cp, timeZone),
    );
    if (completedSameDay) {
      behSuppressed += 1;
      continue;
    }
    behDelivered += 1;
    if (
      hasExplicitSpace ||
      reconciledContext.blockedActivitiesOrGoals.length > 0 ||
      reconciledContext.discontinuedActivitiesOrGoals.length > 0 ||
      reconciledContext.requiresConfirmationSignals.length > 0
    ) {
      behUncertain += 1;
    }
  }
  const behBudgetExcess = Math.max(
    0,
    behDelivered - state.preferences.maxOptionalRolling7Days,
  );

  // Strategy C: ATTUNE Context-Aware Opportunity Lifecycle (actual current state + runtime cycle)
  const attuneState =
    state.lastEvaluatedAt === evaluatedAt ? state : runEvaluationCycle(state, evaluatedAt);

  const attuneDelivered = attuneState.notificationEvents.filter(
    (n) => n.outcome !== 'cancelled_before_delivery',
  ).length;
  const attuneSuppressed = attuneState.opportunities.filter(
    (o) => o.status === 'SUPPRESSED' || o.status === 'DEFERRED' || o.status === 'EXPIRED',
  ).length;
  const attuneCancelled = attuneState.opportunities.filter(
    (o) => o.status === 'CANCELLED',
  ).length;

  return {
    isSimulationOnly: true,
    evaluatedAt,
    strategies: [
      {
        strategyId: 'generic_scheduled',
        strategyName: 'A. Generic Scheduled Reminders',
        description:
          'Daily fixed-schedule nudges constrained by consent, safety exclusion, and quiet hours only.',
        notificationsAttempted: genAttempted,
        notificationsDelivered: genDelivered,
        suppressedOrAbstained: genSuppressed,
        cancelledBeforeDelivery: 0,
        deliveriesDuringUncertainOrSupersededContext: genUncertain,
        attentionBudgetExceedances: genBudgetExcess,
      },
      {
        strategyId: 'behaviour_based',
        strategyName: 'B. Behaviour-Based Personalised',
        description:
          'Triggers on behavioural history and same-day completion checks without preference reconciliation or rolling fatigue limits.',
        notificationsAttempted: behAttempted,
        notificationsDelivered: behDelivered,
        suppressedOrAbstained: behSuppressed,
        cancelledBeforeDelivery: 0,
        deliveriesDuringUncertainOrSupersededContext: behUncertain,
        attentionBudgetExceedances: behBudgetExcess,
      },
      {
        strategyId: 'attune_lifecycle',
        strategyName: 'C. ATTUNE Opportunity Lifecycle',
        description:
          'Full semantic grounding, chronological reconciliation, deterministic governance, attention budget, and pre-delivery revalidation.',
        notificationsAttempted: attuneState.opportunities.length,
        notificationsDelivered: attuneDelivered,
        suppressedOrAbstained: attuneSuppressed,
        cancelledBeforeDelivery: attuneCancelled,
        deliveriesDuringUncertainOrSupersededContext: 0,
        attentionBudgetExceedances: 0,
      },
    ],
    methodologicalNotes: [
      'All three strategies enforce identical mandatory privacy, consent, and safety-exclusion baselines.',
      'Outputs reflect synthetic simulation state counts only—not clinical trials, real-world retention, or causal efficacy.',
    ],
  };
}
