import type {
  ActivityEvent,
  AttentionBudgetConfig,
  ConsentSettings,
  ConversationEvent,
  CycleEvaluationSummary,
  DecisionResult,
  FeedbackEvent,
  ScoringWeights,
  SemanticExtractionResult,
  SimulationState,
  SupportOpportunity,
  UserPreferences,
} from '../types/models.ts';
import {
  assertPermittedConversationEvent,
  sanitizeSimulationState,
} from '../utils/privacyGuard.ts';
import { addHoursIso, isSameCalendarDay, normalizeTimeZone } from '../utils/time.ts';
import {
  DEFAULT_ATTENTION_BUDGET_CONFIG,
  evaluateAttentionBudget,
  resolveCompetingOptionalOpportunities,
} from './attentionBudget.ts';
import { evaluateGovernanceConstraints } from './consentGovernor.ts';
import { observeContext } from './contextObserver.ts';
import { revalidateScheduledOpportunities } from './deliveryRevalidator.ts';
import { processFeedback } from './feedbackProcessor.ts';
import { detectSupportOpportunities } from './opportunityDetector.ts';
import { DEFAULT_SCORING_WEIGHTS, scoreOpportunityRelevance } from './relevanceScorer.ts';
import { scheduleOpportunity } from './scheduler.ts';
import {
  type AsyncSemanticExtractor,
  defaultSemanticExtractor,
  type SemanticExtractor,
} from './semanticExtractor.ts';

export interface EvaluationCycleOptions {
  extractor?: SemanticExtractor;
  weights?: ScoringWeights;
  budgetConfig?: AttentionBudgetConfig;
  deliverImmediate?: boolean;
  precomputedExtraction?: SemanticExtractionResult;
}

function appendDecision(
  opportunity: SupportOpportunity,
  decision: DecisionResult,
): SupportOpportunity {
  const isDeferred = decision.resultingStatus === 'DEFERRED';
  const isScheduledOrDelivered =
    decision.resultingStatus === 'SCHEDULED' || decision.resultingStatus === 'DELIVERED';
  return {
    ...opportunity,
    status: decision.resultingStatus,
    scheduledFor: isScheduledOrDelivered ? decision.scheduledFor : null,
    nextEvaluationAt: isDeferred ? decision.scheduledFor : null,
    deliveredAt:
      decision.resultingStatus === 'DELIVERED'
        ? decision.evaluatedAt
        : opportunity.deliveredAt ?? null,
    relevanceScore: decision.relevanceScore,
    decisionHistory: [...opportunity.decisionHistory, decision],
  };
}

/**
 * Synchronous deterministic evaluation cycle (local baseline or precomputed semantic extraction).
 */
export function runEvaluationCycle(
  rawState: SimulationState,
  evaluatedAt: string,
  options: EvaluationCycleOptions = {},
): SimulationState {
  const extractor = options.extractor ?? defaultSemanticExtractor;
  const weights = options.weights ?? DEFAULT_SCORING_WEIGHTS;
  const budgetConfig = options.budgetConfig ?? DEFAULT_ATTENTION_BUDGET_CONFIG;
  const deliverImmediate = options.deliverImmediate ?? true;

  let workingState = sanitizeSimulationState(rawState);

  // 1. Observe permitted signals & run context reconciliation
  const { signals, extractionResult, reconciledContext } = observeContext(
    workingState,
    evaluatedAt,
    extractor,
    options.precomputedExtraction,
  );

  // 2. Detect new candidate opportunities from reconciled active signals
  const newlyDetected = detectSupportOpportunities(
    workingState,
    signals,
    evaluatedAt,
    reconciledContext,
  );
  let allOpportunities: SupportOpportunity[] = [
    ...workingState.opportunities,
    ...newlyDetected,
  ];

  // 3. Evaluate attention budget (timezone-aware)
  const budget = evaluateAttentionBudget(workingState, evaluatedAt, budgetConfig);

  // 4. Score newly detected and previously deferred opportunities, and run Consent & Safety Governor
  const cycleDecisions: DecisionResult[] = [];
  const eligibleOptional: SupportOpportunity[] = [];

  allOpportunities = allOpportunities.map((opp) => {
    if (opp.status !== 'DETECTED' && opp.status !== 'DEFERRED') {
      return opp;
    }

    const { relevanceInputs, relevanceScore } = scoreOpportunityRelevance(
      opp,
      workingState,
      signals,
      evaluatedAt,
      weights,
    );
    const scoredOpp: SupportOpportunity = {
      ...opp,
      relevanceInputs,
      relevanceScore,
    };

    const gov = evaluateGovernanceConstraints(
      scoredOpp,
      workingState,
      signals,
      evaluatedAt,
      reconciledContext,
    );
    if (!gov.allowed && gov.recommendedAction && gov.resultingStatus) {
      const govDecision: DecisionResult = {
        opportunityId: scoredOpp.id,
        action: gov.recommendedAction,
        resultingStatus: gov.resultingStatus,
        evaluatedAt,
        scheduledFor: gov.deferredUntil,
        reasons: gov.reasons,
        relevanceScore: scoredOpp.relevanceScore,
        intentionalSilence: gov.intentionalSilence,
      };
      cycleDecisions.push(govDecision);
      return appendDecision(scoredOpp, govDecision);
    }

    const validatedOpp: SupportOpportunity = {
      ...scoredOpp,
      status: 'VALIDATED',
    };

    if (validatedOpp.isOptionalNudge) {
      eligibleOptional.push(validatedOpp);
    }
    return validatedOpp;
  });

  // 5. Resolve competing optional opportunities under attention budget
  const competition = resolveCompetingOptionalOpportunities(
    eligibleOptional,
    budget,
    weights.minRelevanceThreshold,
  );

  const existingScheduledOptional = allOpportunities.filter(
    (o) => o.isOptionalNudge && o.status === 'SCHEDULED',
  );

  allOpportunities = allOpportunities.map((opp) => {
    if (opp.status !== 'VALIDATED') {
      return opp;
    }

    if (!opp.isOptionalNudge) {
      const schedDecision = scheduleOpportunity(
        opp,
        workingState,
        budget,
        evaluatedAt,
        reconciledContext,
      );
      cycleDecisions.push(schedDecision);
      return appendDecision(opp, schedDecision);
    }

    if (opp.id === competition.selectedOptionalId) {
      const tz = workingState.user.timezone || 'UTC';
      const sameDayExplicit = allOpportunities.find(
        (existing) =>
          !existing.isOptionalNudge &&
          existing.status === 'SCHEDULED' &&
          existing.scheduledFor &&
          isSameCalendarDay(existing.scheduledFor, evaluatedAt, tz),
      );
      if (sameDayExplicit) {
        const deferUntil = addHoursIso(sameDayExplicit.scheduledFor ?? evaluatedAt, 14);
        const deferDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'DEFER',
          resultingStatus: 'DEFERRED',
          evaluatedAt,
          scheduledFor: deferUntil,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: [
            {
              code: 'REPRIORITISED_BY_HIGHER_OPPORTUNITY',
              message:
                'Deferred optional nudge to protect capacity for an explicitly requested reminder today.',
              observedFact: `explicitReminder=${sameDayExplicit.id}`,
              policyRule:
                'Optional proactive nudges yield to explicitly requested reminders on the same day.',
            },
          ],
        };
        cycleDecisions.push(deferDecision);
        return appendDecision(opp, deferDecision);
      }

      const higherExisting = existingScheduledOptional.find(
        (existing) => existing.relevanceScore >= opp.relevanceScore,
      );
      if (higherExisting) {
        const deferDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'DEFER',
          resultingStatus: 'DEFERRED',
          evaluatedAt,
          scheduledFor: null,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: [
            {
              code: 'LOWER_PRIORITY_IN_COMPETITION',
              message: 'Existing scheduled opportunity currently holds higher relevance.',
              observedFact: `competingWith=${higherExisting.id} (${higherExisting.relevanceScore} >= ${opp.relevanceScore})`,
              policyRule: 'Prefer highest-relevance opportunity within attention budget.',
            },
          ],
        };
        cycleDecisions.push(deferDecision);
        return appendDecision(opp, deferDecision);
      }

      const schedDecision = scheduleOpportunity(
        opp,
        workingState,
        budget,
        evaluatedAt,
        reconciledContext,
      );
      cycleDecisions.push(schedDecision);
      return appendDecision(opp, schedDecision);
    }

    if (competition.deferredOptionalIds.includes(opp.id)) {
      const deferDecision: DecisionResult = {
        opportunityId: opp.id,
        action: 'DEFER',
        resultingStatus: 'DEFERRED',
        evaluatedAt,
        scheduledFor: null,
        relevanceScore: opp.relevanceScore,
        intentionalSilence: true,
        reasons: budget.canSendOptionalNow
          ? [
              {
                code: 'LOWER_PRIORITY_IN_COMPETITION',
                message: 'Deferred because a higher-relevance optional opportunity was selected.',
                observedFact: `selectedOptionalId=${competition.selectedOptionalId}`,
                policyRule: 'At most one optional nudge per attention slot.',
              },
            ]
          : budget.blockingReasons,
      };
      cycleDecisions.push(deferDecision);
      return appendDecision(opp, deferDecision);
    }

    const belowThreshold = opp.relevanceScore < weights.minRelevanceThreshold;
    const suppressDecision: DecisionResult = {
      opportunityId: opp.id,
      action: belowThreshold ? 'ABSTAIN' : 'SUPPRESS',
      resultingStatus: 'SUPPRESSED',
      evaluatedAt,
      scheduledFor: null,
      relevanceScore: opp.relevanceScore,
      intentionalSilence: true,
      reasons: belowThreshold
        ? [
            {
              code: 'RELEVANCE_BELOW_THRESHOLD',
              message: 'Relevance score below prototype threshold; abstaining intentionally.',
              observedFact: `score=${opp.relevanceScore} < ${weights.minRelevanceThreshold}`,
              policyRule: 'Silence is preferred over low-relevance interruption.',
            },
          ]
        : budget.blockingReasons.length > 0
          ? budget.blockingReasons
          : [
              {
                code: 'INTENTIONAL_SILENCE',
                message: 'Suppressed by attention budget competition.',
                observedFact: `selectedOptionalId=${competition.selectedOptionalId}`,
                policyRule: 'Avoid competing interruptions.',
              },
            ],
    };
    cycleDecisions.push(suppressDecision);
    return appendDecision(opp, suppressDecision);
  });

  workingState = {
    ...workingState,
    observedSignals: signals,
    opportunities: allOpportunities,
    lastEvaluatedAt: evaluatedAt,
  };

  // 6. Pre-delivery revalidation for scheduled opportunities
  if (deliverImmediate) {
    const hasScheduled = workingState.opportunities.some(
      (o) => o.status === 'SCHEDULED',
    );
    if (hasScheduled) {
      const reval = revalidateScheduledOpportunities(
        workingState,
        signals,
        evaluatedAt,
        weights,
        budgetConfig,
        reconciledContext,
      );
      workingState = reval.state;
      cycleDecisions.push(...reval.decisions);
    }
  }

  const summary: CycleEvaluationSummary = {
    evaluatedAt,
    signalsObserved: signals,
    extractionResult,
    reconciledContext,
    attentionBudget: evaluateAttentionBudget(workingState, evaluatedAt, budgetConfig),
    decisions: cycleDecisions,
  };

  return {
    ...workingState,
    lastCycleSummary: summary,
  };
}

/**
 * Asynchronous evaluation cycle supporting server-side OpenAI-compatible LLM adapters
 * with transparent schema/grounding validation and fallback.
 */
export async function runEvaluationCycleAsync(
  rawState: SimulationState,
  evaluatedAt: string,
  asyncExtractor: AsyncSemanticExtractor,
  options: Omit<EvaluationCycleOptions, 'precomputedExtraction'> = {},
): Promise<SimulationState> {
  const cleanState = sanitizeSimulationState(rawState);
  const precomputedExtraction = cleanState.consent.contextObservationConsent
    ? await asyncExtractor.extractAsync(cleanState.conversationEvents, evaluatedAt)
    : undefined;

  return runEvaluationCycle(cleanState, evaluatedAt, {
    ...options,
    extractor: asyncExtractor,
    precomputedExtraction,
  });
}

export function runDeliveryRevalidation(
  rawState: SimulationState,
  currentTimeIso: string,
  options: EvaluationCycleOptions = {},
): SimulationState {
  const extractor = options.extractor ?? defaultSemanticExtractor;
  const weights = options.weights ?? DEFAULT_SCORING_WEIGHTS;
  const budgetConfig = options.budgetConfig ?? DEFAULT_ATTENTION_BUDGET_CONFIG;

  const cleanState = sanitizeSimulationState(rawState);
  const { signals, extractionResult, reconciledContext } = observeContext(
    cleanState,
    currentTimeIso,
    extractor,
    options.precomputedExtraction,
  );
  const reval = revalidateScheduledOpportunities(
    cleanState,
    signals,
    currentTimeIso,
    weights,
    budgetConfig,
    reconciledContext,
  );

  return {
    ...reval.state,
    observedSignals: signals,
    lastEvaluatedAt: currentTimeIso,
    lastCycleSummary: {
      evaluatedAt: currentTimeIso,
      signalsObserved: signals,
      extractionResult,
      reconciledContext,
      attentionBudget: evaluateAttentionBudget(reval.state, currentTimeIso, budgetConfig),
      decisions: reval.decisions,
    },
  };
}

export function submitConversationEvent(
  state: SimulationState,
  event: ConversationEvent,
): SimulationState {
  assertPermittedConversationEvent(event);
  return {
    ...state,
    conversationEvents: [...state.conversationEvents, event],
  };
}

export function recordActivityEvent(
  state: SimulationState,
  event: ActivityEvent,
): SimulationState {
  return {
    ...state,
    activityEvents: [...state.activityEvents, event],
  };
}

export function applyUserFeedback(
  state: SimulationState,
  feedback: FeedbackEvent,
): SimulationState {
  return processFeedback(state, feedback);
}

export function updateUserConsent(
  state: SimulationState,
  partial: Partial<ConsentSettings>,
  updatedAt: string,
): SimulationState {
  return {
    ...state,
    consent: {
      ...state.consent,
      ...partial,
      lastUpdatedAt: updatedAt,
    },
  };
}

export function updateUserPreferences(
  state: SimulationState,
  partial: Partial<UserPreferences>,
): SimulationState {
  return {
    ...state,
    preferences: {
      ...state.preferences,
      ...partial,
    },
  };
}

export function updateUserTimezone(
  state: SimulationState,
  timezone: string,
): SimulationState {
  return {
    ...state,
    user: {
      ...state.user,
      timezone: normalizeTimeZone(timezone),
    },
  };
}
