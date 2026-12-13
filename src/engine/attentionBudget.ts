import type {
  AttentionBudget,
  AttentionBudgetConfig,
  DecisionReason,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  daysBetween,
  hoursBetween,
  isSameCalendarDay,
  parseIsoMs,
} from '../utils/time.ts';

/**
 * Adjustable prototype defaults for optional notification attention budgets.
 */
export const DEFAULT_ATTENTION_BUDGET_CONFIG: AttentionBudgetConfig = {
  isPrototypeDefault: true,
  maxOptionalPerDay: 1,
  maxOptionalRolling7Days: 3,
  cooldownHours: 24,
  dismissalPenaltyThreshold: 2,
  dismissalLookbackDays: 7,
};

function makeBudgetReason(
  code: DecisionReason['code'],
  message: string,
  observedFact: string,
  policyRule: string,
): DecisionReason {
  return { code, message, observedFact, policyRule };
}

/**
 * Computes the user's live AttentionBudget from notification history,
 * feedback events, and configurable preferences.
 */
export function evaluateAttentionBudget(
  state: SimulationState,
  evaluatedAt: string,
  config: AttentionBudgetConfig = DEFAULT_ATTENTION_BUDGET_CONFIG,
): AttentionBudget {
  const evalMs = parseIsoMs(evaluatedAt);

  const deliveredOptional = state.notificationEvents
    .filter(
      (n) =>
        n.isOptionalNudge &&
        n.outcome !== 'cancelled_before_delivery' &&
        parseIsoMs(n.timestamp) <= evalMs,
    )
    .sort((a, b) => parseIsoMs(b.timestamp) - parseIsoMs(a.timestamp));

  const timeZone = state.user.timezone || 'UTC';
  const optionalSentToday = deliveredOptional.filter((n) =>
    isSameCalendarDay(n.timestamp, evaluatedAt, timeZone),
  ).length;

  const optionalSentRolling7Days = deliveredOptional.filter((n) => {
    const days = daysBetween(n.timestamp, evaluatedAt);
    return days >= 0 && days < 7;
  }).length;

  const recentDismissalsCount = state.notificationEvents.filter((n) => {
    if (n.outcome !== 'dismissed') {
      return false;
    }
    const days = daysBetween(n.timestamp, evaluatedAt);
    return days >= 0 && days <= config.dismissalLookbackDays;
  }).length;

  const recentRemindLessCount = state.feedbackEvents.filter((f) => {
    if (f.type !== 'remind_less' && f.type !== 'not_now') {
      return false;
    }
    const days = daysBetween(f.timestamp, evaluatedAt);
    return days >= 0 && days <= config.dismissalLookbackDays;
  }).length;

  const baseDailyLimit = state.preferences.maxOptionalPerDay ?? config.maxOptionalPerDay;
  const base7dLimit = state.preferences.maxOptionalRolling7Days ?? config.maxOptionalRolling7Days;
  const baseCooldown = state.preferences.cooldownHours ?? config.cooldownHours;

  // Reduce optional frequency following repeated dismissals or low-pressure mode
  const dismissalFatigueTriggered =
    recentDismissalsCount >= config.dismissalPenaltyThreshold ||
    recentRemindLessCount >= config.dismissalPenaltyThreshold ||
    state.preferences.lowPressureMode;

  const effectiveDailyLimit = baseDailyLimit;
  const effectiveRolling7DayLimit = dismissalFatigueTriggered
    ? Math.max(1, base7dLimit - 1)
    : base7dLimit;
  const effectiveCooldownHours = dismissalFatigueTriggered
    ? Math.max(baseCooldown, 48)
    : baseCooldown;

  const latestNotif = deliveredOptional[0];
  const hoursSinceLastNotification = latestNotif
    ? Math.max(0, hoursBetween(latestNotif.timestamp, evaluatedAt))
    : null;

  const cooldownRemainingHours =
    hoursSinceLastNotification !== null && hoursSinceLastNotification < effectiveCooldownHours
      ? Number((effectiveCooldownHours - hoursSinceLastNotification).toFixed(2))
      : 0;

  const blockingReasons: DecisionReason[] = [];

  if (cooldownRemainingHours > 0) {
    blockingReasons.push(
      makeBudgetReason(
        'COOLDOWN_ACTIVE',
        `Cooldown active (${cooldownRemainingHours}h remaining of ${effectiveCooldownHours}h minimum).`,
        `hoursSinceLastNotification=${hoursSinceLastNotification?.toFixed(2)}h < ${effectiveCooldownHours}h`,
        'Minimum cooldown prevents rapid consecutive optional interruptions.',
      ),
    );
  }

  if (optionalSentToday >= effectiveDailyLimit) {
    blockingReasons.push(
      makeBudgetReason(
        'DAILY_BUDGET_REACHED',
        `Daily optional notification limit (${effectiveDailyLimit}) reached.`,
        `optionalSentToday=${optionalSentToday} >= ${effectiveDailyLimit}`,
        'Default prototype cap limits optional nudges to at most 1 per day.',
      ),
    );
  }

  if (optionalSentRolling7Days >= effectiveRolling7DayLimit) {
    blockingReasons.push(
      makeBudgetReason(
        'ROLLING_7D_BUDGET_REACHED',
        `Rolling 7-day optional notification limit (${effectiveRolling7DayLimit}) reached.`,
        `optionalSentRolling7Days=${optionalSentRolling7Days} >= ${effectiveRolling7DayLimit}` +
          (dismissalFatigueTriggered ? ' (tightened after dismissals/low-pressure)' : ''),
        'Rolling 7-day attention budget prevents notification fatigue.',
      ),
    );
  }

  return {
    userId: state.user.id,
    evaluatedAt,
    effectiveDailyLimit,
    effectiveRolling7DayLimit,
    effectiveCooldownHours,
    optionalSentToday,
    optionalSentRolling7Days,
    recentDismissalsCount,
    hoursSinceLastNotification,
    cooldownRemainingHours,
    canSendOptionalNow: blockingReasons.length === 0,
    blockingReasons,
  };
}

export interface CompetitionResolution {
  selectedOptionalId: string | null;
  deferredOptionalIds: string[];
  suppressedOptionalIds: string[];
}

/**
 * Evaluates competing eligible optional opportunities together under the
 * user's attention budget. Selects at most one highest-scoring optional opportunity
 * when budget allows; defers or suppresses lower-priority competitors.
 */
export function resolveCompetingOptionalOpportunities(
  eligibleOptional: readonly SupportOpportunity[],
  budget: AttentionBudget,
  minRelevanceThreshold: number,
): CompetitionResolution {
  const deferredOptionalIds: string[] = [];
  const suppressedOptionalIds: string[] = [];

  const aboveThreshold = eligibleOptional
    .filter((opp) => {
      if (opp.relevanceScore < minRelevanceThreshold) {
        suppressedOptionalIds.push(opp.id);
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      return parseIsoMs(a.createdAt) - parseIsoMs(b.createdAt);
    });

  if (aboveThreshold.length === 0) {
    return {
      selectedOptionalId: null,
      deferredOptionalIds,
      suppressedOptionalIds,
    };
  }

  if (!budget.canSendOptionalNow) {
    // If blocked by rolling 7d cap vs short cooldown, defer only if window might open before expiry
    const onlyCooldownBlocked =
      budget.blockingReasons.length === 1 &&
      budget.blockingReasons[0].code === 'COOLDOWN_ACTIVE';

    for (const opp of aboveThreshold) {
      if (onlyCooldownBlocked) {
        deferredOptionalIds.push(opp.id);
      } else {
        // Still allow deferring the top item if daily budget resets before expiry
        const hoursLeft = hoursBetween(budget.evaluatedAt, opp.expiresAt);
        if (hoursLeft > 12 && budget.optionalSentRolling7Days < budget.effectiveRolling7DayLimit) {
          deferredOptionalIds.push(opp.id);
        } else {
          suppressedOptionalIds.push(opp.id);
        }
      }
    }
    return {
      selectedOptionalId: null,
      deferredOptionalIds,
      suppressedOptionalIds,
    };
  }

  // Budget allows selecting the single highest-priority optional opportunity
  const [winner, ...losers] = aboveThreshold;
  for (const loser of losers) {
    const hoursLeft = hoursBetween(budget.evaluatedAt, loser.expiresAt);
    if (hoursLeft > budget.effectiveCooldownHours) {
      deferredOptionalIds.push(loser.id);
    } else {
      suppressedOptionalIds.push(loser.id);
    }
  }

  return {
    selectedOptionalId: winner.id,
    deferredOptionalIds,
    suppressedOptionalIds,
  };
}
