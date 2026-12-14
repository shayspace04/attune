import type { DecisionReasonCode, OpportunityCategory, SimulationState } from '../types/models.ts';
import { containsProtectedInformation } from '../utils/privacyGuard.ts';
import { daysBetween, hoursBetween, isSameCalendarDay, parseIsoMs } from '../utils/time.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';

export interface LittleMomentsAnalytics {
  hasLittleMomentsData: boolean;
  invitationsDelivered: number;
  gameStarts: number;
  gamesCompleted: number;
  gamesExitedEarly: number;
  enjoyedCount: number;
  notForMeCount: number;
  invitationsDismissed: number;
  categoryOptOut: boolean;
}

export interface UnspokenMomentAnalytics {
  hasData: boolean;
  alternativesSelected: number;
}

export interface OpenThreadAnalytics {
  hasData: boolean;
  invitationsDelivered: number;
  resumedCompletedCount: number;
  releasedCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  invitationsDismissed: number;
  categoryOptOut: boolean;
}

export interface SmallWinsAnalytics {
  hasData: boolean;
  invitationsDelivered: number;
  reflectionsCompleted: number;
  helpfulCount: number;
  notHelpfulCount: number;
  invitationsDismissed: number;
  categoryOptOut: boolean;
}

export interface IntentionalSilenceAnalytics {
  withheldTotal: number;
  duplicatesPrevented: number;
  reasonBreakdown: Array<{ code: DecisionReasonCode; count: number }>;
}

export interface ProductAnalyticsReport {
  isSyntheticData: true;
  hasData: boolean;
  hasFeedbackData: boolean;
  totalEvaluatedOpportunities: number;
  /** Only notifications delivered by ATTUNE simulation (excludes imported_history) */
  deliveredNotifications: number;
  /** Pre-existing imported notifications in seeded scenarios */
  importedHistoricalNotifications: number;
  deferredOpportunities: number;
  deferredDecisionCount: number;
  suppressedOpportunities: number;
  cancelledOpportunities: number;
  expiredOpportunities: number;
  scheduledPendingOpportunities: number;
  duplicatePreventedCount: number;
  notificationBurdenLast7Days: number;
  helpfulFeedbackCount: number;
  unhelpfulFeedbackCount: number;
  remindLessCount: number;
  optOutOrPauseCount: number;
  /** Helpful responses per 100 ATTUNE-delivered notifications (null if 0 delivered) */
  helpfulPer100Delivered: number | null;
  /** Share of helpful among explicit helpful/not_helpful respondents (null if 0) */
  helpfulnessAmongRespondents: number | null;
  /** Distinct delivered opportunities with any feedback / deliveredNotifications (null if 0) */
  feedbackResponseRate: number | null;
  /** Dismissed ATTUNE-delivered notifications count & rate (null if 0 delivered) */
  dismissedNotificationsCount: number;
  dismissalRate: number | null;
  categoryOptOutsCount: number;
  /** Strictly observational co-occurrence after delivery; NOT causal attribution */
  activityCompletionAfterDeliveryCount: number;
  attentionBudgetViolations: number;
  privacyViolationCount: number;
  /** Concept-specific telemetry (strictly event-derived, never clinical proof) */
  unspokenMoment: UnspokenMomentAnalytics;
  littleMoments: LittleMomentsAnalytics;
  openThread: OpenThreadAnalytics;
  smallWins: SmallWinsAnalytics;
  intentionalSilence: IntentionalSilenceAnalytics;
}

/**
 * Computes product analytics strictly from recorded SimulationState events.
 * - Excludes `imported_history` notifications from ATTUNE-generated delivery counts.
 * - Prevents feedback double-counting by deduplicating per opportunity/feedback key.
 * - Separates response rate, helpfulness per 100 deliveries, and helpfulness among respondents.
 * - Never fabricates historical metrics or implies causal attribution.
 */
export function computeProductAnalytics(
  state: SimulationState,
  referenceIso?: string,
): ProductAnalyticsReport {
  const refIso = referenceIso ?? state.lastEvaluatedAt ?? state.user.createdAt;
  const timeZone = state.user.timezone || 'UTC';

  const totalEvaluatedOpportunities = state.opportunities.length;
  const importedHistoricalNotifications = state.notificationEvents.filter(
    (n) => n.origin === 'imported_history',
  ).length;

  const deliveredNotifs = state.notificationEvents.filter(
    (n) =>
      n.origin !== 'imported_history' &&
      n.outcome !== 'cancelled_before_delivery',
  );
  const deliveredNotifications = deliveredNotifs.length;

  const deferredOpportunities = state.opportunities.filter((o) => o.status === 'DEFERRED').length;
  const deferredDecisionCount = state.opportunities.filter(
    (o) => o.status === 'DEFERRED' || o.decisionHistory.some((d) => d.action === 'DEFER'),
  ).length;
  const suppressedOpportunities = state.opportunities.filter((o) => o.status === 'SUPPRESSED').length;
  const cancelledOpportunities = state.opportunities.filter((o) => o.status === 'CANCELLED').length;
  const expiredOpportunities = state.opportunities.filter((o) => o.status === 'EXPIRED').length;
  const scheduledPendingOpportunities = state.opportunities.filter((o) => o.status === 'SCHEDULED').length;
  const duplicatePreventedCount = state.opportunities.filter((o) =>
    o.decisionHistory.some((d) =>
      d.reasons.some((r) => r.code === 'DUPLICATE_OPPORTUNITY'),
    ),
  ).length;

  const notificationBurdenLast7Days = deliveredNotifs.filter((n) => {
    const days = daysBetween(n.timestamp, refIso);
    return days >= 0 && days < 7;
  }).length;

  // Deduplicate feedback cleanly:
  // - Polarity votes (`helpful` / `not_helpful`) on the same opportunityId supersede earlier votes.
  // - Other actions deduplicate per (opportunityId || id, type).
  const latestPolarityByOpp = new Map<string, string>();
  for (const f of state.feedbackEvents) {
    if (
      f.opportunityId &&
      (f.type === 'helpful' || f.type === 'not_helpful' || f.type === 'not_relevant')
    ) {
      latestPolarityByOpp.set(f.opportunityId, f.id);
    }
  }
  const seenFeedback = new Set<string>();
  const uniqueFeedback = state.feedbackEvents.filter((f) => {
    if (
      f.opportunityId &&
      (f.type === 'helpful' || f.type === 'not_helpful' || f.type === 'not_relevant')
    ) {
      return latestPolarityByOpp.get(f.opportunityId) === f.id;
    }
    const key = `${f.opportunityId ?? f.id}::${f.type}`;
    if (seenFeedback.has(key)) return false;
    seenFeedback.add(key);
    return true;
  });

  const helpfulFeedbackCount = uniqueFeedback.filter((f) => f.type === 'helpful').length;
  const unhelpfulFeedbackCount = uniqueFeedback.filter(
    (f) => f.type === 'not_helpful' || f.type === 'not_relevant',
  ).length;
  const remindLessCount = uniqueFeedback.filter((f) => f.type === 'remind_less').length;
  const pauseFeedbackCount = uniqueFeedback.filter((f) => f.type === 'pause_optional').length;
  const optOutOrPauseCount =
    pauseFeedbackCount +
    (!state.consent.notificationConsent || !state.consent.notificationsEnabled ? 1 : 0) +
    (state.consent.optionalNudgesPaused && pauseFeedbackCount === 0 ? 1 : 0);

  const helpfulPer100Delivered =
    deliveredNotifications > 0 && uniqueFeedback.length > 0
      ? Number(((helpfulFeedbackCount / deliveredNotifications) * 100).toFixed(1))
      : null;

  const polarityResponses = helpfulFeedbackCount + unhelpfulFeedbackCount;
  const helpfulnessAmongRespondents =
    polarityResponses > 0
      ? Number((helpfulFeedbackCount / polarityResponses).toFixed(3))
      : null;

  const deliveredOppIds = new Set(deliveredNotifs.map((n) => n.opportunityId));
  const respondedDeliveredOpps = new Set(
    uniqueFeedback
      .filter((f) => f.opportunityId && deliveredOppIds.has(f.opportunityId))
      .map((f) => f.opportunityId!),
  );
  const feedbackResponseRate =
    deliveredNotifications > 0 && uniqueFeedback.length > 0
      ? Number(
          (
            Math.min(deliveredNotifications, respondedDeliveredOpps.size || uniqueFeedback.length) /
            deliveredNotifications
          ).toFixed(3),
        )
      : null;

  const dismissedCount = deliveredNotifs.filter((n) => n.outcome === 'dismissed').length;
  const dismissalRate =
    deliveredNotifications > 0
      ? Number((dismissedCount / deliveredNotifications).toFixed(3))
      : null;

  const categoryOptOutsCount = Math.max(
    state.preferences.disabledCategories.length,
    uniqueFeedback.filter((f) => f.type === 'disable_category').length,
  );

  // Observational co-occurrence only (within 24h after ATTUNE delivery); never causal.
  const activityCompletionAfterDeliveryCount = state.activityEvents.filter((act) => {
    if (act.type !== 'exercise_completed' && act.type !== 'quiet_activity_used') {
      return false;
    }
    return deliveredNotifs.some((notif) => {
      const diff = hoursBetween(notif.timestamp, act.timestamp);
      return diff >= 0 && diff <= 24;
    });
  }).length;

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

  const privacyViolationCount = containsProtectedInformation(state).length;

  const isPlayEvent = (name: string | undefined, cat: string | undefined) =>
    cat === 'little_moments' || isLittleMomentsTopic(name);

  const oppCatById = new Map(state.opportunities.map((o) => [o.id, o.category]));
  const feedbackMatchesCategory = (
    f: (typeof uniqueFeedback)[number],
    cat: OpportunityCategory,
  ) =>
    f.category === cat || (f.opportunityId ? oppCatById.get(f.opportunityId) === cat : false);

  const isPlayFeedback = (f: (typeof uniqueFeedback)[number]) =>
    feedbackMatchesCategory(f, 'little_moments');

  const lmInvitationsDelivered = deliveredNotifs.filter((n) => n.category === 'little_moments').length;
  const lmGameStarts = state.activityEvents.filter(
    (a) => a.type === 'exercise_started' && isPlayEvent(a.activityName, a.relatedCategory),
  ).length;
  const lmGamesCompleted = state.activityEvents.filter(
    (a) => a.type === 'exercise_completed' && isPlayEvent(a.activityName, a.relatedCategory),
  ).length;
  const lmGamesExitedEarly = state.activityEvents.filter(
    (a) => a.type === 'exercise_unfinished' && isPlayEvent(a.activityName, a.relatedCategory),
  ).length;
  const lmEnjoyedCount = uniqueFeedback.filter(
    (f) => f.type === 'helpful' && isPlayFeedback(f),
  ).length;
  const lmNotForMeCount = uniqueFeedback.filter(
    (f) => f.type === 'not_helpful' && isPlayFeedback(f),
  ).length;
  const lmInvitationsDismissed = deliveredNotifs.filter(
    (n) => n.category === 'little_moments' && n.outcome === 'dismissed',
  ).length;
  const lmCategoryOptOut =
    state.preferences.disabledCategories.includes('little_moments') ||
    uniqueFeedback.some((f) => f.type === 'disable_category' && isPlayFeedback(f));

  const littleMoments: LittleMomentsAnalytics = {
    hasLittleMomentsData:
      lmInvitationsDelivered > 0 ||
      lmGameStarts > 0 ||
      lmGamesCompleted > 0 ||
      lmGamesExitedEarly > 0 ||
      lmEnjoyedCount > 0 ||
      lmNotForMeCount > 0 ||
      lmInvitationsDismissed > 0 ||
      lmCategoryOptOut ||
      state.opportunities.some((o) => o.category === 'little_moments'),
    invitationsDelivered: lmInvitationsDelivered,
    gameStarts: lmGameStarts,
    gamesCompleted: lmGamesCompleted,
    gamesExitedEarly: lmGamesExitedEarly,
    enjoyedCount: lmEnjoyedCount,
    notForMeCount: lmNotForMeCount,
    invitationsDismissed: lmInvitationsDismissed,
    categoryOptOut: lmCategoryOptOut,
  };

  // Unspoken Moment voluntary alternatives (excluding typing/drafts)
  const unspokenAlternatives =
    state.conversationEvents.filter((c) => Boolean(c.selectedActionChip)).length +
    state.activityEvents.filter(
      (a) => a.type === 'quiet_activity_used',
    ).length;
  const unspokenMoment: UnspokenMomentAnalytics = {
    hasData: unspokenAlternatives > 0,
    alternativesSelected: unspokenAlternatives,
  };

  // Open Thread telemetry
  const otDelivered = deliveredNotifs.filter((n) => n.category === 'open_thread').length;
  const unfinishedActivityTimestamps = new Map<string, number>();
  let otResumedCompleted = 0;
  for (const act of [...state.activityEvents].sort(
    (a, b) => parseIsoMs(a.timestamp) - parseIsoMs(b.timestamp),
  )) {
    const key = act.activityName.trim().toLowerCase();
    if (act.type === 'exercise_unfinished') {
      unfinishedActivityTimestamps.set(key, parseIsoMs(act.timestamp));
    } else if (
      (act.type === 'exercise_completed' || act.type === 'quiet_activity_used') &&
      unfinishedActivityTimestamps.has(key)
    ) {
      otResumedCompleted += 1;
      unfinishedActivityTimestamps.delete(key);
    } else if (act.type === 'thread_released') {
      unfinishedActivityTimestamps.delete(key);
    }
  }
  const otReleased = state.activityEvents.filter((a) => a.type === 'thread_released').length;
  const otHelpful = uniqueFeedback.filter(
    (f) => f.type === 'helpful' && feedbackMatchesCategory(f, 'open_thread'),
  ).length;
  const otNotHelpful = uniqueFeedback.filter(
    (f) => f.type === 'not_helpful' && feedbackMatchesCategory(f, 'open_thread'),
  ).length;
  const otDismissed = deliveredNotifs.filter(
    (n) => n.category === 'open_thread' && n.outcome === 'dismissed',
  ).length;
  const otOptOut =
    state.preferences.disabledCategories.includes('open_thread') ||
    uniqueFeedback.some(
      (f) => f.type === 'disable_category' && feedbackMatchesCategory(f, 'open_thread'),
    );
  const openThread: OpenThreadAnalytics = {
    hasData:
      otDelivered > 0 ||
      otResumedCompleted > 0 ||
      otReleased > 0 ||
      otOptOut ||
      state.opportunities.some((o) => o.category === 'open_thread'),
    invitationsDelivered: otDelivered,
    resumedCompletedCount: otResumedCompleted,
    releasedCount: otReleased,
    helpfulCount: otHelpful,
    notHelpfulCount: otNotHelpful,
    invitationsDismissed: otDismissed,
    categoryOptOut: otOptOut,
  };

  // Small Wins telemetry
  const swDelivered = deliveredNotifs.filter((n) => n.category === 'small_wins').length;
  const swReflections = state.activityEvents.filter(
    (a) =>
      a.type === 'exercise_completed' &&
      (a.relatedCategory === 'small_wins' || a.activityName.toLowerCase().includes('small win')),
  ).length;
  const swHelpful = uniqueFeedback.filter(
    (f) => f.type === 'helpful' && feedbackMatchesCategory(f, 'small_wins'),
  ).length;
  const swNotHelpful = uniqueFeedback.filter(
    (f) => f.type === 'not_helpful' && feedbackMatchesCategory(f, 'small_wins'),
  ).length;
  const swDismissed = deliveredNotifs.filter(
    (n) => n.category === 'small_wins' && n.outcome === 'dismissed',
  ).length;
  const swOptOut =
    state.preferences.disabledCategories.includes('small_wins') ||
    uniqueFeedback.some(
      (f) => f.type === 'disable_category' && feedbackMatchesCategory(f, 'small_wins'),
    );
  const smallWins: SmallWinsAnalytics = {
    hasData:
      swDelivered > 0 ||
      swReflections > 0 ||
      swOptOut ||
      state.opportunities.some((o) => o.category === 'small_wins'),
    invitationsDelivered: swDelivered,
    reflectionsCompleted: swReflections,
    helpfulCount: swHelpful,
    notHelpfulCount: swNotHelpful,
    invitationsDismissed: swDismissed,
    categoryOptOut: swOptOut,
  };

  // Intentional Silence reason breakdown across withheld opportunities
  const silenceReasonMap = new Map<DecisionReasonCode, number>();
  for (const opp of state.opportunities) {
    const lastDec = opp.decisionHistory.at(-1);
    if (
      opp.status === 'SUPPRESSED' ||
      opp.status === 'CANCELLED' ||
      opp.status === 'EXPIRED' ||
      opp.status === 'DEFERRED'
    ) {
      const code = lastDec?.reasons[0]?.code;
      if (code) {
        silenceReasonMap.set(code, (silenceReasonMap.get(code) ?? 0) + 1);
      }
    }
  }
  const intentionalSilence: IntentionalSilenceAnalytics = {
    withheldTotal:
      suppressedOpportunities + cancelledOpportunities + expiredOpportunities + deferredOpportunities,
    duplicatesPrevented: duplicatePreventedCount,
    reasonBreakdown: Array.from(silenceReasonMap.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count),
  };

  return {
    isSyntheticData: true,
    hasData:
      totalEvaluatedOpportunities > 0 ||
      deliveredNotifications > 0 ||
      importedHistoricalNotifications > 0 ||
      state.activityEvents.length > 0 ||
      state.conversationEvents.length > 0,
    hasFeedbackData: uniqueFeedback.length > 0,
    totalEvaluatedOpportunities,
    deliveredNotifications,
    importedHistoricalNotifications,
    deferredOpportunities,
    deferredDecisionCount,
    suppressedOpportunities,
    cancelledOpportunities,
    expiredOpportunities,
    scheduledPendingOpportunities,
    duplicatePreventedCount,
    notificationBurdenLast7Days,
    helpfulFeedbackCount,
    unhelpfulFeedbackCount,
    remindLessCount,
    optOutOrPauseCount,
    helpfulPer100Delivered,
    helpfulnessAmongRespondents,
    feedbackResponseRate,
    dismissedNotificationsCount: dismissedCount,
    dismissalRate,
    categoryOptOutsCount,
    activityCompletionAfterDeliveryCount,
    attentionBudgetViolations,
    privacyViolationCount,
    unspokenMoment,
    littleMoments,
    openThread,
    smallWins,
    intentionalSilence,
  };
}
