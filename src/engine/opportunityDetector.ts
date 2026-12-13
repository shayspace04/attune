import type {
  ContextSignal,
  OpportunityCategory,
  ReconciledContext,
  RelevanceInputs,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import {
  addHoursIso,
  hoursBetween,
  isSameCalendarDay,
  parseIsoMs,
  resolveTimingHintToEarliestIso,
} from '../utils/time.ts';
import { isLittleMomentsTopic, normalizeLittleMomentActivity } from './littleMomentsGames.ts';

const DEFAULT_EXPIRY_HOURS: Record<OpportunityCategory, number> = {
  requested_reminder: 36,
  essential_care: 48,
  goal_checkin: 24,
  gentle_exercise: 24,
  reflection_prompt: 18,
  little_moments: 24,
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

function isTopicBlocked(
  topic: string | null,
  reconciled?: ReconciledContext,
  includeCompletedToday = true,
): boolean {
  if (!reconciled) return false;
  const blocked = [
    ...reconciled.blockedActivitiesOrGoals,
    ...reconciled.discontinuedActivitiesOrGoals,
    ...(includeCompletedToday ? reconciled.completedTodayActivities : []),
  ];
  if (blocked.includes('*')) return true;
  if (!topic) return false;
  const lower = topic.toLowerCase();
  return blocked.some((b) => lower.includes(b) || b.includes(lower));
}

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

    if (
      existing.status === 'DETECTED' ||
      existing.status === 'VALIDATED' ||
      existing.status === 'SCHEDULED' ||
      existing.status === 'DEFERRED'
    ) {
      return true;
    }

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

function isSignalActionable(sig: ContextSignal): boolean {
  if (sig.requiresUserConfirmation) return false;
  if (sig.negationStatus && sig.negationStatus !== 'affirmative') return false;
  if (sig.temporalContext === 'past' || sig.temporalContext === 'hypothetical') return false;
  return true;
}

/**
 * Support Opportunity Detector:
 * Converts reconciled, actionable ContextSignals into SupportOpportunity candidates.
 *
 * Never generates opportunities from:
 * - Inactivity alone
 * - Ambiguous, hypothetical, negated, past, or confirmation-required signals
 * - Superseded preferences or blocked/completed activities
 */
export function detectSupportOpportunities(
  state: SimulationState,
  signals: readonly ContextSignal[],
  evaluatedAt: string,
  reconciledContext?: ReconciledContext,
): SupportOpportunity[] {
  const userId = state.user.id;
  const timeZone = state.user.timezone || 'UTC';
  const signalPool = reconciledContext ? reconciledContext.activeSignals : signals;
  const detected: SupportOpportunity[] = [];
  const existingPool = [...state.opportunities];

  const registerCandidate = (candidate: SupportOpportunity): void => {
    const isFutureRequestedReminder =
      !candidate.isOptionalNudge &&
      !isSameCalendarDay(candidate.earliestEligibleAt, evaluatedAt, timeZone);
    const includeCompletedToday = !isFutureRequestedReminder;

    if (
      isTopicBlocked(candidate.activityHint, reconciledContext, includeCompletedToday) ||
      isTopicBlocked(candidate.associatedGoal, reconciledContext, includeCompletedToday)
    ) {
      return;
    }
    if (isDuplicateOpportunity(candidate, [...existingPool, ...detected], evaluatedAt)) {
      return;
    }
    detected.push(candidate);
  };

  // 1. Explicitly requested reminders (affirmative & non-contradictory)
  const requestedSignals = signalPool.filter(
    (s) => s.signalType === 'requested_reminder' && isSignalActionable(s),
  );
  for (const sig of requestedSignals) {
    const sourceEvent = state.conversationEvents.find((e) =>
      sig.supportingEventIds.includes(e.id),
    );
    const delayHours = sourceEvent?.requestedReminderDelayHours ?? 0;

    // Parse timing bracket if present in extractedValue, e.g. "journaling [tomorrow evening]"
    const bracketMatch = /\[([^\]]+)\]$/.exec(sig.extractedValue);
    const timingHint = bracketMatch?.[1] ?? null;
    const cleanTopic = sig.extractedValue.replace(/\s*\[[^\]]+\]$/, '').trim();
    const activityHint =
      cleanTopic && cleanTopic !== 'explicit_reminder_request' && !cleanTopic.startsWith('explicit_structured_reminder:')
        ? cleanTopic
        : state.preferences.preferredActivities[0] ?? null;

    let earliest =
      delayHours > 0
        ? addHoursIso(sig.timestamp, delayHours)
        : timingHint
          ? resolveTimingHintToEarliestIso(timingHint, sig.timestamp, timeZone)
          : evaluatedAt;

    if (reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(earliest)) {
      earliest = reconciledContext.deferUntilIso;
    }

    const category: OpportunityCategory =
      sig.suggestedCategory === 'essential_care' ? 'essential_care' : 'requested_reminder';
    const goal =
      activityHint ?? state.preferences.selectedGoals[0] ?? 'your focus';

    registerCandidate({
      id: buildOpportunityId(userId, category, [sig.id], sig.timestamp),
      userId,
      category,
      isOptionalNudge: false,
      supportingEventIds: sig.supportingEventIds,
      supportingSignalIds: [sig.id],
      associatedGoal: goal,
      activityHint,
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

  // 2. User-selected or affirmative non-play goals -> goal_checkin
  const goalSignals = signalPool.filter(
    (s) =>
      s.signalType === 'user_goal' &&
      isSignalActionable(s) &&
      !isLittleMomentsTopic(s.extractedValue),
  );
  if (goalSignals.length > 0) {
    const primaryGoal = goalSignals[0];
    const nonPlayPrefActivity = state.preferences.preferredActivities.find(
      (a) => !isLittleMomentsTopic(a),
    );
    registerCandidate({
      id: buildOpportunityId(userId, 'goal_checkin', [primaryGoal.id], evaluatedAt),
      userId,
      category: 'goal_checkin',
      isOptionalNudge: true,
      supportingEventIds: primaryGoal.supportingEventIds,
      supportingSignalIds: [primaryGoal.id],
      associatedGoal: primaryGoal.extractedValue,
      activityHint: nonPlayPrefActivity ?? null,
      createdAt: evaluatedAt,
      earliestEligibleAt:
        reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(evaluatedAt)
          ? reconciledContext.deferUntilIso
          : evaluatedAt,
      expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.goal_checkin),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  // 3. Explicit preferred_activity or recent unfinished_exercise -> gentle_exercise
  // Note: passive `activity_interest` ("I like X") intentionally does NOT generate an automatic nudge!
  const activitySignals = signalPool.filter(
    (s) =>
      (s.signalType === 'preferred_activity' &&
        isSignalActionable(s) &&
        !isLittleMomentsTopic(s.extractedValue)) ||
      (s.signalType === 'unfinished_exercise' && !isLittleMomentsTopic(s.extractedValue)),
  );
  if (activitySignals.length > 0) {
    const explicitAct = activitySignals.find((s) => s.isExplicit);
    const chosenSignal = explicitAct ?? activitySignals[0];
    const ageHours = hoursBetween(chosenSignal.timestamp, evaluatedAt);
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
        earliestEligibleAt:
          reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(evaluatedAt)
            ? reconciledContext.deferUntilIso
            : evaluatedAt,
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
  const feelingSignals = signalPool.filter(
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
      activityHint: 'reflection',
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

  // 5. Explicit light-hearted / interactive play preferences -> little_moments
  // Never auto-generated from inactivity, loneliness, boredom, or after completing a game today.
  const littleMomentsCompletedToday = state.activityEvents.some(
    (act) =>
      (act.type === 'exercise_completed' || act.type === 'quiet_activity_used') &&
      (act.relatedCategory === 'little_moments' || isLittleMomentsTopic(act.activityName)) &&
      isSameCalendarDay(act.timestamp, evaluatedAt, timeZone),
  );

  const littleMomentSignals = signalPool.filter(
    (s) =>
      (s.signalType === 'preferred_activity' || s.signalType === 'user_goal') &&
      isSignalActionable(s) &&
      isLittleMomentsTopic(s.extractedValue),
  );

  if (!littleMomentsCompletedToday && littleMomentSignals.length > 0) {
    // Prefer newest explicit game preference (tic-tac-toe / memory match) over generic labels
    const prioritized = [...littleMomentSignals].sort((a, b) => {
      const aSpec =
        a.extractedValue === 'tic-tac-toe' || a.extractedValue === 'memory match' ? 1 : 0;
      const bSpec =
        b.extractedValue === 'tic-tac-toe' || b.extractedValue === 'memory match' ? 1 : 0;
      if (aSpec !== bSpec) return bSpec - aSpec;
      return parseIsoMs(b.timestamp) - parseIsoMs(a.timestamp);
    });

    const chosenPlay = prioritized[0];
    const hint = normalizeLittleMomentActivity(chosenPlay.extractedValue) ?? 'light-hearted game';

    registerCandidate({
      id: buildOpportunityId(userId, 'little_moments', [chosenPlay.id], evaluatedAt),
      userId,
      category: 'little_moments',
      isOptionalNudge: true,
      supportingEventIds: chosenPlay.supportingEventIds,
      supportingSignalIds: [chosenPlay.id],
      associatedGoal: 'light-hearted break',
      activityHint: hint,
      createdAt: evaluatedAt,
      earliestEligibleAt:
        reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(evaluatedAt)
          ? reconciledContext.deferUntilIso
          : evaluatedAt,
      expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.little_moments),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  return detected;
}
