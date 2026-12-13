import type {
  ContextSignal,
  OpportunityCategory,
  RelevanceInputs,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import { addHoursIso, hoursBetween, parseIsoMs } from '../utils/time.ts';

const DEFAULT_EXPIRY_HOURS: Record<OpportunityCategory, number> = {
  requested_reminder: 36,
  essential_care: 48,
  goal_checkin: 24,
  gentle_exercise: 24,
  reflection_prompt: 18,
};

const EMPTY_RELEVANCE_INPUTS: RelevanceInputs = {
  goalAlignment: 0,
  explicitPreferenceAlignment: 0,
  evidenceRecency: 0,
  priorHelpfulness: 0.5,
  timingSuitability: 0,
  notificationFatigue: 0,
  contextUncertainty: 1,
};

function isDuplicateOpportunity(
  candidate: SupportOpportunity,
  existingOpportunities: readonly SupportOpportunity[],
  evaluatedAt: string,
): boolean {
  const dedupWindowHours = 18;
  return existingOpportunities.some((existing) => {
    if (existing.category !== candidate.category) {
      return false;
    }

    // Event-triggered opportunities (e.g., requested reminder or feeling tag) are one-shot per supporting event
    if (
      candidate.supportingEventIds.length > 0 &&
      candidate.supportingEventIds.some((id) => existing.supportingEventIds.includes(id))
    ) {
      return true;
    }

    const sameGoal =
      (existing.associatedGoal ?? '').toLowerCase() ===
      (candidate.associatedGoal ?? '').toLowerCase();
    const sameActivity =
      (existing.activityHint ?? '').toLowerCase() ===
      (candidate.activityHint ?? '').toLowerCase();

    if (!sameGoal && !sameActivity) {
      return false;
    }

    // Active states always block duplicate generation
    if (
      existing.status === 'DETECTED' ||
      existing.status === 'VALIDATED' ||
      existing.status === 'SCHEDULED' ||
      existing.status === 'DEFERRED'
    ) {
      return true;
    }

    // Recently delivered or suppressed opportunities also prevent duplicate re-emission within window
    if (existing.status === 'DELIVERED' || existing.status === 'SUPPRESSED') {
      const ageHours = Math.abs(hoursBetween(existing.createdAt, evaluatedAt));
      return ageHours < dedupWindowHours;
    }

    return false;
  });
}

function buildOpportunityId(
  userId: string,
  category: OpportunityCategory,
  signalIds: readonly string[],
  evaluatedAt: string,
): string {
  const key = `${category}_${signalIds.join('_')}_${evaluatedAt}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return `opp_${userId}_${category}_${hash.toString(36)}`;
}

/**
 * Support Opportunity Detector:
 * Converts permitted ContextSignals into structured SupportOpportunity candidates.
 *
 * Rules:
 * - Never generates opportunities from inactivity alone.
 * - Never generates opportunities based on persona name or hardcoded scenarios.
 * - Deduplicates against active or recently processed opportunities.
 */
export function detectSupportOpportunities(
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
): SupportOpportunity[] {
  const userId = state.user.id;
  const detected: SupportOpportunity[] = [];
  const existingPool = [...state.opportunities];

  const registerCandidate = (candidate: SupportOpportunity): void => {
    if (isDuplicateOpportunity(candidate, [...existingPool, ...detected], evaluatedAt)) {
      return;
    }
    detected.push(candidate);
  };

  // 1. Explicitly requested reminders from submitted conversation events / signals
  const requestedSignals = signals.filter((s) => s.signalType === 'requested_reminder');
  for (const sig of requestedSignals) {
    const sourceEvent = state.conversationEvents.find((e) =>
      sig.supportingEventIds.includes(e.id),
    );
    const delayHours = sourceEvent?.requestedReminderDelayHours ?? 0;
    const earliest = delayHours > 0 ? addHoursIso(sig.timestamp, delayHours) : evaluatedAt;
    const category: OpportunityCategory =
      sig.suggestedCategory === 'essential_care' ? 'essential_care' : 'requested_reminder';
    const goal = state.preferences.selectedGoals[0] ?? 'your focus';

    registerCandidate({
      id: buildOpportunityId(userId, category, [sig.id], sig.timestamp),
      userId,
      category,
      isOptionalNudge: false,
      supportingEventIds: sig.supportingEventIds,
      supportingSignalIds: [sig.id],
      associatedGoal: goal,
      activityHint: state.preferences.preferredActivities[0] ?? null,
      createdAt: evaluatedAt,
      earliestEligibleAt: earliest,
      expiresAt: addHoursIso(earliest, DEFAULT_EXPIRY_HOURS[category]),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  // 2. User-selected goals (explicit goal signals) -> goal_checkin
  const goalSignals = signals.filter((s) => s.signalType === 'user_goal');
  if (goalSignals.length > 0) {
    const primaryGoal = goalSignals[0];
    registerCandidate({
      id: buildOpportunityId(userId, 'goal_checkin', [primaryGoal.id], evaluatedAt),
      userId,
      category: 'goal_checkin',
      isOptionalNudge: true,
      supportingEventIds: primaryGoal.supportingEventIds,
      supportingSignalIds: [primaryGoal.id],
      associatedGoal: primaryGoal.extractedValue,
      activityHint: state.preferences.preferredActivities[0] ?? null,
      createdAt: evaluatedAt,
      earliestEligibleAt: evaluatedAt,
      expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.goal_checkin),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  // 3. Preferred activity or recent unfinished exercise -> gentle_exercise
  const activitySignals = signals.filter(
    (s) => s.signalType === 'preferred_activity' || s.signalType === 'unfinished_exercise',
  );
  if (activitySignals.length > 0) {
    // Prefer explicit preferred_activity signals over implicit unfinished_exercise
    const explicitAct = activitySignals.find((s) => s.isExplicit);
    const chosenSignal = explicitAct ?? activitySignals[0];
    const ageHours = hoursBetween(chosenSignal.timestamp, evaluatedAt);
    // Only consider unfinished exercise if reasonably recent (within 48h)
    if (chosenSignal.isExplicit || (ageHours >= 0 && ageHours <= 48)) {
      registerCandidate({
        id: buildOpportunityId(userId, 'gentle_exercise', [chosenSignal.id], evaluatedAt),
        userId,
        category: 'gentle_exercise',
        isOptionalNudge: true,
        supportingEventIds: chosenSignal.supportingEventIds,
        supportingSignalIds: [chosenSignal.id],
        associatedGoal: state.preferences.selectedGoals[0] ?? null,
        activityHint: chosenSignal.extractedValue,
        createdAt: evaluatedAt,
        earliestEligibleAt: evaluatedAt,
        expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.gentle_exercise),
        relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
        relevanceScore: 0,
        status: 'DETECTED',
        scheduledFor: null,
        decisionHistory: [],
      });
    }
  }

  // 4. Explicit reflection / feeling tag submission -> reflection_prompt
  const feelingSignals = signals.filter(
    (s) =>
      s.signalType === 'direct_feedback' &&
      s.extractedValue.startsWith('feeling_tag:') &&
      parseIsoMs(s.timestamp) <= parseIsoMs(evaluatedAt),
  );
  if (feelingSignals.length > 0) {
    const latestFeeling = feelingSignals[feelingSignals.length - 1];
    registerCandidate({
      id: buildOpportunityId(
        userId,
        'reflection_prompt',
        [latestFeeling.id],
        latestFeeling.timestamp,
      ),
      userId,
      category: 'reflection_prompt',
      isOptionalNudge: true,
      supportingEventIds: latestFeeling.supportingEventIds,
      supportingSignalIds: [latestFeeling.id],
      associatedGoal: state.preferences.selectedGoals[0] ?? null,
      activityHint: null,
      createdAt: evaluatedAt,
      earliestEligibleAt: addHoursIso(latestFeeling.timestamp, 2),
      expiresAt: addHoursIso(latestFeeling.timestamp, DEFAULT_EXPIRY_HOURS.reflection_prompt),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  return detected;
}
