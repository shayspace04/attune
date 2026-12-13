import type {
  AttentionBudget,
  DecisionResult,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  addHoursIso,
  findNextEligibleSlot,
  parseIsoMs,
} from '../utils/time.ts';
import { composeNotification } from './nudgeComposer.ts';

/**
 * Schedules a validated SupportOpportunity respecting earliestEligibleAt,
 * active cooldowns, quiet hours, preferred notification windows, and expiry.
 */
export function scheduleOpportunity(
  opportunity: SupportOpportunity,
  state: SimulationState,
  budget: AttentionBudget,
  evaluatedAt: string,
): DecisionResult {
  const evalMs = parseIsoMs(evaluatedAt);
  let earliestMs = Math.max(evalMs, parseIsoMs(opportunity.earliestEligibleAt));

  if (opportunity.isOptionalNudge && budget.cooldownRemainingHours > 0) {
    const cooldownEndIso = addHoursIso(evaluatedAt, budget.cooldownRemainingHours);
    earliestMs = Math.max(earliestMs, parseIsoMs(cooldownEndIso));
  }

  const earliestIso = new Date(earliestMs).toISOString();
  const { slotIso, matchedPreferredWindow } = findNextEligibleSlot(
    earliestIso,
    opportunity.expiresAt,
    state.preferences.quietHours,
    state.preferences.preferredWindows,
  );

  if (!slotIso || parseIsoMs(slotIso) >= parseIsoMs(opportunity.expiresAt)) {
    return {
      opportunityId: opportunity.id,
      action: 'EXPIRE',
      resultingStatus: 'EXPIRED',
      evaluatedAt,
      scheduledFor: null,
      relevanceScore: opportunity.relevanceScore,
      intentionalSilence: true,
      reasons: [
        {
          code: 'OPPORTUNITY_EXPIRED',
          message: 'No eligible delivery window remained before opportunity expiry.',
          observedFact: `earliest=${earliestIso}, expiresAt=${opportunity.expiresAt}`,
          policyRule: 'Expire stale opportunities rather than forcing poorly timed interruptions.',
        },
      ],
    };
  }

  const composed = composeNotification(opportunity);

  return {
    opportunityId: opportunity.id,
    action: 'SCHEDULE',
    resultingStatus: 'SCHEDULED',
    evaluatedAt,
    scheduledFor: slotIso,
    relevanceScore: opportunity.relevanceScore,
    intentionalSilence: false,
    composedNotification: {
      templateId: composed.templateId,
      title: composed.title,
      body: composed.body,
      isPrototypeContent: composed.isPrototypeContent,
    },
    reasons: [
      {
        code: 'SCHEDULED_FOR_ELIGIBLE_WINDOW',
        message: matchedPreferredWindow
          ? `Scheduled for preferred eligible slot at ${slotIso}.`
          : `Scheduled for earliest non-quiet slot at ${slotIso}.`,
        observedFact: `scheduledFor=${slotIso}, matchedPreferredWindow=${matchedPreferredWindow}`,
        policyRule: 'Schedule subject to pre-delivery revalidation.',
      },
    ],
  };
}
