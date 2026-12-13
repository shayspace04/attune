import type { SimulationState } from '../types/models.ts';
import { parseIsoMs } from '../utils/time.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';

export interface OpenThreadItem {
  eventId: string;
  activityName: string;
  associatedGoal?: string;
  pausedAt: string;
  pausedRemainingSeconds?: number;
  canResumePartial: boolean;
  restartExplanation: string | null;
}

export function normalizeThreadActivity(name: string): string {
  const lower = name.trim().toLowerCase();
  if (
    lower === 'short reflection' ||
    lower === 'reflection' ||
    lower === 'journaling' ||
    lower === 'journal'
  ) {
    return 'reflection';
  }
  if (
    lower === 'two-minute breathing' ||
    lower === 'box breathing' ||
    lower === 'breathing' ||
    lower === 'breathing exercises'
  ) {
    return 'breathing';
  }
  if (lower === 'quiet pause' || lower === 'pause' || lower === 'grounding') {
    return 'pause';
  }
  return lower;
}

export function getRestartExplanation(
  activityName: string,
  pausedRemainingSeconds?: number,
): { canResumePartial: boolean; restartExplanation: string | null } {
  const lower = activityName.toLowerCase();
  if (isLittleMomentsTopic(lower)) {
    return {
      canResumePartial: false,
      restartExplanation:
        'Restarting sets up a clean game board or shuffled card deck rather than restoring mid-turn positions.',
    };
  }
  if (lower.includes('small win') || lower.includes('appreciation')) {
    return {
      canResumePartial: false,
      restartExplanation:
        'Reopens with an optional fresh reflection card so no draft text is stored between sessions.',
    };
  }
  if (pausedRemainingSeconds !== undefined && pausedRemainingSeconds > 0) {
    return {
      canResumePartial: true,
      restartExplanation: null,
    };
  }
  return {
    canResumePartial: false,
    restartExplanation:
      'No partial timer step was saved when this activity stopped, so opening it starts cleanly from the beginning.',
  };
}

/**
 * Derives active unfinished threads chronologically from recorded activity events.
 * Completed activities or explicitly released threads ("Let this go") clear matching items.
 */
export function extractOpenThreads(
  state: SimulationState,
  upToIso?: string,
): OpenThreadItem[] {
  const limitMs = upToIso ? parseIsoMs(upToIso) : Number.POSITIVE_INFINITY;
  const chronological = [...state.activityEvents]
    .filter((a) => parseIsoMs(a.timestamp) <= limitMs)
    .sort((a, b) => parseIsoMs(a.timestamp) - parseIsoMs(b.timestamp));

  const threads = new Map<string, OpenThreadItem>();

  for (const act of chronological) {
    const key = normalizeThreadActivity(act.activityName);
    if (!key) continue;

    if (act.type === 'exercise_unfinished') {
      const { canResumePartial, restartExplanation } = getRestartExplanation(
        act.activityName,
        act.pausedRemainingSeconds,
      );
      threads.set(key, {
        eventId: act.id,
        activityName: act.activityName,
        associatedGoal: act.associatedGoal,
        pausedAt: act.timestamp,
        pausedRemainingSeconds: act.pausedRemainingSeconds,
        canResumePartial,
        restartExplanation,
      });
    } else if (
      act.type === 'exercise_completed' ||
      act.type === 'quiet_activity_used' ||
      act.type === 'thread_released'
    ) {
      threads.delete(key);
    }
  }

  return Array.from(threads.values()).sort(
    (a, b) => parseIsoMs(b.pausedAt) - parseIsoMs(a.pausedAt),
  );
}
