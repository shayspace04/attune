import type {
  AttentionBudgetConfig,
  ContextSignal,
  DecisionResult,
  NotificationEvent,
  ReconciledContext,
  ScoringWeights,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  addHoursIso,
  isSameCalendarDay,
  isWithinAnyPreferredWindow,
  isWithinQuietHours,
  nextQuietHoursEndIso,
  parseIsoMs,
} from '../utils/time.ts';
import {
  DEFAULT_ATTENTION_BUDGET_CONFIG,
  evaluateAttentionBudget,
} from './attentionBudget.ts';
import { evaluateGovernanceConstraints } from './consentGovernor.ts';
import { buildCompositionContext, composeNotification } from './nudgeComposer.ts';
import { DEFAULT_SCORING_WEIGHTS, scoreOpportunityRelevance } from './relevanceScorer.ts';
import { scheduleOpportunity } from './scheduler.ts';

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
    scheduledFor: isScheduledOrDelivered
      ? decision.scheduledFor ?? opportunity.scheduledFor
      : null,
    nextEvaluationAt: isDeferred
      ? decision.scheduledFor ?? opportunity.nextEvaluationAt ?? null
      : null,
    deliveredAt:
      decision.resultingStatus === 'DELIVERED'
        ? decision.evaluatedAt
        : opportunity.deliveredAt ?? null,
    relevanceScore: decision.relevanceScore,
    decisionHistory: [...opportunity.decisionHistory, decision],
  };
}

export interface RevalidationOutput {
  state: SimulationState;
  decisions: DecisionResult[];
  deliveredNotifications: NotificationEvent[];
}

/**
 * Pre-delivery Revalidation:
 * Re-evaluates scheduled and deferred opportunities against the LATEST state,
 * reconciled context, and user IANA timezone before delivery.
 */
export function revalidateScheduledOpportunities(
  state: SimulationState,
  signals: readonly ContextSignal[],
  currentTimeIso: string,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  budgetConfig: AttentionBudgetConfig = DEFAULT_ATTENTION_BUDGET_CONFIG,
  reconciledContext?: ReconciledContext,
): RevalidationOutput {
  const timeZone = state.user.timezone || 'UTC';
  const currentMs = parseIsoMs(currentTimeIso);
  let workingState = { ...state };
  const decisions: DecisionResult[] = [];
  const deliveredNotifications: NotificationEvent[] = [];

  const rescoredOpportunities = workingState.opportunities.map((opp) => {
    if (opp.status !== 'SCHEDULED' && opp.status !== 'DEFERRED') {
      return opp;
    }
    const { relevanceInputs, relevanceScore } = scoreOpportunityRelevance(
      opp,
      workingState,
      signals,
      currentTimeIso,
      weights,
    );
    return {
      ...opp,
      relevanceInputs,
      relevanceScore,
    };
  });

  const pendingIds = rescoredOpportunities
    .filter((o) => o.status === 'SCHEDULED' || o.status === 'DEFERRED')
    .sort((a, b) => {
      if (a.isOptionalNudge !== b.isOptionalNudge) {
        return a.isOptionalNudge ? 1 : -1;
      }
      return b.relevanceScore - a.relevanceScore;
    })
    .map((o) => o.id);

  const updatedOpportunities = [...rescoredOpportunities];
  let optionalDeliveredInThisPass = false;

  for (const oppId of pendingIds) {
    const index = updatedOpportunities.findIndex((o) => o.id === oppId);
    const opp = updatedOpportunities[index];

    const gov = evaluateGovernanceConstraints(
      opp,
      workingState,
      signals,
      currentTimeIso,
      reconciledContext,
    );
    if (!gov.allowed && gov.recommendedAction && gov.resultingStatus) {
      const decision: DecisionResult = {
        opportunityId: opp.id,
        action: gov.recommendedAction,
        resultingStatus: gov.resultingStatus,
        evaluatedAt: currentTimeIso,
        scheduledFor: gov.deferredUntil,
        reasons: gov.reasons,
        relevanceScore: opp.relevanceScore,
        intentionalSilence: gov.intentionalSilence,
      };
      updatedOpportunities[index] = appendDecision(opp, decision);
      decisions.push(decision);
      continue;
    }

    const targetIso =
      opp.status === 'DEFERRED'
        ? opp.nextEvaluationAt ?? opp.scheduledFor
        : opp.scheduledFor;
    const targetMs = targetIso ? parseIsoMs(targetIso) : currentMs;
    if (targetMs > currentMs) {
      if (
        opp.scheduledFor &&
        isWithinQuietHours(opp.scheduledFor, workingState.preferences.quietHours, timeZone)
      ) {
        const shifted = nextQuietHoursEndIso(
          opp.scheduledFor,
          workingState.preferences.quietHours,
          timeZone,
        );
        if (parseIsoMs(shifted) >= parseIsoMs(opp.expiresAt)) {
          const expireDecision: DecisionResult = {
            opportunityId: opp.id,
            action: 'EXPIRE',
            resultingStatus: 'EXPIRED',
            evaluatedAt: currentTimeIso,
            scheduledFor: null,
            relevanceScore: opp.relevanceScore,
            intentionalSilence: true,
            reasons: [
              {
                code: 'OPPORTUNITY_EXPIRED',
                message: 'Quiet hours or timezone update pushed scheduled slot past expiry.',
                observedFact: `shifted=${shifted} >= expiresAt=${opp.expiresAt}`,
                policyRule: 'Expire opportunities that cannot be delivered before expiry.',
              },
            ],
          };
          updatedOpportunities[index] = appendDecision(opp, expireDecision);
          decisions.push(expireDecision);
        } else {
          const deferDecision: DecisionResult = {
            opportunityId: opp.id,
            action: 'DEFER',
            resultingStatus: 'DEFERRED',
            evaluatedAt: currentTimeIso,
            scheduledFor: shifted,
            relevanceScore: opp.relevanceScore,
            intentionalSilence: true,
            reasons: [
              {
                code: 'QUIET_HOURS_ACTIVE',
                message: `Updated quiet hours/timezone (${timeZone}) overlap scheduled delivery; deferred.`,
                observedFact: `old=${opp.scheduledFor}, new=${shifted}, tz=${timeZone}`,
                policyRule: 'Defer scheduled deliveries that fall inside local quiet hours.',
              },
            ],
          };
          updatedOpportunities[index] = appendDecision(opp, deferDecision);
          decisions.push(deferDecision);
        }
      }
      continue;
    }

    // If a deferred opportunity reaches its nextEvaluationAt checkpoint, re-schedule it
    // into an eligible preferred window rather than treating quiet-hours end as immediate send permission.
    if (opp.status === 'DEFERRED') {
      const budget = evaluateAttentionBudget(workingState, currentTimeIso, budgetConfig);
      if (opp.isOptionalNudge && !budget.canSendOptionalNow) {
        const nextCheckIso = addHoursIso(
          currentTimeIso,
          Math.max(1, budget.cooldownRemainingHours || 6),
        );
        if (parseIsoMs(nextCheckIso) >= parseIsoMs(opp.expiresAt)) {
          const expDecision: DecisionResult = {
            opportunityId: opp.id,
            action: 'EXPIRE',
            resultingStatus: 'EXPIRED',
            evaluatedAt: currentTimeIso,
            scheduledFor: null,
            relevanceScore: opp.relevanceScore,
            intentionalSilence: true,
            reasons: budget.blockingReasons,
          };
          updatedOpportunities[index] = appendDecision(opp, expDecision);
          decisions.push(expDecision);
        } else {
          const deferDecision: DecisionResult = {
            opportunityId: opp.id,
            action: 'DEFER',
            resultingStatus: 'DEFERRED',
            evaluatedAt: currentTimeIso,
            scheduledFor: nextCheckIso,
            relevanceScore: opp.relevanceScore,
            intentionalSilence: true,
            reasons: budget.blockingReasons,
          };
          updatedOpportunities[index] = appendDecision(opp, deferDecision);
          decisions.push(deferDecision);
        }
        continue;
      }

      const schedDecision = scheduleOpportunity(
        opp,
        workingState,
        budget,
        currentTimeIso,
        reconciledContext,
      );
      if (schedDecision.resultingStatus === 'EXPIRED') {
        updatedOpportunities[index] = appendDecision(opp, schedDecision);
        decisions.push(schedDecision);
        continue;
      }
      if (
        schedDecision.resultingStatus === 'SCHEDULED' &&
        schedDecision.scheduledFor &&
        parseIsoMs(schedDecision.scheduledFor) > currentMs
      ) {
        updatedOpportunities[index] = appendDecision(opp, schedDecision);
        decisions.push(schedDecision);
        continue;
      }
    }

    // Hard quiet-hours guard at actual delivery checkpoint
    if (isWithinQuietHours(currentTimeIso, workingState.preferences.quietHours, timeZone)) {
      const resumeAt = nextQuietHoursEndIso(
        currentTimeIso,
        workingState.preferences.quietHours,
        timeZone,
      );
      if (parseIsoMs(resumeAt) >= parseIsoMs(opp.expiresAt)) {
        const expireDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'EXPIRE',
          resultingStatus: 'EXPIRED',
          evaluatedAt: currentTimeIso,
          scheduledFor: null,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: [
            {
              code: 'OPPORTUNITY_EXPIRED',
              message: 'Quiet hours overlapped delivery checkpoint and pushed past expiry.',
              observedFact: `resumeAt=${resumeAt} >= expiresAt=${opp.expiresAt}`,
              policyRule: 'Never deliver during quiet hours.',
            },
          ],
        };
        updatedOpportunities[index] = appendDecision(opp, expireDecision);
        decisions.push(expireDecision);
      } else {
        const deferDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'DEFER',
          resultingStatus: 'DEFERRED',
          evaluatedAt: currentTimeIso,
          scheduledFor: resumeAt,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: [
            {
              code: 'QUIET_HOURS_ACTIVE',
              message: `Delivery checkpoint fell inside quiet hours (${timeZone}); deferred.`,
              observedFact: `currentTimeIso=${currentTimeIso}, resumeAt=${resumeAt}`,
              policyRule: 'Never send reminders during local quiet hours.',
            },
          ],
        };
        updatedOpportunities[index] = appendDecision(opp, deferDecision);
        decisions.push(deferDecision);
      }
      continue;
    }

    if (opp.isOptionalNudge) {
      // Protect explicitly requested reminders: do not consume attention ahead of or alongside
      // an active same-day explicit reminder.
      const sameDayExplicit = updatedOpportunities.find((other) => {
        if (other.id === opp.id || other.isOptionalNudge) return false;
        if (other.status === 'SCHEDULED' && other.scheduledFor) {
          return isSameCalendarDay(other.scheduledFor, currentTimeIso, timeZone);
        }
        if (other.status === 'DELIVERED') {
          const deliveredTs = other.deliveredAt ?? other.scheduledFor;
          return deliveredTs ? isSameCalendarDay(deliveredTs, currentTimeIso, timeZone) : false;
        }
        return false;
      });
      if (sameDayExplicit) {
        const anchorIso =
          sameDayExplicit.scheduledFor ?? sameDayExplicit.deliveredAt ?? currentTimeIso;
        const nextCheckIso = addHoursIso(anchorIso, 14);
        const suppressDecision: DecisionResult =
          parseIsoMs(nextCheckIso) >= parseIsoMs(opp.expiresAt)
            ? {
                opportunityId: opp.id,
                action: 'SUPPRESS',
                resultingStatus: 'SUPPRESSED',
                evaluatedAt: currentTimeIso,
                scheduledFor: null,
                relevanceScore: opp.relevanceScore,
                intentionalSilence: true,
                reasons: [
                  {
                    code: 'REPRIORITISED_BY_HIGHER_OPPORTUNITY',
                    message:
                      'Protected attention for an explicitly requested reminder scheduled today.',
                    observedFact: `explicitReminder=${sameDayExplicit.id}`,
                    policyRule:
                      'Optional proactive nudges yield to explicitly requested reminders on the same day.',
                  },
                ],
              }
            : {
                opportunityId: opp.id,
                action: 'DEFER',
                resultingStatus: 'DEFERRED',
                evaluatedAt: currentTimeIso,
                scheduledFor: nextCheckIso,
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
        updatedOpportunities[index] = appendDecision(opp, suppressDecision);
        decisions.push(suppressDecision);
        continue;
      }

      // Enforce preferred delivery windows for optional proactive nudges when configured
      if (
        workingState.preferences.preferredWindows.length > 0 &&
        !isWithinAnyPreferredWindow(
          currentTimeIso,
          workingState.preferences.preferredWindows,
          timeZone,
        )
      ) {
        const budget = evaluateAttentionBudget(workingState, currentTimeIso, budgetConfig);
        const resched = scheduleOpportunity(
          opp,
          workingState,
          budget,
          currentTimeIso,
          reconciledContext,
        );
        updatedOpportunities[index] = appendDecision(opp, resched);
        decisions.push(resched);
        continue;
      }

      if (opp.relevanceScore < weights.minRelevanceThreshold) {
        const suppressDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'SUPPRESS',
          resultingStatus: 'SUPPRESSED',
          evaluatedAt: currentTimeIso,
          scheduledFor: null,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: [
            {
              code: 'RELEVANCE_BELOW_THRESHOLD',
              message: 'Updated relevance score fell below delivery threshold.',
              observedFact: `score=${opp.relevanceScore} < threshold=${weights.minRelevanceThreshold}`,
              policyRule: 'Suppress optional nudges that lose relevance before delivery.',
            },
          ],
        };
        updatedOpportunities[index] = appendDecision(opp, suppressDecision);
        decisions.push(suppressDecision);
        continue;
      }

      const budget = evaluateAttentionBudget(workingState, currentTimeIso, budgetConfig);
      if (optionalDeliveredInThisPass || !budget.canSendOptionalNow) {
        const reasonCode = optionalDeliveredInThisPass
          ? 'REPRIORITISED_BY_HIGHER_OPPORTUNITY'
          : budget.blockingReasons[0]?.code ?? 'DAILY_BUDGET_REACHED';

        const suppressDecision: DecisionResult = {
          opportunityId: opp.id,
          action: 'SUPPRESS',
          resultingStatus: 'SUPPRESSED',
          evaluatedAt: currentTimeIso,
          scheduledFor: null,
          relevanceScore: opp.relevanceScore,
          intentionalSilence: true,
          reasons: optionalDeliveredInThisPass
            ? [
                {
                  code: reasonCode,
                  message:
                    'Suppressed because a higher-relevance opportunity took the daily attention slot.',
                  observedFact: `opportunity=${opp.id}, score=${opp.relevanceScore}`,
                  policyRule: 'Reprioritise competing optional notifications before delivery.',
                },
              ]
            : budget.blockingReasons,
        };
        updatedOpportunities[index] = appendDecision(opp, suppressDecision);
        decisions.push(suppressDecision);
        continue;
      }
    }

    const composed = composeNotification(
      opp,
      undefined,
      buildCompositionContext(opp, workingState, currentTimeIso),
    );
    const sendDecision: DecisionResult = {
      opportunityId: opp.id,
      action: 'SEND',
      resultingStatus: 'DELIVERED',
      evaluatedAt: currentTimeIso,
      scheduledFor: opp.scheduledFor ?? currentTimeIso,
      relevanceScore: opp.relevanceScore,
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
          code: 'REVALIDATED_FOR_DELIVERY',
          message: 'Pre-delivery revalidation passed all consent, timing, and budget checks.',
          observedFact: `deliveredAt=${currentTimeIso}, tz=${timeZone}, score=${opp.relevanceScore}`,
          policyRule: 'Deliver only after pre-delivery revalidation succeeds.',
        },
      ],
    };

    const notifEvent: NotificationEvent = {
      id: `notif_${opp.id}_${Date.parse(currentTimeIso)}`,
      userId: workingState.user.id,
      opportunityId: opp.id,
      category: opp.category,
      isOptionalNudge: opp.isOptionalNudge,
      timestamp: currentTimeIso,
      outcome: 'delivered',
      composedTitle: composed.title,
      composedBody: composed.body,
      templateVariantId: composed.templateVariantId,
      primaryActionLabel: composed.primaryActionLabel,
      origin: 'attune_simulated',
    };

    updatedOpportunities[index] = appendDecision(opp, sendDecision);
    decisions.push(sendDecision);
    deliveredNotifications.push(notifEvent);

    workingState = {
      ...workingState,
      notificationEvents: [...workingState.notificationEvents, notifEvent],
    };

    if (opp.isOptionalNudge) {
      optionalDeliveredInThisPass = true;
    }
  }

  return {
    state: {
      ...workingState,
      opportunities: updatedOpportunities,
    },
    decisions,
    deliveredNotifications,
  };
}
