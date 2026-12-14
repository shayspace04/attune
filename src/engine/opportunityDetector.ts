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
  resolveTemporalExpression,
} from '../utils/time.ts';
import { isLittleMomentsTopic, normalizeLittleMomentActivity } from './littleMomentsGames.ts';
import { extractOpenThreads } from './openThread.ts';

const DEFAULT_EXPIRY_HOURS: Record<OpportunityCategory, number> = {
  requested_reminder: 36,
  essential_care: 48,
  goal_checkin: 24,
  gentle_exercise: 24,
  reflection_prompt: 18,
  little_moments: 24,
  open_thread: 120,
  small_wins: 30,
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

function canonicalActivityCluster(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase().trim();
  if (!lower) return null;
  if (/journal|reflect/.test(lower)) return 'reflection_journaling';
  if (/box breathing|breath/.test(lower)) return 'breathing';
  if (/meditat|body scan|grounding/.test(lower)) return 'mindfulness';
  if (/stretch/.test(lower)) return 'stretching';
  if (/tic[\s-]?tac|memory|card\s*match|little moments|game|play/.test(lower)) return 'play';
  if (/small win|appreciat/.test(lower)) return 'small_wins';
  return lower;
}

function opportunitiesSemanticallyOverlap(
  existing: SupportOpportunity,
  candidate: SupportOpportunity,
): boolean {
  if (existing.category === candidate.category) {
    const sameGoal =
      (existing.associatedGoal ?? '').toLowerCase() ===
      (candidate.associatedGoal ?? '').toLowerCase();
    const sameActivity =
      (existing.activityHint ?? '').toLowerCase() ===
      (candidate.activityHint ?? '').toLowerCase();
    return sameGoal || sameActivity;
  }

  // Cross-category overlap: an optional proactive nudge (goal_checkin, gentle_exercise,
  // reflection_prompt) must not duplicate an explicit requested_reminder / essential_care
  // for the same canonical topic or from the same conversation turn.
  // Never suppress an explicit user-requested reminder because of an earlier optional nudge.
  if (!candidate.isOptionalNudge && existing.isOptionalNudge) {
    return false;
  }

  const isRequestedPlusOptional = existing.isOptionalNudge !== candidate.isOptionalNudge;

  const isOptionalCoreOverlap =
    isRequestedPlusOptional &&
    (candidate.category === 'goal_checkin' ||
      candidate.category === 'gentle_exercise' ||
      candidate.category === 'reflection_prompt' ||
      existing.category === 'goal_checkin' ||
      existing.category === 'gentle_exercise' ||
      existing.category === 'reflection_prompt');

  if (!isOptionalCoreOverlap) {
    return false;
  }

  const sharedEvent =
    candidate.supportingEventIds.length > 0 &&
    candidate.supportingEventIds.some((id) => existing.supportingEventIds.includes(id));

  const existingClusters = new Set(
    [canonicalActivityCluster(existing.activityHint), canonicalActivityCluster(existing.associatedGoal)].filter(
      (c): c is string => Boolean(c),
    ),
  );
  const candidateClusters = [
    canonicalActivityCluster(candidate.activityHint),
    canonicalActivityCluster(candidate.associatedGoal),
  ].filter((c): c is string => Boolean(c));

  const sharedCluster = candidateClusters.some((c) => existingClusters.has(c));

  if (sharedCluster) {
    return true;
  }

  if (sharedEvent && !existing.isOptionalNudge && candidate.isOptionalNudge) {
    return true;
  }

  return false;
}

function isDuplicateOpportunity(
  candidate: SupportOpportunity,
  existingOpportunities: readonly SupportOpportunity[],
  evaluatedAt: string,
): boolean {
  const dedupWindowHours = 18;
  return existingOpportunities.some((existing) => {
    if (
      existing.category === candidate.category &&
      candidate.supportingEventIds.length > 0 &&
      candidate.supportingEventIds.some((id) => existing.supportingEventIds.includes(id))
    ) {
      return true;
    }

    if (!opportunitiesSemanticallyOverlap(existing, candidate)) {
      return false;
    }

    if (
      existing.status === 'DETECTED' ||
      existing.status === 'VALIDATED' ||
      existing.status === 'AWAITING_CLARIFICATION' ||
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

    let requestedFor: string | null = null;
    let requestedWindow: SupportOpportunity['requestedWindow'] = null;
    let timingResolutionStatus: SupportOpportunity['timingResolutionStatus'] = 'immediate';
    let earliest = evaluatedAt;

    if (delayHours > 0) {
      earliest = addHoursIso(sig.timestamp, delayHours);
      requestedFor = earliest;
      timingResolutionStatus = 'exact';
    } else if (timingHint) {
      const resolution = resolveTemporalExpression(
        timingHint,
        sig.timestamp,
        timeZone,
        state.preferences.preferredWindows,
      );
      if (resolution.kind === 'exact' && resolution.targetIso) {
        requestedFor = resolution.targetIso;
        earliest = resolution.targetIso;
        timingResolutionStatus = 'exact';
      } else if (resolution.kind === 'approximate_window' && resolution.targetIso) {
        requestedWindow = resolution.window;
        earliest = resolution.targetIso;
        timingResolutionStatus = 'approximate_window';
      } else if (resolution.kind === 'past') {
        requestedFor = resolution.targetIso;
        earliest = evaluatedAt;
        timingResolutionStatus = 'past_time';
      } else if (resolution.kind === 'ambiguous') {
        earliest = evaluatedAt;
        timingResolutionStatus = 'ambiguous';
      }
    }

    if (
      !requestedFor &&
      reconciledContext?.deferUntilIso &&
      parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(earliest)
    ) {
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
      requestedFor,
      requestedWindow,
      earliestEligibleAt: earliest,
      nextEvaluationAt: null,
      expiresAt: addHoursIso(earliest, DEFAULT_EXPIRY_HOURS[category]),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      deliveredAt: null,
      timingResolutionStatus,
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

  // 3. Explicit non-play preferred_activity -> gentle_exercise
  // Note: passive `activity_interest` ("I like X") intentionally does NOT generate an automatic nudge!
  const activitySignals = signalPool.filter(
    (s) =>
      s.signalType === 'preferred_activity' &&
      isSignalActionable(s) &&
      !isLittleMomentsTopic(s.extractedValue),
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

  // 6. The Open Thread — unfinished meaningful activities backed by continuity signals (never inactivity alone)
  const openThreads = extractOpenThreads(state, evaluatedAt);
  const continueIntentSignals = signalPool.filter(
    (s) => s.signalType === 'continue_thread_intent' && isSignalActionable(s),
  );
  const positiveFeedbackSignals = signalPool.filter(
    (s) =>
      s.signalType === 'direct_feedback' &&
      s.extractedValue.startsWith('helpful'),
  );
  const activeGoalSignals = signalPool.filter(
    (s) => s.signalType === 'user_goal' && isSignalActionable(s),
  );

  for (const thread of openThreads) {
    const unfinSig = signalPool.find(
      (s) =>
        s.signalType === 'unfinished_exercise' &&
        s.supportingEventIds.includes(thread.eventId),
    );
    const matchingGoalSig = activeGoalSignals.find(
      (g) =>
        thread.associatedGoal &&
        (g.extractedValue.toLowerCase().includes(thread.associatedGoal.toLowerCase()) ||
          thread.associatedGoal.toLowerCase().includes(g.extractedValue.toLowerCase())),
    );
    const explicitContinueSig = continueIntentSignals.find(
      (c) =>
        !c.extractedValue ||
        c.extractedValue === 'reflection' ||
        thread.activityName.toLowerCase().includes(c.extractedValue.toLowerCase()) ||
        c.extractedValue.toLowerCase().includes(thread.activityName.toLowerCase()),
    );
    const threadFeedbackSig = positiveFeedbackSignals[positiveFeedbackSignals.length - 1];

    // Require genuine continuity evidence: goal alignment OR explicit continue intent OR positive feedback
    const supportingBackers = [matchingGoalSig, explicitContinueSig, threadFeedbackSig].filter(
      (x): x is NonNullable<typeof x> => Boolean(x),
    );
    if (supportingBackers.length === 0) {
      continue;
    }

    const threadAgeHours = hoursBetween(thread.pausedAt, evaluatedAt);
    if (threadAgeHours < 0 || threadAgeHours > 240) {
      continue;
    }

    const threadSignalIds = [
      ...(unfinSig ? [unfinSig.id] : []),
      ...supportingBackers.map((b) => b.id),
    ];
    const threadEventIds = [
      thread.eventId,
      ...supportingBackers.flatMap((b) => b.supportingEventIds),
    ];

    const hasExplicitContinue = Boolean(explicitContinueSig);
    const minPauseCooldownIso = hasExplicitContinue
      ? evaluatedAt
      : addHoursIso(thread.pausedAt, 2);
    const earliestCandidates = [
      evaluatedAt,
      minPauseCooldownIso,
      ...(reconciledContext?.deferUntilIso ? [reconciledContext.deferUntilIso] : []),
    ];
    const earliestEligibleAt = earliestCandidates.reduce((latest, iso) =>
      parseIsoMs(iso) > parseIsoMs(latest) ? iso : latest,
    );

    registerCandidate({
      id: buildOpportunityId(userId, 'open_thread', threadSignalIds, evaluatedAt),
      userId,
      category: 'open_thread',
      isOptionalNudge: true,
      supportingEventIds: Array.from(new Set(threadEventIds)),
      supportingSignalIds: Array.from(new Set(threadSignalIds)),
      associatedGoal: thread.associatedGoal ?? state.preferences.selectedGoals[0] ?? null,
      activityHint: thread.activityName,
      createdAt: evaluatedAt,
      earliestEligibleAt,
      expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.open_thread),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
    break; // Propose at most one Open Thread candidate per evaluation cycle
  }

  // Also support explicit continue_thread_intent without a matching local unfinished event
  if (openThreads.length === 0 && continueIntentSignals.length > 0) {
    const latestContinue = continueIntentSignals[continueIntentSignals.length - 1];
    registerCandidate({
      id: buildOpportunityId(userId, 'open_thread', [latestContinue.id], evaluatedAt),
      userId,
      category: 'open_thread',
      isOptionalNudge: true,
      supportingEventIds: latestContinue.supportingEventIds,
      supportingSignalIds: [latestContinue.id],
      associatedGoal: state.preferences.selectedGoals[0] ?? null,
      activityHint: latestContinue.extractedValue || state.preferences.preferredActivities[0] || 'reflection',
      createdAt: evaluatedAt,
      earliestEligibleAt:
        reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(evaluatedAt)
          ? reconciledContext.deferUntilIso
          : evaluatedAt,
      expiresAt: addHoursIso(evaluatedAt, DEFAULT_EXPIRY_HOURS.open_thread),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  // 7. Small Wins — grounded user-reported accomplishments (distinct from routine activity completions)
  const smallWinSignals = signalPool.filter(
    (s) =>
      s.signalType === 'reported_accomplishment' &&
      isSignalActionable(s) &&
      hoursBetween(s.timestamp, evaluatedAt) >= 0 &&
      hoursBetween(s.timestamp, evaluatedAt) <= 48,
  );
  const recentSmallWinsNotif = state.notificationEvents.some(
    (n) =>
      n.category === 'small_wins' &&
      n.outcome !== 'cancelled_before_delivery' &&
      hoursBetween(n.timestamp, evaluatedAt) >= 0 &&
      hoursBetween(n.timestamp, evaluatedAt) < 36,
  );
  if (smallWinSignals.length > 0 && !recentSmallWinsNotif) {
    const latestWin = smallWinSignals[smallWinSignals.length - 1];
    registerCandidate({
      id: buildOpportunityId(userId, 'small_wins', [latestWin.id], latestWin.timestamp),
      userId,
      category: 'small_wins',
      isOptionalNudge: true,
      supportingEventIds: latestWin.supportingEventIds,
      supportingSignalIds: [latestWin.id],
      associatedGoal: 'appreciate progress',
      activityHint: 'appreciation reflection',
      createdAt: evaluatedAt,
      earliestEligibleAt:
        reconciledContext?.deferUntilIso && parseIsoMs(reconciledContext.deferUntilIso) > parseIsoMs(evaluatedAt)
          ? reconciledContext.deferUntilIso
          : evaluatedAt,
      expiresAt: addHoursIso(latestWin.timestamp, DEFAULT_EXPIRY_HOURS.small_wins),
      relevanceInputs: { ...EMPTY_RELEVANCE_INPUTS },
      relevanceScore: 0,
      status: 'DETECTED',
      scheduledFor: null,
      decisionHistory: [],
    });
  }

  return detected;
}
