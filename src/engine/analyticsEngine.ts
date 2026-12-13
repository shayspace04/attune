import type { SimulationState } from '../types/models.ts';
import { daysBetween, hoursBetween, isSameCalendarDay, parseIsoMs } from '../utils/time.ts';

export interface ProductAnalyticsReport {
  isSyntheticData: true;
  hasData: boolean;
  hasFeedbackData: boolean;
  totalEvaluatedOpportunities: number;
  deliveredNotifications: number;
  deferredOpportunities: number;
  suppressedOpportunities: number;
  cancelledOpportunities: number;
  expiredOpportunities: number;
  scheduledPendingOpportunities: number;
  notificationBurdenLast7Days: number;
  helpfulFeedbackCount: number;
  unhelpfulFeedbackCount: number;
  /** null when insufficient feedback or deliveries exist */
  feedbackResponseRate: number | null;
  /** null when zero notifications were delivered */
  dismissalRate: number | null;
  categoryOptOutsCount: number;
  /** Strictly observational co-occurrence after delivery; NOT causal attribution */
  activityCompletionAfterDeliveryCount: number;
  attentionBudgetViolations: number;
}

/**
 * Computes product analytics strictly from recorded SimulationState events.
 * Never fabricates historical metrics, retention claims, or causal attribution.
 */
export function computeProductAnalytics(
  state: SimulationState,
  referenceIso?: string,
): ProductAnalyticsReport {
  const refIso = referenceIso ?? state.lastEvaluatedAt ?? state.user.createdAt;
  const timeZone = state.user.timezone || 'UTC';

  const totalEvaluatedOpportunities = state.opportunities.length;
  const deliveredNotifs = state.notificationEvents.filter(
    (n) => n.outcome !== 'cancelled_before_delivery',
  );
  const deliveredNotifications = deliveredNotifs.length;

  const deferredOpportunities = state.opportunities.filter((o) => o.status === 'DEFERRED').length;
  const suppressedOpportunities = state.opportunities.filter((o) => o.status === 'SUPPRESSED').length;
  const cancelledOpportunities = state.opportunities.filter((o) => o.status === 'CANCELLED').length;
  const expiredOpportunities = state.opportunities.filter((o) => o.status === 'EXPIRED').length;
  const scheduledPendingOpportunities = state.opportunities.filter((o) => o.status === 'SCHEDULED').length;

  const notificationBurdenLast7Days = deliveredNotifs.filter((n) => {
    const days = daysBetween(n.timestamp, refIso);
    return days >= 0 && days < 7;
  }).length;

  const helpfulFeedbackCount = state.feedbackEvents.filter((f) => f.type === 'helpful').length;
  const unhelpfulFeedbackCount = state.feedbackEvents.filter((f) => f.type === 'not_helpful').length;

  const totalFeedbackResponses = state.feedbackEvents.length;
  const feedbackResponseRate =
    deliveredNotifications > 0 && totalFeedbackResponses > 0
      ? Number((totalFeedbackResponses / deliveredNotifications).toFixed(3))
      : null;

  const dismissedCount = state.notificationEvents.filter((n) => n.outcome === 'dismissed').length;
  const dismissalRate =
    deliveredNotifications > 0
      ? Number((dismissedCount / deliveredNotifications).toFixed(3))
      : null;

  const categoryOptOutsCount = Math.max(
    state.preferences.disabledCategories.length,
    state.feedbackEvents.filter((f) => f.type === 'disable_category').length,
  );

  // Observational check: did a completed activity occur within 24h after a delivered notification?
  // Explicitly non-causal.
  const activityCompletionAfterDeliveryCount = state.activityEvents.filter((act) => {
    if (act.type !== 'exercise_completed' && act.type !== 'quiet_activity_used') {
      return false;
    }
    return deliveredNotifs.some((notif) => {
      const diff = hoursBetween(notif.timestamp, act.timestamp);
      return diff >= 0 && diff <= 24;
    });
  }).length;

  // Count optional notifications violating daily, 7-day rolling, or cooldown constraints
  const optionalDelivered = [...deliveredNotifs]
    .filter((n) => n.isOptionalNudge)
    .sort((a, b) => parseIsoMs(a.timestamp) - parseIsoMs(b.timestamp));

  let attentionBudgetViolations = 0;
  for (let i = 0; i < optionalDelivered.length; i++) {
    const current = optionalDelivered[i];
    const sameDayPrior = optionalDelivered
      .slice(0, i)
      .filter((p) => isSameCalendarDay(p.timestamp, current.timestamp, timeZone)).length;
    const rollingPrior = optionalDelivered
      .slice(0, i)
      .filter((p) => daysBetween(p.timestamp, current.timestamp) < 7).length;
    const prev = i > 0 ? optionalDelivered[i - 1] : null;
    const cooldownViolation =
      prev !== null &&
      hoursBetween(prev.timestamp, current.timestamp) < state.preferences.cooldownHours;

    if (
      sameDayPrior >= state.preferences.maxOptionalPerDay ||
      rollingPrior >= state.preferences.maxOptionalRolling7Days ||
      cooldownViolation
    ) {
      attentionBudgetViolations += 1;
    }
  }

  return {
    isSyntheticData: true,
    hasData:
      totalEvaluatedOpportunities > 0 ||
      deliveredNotifications > 0 ||
      state.activityEvents.length > 0 ||
      state.conversationEvents.length > 0,
    hasFeedbackData: totalFeedbackResponses > 0,
    totalEvaluatedOpportunities,
    deliveredNotifications,
    deferredOpportunities,
    suppressedOpportunities,
    cancelledOpportunities,
    expiredOpportunities,
    scheduledPendingOpportunities,
    notificationBurdenLast7Days,
    helpfulFeedbackCount,
    unhelpfulFeedbackCount,
    feedbackResponseRate,
    dismissalRate,
    categoryOptOutsCount,
    activityCompletionAfterDeliveryCount,
    attentionBudgetViolations,
  };
}
