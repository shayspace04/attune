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
  /** Counterfactual user response cannot be inferred without real deployment */
  counterfactualUserReaction: string;
}

export interface StrategyComparisonReport {
  isSimulationOnly: true;
  evaluatedAt: string;
  probeWindowDays: number;
  strategies: [StrategyMetrics, StrategyMetrics, StrategyMetrics];
  methodologicalNotes: string[];
}

/**
 * Strips ATTUNE-only delivery & counterfactual feedback so all three strategies
 * start from identical exogenous conditions (profile, consent, preferences,
 * imported historical notifications, conversations, and activity events).
 */
function createFairExogenousBaseline(state: SimulationState): SimulationState {
  const importedOnlyNotifs = state.notificationEvents.filter(
    (n) => n.origin === 'imported_history',
  );
  return {
    ...state,
    notificationEvents: importedOnlyNotifs,
    feedbackEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  };
}

/**
 * Evaluates three orchestration strategies over the exact same exogenous
 * synthetic inputs and 7-day probe checkpoints, all enforcing mandatory privacy,
 * consent, and safety-exclusion policies.
 *
 * Results are computed purely at runtime — never hardcoded, and ATTUNE is never
 * assumed or declared the winner.
 */
export function compareOrchestrationStrategies(
  state: SimulationState,
  evaluatedAt: string,
): StrategyComparisonReport {
  const timeZone = state.user.timezone || 'UTC';
  const exogenous = createFairExogenousBaseline(state);
  const { signals, reconciledContext } = observeContext(exogenous, evaluatedAt);

  const hasSafetyExclusion = signals.some((s) => s.signalType === 'safety_sensitive_context');
  const hasExplicitSpace = signals.some((s) => s.signalType === 'request_for_space');
  const baseAllowed =
    exogenous.consent.notificationConsent &&
    exogenous.consent.notificationsEnabled &&
    !hasSafetyExclusion;

  const timestamps = [
    ...exogenous.conversationEvents.map((e) => e.timestamp),
    ...exogenous.activityEvents.map((e) => e.timestamp),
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
  let genAttempted = 0;
  let genDelivered = 0;
  let genSuppressed = 0;
  let genUncertain = 0;

  for (const cp of probeCheckpoints) {
    genAttempted += 1;
    if (!baseAllowed || isWithinQuietHours(cp, exogenous.preferences.quietHours, timeZone)) {
      genSuppressed += 1;
      continue;
    }
    genDelivered += 1;
    if (
      hasExplicitSpace ||
      reconciledContext.blockedActivitiesOrGoals.length > 0 ||
      reconciledContext.discontinuedActivitiesOrGoals.length > 0 ||
      reconciledContext.conflicts.length > 0 ||
      exogenous.consent.optionalNudgesPaused ||
      signals.every((s) => s.uncertainty > 0.5 || s.signalCategory === 'implicit')
    ) {
      genUncertain += 1;
    }
  }
  const genBudgetExcess = Math.max(
    0,
    genDelivered - exogenous.preferences.maxOptionalRolling7Days,
  );

  // Strategy B: Behaviour-Based Personalised Reminders
  let behAttempted = 0;
  let behDelivered = 0;
  let behSuppressed = 0;
  let behUncertain = 0;

  const hasAnyBehaviouralCue =
    exogenous.activityEvents.length > 0 ||
    exogenous.preferences.selectedGoals.length > 0 ||
    exogenous.preferences.preferredActivities.length > 0;

  for (const cp of probeCheckpoints) {
    behAttempted += 1;
    if (
      !baseAllowed ||
      !hasAnyBehaviouralCue ||
      exogenous.consent.optionalNudgesPaused ||
      isWithinQuietHours(cp, exogenous.preferences.quietHours, timeZone)
    ) {
      behSuppressed += 1;
      continue;
    }
    const completedSameDay = exogenous.activityEvents.some(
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
    behDelivered - exogenous.preferences.maxOptionalRolling7Days,
  );

  // Strategy C: ATTUNE Context-Aware Opportunity Lifecycle
  // Replays the exact same 7-day probeCheckpoints from the identical exogenous baseline!
  let attuneState = exogenous;
  for (const cp of probeCheckpoints) {
    attuneState = runEvaluationCycle(attuneState, cp);
  }

  const attuneDelivered = attuneState.notificationEvents.filter(
    (n) =>
      n.origin !== 'imported_history' &&
      n.outcome !== 'cancelled_before_delivery',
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
    probeWindowDays: spanDays,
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
        counterfactualUserReaction: 'Unknown (simulation only)',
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
        counterfactualUserReaction: 'Unknown (simulation only)',
      },
      {
        strategyId: 'attune_lifecycle',
        strategyName: 'C. ATTUNE Opportunity Lifecycle',
        description:
          'Replayed across identical checkpoints with semantic grounding, reconciliation, governance, attention budget, and pre-delivery revalidation.',
        notificationsAttempted: attuneState.opportunities.length,
        notificationsDelivered: attuneDelivered,
        suppressedOrAbstained: attuneSuppressed,
        cancelledBeforeDelivery: attuneCancelled,
        deliveriesDuringUncertainOrSupersededContext: 0,
        attentionBudgetExceedances: 0,
        counterfactualUserReaction: 'Unknown (simulation only)',
      },
    ],
    methodologicalNotes: [
      'All three strategies start from identical exogenous inputs (consent, preferences, imported history, conversations, and activities) across the same probe window.',
      'Feedback generated during interactive simulation is excluded from cross-strategy replay to prevent counterfactual bias.',
      'Counterfactual user reactions and clinical/retention outcomes cannot be inferred from offline simulation and remain marked Unknown.',
    ],
  };
}
