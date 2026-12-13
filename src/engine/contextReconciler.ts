import type {
  ContextSignal,
  ReconciledContext,
  ReconciliationConflict,
  SupersededSignalRecord,
} from '../types/models.ts';
import { addHoursIso, isSameCalendarDay, parseIsoMs } from '../utils/time.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';

function normalizeTopic(value: string | undefined | null): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(/^(explicit_structured_reminder:|preferred_window:|requested_reminder:)/i, '')
    .trim()
    .toLowerCase();
  if (
    !cleaned ||
    cleaned === 'explicit_reminder_request' ||
    cleaned === 'explicit_goal_statement' ||
    cleaned === 'preferred_activity_mentioned' ||
    cleaned === 'stop_reminders' ||
    cleaned === 'activity_discontinued' ||
    cleaned === 'request_for_space'
  ) {
    return null;
  }
  return cleaned;
}

function stemWord(word: string): string {
  if (word.startsWith('journal')) return 'journal';
  if (word.startsWith('meditat')) return 'meditat';
  if (word.startsWith('breath')) return 'breath';
  if (word.startsWith('stretch')) return 'stretch';
  if (word.startsWith('reflect')) return 'reflect';
  if (word.includes('small win') || word.includes('appreciat')) return 'small_wins';
  if (word.includes('open thread') || word.includes('continu')) return 'open_thread';
  if (/tic|tac|\bxo\b/.test(word)) return 'tic-tac-toe';
  if (/memory|card\s*match/.test(word)) return 'memory match';
  if (isLittleMomentsTopic(word) || /\bgames?\b/.test(word)) return 'little_moments';
  return word;
}

function topicsOverlap(a: string | null, b: string | null): boolean {
  if (!a || !b) {
    // A general stop/discontinuation (b === null) applies across matching general reminders
    return b === null;
  }
  const sa = stemWord(a);
  const sb = stemWord(b);
  if (
    (sa === 'little_moments' && (sb === 'tic-tac-toe' || sb === 'memory match' || sb === 'little_moments')) ||
    (sb === 'little_moments' && (sa === 'tic-tac-toe' || sa === 'memory match' || sa === 'little_moments'))
  ) {
    return true;
  }
  return sa === sb || sa.includes(sb) || sb.includes(sa);
}

/**
 * Reconciles chronological explicit and implicit ContextSignals into an active
 * context view with explicit supersession records, conflict tracking, and timing deferrals.
 *
 * Core invariant: Latest explicit negative preference / opt-out / discontinuation
 * supersedes earlier positive preferences or reminder requests, preserving full provenance.
 */
export function reconcileContextSignals(
  signals: readonly ContextSignal[],
  evaluatedAt: string,
  timeZone = 'UTC',
): ReconciledContext {
  const chronological = [...signals].sort(
    (a, b) => parseIsoMs(a.timestamp) - parseIsoMs(b.timestamp),
  );

  const supersededMap = new Map<string, SupersededSignalRecord>();
  const conflicts: ReconciliationConflict[] = [];
  const blockedTopics = new Set<string>();
  const discontinuedTopics = new Set<string>();
  const completedToday = new Set<string>();
  let deferUntilIso: string | null = null;
  let avoidEveningWindows = false;

  // Detect intra-event or simultaneous contradictions
  const byEvent = new Map<string, ContextSignal[]>();
  for (const sig of chronological) {
    for (const evId of sig.supportingEventIds) {
      const list = byEvent.get(evId) ?? [];
      list.push(sig);
      byEvent.set(evId, list);
    }
    if (sig.negationStatus === 'contradictory') {
      conflicts.push({
        id: `conflict_${sig.id}`,
        signalIds: [sig.id],
        targetActivityOrGoal: normalizeTopic(sig.extractedValue),
        description: sig.evidenceExcerpt
          ? `Contradictory intent in "${sig.evidenceExcerpt}"; abstaining until clarified.`
          : 'Contradictory intent detected; user confirmation required.',
        requiresConfirmation: true,
      });
    }
  }

  // Also detect intra-event contradictions where an LLM or extractor emits both
  // an affirmative request/preference and an opt-out/stop signal for the same event
  for (const [evId, evSignals] of byEvent.entries()) {
    const reqs = evSignals.filter(
      (s) =>
        (s.signalType === 'requested_reminder' || s.signalType === 'user_goal') &&
        s.negationStatus !== 'contradictory',
    );
    const stops = evSignals.filter(
      (s) => s.signalType === 'stop_reminders' || s.signalType === 'request_for_space',
    );
    if (reqs.length > 0 && stops.length > 0) {
      const target = normalizeTopic(reqs[0].extractedValue) ?? normalizeTopic(stops[0].extractedValue);
      conflicts.push({
        id: `conflict_event_${evId}`,
        signalIds: [...reqs.map((r) => r.id), ...stops.map((s) => s.id)],
        targetActivityOrGoal: target,
        description: `Same-message contradiction detected in ${evId}; abstaining until clarified.`,
        requiresConfirmation: true,
      });
    }
  }

  // Chronological supersession pass
  for (let i = 0; i < chronological.length; i++) {
    const later = chronological[i];
    const laterTopic = normalizeTopic(later.extractedValue);
    const laterMs = parseIsoMs(later.timestamp);

    if (
      later.signalType === 'stop_reminders' ||
      later.signalType === 'activity_discontinued' ||
      later.signalType === 'request_for_space'
    ) {
      if (later.signalType === 'activity_discontinued') {
        discontinuedTopics.add(laterTopic ?? '*');
      } else if (later.signalType === 'stop_reminders') {
        blockedTopics.add(laterTopic ?? '*');
      }

      // Supersede any earlier positive request, goal, interest, or activity signal matching this topic
      for (let j = 0; j < i; j++) {
        const earlier = chronological[j];
        if (supersededMap.has(earlier.id)) continue;

        const isEarlierPositive =
          earlier.signalType === 'requested_reminder' ||
          earlier.signalType === 'preferred_activity' ||
          earlier.signalType === 'activity_interest' ||
          earlier.signalType === 'user_goal' ||
          earlier.signalType === 'continue_thread_intent' ||
          earlier.signalType === 'reported_accomplishment';

        if (!isEarlierPositive) continue;

        const earlierTopic = normalizeTopic(earlier.extractedValue);
        const matches =
          later.signalType === 'request_for_space' ||
          laterTopic === null ||
          topicsOverlap(earlierTopic, laterTopic);

        if (matches && parseIsoMs(earlier.timestamp) <= laterMs) {
          supersededMap.set(earlier.id, {
            supersededSignalId: earlier.id,
            supersededBySignalId: later.id,
            targetActivityOrGoal: earlierTopic ?? laterTopic,
            reason: `Superseded by later ${later.signalType} signal (${later.evidenceExcerpt ?? later.extractedValue}).`,
            reconciledAt: evaluatedAt,
          });
        }
      }
    }

    // If user later explicitly re-requests a reminder for a previously blocked topic, lift block for that topic
    if (
      later.signalType === 'requested_reminder' &&
      later.negationStatus !== 'contradictory' &&
      later.negationStatus !== 'opt_out_reminders' &&
      !later.requiresUserConfirmation
    ) {
      // Only lift if not in the same event as a stop_reminders signal
      const sameEventStop = chronological.some(
        (other) =>
          other.id !== later.id &&
          other.signalType === 'stop_reminders' &&
          other.supportingEventIds.some((id) => later.supportingEventIds.includes(id)),
      );
      if (!sameEventStop && laterTopic) {
        blockedTopics.delete(laterTopic);
        discontinuedTopics.delete(laterTopic);
      }
    }

    if (later.signalType === 'schedule_conflict') {
      const val = later.extractedValue.toLowerCase();
      if (val.includes('avoid_evenings') || val.includes('evening')) {
        avoidEveningWindows = true;
      }
      if (val.includes('not_tonight') || val.includes('tomorrow') || val.includes('tonight')) {
        const nextMorning = addHoursIso(later.timestamp, 14);
        if (!deferUntilIso || parseIsoMs(nextMorning) > parseIsoMs(deferUntilIso)) {
          deferUntilIso = nextMorning;
        }
      }
    }

    if (later.signalType === 'completed_exercise') {
      if (isSameCalendarDay(later.timestamp, evaluatedAt, timeZone)) {
        completedToday.add(laterTopic ?? 'reflection');
      }
    }
  }

  const activeSignals: ContextSignal[] = [];
  const requiresConfirmationSignals: ContextSignal[] = [];

  for (const sig of chronological) {
    const sup = supersededMap.get(sig.id);
    if (sup) {
      continue;
    }
    activeSignals.push(sig);
    if (sig.requiresUserConfirmation) {
      requiresConfirmationSignals.push(sig);
    }
  }

  return {
    activeSignals,
    supersededSignals: Array.from(supersededMap.values()),
    conflicts,
    blockedActivitiesOrGoals: Array.from(blockedTopics),
    discontinuedActivitiesOrGoals: Array.from(discontinuedTopics),
    completedTodayActivities: Array.from(completedToday),
    deferUntilIso,
    avoidEveningWindows,
    requiresConfirmationSignals,
  };
}
