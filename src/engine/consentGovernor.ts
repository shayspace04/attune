import type {
  ContextSignal,
  DecisionAction,
  DecisionReason,
  OpportunityStatus,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  isWithinQuietHours,
  nextQuietHoursEndIso,
  parseIsoMs,
} from '../utils/time.ts';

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

function hasMatchingCompletedActivity(
  opportunity: SupportOpportunity,
  state: SimulationState,
  evaluatedAt: string,
): boolean {
  const createdMs = parseIsoMs(opportunity.createdAt);
  const evalMs = parseIsoMs(evaluatedAt);

  return state.activityEvents.some((act) => {
    if (act.type !== 'exercise_completed' && act.type !== 'quiet_activity_used') {
      return false;
    }
    const actMs = parseIsoMs(act.timestamp);
    if (actMs < createdMs || actMs > evalMs) {
      return false;
    }
    if (act.relatedCategory && act.relatedCategory === opportunity.category) {
      return true;
    }
    if (
      opportunity.associatedGoal &&
      act.associatedGoal &&
      act.associatedGoal.toLowerCase() === opportunity.associatedGoal.toLowerCase()
    ) {
      return true;
    }
    if (
      opportunity.activityHint &&
      act.activityName.toLowerCase().includes(opportunity.activityHint.toLowerCase())
    ) {
      return true;
    }
    return false;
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
 * Deterministic Consent & Safety Governor.
 *
 * Enforces hard policy boundaries that CANNOT be overridden by relevance scores.
 * Evaluates opportunities in strict priority order:
 * 1. Expiration
 * 2. Safety-sensitive context exclusion (ordinary engagement nudges excluded)
 * 3. Notification consent & OS permission
 * 4. Explicit request for space / pause optional nudges
 * 5. Category opt-out
 * 6. Activity already completed
 * 7. Insufficient evidence
 * 8. Quiet hours (supports midnight crossing)
 */
export function evaluateGovernanceConstraints(
  opportunity: SupportOpportunity,
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
): GovernorOutcome {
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
  // Note: ATTUNE excludes ordinary engagement nudges here without claiming clinical diagnosis or crisis intervention.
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
          'Safety policy excludes ordinary nudges; ATTUNE does not perform clinical crisis intervention.',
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

  // 4. Explicit pause or request for space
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

  // 5. Category preference opt-out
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

  // 6. Activity already completed since opportunity creation
  if (hasMatchingCompletedActivity(opportunity, state, evaluatedAt)) {
    return {
      allowed: false,
      recommendedAction: 'CANCEL',
      resultingStatus: 'CANCELLED',
      deferredUntil: null,
      intentionalSilence: true,
      reasons: [
        makeReason(
          'ACTIVITY_ALREADY_COMPLETED',
          'Matching activity was already completed after this opportunity was created.',
          `Completed activity matched category=${opportunity.category}`,
          'Do not remind users to do something they already completed.',
        ),
      ],
    };
  }

  // 7. Insufficient evidence check for optional nudges
  const supportingSignals = signals.filter((s) => opportunity.supportingSignalIds.includes(s.id));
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

  // 8. Quiet hours check at evaluation time
  if (isWithinQuietHours(evaluatedAt, state.preferences.quietHours)) {
    const resumeAt = nextQuietHoursEndIso(evaluatedAt, state.preferences.quietHours);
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
          'Quiet hours are currently active; deferring evaluation until quiet hours end.',
          `evaluatedAt=${evaluatedAt} inside quiet hours`,
          'Respect user quiet hours (including midnight-crossing windows).',
        ),
      ],
    };
  }

  // All deterministic governance constraints satisfied
  const passReason = !opportunity.isOptionalNudge
    ? makeReason(
        'EXPLICITLY_REQUESTED_REMINDER',
        'Explicitly requested or essential reminder passed governance checks.',
        `category=${opportunity.category}`,
        'Honour explicitly requested reminders subject to consent and quiet hours.',
      )
    : makeReason(
        'ELIGIBLE_WITHIN_BUDGET',
        'Optional support opportunity passed consent, safety, and quiet-hours checks.',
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
