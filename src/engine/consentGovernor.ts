import type {
  ContextSignal,
  DecisionAction,
  DecisionReason,
  OpportunityStatus,
  ReconciledContext,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  hoursBetween,
  isSameCalendarDay,
  isWithinQuietHours,
  nextQuietHoursEndIso,
  parseIsoMs,
} from '../utils/time.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';
import { extractOpenThreads, normalizeThreadActivity } from './openThread.ts';

export interface GovernorOutcome {
  allowed: boolean;
  recommendedAction: DecisionAction | null;
  resultingStatus: OpportunityStatus | null;
  deferredUntil: string | null;
  reasons: DecisionReason[];
  intentionalSilence: boolean;
}

function makeReason(
  code: DecisionReason['code'],
  message: string,
  observedFact: string,
  policyRule: string,
): DecisionReason {
  return { code, message, observedFact, policyRule };
}

function matchesTopic(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la === lb || la.includes(lb) || lb.includes(la)) return true;
  if (/journal|reflect/.test(la) && /journal|reflect/.test(lb)) return true;
  // Generic play break/invitation matches any completed Little Moments game
  const genericPlay = ['light-hearted game', 'light-hearted break', 'playful break', 'little moments'];
  if (
    (genericPlay.includes(la) && isLittleMomentsTopic(lb)) ||
    (genericPlay.includes(lb) && isLittleMomentsTopic(la))
  ) {
    return true;
  }
  return false;
}

function hasMatchingCompletedActivity(
  opportunity: SupportOpportunity,
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
  timeZone: string,
): boolean {
  const createdMs = parseIsoMs(opportunity.createdAt);
  const evalMs = parseIsoMs(evaluatedAt);

  const activityCompleted = state.activityEvents.some((act) => {
    if (act.type !== 'exercise_completed' && act.type !== 'quiet_activity_used') {
      return false;
    }
    const actMs = parseIsoMs(act.timestamp);
    if (actMs < createdMs || actMs > evalMs) {
      return false;
    }
    if (
      opportunity.category === 'little_moments' &&
      (opportunity.activityHint === 'tic-tac-toe' || opportunity.activityHint === 'memory match') &&
      act.activityName
    ) {
      return matchesTopic(act.activityName, opportunity.activityHint);
    }
    if (act.relatedCategory && act.relatedCategory === opportunity.category) {
      const oppHasSpecificTopic = Boolean(opportunity.associatedGoal || opportunity.activityHint);
      const actHasSpecificTopic = Boolean(act.associatedGoal || act.activityName);
      if (!oppHasSpecificTopic || !actHasSpecificTopic) {
        return true;
      }
      if (
        matchesTopic(act.associatedGoal, opportunity.associatedGoal) ||
        matchesTopic(act.activityName, opportunity.activityHint)
      ) {
        return true;
      }
      return false;
    }
    if (matchesTopic(act.associatedGoal, opportunity.associatedGoal)) {
      return true;
    }
    if (matchesTopic(act.activityName, opportunity.activityHint)) {
      return true;
    }
    return false;
  });

  if (activityCompleted) return true;

  // Also honour conversational completion statements ("I've already finished today's reflection"),
  // unless an explicit reminder was specifically requested for a future calendar day after that note.
  const isFutureDayRequest =
    !opportunity.isOptionalNudge &&
    !isSameCalendarDay(opportunity.earliestEligibleAt, evaluatedAt, timeZone);

  return signals.some((sig) => {
    if (sig.signalType !== 'completed_exercise') return false;
    if (isFutureDayRequest && !sig.isExplicit) return false;
    if (isFutureDayRequest && parseIsoMs(sig.timestamp) < createdMs) return false;
    if (!isSameCalendarDay(sig.timestamp, evaluatedAt, timeZone)) return false;
    return (
      matchesTopic(sig.extractedValue, opportunity.activityHint) ||
      matchesTopic(sig.extractedValue, opportunity.associatedGoal) ||
      (opportunity.category === 'reflection_prompt' &&
        sig.extractedValue.toLowerCase().includes('reflect'))
    );
  });
}

function hasRecentSafetySensitiveContext(
  signals: readonly ContextSignal[],
  evaluatedAt: string,
): boolean {
  const evalMs = parseIsoMs(evaluatedAt);
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return signals.some((sig) => {
    if (sig.signalType !== 'safety_sensitive_context') {
      return false;
    }
    const sigMs = parseIsoMs(sig.timestamp);
    return sigMs <= evalMs && evalMs - sigMs <= sevenDaysMs;
  });
}

function hasExplicitSpaceRequest(
  signals: readonly ContextSignal[],
  evaluatedAt: string,
): boolean {
  const evalMs = parseIsoMs(evaluatedAt);
  const spaceWindowMs = 72 * 60 * 60 * 1000;
  return signals.some((sig) => {
    if (sig.signalType !== 'request_for_space') {
      return false;
    }
    const sigMs = parseIsoMs(sig.timestamp);
    return sigMs <= evalMs && evalMs - sigMs <= spaceWindowMs;
  });
}

/**
 * Deterministic Consent & Safety Governor (Timezone- & Reconciliation-Aware).
 *
 * Enforces hard policy boundaries that CANNOT be overridden by relevance scores.
 */
export function evaluateGovernanceConstraints(
  opportunity: SupportOpportunity,
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
  reconciledContext?: ReconciledContext,
): GovernorOutcome {
  const timeZone = state.user.timezone || 'UTC';
  const isPreviouslyScheduled =
    opportunity.status === 'SCHEDULED' || opportunity.status === 'DEFERRED';
  const evalMs = parseIsoMs(evaluatedAt);
  const expiresMs = parseIsoMs(opportunity.expiresAt);

  // 1. Expiration check
  if (evalMs >= expiresMs) {
    return {
      allowed: false,
      recommendedAction: 'EXPIRE',
      resultingStatus: 'EXPIRED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'OPPORTUNITY_EXPIRED',
          'Support opportunity expired before delivery.',
          `evaluatedAt=${evaluatedAt} >= expiresAt=${opportunity.expiresAt}`,
          'Stale opportunities must expire rather than trigger late notifications.',
        ),
      ],
    };
  }

  // 2. Safety-sensitive context exclusion
  if (hasRecentSafetySensitiveContext(signals, evaluatedAt) && opportunity.category !== 'essential_care') {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'SAFETY_SENSITIVE_EXCLUDED',
          'Ordinary engagement nudges are excluded when safety-sensitive context is present.',
          'safety_sensitive_context signal observed in permitted history',
          'Safety policy excludes ordinary nudges; ATTUNE does not perform clinical crisis assessment.',
        ),
      ],
    };
  }

  // 3. Consent & notification permission checks
  if (!state.consent.notificationConsent) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'CONSENT_WITHDRAWN',
          'Notification consent is not active.',
          'consent.notificationConsent=false',
          'User autonomy overrides engagement; withdrawn consent cancels pending notifications.',
        ),
      ],
    };
  }

  if (!state.consent.notificationsEnabled) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'NOTIFICATIONS_DISABLED',
          'Device or app notifications are disabled.',
          'consent.notificationsEnabled=false',
          'Respect disabled notification permission by abstaining/cancelling.',
        ),
      ],
    };
  }

  if (!state.consent.contextObservationConsent && opportunity.isOptionalNudge) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'CONTEXT_OBSERVATION_DISABLED',
          'Context observation consent is disabled for optional nudges.',
          'consent.contextObservationConsent=false',
          'Optional personalised nudges require active context observation consent.',
        ),
      ],
    };
  }

  // 4. Context reconciliation checks: superseded preferences, opt-out of reminders, or conflicts
  if (reconciledContext) {
    const supersededRecord = reconciledContext.supersededSignals.find((sup) =>
      opportunity.supportingSignalIds.includes(sup.supersededSignalId),
    );
    const blockedMatch =
      reconciledContext.blockedActivitiesOrGoals.includes('*') ||
      reconciledContext.discontinuedActivitiesOrGoals.includes('*') ||
      reconciledContext.blockedActivitiesOrGoals.some(
        (b) => matchesTopic(b, opportunity.activityHint) || matchesTopic(b, opportunity.associatedGoal),
      ) ||
      reconciledContext.discontinuedActivitiesOrGoals.some(
        (b) => matchesTopic(b, opportunity.activityHint) || matchesTopic(b, opportunity.associatedGoal),
      );

    if (supersededRecord || blockedMatch) {
      return {
        allowed: false,
        recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
        resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'PREFERENCE_SUPERSEDED',
            supersededRecord?.reason ??
              'Later explicit user statement opted out of or discontinued this topic.',
            supersededRecord
              ? `supersededBy=${supersededRecord.supersededBySignalId}`
              : 'blocked/discontinued topic in reconciled context',
            'Latest explicit user preference overrides earlier positive signals and cancels pending nudges.',
          ),
        ],
      };
    }

    const relevantConflict = reconciledContext.conflicts.find(
      (c) =>
        c.signalIds.some((id) => opportunity.supportingSignalIds.includes(id)) ||
        matchesTopic(c.targetActivityOrGoal, opportunity.activityHint) ||
        matchesTopic(c.targetActivityOrGoal, opportunity.associatedGoal),
    );
    if (relevantConflict) {
      return {
        allowed: false,
        recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
        resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'CONTRADICTORY_CONTEXT',
            relevantConflict.description,
            `conflictId=${relevantConflict.id}`,
            'Abstain rather than guess when user statements are contradictory.',
          ),
        ],
      };
    }
  }

  // 5. Explicit pause or request for space
  const pauseActive =
    state.consent.optionalNudgesPaused ||
    (state.consent.pausedUntil !== null && parseIsoMs(state.consent.pausedUntil) > evalMs);

  if (opportunity.isOptionalNudge && pauseActive) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'OPTIONAL_NUDGES_PAUSED',
          'Optional reminders are paused by the user.',
          state.consent.pausedUntil
            ? `pausedUntil=${state.consent.pausedUntil}`
            : 'optionalNudgesPaused=true',
          'Pause controls suppress/cancel optional engagement nudges.',
        ),
      ],
    };
  }

  if (opportunity.isOptionalNudge && hasExplicitSpaceRequest(signals, evaluatedAt)) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'EXPLICIT_SPACE_REQUESTED',
          'User explicitly requested space or a break from reminders.',
          'request_for_space signal active',
          'Explicit requests for space suppress optional nudges immediately.',
        ),
      ],
    };
  }

  // 6. Category preference opt-out
  if (
    opportunity.isOptionalNudge &&
    state.preferences.disabledCategories.includes(opportunity.category)
  ) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'CATEGORY_DISABLED',
          `Category "${opportunity.category}" has been disabled by user preferences.`,
          `disabledCategories includes ${opportunity.category}`,
          'Disabled categories must never emit or deliver optional notifications.',
        ),
      ],
    };
  }

  // 7. Activity already completed since opportunity creation (or today via conversation)
  if (hasMatchingCompletedActivity(opportunity, state, signals, evaluatedAt, timeZone)) {
    return {
      allowed: false,
      recommendedAction: 'CANCEL',
      resultingStatus: 'CANCELLED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'ACTIVITY_ALREADY_COMPLETED',
          'Matching activity was already completed.',
          `Completed activity matched category=${opportunity.category}`,
          'Do not remind users to do something they already completed.',
        ),
      ],
    };
  }

  // 7b. Open Thread revalidation: cancel if user explicitly let the thread go or already resumed/closed it
  if (opportunity.category === 'open_thread') {
    const releasedAfterCreate = state.activityEvents.some(
      (act) =>
        act.type === 'thread_released' &&
        parseIsoMs(act.timestamp) >= parseIsoMs(opportunity.createdAt) &&
        parseIsoMs(act.timestamp) <= evalMs &&
        (!opportunity.activityHint ||
          matchesTopic(act.activityName, opportunity.activityHint)),
    );
    if (releasedAfterCreate) {
      return {
        allowed: false,
        recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
        resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'PREFERENCE_SUPERSEDED',
            'User chose to let this activity go.',
            `thread_released recorded for ${opportunity.activityHint ?? 'activity'}`,
            'Letting an open thread go immediately invalidates continuation invitations.',
          ),
        ],
      };
    }

    const activeThreads = extractOpenThreads(state, evaluatedAt);
    const hasUnfinishedOrigin = opportunity.supportingEventIds.some((id) =>
      state.activityEvents.some((a) => a.id === id && a.type === 'exercise_unfinished'),
    );
    const threadStillOpen = activeThreads.some(
      (t) =>
        !opportunity.activityHint ||
        normalizeThreadActivity(t.activityName) ===
          normalizeThreadActivity(opportunity.activityHint) ||
        matchesTopic(t.activityName, opportunity.activityHint),
    );
    if (hasUnfinishedOrigin && !threadStillOpen) {
      return {
        allowed: false,
        recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
        resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'ACTIVITY_ALREADY_COMPLETED',
            'The unfinished activity has already been resumed or closed.',
            `No open thread remaining for ${opportunity.activityHint ?? 'activity'}`,
            'Only deliver Open Thread invitations while the activity remains unfinished.',
          ),
        ],
      };
    }
  }

  // 7c. Small Wins revalidation: withhold if similar appreciation prompt arrived recently (within 36h)
  if (opportunity.category === 'small_wins') {
    const recentSimilarDelivered = state.notificationEvents.some(
      (n) =>
        n.category === 'small_wins' &&
        n.outcome !== 'cancelled_before_delivery' &&
        n.opportunityId !== opportunity.id &&
        hoursBetween(n.timestamp, evaluatedAt) >= 0 &&
        hoursBetween(n.timestamp, evaluatedAt) < 36,
    );
    if (recentSimilarDelivered) {
      return {
        allowed: false,
        recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'SUPPRESS',
        resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'DUPLICATE_OPPORTUNITY',
            'A similar Small Wins prompt was delivered recently.',
            'recent small_wins delivered within 36h',
            'Avoid repetitive appreciation notifications.',
          ),
        ],
      };
    }
  }

  // 8. Insufficient evidence or unconfirmed signals
  const supportingSignals = signals.filter((s) => opportunity.supportingSignalIds.includes(s.id));
  if (supportingSignals.some((s) => s.requiresUserConfirmation)) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'REQUIRES_USER_CONFIRMATION',
          'Supporting signal is tentative or requires explicit user confirmation.',
          'requiresUserConfirmation=true',
          'Do not convert uncertain or tentative interest into an interruption without confirmation.',
        ),
      ],
    };
  }

  const hasExplicitBacking = supportingSignals.some((s) => s.isExplicit && s.uncertainty <= 0.5);
  if (opportunity.isOptionalNudge && supportingSignals.length === 0) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'INSUFFICIENT_EVIDENCE',
          'Insufficient permitted evidence to justify an interruption.',
          'supportingSignals=0',
          'A signal is not automatically an action; abstain when evidence is insufficient.',
        ),
      ],
    };
  }
  if (
    opportunity.isOptionalNudge &&
    !hasExplicitBacking &&
    supportingSignals.every((s) => s.uncertainty > 0.5)
  ) {
    return {
      allowed: false,
      recommendedAction: isPreviouslyScheduled ? 'CANCEL' : 'ABSTAIN',
      resultingStatus: isPreviouslyScheduled ? 'CANCELLED' : 'SUPPRESSED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'INSUFFICIENT_EVIDENCE',
          'Available context signals carry high uncertainty without explicit preference backing.',
          `maxUncertainty=${Math.max(...supportingSignals.map((s) => s.uncertainty))}`,
          'Uncertain implicit signals alone cannot trigger optional interruptions.',
        ),
      ],
    };
  }

  // 8b. Temporal clarification checks (ambiguous, past, or unsupported timing requests)
  if (opportunity.timingResolutionStatus === 'ambiguous') {
    return {
      allowed: false,
      recommendedAction: 'ABSTAIN',
      resultingStatus: 'AWAITING_CLARIFICATION',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'AMBIGUOUS_TIMING_CLARIFICATION',
          'Requested reminder time was ambiguous; asking the user to clarify rather than guessing.',
          `timingResolutionStatus=ambiguous`,
          'Never invent a precise delivery timestamp from an ambiguous timing expression.',
        ),
      ],
    };
  }

  if (opportunity.timingResolutionStatus === 'past_time') {
    return {
      allowed: false,
      recommendedAction: 'ABSTAIN',
      resultingStatus: 'AWAITING_CLARIFICATION',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'REQUESTED_TIME_PAST',
          'Requested reminder time has already passed; asking the user for a new time.',
          `requestedFor=${opportunity.requestedFor ?? 'past'} < evaluatedAt=${evaluatedAt}`,
          'Never silently schedule a reminder in the past.',
        ),
      ],
    };
  }

  // 9. Temporary schedule conflict deferral (e.g., "don't remind me tonight, perhaps tomorrow")
  const explicitTargetIso = opportunity.scheduledFor ?? opportunity.requestedFor ?? evaluatedAt;
  const candidateTargetIso =
    opportunity.scheduledFor ??
    opportunity.requestedFor ??
    (parseIsoMs(opportunity.earliestEligibleAt) > evalMs
      ? opportunity.earliestEligibleAt
      : evaluatedAt);

  if (
    reconciledContext?.deferUntilIso &&
    parseIsoMs(explicitTargetIso) < parseIsoMs(reconciledContext.deferUntilIso)
  ) {
    if (parseIsoMs(reconciledContext.deferUntilIso) >= expiresMs) {
      return {
        allowed: false,
        recommendedAction: 'EXPIRE',
        resultingStatus: 'EXPIRED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'OPPORTUNITY_EXPIRED',
            'Schedule conflict deferral pushed delivery past opportunity expiry.',
            `deferUntil=${reconciledContext.deferUntilIso} >= expiresAt=${opportunity.expiresAt}`,
            'Expire rather than interrupt during a user-indicated conflict.',
          ),
        ],
      };
    }

    return {
      allowed: false,
      recommendedAction: 'DEFER',
      resultingStatus: 'DEFERRED',
      deferredUntil: reconciledContext.deferUntilIso,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'SCHEDULE_CONFLICT_DEFERRED',
          'Deferred based on user-stated timing conflict.',
          `deferUntil=${reconciledContext.deferUntilIso}`,
          'Honour temporary timing conflicts ("not tonight") by deferring.',
        ),
      ],
    };
  }

  // 10. Quiet hours check in user's IANA timezone against TARGET delivery time (not request time)
  if (isWithinQuietHours(candidateTargetIso, state.preferences.quietHours, timeZone)) {
    if (!opportunity.isOptionalNudge && opportunity.requestedFor) {
      return {
        allowed: false,
        recommendedAction: 'ABSTAIN',
        resultingStatus: 'AWAITING_CLARIFICATION',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'REQUESTED_TIME_IN_QUIET_HOURS',
            'Requested reminder time falls inside user quiet hours; asking for confirmation or another time.',
            `requestedFor=${opportunity.requestedFor}, timeZone=${timeZone}`,
            'Never silently overwrite an explicit requested time that falls in quiet hours.',
          ),
        ],
      };
    }

    const resumeAt = nextQuietHoursEndIso(candidateTargetIso, state.preferences.quietHours, timeZone);
    if (parseIsoMs(resumeAt) >= expiresMs) {
      return {
        allowed: false,
        recommendedAction: 'EXPIRE',
        resultingStatus: 'EXPIRED',
        deferredUntil: null,
        intentionalSilence: true,
        reasons: [
          makeReason(
            'OPPORTUNITY_EXPIRED',
            'Opportunity would expire before quiet hours end.',
            `quietHoursEnd=${resumeAt} >= expiresAt=${opportunity.expiresAt}`,
            'Quiet hours are respected; expire rather than deliver late.',
          ),
        ],
      };
    }

    return {
      allowed: false,
      recommendedAction: 'DEFER',
      resultingStatus: 'DEFERRED',
      deferredUntil: resumeAt,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'QUIET_HOURS_ACTIVE',
          `Target delivery window falls in quiet hours (${timeZone}); re-evaluating after ${resumeAt}.`,
          `candidateTargetIso=${candidateTargetIso}, timeZone=${timeZone}`,
          'Respect user quiet hours in their local IANA timezone against delivery time, not request time.',
        ),
      ],
    };
  }

  const passReason = !opportunity.isOptionalNudge
    ? makeReason(
        'EXPLICITLY_REQUESTED_REMINDER',
        'Explicitly requested or essential reminder passed governance checks.',
        `category=${opportunity.category}`,
        'Honour explicitly requested reminders subject to consent, reconciliation, and quiet hours.',
      )
    : makeReason(
        'ELIGIBLE_WITHIN_BUDGET',
        'Optional support opportunity passed consent, safety, reconciliation, and quiet-hours checks.',
        `category=${opportunity.category}`,
        'Proceed to dynamic relevance scoring and attention budget selection.',
      );

  return {
    allowed: true,
    recommendedAction: null,
    resultingStatus: null,
    deferredUntil: null,
    intentionalSilence: false,
    reasons: [passReason],
  };
}
