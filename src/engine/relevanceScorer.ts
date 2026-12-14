import type {
  ContextSignal,
  RelevanceInputs,
  ScoringWeights,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  daysBetween,
  getZonedDateParts,
  hoursBetween,
  isWithinAnyPreferredWindow,
  isWithinQuietHours,
  parseIsoMs,
} from '../utils/time.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';

/**
 * Prototype relevance scoring weights.
 *
 * IMPORTANT: These weights are explicitly labelled as prototype assumptions
 * for exploratory simulation and are NOT clinically validated parameters.
 *
 * Scoring formula:
 *   positiveSum = w_goal * goalAlignment
 *               + w_pref * explicitPreferenceAlignment
 *               + w_recency * evidenceRecency
 *               + w_helpful * priorHelpfulness
 *               + w_timing * timingSuitability
 *   penaltySum  = w_fatigue * notificationFatigue
 *               + w_uncert * contextUncertainty
 *   rawScore    = positiveSum - penaltySum
 *   finalScore  = clamp(rawScore, 0, 1)
 */
export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  isPrototypeAssumption: true,
  goalAlignment: 0.28,
  explicitPreferenceAlignment: 0.25,
  evidenceRecency: 0.17,
  priorHelpfulness: 0.15,
  timingSuitability: 0.15,
  notificationFatiguePenalty: 0.25,
  contextUncertaintyPenalty: 0.2,
  minRelevanceThreshold: 0.38,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number(value.toFixed(4))));
}

function computeGoalAlignment(
  opportunity: SupportOpportunity,
  state: SimulationState,
): number {
  if (!opportunity.isOptionalNudge) {
    return 1;
  }
  const goals = state.preferences.selectedGoals.map((g) => g.toLowerCase());
  if (goals.length === 0) {
    return 0.15;
  }
  if (
    opportunity.associatedGoal &&
    goals.some(
      (g) =>
        g.includes(opportunity.associatedGoal!.toLowerCase()) ||
        opportunity.associatedGoal!.toLowerCase().includes(g),
    )
  ) {
    return 1;
  }
  if (
    opportunity.category === 'little_moments' &&
    (state.preferences.preferredActivities.some(isLittleMomentsTopic) ||
      state.preferences.selectedGoals.some(isLittleMomentsTopic))
  ) {
    return 0.95;
  }
  if (opportunity.category === 'open_thread') {
    return opportunity.associatedGoal &&
      goals.some(
        (g) =>
          g.includes(opportunity.associatedGoal!.toLowerCase()) ||
          opportunity.associatedGoal!.toLowerCase().includes(g),
      )
      ? 0.85
      : 0.45;
  }
  if (opportunity.category === 'small_wins') {
    return 0.85;
  }
  if (opportunity.category === 'gentle_exercise' && state.preferences.preferredActivities.length > 0) {
    return 0.75;
  }
  return 0.4;
}

function computeExplicitPreferenceAlignment(
  opportunity: SupportOpportunity,
  supportingSignals: readonly ContextSignal[],
  state: SimulationState,
): number {
  if (!opportunity.isOptionalNudge) {
    return 1;
  }
  const explicitCount = supportingSignals.filter((s) => s.isExplicit).length;
  let score = explicitCount > 0 ? 0.85 : 0.2;

  if (
    opportunity.activityHint &&
    state.preferences.preferredActivities.some(
      (a) => a.toLowerCase() === opportunity.activityHint!.toLowerCase(),
    )
  ) {
    score = Math.min(1, score + 0.15);
  }
  return clamp01(score);
}

function computeEvidenceRecency(
  supportingSignals: readonly ContextSignal[],
  evaluatedAt: string,
): number {
  if (supportingSignals.length === 0) {
    return 0.1;
  }
  const agesHours = supportingSignals.map((s) =>
    Math.max(0, hoursBetween(s.timestamp, evaluatedAt)),
  );
  const freshestHours = Math.min(...agesHours);
  // Linear decay over 72 hours, floored at 0.2
  return clamp01(Math.max(0.2, 1 - freshestHours / 72));
}

/**
 * Computes prior helpfulness from explicit feedback events.
 * Policy rule: explicit negative feedback (`not_helpful`, `disable_category`)
 * overrides historical positive engagement (`helpful` or `opened`).
 */
function computePriorHelpfulness(
  opportunity: SupportOpportunity,
  state: SimulationState,
  evaluatedAt: string,
): number {
  const relevantFeedback = state.feedbackEvents
    .filter((f) => !f.category || f.category === opportunity.category)
    .sort((a, b) => parseIsoMs(b.timestamp) - parseIsoMs(a.timestamp)); // newest first

  const latestFeedback = relevantFeedback[0];
  if (latestFeedback) {
    if (
      latestFeedback.type === 'not_helpful' ||
      latestFeedback.type === 'not_relevant' ||
      latestFeedback.type === 'disable_category'
    ) {
      // Explicit negative relevance overrides historical positives
      return 0.05;
    }
    if (latestFeedback.type === 'not_now' || latestFeedback.type === 'remind_less') {
      return 0.25;
    }
    if (latestFeedback.type === 'bad_timing') {
      // Bad timing never penalises the activity itself; inspect prior non-timing votes or neutral baseline
      const nonTiming = relevantFeedback.find(
        (f) => f.type !== 'bad_timing' && f.type !== 'not_now',
      );
      if (!nonTiming) {
        return 0.55;
      }
      if (
        nonTiming.type === 'not_helpful' ||
        nonTiming.type === 'not_relevant' ||
        nonTiming.type === 'disable_category'
      ) {
        return 0.05;
      }
      if (nonTiming.type === 'helpful') {
        return 0.9;
      }
      return 0.55;
    }
    if (latestFeedback.type === 'helpful') {
      const hasAnyNegative = relevantFeedback.some(
        (f) => f.type === 'not_helpful' || f.type === 'not_relevant',
      );
      return hasAnyNegative ? 0.05 : 0.95;
    }
  }

  // Check notification open vs dismiss history in last 14 days
  const recentCategoryNotifs = state.notificationEvents.filter(
    (n) =>
      n.category === opportunity.category &&
      daysBetween(n.timestamp, evaluatedAt) >= 0 &&
      daysBetween(n.timestamp, evaluatedAt) <= 14,
  );

  if (recentCategoryNotifs.length === 0) {
    return 0.55; // neutral baseline when no prior feedback
  }

  const dismissed = recentCategoryNotifs.filter((n) => n.outcome === 'dismissed').length;
  const opened = recentCategoryNotifs.filter((n) => n.outcome === 'opened').length;

  // Explicit negative relevance feedback anywhere in recent history suppresses positive bias
  const hasAnyNotHelpful = state.feedbackEvents.some(
    (f) =>
      (f.category === opportunity.category || !f.category) &&
      (f.type === 'not_helpful' || f.type === 'not_relevant'),
  );
  if (hasAnyNotHelpful) {
    return 0.05;
  }

  // Dismissals alone are never treated as definitive emotional or activity dislike (floor at 0.35),
  // unlike explicit "Not relevant" / "Not for me" feedback.
  const ratio = (opened + 0.5) / (opened + dismissed + 1);
  return clamp01(Math.max(0.35, ratio));
}

function computeTimingSuitability(state: SimulationState, targetIso: string): number {
  const timeZone = state.user.timezone || 'UTC';
  if (isWithinQuietHours(targetIso, state.preferences.quietHours, timeZone)) {
    return 0;
  }
  const localHour = getZonedDateParts(targetIso, timeZone).hour;
  if (state.preferences.avoidTimingHours?.includes(localHour)) {
    return 0.25;
  }
  if (isWithinAnyPreferredWindow(targetIso, state.preferences.preferredWindows, timeZone)) {
    return 1;
  }
  return 0.45;
}

function computeNotificationFatigue(state: SimulationState, evaluatedAt: string): number {
  const recent7d = state.notificationEvents.filter(
    (n) =>
      n.outcome !== 'cancelled_before_delivery' &&
      daysBetween(n.timestamp, evaluatedAt) >= 0 &&
      daysBetween(n.timestamp, evaluatedAt) <= 7,
  );
  const dismissals = recent7d.filter((n) => n.outcome === 'dismissed').length;
  const notNowCount = state.feedbackEvents.filter(
    (f) =>
      (f.type === 'not_now' || f.type === 'remind_less') &&
      daysBetween(f.timestamp, evaluatedAt) >= 0 &&
      daysBetween(f.timestamp, evaluatedAt) <= 7,
  ).length;

  const sentRatio = recent7d.length / Math.max(1, state.preferences.maxOptionalRolling7Days);
  const fatigue = Math.min(1, sentRatio * 0.4 + dismissals * 0.25 + notNowCount * 0.2);
  return clamp01(fatigue);
}

function computeContextUncertainty(supportingSignals: readonly ContextSignal[]): number {
  if (supportingSignals.length === 0) {
    return 1;
  }
  const avg =
    supportingSignals.reduce((acc, sig) => acc + sig.uncertainty, 0) /
    supportingSignals.length;
  return clamp01(avg);
}

/**
 * Dynamically calculates RelevanceInputs and composite score for an opportunity.
 */
export function scoreOpportunityRelevance(
  opportunity: SupportOpportunity,
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
): { relevanceInputs: RelevanceInputs; relevanceScore: number } {
  const supportingSignals = signals.filter((s) =>
    opportunity.supportingSignalIds.includes(s.id),
  );
  const targetTiming = opportunity.scheduledFor ?? evaluatedAt;

  const relevanceInputs: RelevanceInputs = {
    goalAlignment: computeGoalAlignment(opportunity, state),
    explicitPreferenceAlignment: computeExplicitPreferenceAlignment(
      opportunity,
      supportingSignals,
      state,
    ),
    evidenceRecency: computeEvidenceRecency(supportingSignals, evaluatedAt),
    priorHelpfulness: computePriorHelpfulness(opportunity, state, evaluatedAt),
    timingSuitability: computeTimingSuitability(state, targetTiming),
    notificationFatigue: computeNotificationFatigue(state, evaluatedAt),
    contextUncertainty: computeContextUncertainty(supportingSignals),
  };

  const positive =
    weights.goalAlignment * relevanceInputs.goalAlignment +
    weights.explicitPreferenceAlignment * relevanceInputs.explicitPreferenceAlignment +
    weights.evidenceRecency * relevanceInputs.evidenceRecency +
    weights.priorHelpfulness * relevanceInputs.priorHelpfulness +
    weights.timingSuitability * relevanceInputs.timingSuitability;

  const penalty =
    weights.notificationFatiguePenalty * relevanceInputs.notificationFatigue +
    weights.contextUncertaintyPenalty * relevanceInputs.contextUncertainty;

  const relevanceScore = clamp01(positive - penalty);

  return { relevanceInputs, relevanceScore };
}
