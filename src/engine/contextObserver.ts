import type {
  ContextSignal,
  ReconciledContext,
  SemanticExtractionResult,
  SimulationState,
} from '../types/models.ts';
import { daysBetween, hoursBetween, parseIsoMs } from '../utils/time.ts';
import { sanitizeSimulationState } from '../utils/privacyGuard.ts';
import { reconcileContextSignals } from './contextReconciler.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';
import { defaultSemanticExtractor, type SemanticExtractor } from './semanticExtractor.ts';

export interface ObservationOutput {
  signals: ContextSignal[];
  extractionResult: SemanticExtractionResult;
  reconciledContext: ReconciledContext;
}

/**
 * Context Observer: translates permitted explicit and implicit events into
 * structured ContextSignal records with full provenance, then runs context
 * reconciliation to track supersessions and conflicts.
 */
export function observeContext(
  rawState: SimulationState,
  evaluatedAt: string,
  extractor: SemanticExtractor = defaultSemanticExtractor,
  precomputedExtraction?: SemanticExtractionResult,
): ObservationOutput {
  const state = sanitizeSimulationState(rawState);
  const userId = state.user.id;
  const timeZone = state.user.timezone || 'UTC';
  const signals: ContextSignal[] = [];

  // 1. Explicit consent & pause signals (always observed to enforce governance)
  signals.push({
    id: `sig_consent_${userId}`,
    userId,
    signalCategory: 'explicit',
    signalType: 'notification_consent',
    extractedValue:
      state.consent.notificationConsent && state.consent.notificationsEnabled
        ? 'enabled'
        : 'disabled_or_withdrawn',
    supportingEventIds: [],
    evidenceExcerpt: null,
    isExplicit: true,
    uncertainty: 0,
    timestamp: state.consent.lastUpdatedAt,
    suggestedCategory: null,
  });

  if (
    state.consent.optionalNudgesPaused ||
    (state.consent.pausedUntil !== null && parseIsoMs(state.consent.pausedUntil) > parseIsoMs(evaluatedAt))
  ) {
    signals.push({
      id: `sig_pause_${userId}`,
      userId,
      signalCategory: 'explicit',
      signalType: 'request_for_space',
      extractedValue: 'optional_nudges_paused',
      supportingEventIds: [],
      evidenceExcerpt: state.consent.pausedUntil
        ? `Paused until ${state.consent.pausedUntil}`
        : 'Optional nudges paused by user',
      isExplicit: true,
      uncertainty: 0,
      timestamp: state.consent.lastUpdatedAt,
      suggestedCategory: null,
    });
  }

  // If user withdrew context observation consent, return governance signals only.
  if (!state.consent.contextObservationConsent) {
    const emptyExtraction: SemanticExtractionResult = {
      providerName: extractor.providerName,
      isLocalBaseline: extractor.isLocalBaseline,
      mode: 'abstained',
      status: 'insufficient_evidence',
      items: [],
      structuredSignals: [],
      insufficientEvidenceEventIds: state.conversationEvents.map((e) => e.id),
      validationErrors: [],
      notes: ['Context observation consent is disabled; conversation and activity signals were not extracted.'],
    };
    return {
      signals,
      extractionResult: emptyExtraction,
      reconciledContext: reconcileContextSignals(signals, evaluatedAt, timeZone),
    };
  }

  // 2. Explicit user-configured goals, activities, and disabled categories
  for (const goal of state.preferences.selectedGoals) {
    signals.push({
      id: `sig_goal_${userId}_${goal.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      userId,
      signalCategory: 'explicit',
      signalType: 'user_goal',
      extractedValue: goal,
      supportingEventIds: [],
      evidenceExcerpt: `User-selected goal: ${goal}`,
      isExplicit: true,
      uncertainty: 0,
      timestamp: state.user.createdAt,
      suggestedCategory: isLittleMomentsTopic(goal) ? 'little_moments' : 'goal_checkin',
    });
  }

  for (const activity of state.preferences.preferredActivities) {
    signals.push({
      id: `sig_pref_act_${userId}_${activity.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      userId,
      signalCategory: 'explicit',
      signalType: 'preferred_activity',
      extractedValue: activity,
      supportingEventIds: [],
      evidenceExcerpt: `Preferred activity: ${activity}`,
      isExplicit: true,
      uncertainty: 0,
      timestamp: state.user.createdAt,
      suggestedCategory: isLittleMomentsTopic(activity) ? 'little_moments' : 'gentle_exercise',
    });
  }

  for (const disabledCat of state.preferences.disabledCategories) {
    signals.push({
      id: `sig_disabled_cat_${userId}_${disabledCat}`,
      userId,
      signalCategory: 'explicit',
      signalType: 'category_preference',
      extractedValue: `disabled:${disabledCat}`,
      supportingEventIds: [],
      evidenceExcerpt: `Category opted out: ${disabledCat}`,
      isExplicit: true,
      uncertainty: 0,
      timestamp: state.consent.lastUpdatedAt,
      suggestedCategory: null,
    });
  }

  // 3. Semantic extraction from explicitly submitted conversation events
  const extractionResult =
    precomputedExtraction ?? extractor.extract(state.conversationEvents, evaluatedAt);

  extractionResult.items.forEach((item, index) => {
    const struct = item.structuredSignal;
    signals.push({
      id: struct?.signalId ?? `sig_sem_${item.supportingEventId}_${index}`,
      userId,
      signalCategory: 'explicit',
      signalType: item.signalType,
      extractedValue:
        struct?.relevantTimingPreference &&
        (item.signalType === 'schedule_conflict' || item.signalType === 'requested_reminder')
          ? `${item.extractedPreferenceOrGoal} [${struct.relevantTimingPreference}]`
          : item.extractedPreferenceOrGoal,
      supportingEventIds: [item.supportingEventId],
      evidenceExcerpt: item.evidenceExcerpt,
      isExplicit: item.isExplicit,
      uncertainty: item.uncertainty,
      timestamp: item.timestamp,
      suggestedCategory: item.suggestedOpportunityCategory,
      temporalContext: struct?.temporalContext,
      negationStatus: struct?.negationOrContradictionStatus,
      requiresUserConfirmation: struct?.requiresUserConfirmation,
      extractionMethod: struct?.extractionMethod,
    });
  });

  // 4. Explicit direct feedback signals
  for (const fb of state.feedbackEvents) {
    signals.push({
      id: `sig_fb_${fb.id}`,
      userId,
      signalCategory: 'explicit',
      signalType: 'direct_feedback',
      extractedValue: fb.category ? `${fb.type}:${fb.category}` : fb.type,
      supportingEventIds: [fb.id],
      evidenceExcerpt: fb.note ?? `User feedback: ${fb.type}`,
      isExplicit: true,
      uncertainty: 0,
      timestamp: fb.timestamp,
      suggestedCategory: null,
    });
  }

  // 5. Implicit behavioural signals (non-diagnostic, timing/activity observations only)
  const sortedActivities = [...state.activityEvents].sort(
    (a, b) => parseIsoMs(b.timestamp) - parseIsoMs(a.timestamp),
  );

  for (const act of sortedActivities) {
    if (act.type === 'exercise_completed' || act.type === 'quiet_activity_used') {
      signals.push({
        id: `sig_act_done_${act.id}`,
        userId,
        signalCategory: 'implicit',
        signalType: 'completed_exercise',
        extractedValue: act.activityName,
        supportingEventIds: [act.id],
        evidenceExcerpt: null,
        isExplicit: false,
        uncertainty: 0.1,
        timestamp: act.timestamp,
        suggestedCategory: null,
        nonDiagnosticNote: 'Completed activity log only.',
      });
    } else if (act.type === 'exercise_unfinished') {
      signals.push({
        id: `sig_act_unfin_${act.id}`,
        userId,
        signalCategory: 'implicit',
        signalType: 'unfinished_exercise',
        extractedValue: act.activityName,
        supportingEventIds: [act.id],
        evidenceExcerpt: null,
        isExplicit: false,
        uncertainty: 0.45,
        timestamp: act.timestamp,
        suggestedCategory: 'gentle_exercise',
        nonDiagnosticNote:
          'Unfinished activity may mean interruption, feeling finished early, or changed plans — not distress.',
      });
    } else if (act.type === 'took_a_moment' || act.type === 'continued_later') {
      signals.push({
        id: `sig_act_space_${act.id}`,
        userId,
        signalCategory: 'explicit',
        signalType: 'request_for_space',
        extractedValue: act.type,
        supportingEventIds: [act.id],
        evidenceExcerpt: `User selected ${act.activityName}`,
        isExplicit: true,
        uncertainty: 0.05,
        timestamp: act.timestamp,
        suggestedCategory: null,
      });
    }

    if (act.durationMinutes !== undefined) {
      signals.push({
        id: `sig_act_dur_${act.id}`,
        userId,
        signalCategory: 'implicit',
        signalType: 'previous_activity_duration',
        extractedValue: `${act.durationMinutes}m`,
        supportingEventIds: [act.id],
        evidenceExcerpt: null,
        isExplicit: false,
        uncertainty: 0.2,
        timestamp: act.timestamp,
        suggestedCategory: null,
        nonDiagnosticNote: 'Duration preference cue only.',
      });
    }
  }

  const allEventTimestamps = [
    ...state.activityEvents.map((e) => e.timestamp),
    ...state.conversationEvents.map((e) => e.timestamp),
  ].sort((a, b) => parseIsoMs(b) - parseIsoMs(a));

  if (allEventTimestamps.length > 0) {
    const latestEventIso = allEventTimestamps[0];
    const inactivityHours = Math.max(0, Math.round(hoursBetween(latestEventIso, evaluatedAt)));
    signals.push({
      id: `sig_inactivity_${userId}`,
      userId,
      signalCategory: 'implicit',
      signalType: 'inactivity_duration',
      extractedValue: `${inactivityHours}h`,
      supportingEventIds: [],
      evidenceExcerpt: null,
      isExplicit: false,
      uncertainty: 0.75,
      timestamp: evaluatedAt,
      suggestedCategory: null,
      nonDiagnosticNote:
        'Observable elapsed time since last event only. Inactivity is ambiguous and never treated as proof of distress.',
    });
  }

  const recent7dEvents = allEventTimestamps.filter(
    (ts) => daysBetween(ts, evaluatedAt) >= 0 && daysBetween(ts, evaluatedAt) <= 7,
  );
  signals.push({
    id: `sig_eng_freq_${userId}`,
    userId,
    signalCategory: 'implicit',
    signalType: 'engagement_frequency',
    extractedValue: `${recent7dEvents.length}_events_7d`,
    supportingEventIds: [],
    evidenceExcerpt: null,
    isExplicit: false,
    uncertainty: 0.3,
    timestamp: evaluatedAt,
    suggestedCategory: null,
    nonDiagnosticNote: 'Behavioural cadence count only.',
  });

  const recent7dNotifs = state.notificationEvents.filter(
    (n) =>
      n.outcome !== 'cancelled_before_delivery' &&
      daysBetween(n.timestamp, evaluatedAt) >= 0 &&
      daysBetween(n.timestamp, evaluatedAt) <= 7,
  );
  signals.push({
    id: `sig_notif_freq_${userId}`,
    userId,
    signalCategory: 'implicit',
    signalType: 'recent_notification_frequency',
    extractedValue: `${recent7dNotifs.length}_notifs_7d`,
    supportingEventIds: recent7dNotifs.map((n) => n.id),
    evidenceExcerpt: null,
    isExplicit: false,
    uncertainty: 0.1,
    timestamp: evaluatedAt,
    suggestedCategory: null,
    nonDiagnosticNote: 'Delivered notification count for fatigue prevention.',
  });

  const reconciledContext = reconcileContextSignals(signals, evaluatedAt, timeZone);

  return { signals, extractionResult, reconciledContext };
}
