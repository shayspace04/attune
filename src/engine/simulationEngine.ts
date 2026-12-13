import type {
  ActivityEvent,
  AttentionBudgetConfig,
  ConsentSettings,
  ConversationEvent,
  CycleEvaluationSummary,
  DecisionResult,
  FeedbackEvent,
  ScoringWeights,
  SimulationState,
  SupportOpportunity,
  UserPreferences,
} from '../types/models.ts';
import {
  assertPermittedConversationEvent,
  sanitizeSimulationState,
} from '../utils/privacyGuard.ts';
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
import { defaultSemanticExtractor, type SemanticExtractor } from './semanticExtractor.ts';

export interface EvaluationCycleOptions {
  extractor?: SemanticExtractor;
  weights?: ScoringWeights;
  budgetConfig?: AttentionBudgetConfig;
  /**
   * When true (default), scheduled opportunities whose scheduledFor <= evaluatedAt
   * immediately pass through pre-delivery revalidation in the same cycle.
   */
  deliverImmediate?: boolean;
}

function appendDecision(
  opportunity: SupportOpportunity,
  decision: DecisionResult,
): SupportOpportunity {
  return {
    ...opportunity,
    status: decision.resultingStatus,
    scheduledFor: decision.scheduledFor,
    relevanceScore: decision.relevanceScore,
    decisionHistory: [...opportunity.decisionHistory, decision],
  };
}

/**
 * Runs the full end-to-end ATTUNE decision pipeline for a SimulationState at `evaluatedAt`:
 *
 * Permitted events -> Context Observer -> Support Opportunity Detector
 * -> Consent & Safety Governor -> Relevance & Attention Budget Evaluation
 * -> Opportunity Scheduling -> Pre-delivery Revalidation -> Validated Decision.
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

  // 1. Observe permitted signals
  const { signals, extractionResult } = observeContext(workingState, evaluatedAt, extractor);

  // 2. Detect new candidate opportunities
  const newlyDetected = detectSupportOpportunities(workingState, signals, evaluatedAt);
  let allOpportunities: SupportOpportunity[] = [
    ...workingState.opportunities,
    ...newlyDetected,
  ];

  // 3. Evaluate attention budget
  const budget = evaluateAttentionBudget(workingState, evaluatedAt, budgetConfig);

  // 4. Score newly detected and previously deferred opportunities, and run Consent & Safety Governor
  const cycleDecisions: DecisionResult[] = [];
  const eligibleOptional: SupportOpportunity[] = [];
  const eligibleRequired: SupportOpportunity[] = [];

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

    const gov = evaluateGovernanceConstraints(scoredOpp, workingState, signals, evaluatedAt);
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
    } else {
      eligibleRequired.push(validatedOpp);
    }
    return validatedOpp;
  });

  // 5. Resolve competing optional opportunities under attention budget
  const competition = resolveCompetingOptionalOpportunities(
    eligibleOptional,
    budget,
    weights.minRelevanceThreshold,
  );

  // Also check if a higher-priority scheduled optional opportunity already exists
  const existingScheduledOptional = allOpportunities.filter(
    (o) => o.isOptionalNudge && o.status === 'SCHEDULED',
  );

  allOpportunities = allOpportunities.map((opp) => {
    if (opp.status !== 'VALIDATED') {
      return opp;
    }

    if (!opp.isOptionalNudge) {
      const schedDecision = scheduleOpportunity(opp, workingState, budget, evaluatedAt);
      cycleDecisions.push(schedDecision);
      return appendDecision(opp, schedDecision);
    }

    if (opp.id === competition.selectedOptionalId) {
      // Check against any existing already-scheduled optional opportunity for reprioritisation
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

      const schedDecision = scheduleOpportunity(opp, workingState, budget, evaluatedAt);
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

    // Suppressed (below relevance threshold or budget exhausted until expiry)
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

  // 6. Pre-delivery revalidation for scheduled opportunities (cancels immediately on consent/activity changes, delivers if due now)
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
      );
      workingState = reval.state;
      cycleDecisions.push(...reval.decisions);
    }
  }

  const summary: CycleEvaluationSummary = {
    evaluatedAt,
    signalsObserved: signals,
    extractionResult,
    attentionBudget: evaluateAttentionBudget(workingState, evaluatedAt, budgetConfig),
    decisions: cycleDecisions,
  };

  return {
    ...workingState,
    lastCycleSummary: summary,
  };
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
  const { signals, extractionResult } = observeContext(cleanState, currentTimeIso, extractor);
  const reval = revalidateScheduledOpportunities(
    cleanState,
    signals,
    currentTimeIso,
    weights,
    budgetConfig,
  );

  return {
    ...reval.state,
    observedSignals: signals,
    lastEvaluatedAt: currentTimeIso,
    lastCycleSummary: {
      evaluatedAt: currentTimeIso,
      signalsObserved: signals,
      extractionResult,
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
