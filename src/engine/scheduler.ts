import type {
  AttentionBudget,
  DecisionResult,
  ReconciledContext,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  addHoursIso,
  findNextEligibleSlot,
  getZonedDateParts,
  parseIsoMs,
} from '../utils/time.ts';
import { buildCompositionContext, composeNotification } from './nudgeComposer.ts';

/**
 * Schedules a validated SupportOpportunity respecting earliestEligibleAt,
 * active cooldowns, quiet hours, preferred notification windows, IANA timezone,
 * reconciled schedule conflicts, and expiry.
 */
export function scheduleOpportunity(
  opportunity: SupportOpportunity,
  state: SimulationState,
  budget: AttentionBudget,
  evaluatedAt: string,
  reconciledContext?: ReconciledContext,
): DecisionResult {
  const timeZone = state.user.timezone || 'UTC';
  const evalMs = parseIsoMs(evaluatedAt);
  let earliestMs = Math.max(evalMs, parseIsoMs(opportunity.earliestEligibleAt));

  if (reconciledContext?.deferUntilIso) {
    earliestMs = Math.max(earliestMs, parseIsoMs(reconciledContext.deferUntilIso));
  }

  if (opportunity.isOptionalNudge && budget.cooldownRemainingHours > 0) {
    const cooldownEndIso = addHoursIso(evaluatedAt, budget.cooldownRemainingHours);
    earliestMs = Math.max(earliestMs, parseIsoMs(cooldownEndIso));
  }

  let effectiveWindows = state.preferences.preferredWindows;
  if (reconciledContext?.avoidEveningWindows) {
    const nonEvening = effectiveWindows.filter((w) => w.startHour < 17);
    effectiveWindows =
      nonEvening.length > 0
        ? nonEvening
        : [{ startHour: 9, endHour: 16, label: 'Daytime (reconciled)' }];
  }

  // Explicit exact-time reminders honour the user's requested timestamp directly
  // once quiet-hours & consent governance have passed, rather than shifting to an optional window.
  let slotIso: string | null = null;
  let matchedPreferredWindow = false;

  if (
    !opportunity.isOptionalNudge &&
    opportunity.requestedFor &&
    parseIsoMs(opportunity.requestedFor) >= evalMs &&
    parseIsoMs(opportunity.requestedFor) < parseIsoMs(opportunity.expiresAt)
  ) {
    slotIso = opportunity.requestedFor;
    const localHour = getZonedDateParts(slotIso, timeZone).hour;
    matchedPreferredWindow = effectiveWindows.some(
      (w) => localHour >= w.startHour && localHour < w.endHour,
    );
  } else {
    if (opportunity.requestedWindow) {
      effectiveWindows = [
        {
          startHour: opportunity.requestedWindow.startHour,
          endHour: opportunity.requestedWindow.endHour,
          label: opportunity.requestedWindow.label,
        },
      ];
    }

    const earliestIso = new Date(earliestMs).toISOString();
    const slotRes = findNextEligibleSlot(
      earliestIso,
      opportunity.expiresAt,
      state.preferences.quietHours,
      effectiveWindows,
      timeZone,
      opportunity.isOptionalNudge && effectiveWindows.length > 0,
    );
    slotIso = slotRes.slotIso;
    matchedPreferredWindow = slotRes.matchedPreferredWindow;
  }

  // If user marked the selected local hour as "Bad timing", step gently up to 3 attempts
  // to locate an alternative eligible hour before giving up.
  const avoidHours = state.preferences.avoidTimingHours ?? [];
  if (opportunity.isOptionalNudge && slotIso && avoidHours.length > 0) {
    let probeIso = slotIso;
    for (let step = 0; step < 3 && probeIso; step++) {
      const localHour = getZonedDateParts(probeIso, timeZone).hour;
      if (!avoidHours.includes(localHour)) {
        break;
      }
      const nextTryStart = addHoursIso(probeIso, 1);
      if (parseIsoMs(nextTryStart) >= parseIsoMs(opportunity.expiresAt)) {
        break;
      }
      const nextRes = findNextEligibleSlot(
        nextTryStart,
        opportunity.expiresAt,
        state.preferences.quietHours,
        effectiveWindows,
        timeZone,
        opportunity.isOptionalNudge && effectiveWindows.length > 0,
      );
      if (!nextRes.slotIso || parseIsoMs(nextRes.slotIso) >= parseIsoMs(opportunity.expiresAt)) {
        break;
      }
      probeIso = nextRes.slotIso;
      slotIso = nextRes.slotIso;
      matchedPreferredWindow = nextRes.matchedPreferredWindow;
    }
  }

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
          observedFact: `earliest=${new Date(earliestMs).toISOString()}, expiresAt=${opportunity.expiresAt}, tz=${timeZone}`,
          policyRule: 'Expire stale opportunities rather than forcing poorly timed interruptions.',
        },
      ],
    };
  }

  const composed = composeNotification(
    opportunity,
    undefined,
    buildCompositionContext(opportunity, state, slotIso),
  );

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
      templateVariantId: composed.templateVariantId,
      title: composed.title,
      body: composed.body,
      primaryActionLabel: composed.primaryActionLabel,
      isPrototypeContent: composed.isPrototypeContent,
    },
    reasons: [
      {
        code: 'SCHEDULED_FOR_ELIGIBLE_WINDOW',
        message: matchedPreferredWindow
          ? `Scheduled for preferred eligible slot at ${slotIso} (${timeZone}).`
          : `Scheduled for earliest non-quiet slot at ${slotIso} (${timeZone}).`,
        observedFact: `scheduledFor=${slotIso}, timeZone=${timeZone}, matchedPreferredWindow=${matchedPreferredWindow}`,
        policyRule: 'Schedule subject to pre-delivery revalidation.',
      },
    ],
  };
}
