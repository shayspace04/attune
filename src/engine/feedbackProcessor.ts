import type {
  DecisionResult,
  FeedbackEvent,
  OpportunityCategory,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';

function cancelPendingOpportunities(
  opportunities: readonly SupportOpportunity[],
  predicate: (opp: SupportOpportunity) => boolean,
  reasonCode: 'CATEGORY_DISABLED' | 'OPTIONAL_NUDGES_PAUSED',
  message: string,
  observedFact: string,
  timestamp: string,
): SupportOpportunity[] {
  return opportunities.map((opp) => {
    if ((opp.status !== 'SCHEDULED' && opp.status !== 'DEFERRED') || !predicate(opp)) {
      return opp;
    }
    const cancelDecision: DecisionResult = {
      opportunityId: opp.id,
      action: 'CANCEL',
      resultingStatus: 'CANCELLED',
      evaluatedAt: timestamp,
      scheduledFor: null,
      relevanceScore: opp.relevanceScore,
      intentionalSilence: true,
      reasons: [
        {
          code: reasonCode,
          message,
          observedFact,
          policyRule: 'User feedback and preference controls immediately cancel incompatible pending nudges.',
        },
      ],
    };
    return {
      ...opp,
      status: 'CANCELLED',
      scheduledFor: null,
      decisionHistory: [...opp.decisionHistory, cancelDecision],
    };
  });
}

/**
 * Applies explicit adaptive feedback (`helpful`, `not_helpful`, `not_now`,
 * `remind_less`, `disable_category`, `pause_optional`) to SimulationState.
 *
 * All transitions mutate future eligibility, frequency caps, and pending
 * opportunities immediately rather than acting as cosmetic UI confirmations.
 */
export function processFeedback(
  state: SimulationState,
  feedback: FeedbackEvent,
): SimulationState {
  // Prevent double-counting identical feedback and supersede opposite polarity on the same opportunity
  const isPolarityVote = feedback.type === 'helpful' || feedback.type === 'not_helpful';
  const filteredBase =
    feedback.opportunityId !== undefined && isPolarityVote
      ? state.feedbackEvents.filter(
          (existing) =>
            !(
              existing.opportunityId === feedback.opportunityId &&
              (existing.type === 'helpful' || existing.type === 'not_helpful')
            ),
        )
      : state.feedbackEvents;

  const alreadyRecordedForOpportunity =
    !isPolarityVote &&
    feedback.opportunityId !== undefined &&
    filteredBase.some(
      (existing) =>
        existing.opportunityId === feedback.opportunityId &&
        existing.type === feedback.type,
    );

  const nextFeedbackEvents = alreadyRecordedForOpportunity
    ? filteredBase
    : [...filteredBase, feedback];
  let nextPreferences = { ...state.preferences };
  let nextConsent = { ...state.consent };
  let nextNotificationEvents = [...state.notificationEvents];
  let nextOpportunities = [...state.opportunities];

  // Update corresponding notification interaction outcome if linked
  if (feedback.opportunityId) {
    nextNotificationEvents = nextNotificationEvents.map((notif) => {
      if (notif.opportunityId !== feedback.opportunityId) {
        return notif;
      }
      if (feedback.type === 'helpful') {
        return { ...notif, outcome: 'opened' };
      }
      if (feedback.type === 'not_helpful' || feedback.type === 'not_now') {
        return { ...notif, outcome: 'dismissed' };
      }
      return notif;
    });
  }

  switch (feedback.type) {
    case 'helpful': {
      // If user previously enabled lowPressureMode or reduced cap, keep explicit safety limits
      // while scoring future opportunities in this category higher via feedbackEvents.
      break;
    }
    case 'not_helpful': {
      // Explicit negative feedback lowers category priority in relevanceScorer
      // and removes any matching category preference boost.
      break;
    }
    case 'not_now': {
      // Extend cooldown slightly on "not now" to avoid immediate re-interruption
      nextPreferences = {
        ...nextPreferences,
        cooldownHours: Math.max(nextPreferences.cooldownHours, 36),
      };
      break;
    }
    case 'remind_less': {
      nextPreferences = {
        ...nextPreferences,
        maxOptionalRolling7Days: Math.max(1, nextPreferences.maxOptionalRolling7Days - 1),
        cooldownHours: Math.max(nextPreferences.cooldownHours, 48),
        lowPressureMode: true,
      };
      break;
    }
    case 'disable_category': {
      const targetCategory: OpportunityCategory | undefined =
        feedback.category ??
        state.opportunities.find((o) => o.id === feedback.opportunityId)?.category;

      if (targetCategory && !nextPreferences.disabledCategories.includes(targetCategory)) {
        nextPreferences = {
          ...nextPreferences,
          disabledCategories: [...nextPreferences.disabledCategories, targetCategory],
        };
        nextOpportunities = cancelPendingOpportunities(
          nextOpportunities,
          (opp) => opp.isOptionalNudge && opp.category === targetCategory,
          'CATEGORY_DISABLED',
          `Category "${targetCategory}" disabled via user feedback.`,
          `disabledCategories includes ${targetCategory}`,
          feedback.timestamp,
        );
      }
      break;
    }
    case 'pause_optional': {
      nextConsent = {
        ...nextConsent,
        optionalNudgesPaused: true,
        lastUpdatedAt: feedback.timestamp,
      };
      nextOpportunities = cancelPendingOpportunities(
        nextOpportunities,
        (opp) => opp.isOptionalNudge,
        'OPTIONAL_NUDGES_PAUSED',
        'Optional reminders paused via user feedback.',
        'optionalNudgesPaused=true',
        feedback.timestamp,
      );
      break;
    }
  }

  return {
    ...state,
    preferences: nextPreferences,
    consent: nextConsent,
    notificationEvents: nextNotificationEvents,
    feedbackEvents: nextFeedbackEvents,
    opportunities: nextOpportunities,
  };
}
