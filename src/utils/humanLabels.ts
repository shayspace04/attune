import type {
  DecisionAction,
  DecisionReasonCode,
  OpportunityCategory,
  OpportunityStatus,
  SemanticExtractionResult,
  SimulationState,
  SupportConcept,
  SupportOpportunity,
} from '../types/models.ts';
import { getZonedDateParts, normalizeTimeZone, parseIsoMs } from './time.ts';

export function humanCategoryLabel(category: OpportunityCategory): string {
  switch (category) {
    case 'requested_reminder':
      return 'Requested reminder';
    case 'essential_care':
      return 'Scheduled support check-in';
    case 'goal_checkin':
      return 'Check-in reminder';
    case 'gentle_exercise':
      return 'Gentle activity';
    case 'reflection_prompt':
      return 'Reflection reminder';
    case 'little_moments':
      return 'Little Moments';
    case 'open_thread':
      return 'The Open Thread';
    case 'small_wins':
      return 'Small Wins';
  }
}

export function resolveOpportunityConcept(opp: SupportOpportunity): {
  concept: SupportConcept | 'core_support';
  label: string;
  tagline: string;
  silenceApplied: boolean;
} {
  const latest = opp.decisionHistory.at(-1);
  const silenceApplied = Boolean(
    latest?.intentionalSilence &&
      (opp.status === 'SUPPRESSED' ||
        opp.status === 'CANCELLED' ||
        opp.status === 'EXPIRED' ||
        opp.status === 'DEFERRED'),
  );

  switch (opp.category) {
    case 'little_moments':
      return {
        concept: 'little_moments',
        label: 'Little Moments',
        tagline: 'Interaction without the pressure to reflect.',
        silenceApplied,
      };
    case 'open_thread':
      return {
        concept: 'open_thread',
        label: 'The Open Thread',
        tagline: 'Continuity without the pressure to start over.',
        silenceApplied,
      };
    case 'small_wins':
      return {
        concept: 'small_wins',
        label: 'Small Wins',
        tagline: 'Appreciation without the pressure to achieve more.',
        silenceApplied,
      };
    default:
      return {
        concept: silenceApplied ? 'intentional_silence' : 'core_support',
        label: humanCategoryLabel(opp.category),
        tagline: silenceApplied
          ? 'Support without the pressure to respond.'
          : 'Support that listens before it acts.',
        silenceApplied,
      };
  }
}

export function humanStatusLabel(status: OpportunityStatus): string {
  switch (status) {
    case 'DELIVERED':
      return 'Delivered';
    case 'SCHEDULED':
      return 'Scheduled';
    case 'AWAITING_CLARIFICATION':
      return 'Needs your confirmation';
    case 'DEFERRED':
      return 'Waiting for a better time';
    case 'SUPPRESSED':
      return 'Chose not to send';
    case 'CANCELLED':
      return 'Reminder cancelled';
    case 'EXPIRED':
      return 'Expired';
    case 'DETECTED':
    case 'VALIDATED':
      return 'Evaluating';
  }
}

export function humanActionLabel(action: DecisionAction): string {
  switch (action) {
    case 'SEND':
      return 'Sent notification';
    case 'SCHEDULE':
      return 'Scheduled';
    case 'DEFER':
      return 'Deferred';
    case 'SUPPRESS':
      return 'Chose not to send';
    case 'CANCEL':
      return 'Reminder cancelled';
    case 'EXPIRE':
      return 'Expired';
    case 'ABSTAIN':
      return 'Held back quietly';
  }
}

export function humanReasonLabel(
  code: DecisionReasonCode,
  fallbackMessage?: string,
): string {
  switch (code) {
    case 'ACTIVITY_ALREADY_COMPLETED':
      return "You've already completed this activity";
    case 'REVALIDATED_FOR_DELIVERY':
      return 'Checked again before sending';
    case 'CONSENT_WITHDRAWN':
      return 'Personalised reminders are turned off';
    case 'NOTIFICATIONS_DISABLED':
      return 'Notifications are turned off on this device';
    case 'CONTEXT_OBSERVATION_DISABLED':
      return 'Personalisation context is turned off';
    case 'EXPLICIT_SPACE_REQUESTED':
      return 'You asked for some quiet space';
    case 'OPTIONAL_NUDGES_PAUSED':
      return 'Optional reminders are paused';
    case 'CATEGORY_DISABLED':
      return 'You chose not to receive this reminder type';
    case 'QUIET_HOURS_ACTIVE':
      return 'Holding during your quiet hours';
    case 'COOLDOWN_ACTIVE':
      return 'Spacing reminders out to avoid overload';
    case 'DAILY_BUDGET_REACHED':
      return 'Daily gentle-reminder limit reached';
    case 'ROLLING_7D_BUDGET_REACHED':
      return 'Weekly gentle-reminder limit reached';
    case 'DUPLICATE_OPPORTUNITY':
      return 'Already covered by an active reminder';
    case 'OPPORTUNITY_EXPIRED':
      return 'The helpful window for this reminder passed';
    case 'INSUFFICIENT_EVIDENCE':
      return 'Insufficient context to interrupt';
    case 'SAFETY_SENSITIVE_EXCLUDED':
      return 'Ordinary reminders held back with care';
    case 'RELEVANCE_BELOW_THRESHOLD':
      return 'Wait for a stronger moment to check in';
    case 'LOWER_PRIORITY_IN_COMPETITION':
      return 'Prioritised a more relevant reminder instead';
    case 'REPRIORITISED_BY_HIGHER_OPPORTUNITY':
      return 'Replaced by a more helpful reminder';
    case 'EXPLICITLY_REQUESTED_REMINDER':
      return 'Matched the reminder you asked for';
    case 'ELIGIBLE_WITHIN_BUDGET':
      return 'Fits comfortably within your preferences';
    case 'SCHEDULED_FOR_ELIGIBLE_WINDOW':
      return 'Timed for your preferred hours';
    case 'INTENTIONAL_SILENCE':
      return 'Choosing calm silence is the better fit';
    case 'REQUIRES_USER_CONFIRMATION':
      return 'Waiting for your confirmation before reminding';
    case 'PREFERENCE_SUPERSEDED':
      return 'Updated based on what you shared later';
    case 'CONTRADICTORY_CONTEXT':
      return 'Mixed signals — holding back until things feel clearer';
    case 'EXTRACTION_FAILED_ABSTAINED':
      return 'Held back safely while context was unclear';
    case 'SCHEDULE_CONFLICT_DEFERRED':
      return 'Moved later to respect your schedule note';
    case 'REQUESTED_TIME_IN_QUIET_HOURS':
      return 'Requested time falls inside quiet hours';
    case 'REQUESTED_TIME_PAST':
      return 'Requested time has already passed';
    case 'AMBIGUOUS_TIMING_CLARIFICATION':
      return 'Waiting for a clearer time';
    default:
      return fallbackMessage ?? 'Evaluated against your current preferences';
  }
}

export function humanExtractionModeLabel(
  mode: SemanticExtractionResult['mode'] | undefined,
): string {
  switch (mode) {
    case 'llm_live':
      return 'Live AI understanding active';
    case 'local_baseline':
      return 'Limited local pattern mode';
    case 'local_fallback':
      return 'Limited local fallback (provider unavailable)';
    case 'abstained':
      return 'Safely abstained';
    default:
      return 'Ready to listen';
  }
}

export function formatLocalDateTime(iso: string, timeZone = 'UTC'): string {
  const tz = normalizeTimeZone(timeZone);
  const ms = parseIsoMs(iso);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(ms));
}

export function formatLocalTime(iso: string, timeZone = 'UTC'): string {
  const tz = normalizeTimeZone(timeZone);
  const ms = parseIsoMs(iso);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function getLocalGreeting(iso: string, timeZone = 'UTC', name = 'there'): string {
  const { hour } = getZonedDateParts(iso, normalizeTimeZone(timeZone));
  const first = name.trim().split(/\s+/)[0] || 'there';
  if (hour >= 5 && hour < 12) return `Good morning, ${first}`;
  if (hour >= 12 && hour < 17) return `Good afternoon, ${first}`;
  if (hour >= 17 && hour < 22) return `Good evening, ${first}`;
  return `Quiet night, ${first}`;
}

export function formatHourRange(startHour: number, endHour: number): string {
  const fmt = (h: number) => {
    const mod = ((h % 24) + 24) % 24;
    const suffix = mod >= 12 ? 'PM' : 'AM';
    const hour12 = mod % 12 === 0 ? 12 : mod % 12;
    return `${hour12}:00 ${suffix}`;
  };
  return `${fmt(startHour)} – ${fmt(endHour)}`;
}

const STATUS_FOCUS_RANK: Record<OpportunityStatus, number> = {
  DELIVERED: 6,
  SCHEDULED: 5,
  AWAITING_CLARIFICATION: 5,
  CANCELLED: 4,
  DEFERRED: 3,
  EXPIRED: 2,
  SUPPRESSED: 1,
  VALIDATED: 0,
  DETECTED: 0,
};

/**
 * Selects the most relevant SupportOpportunity to foreground in Decisions,
 * Live Peek, and Reviewer Toolbar, prioritizing outcomes evaluated in the latest cycle
 * before falling back to the most recent lifecycle update.
 */
export function selectFocusOpportunity(
  simulation: SimulationState,
): SupportOpportunity | null {
  if (simulation.opportunities.length === 0) {
    return null;
  }

  const cycleDecisions = simulation.lastCycleSummary?.decisions ?? [];
  const oppById = new Map(simulation.opportunities.map((o) => [o.id, o]));

  const cycleMatches = cycleDecisions
    .filter((d) => d.action !== 'ABSTAIN')
    .map((d) => oppById.get(d.opportunityId))
    .filter((o): o is SupportOpportunity => o !== undefined);

  if (cycleMatches.length > 0) {
    return [...cycleMatches].sort((a, b) => {
      const rankDiff = STATUS_FOCUS_RANK[b.status] - STATUS_FOCUS_RANK[a.status];
      if (rankDiff !== 0) return rankDiff;
      if (a.isOptionalNudge !== b.isOptionalNudge) {
        return a.isOptionalNudge ? 1 : -1;
      }
      return b.relevanceScore - a.relevanceScore;
    })[0];
  }

  return [...simulation.opportunities].sort((a, b) => {
    const rankDiff = STATUS_FOCUS_RANK[b.status] - STATUS_FOCUS_RANK[a.status];
    if (rankDiff !== 0) return rankDiff;
    const aTime = a.decisionHistory.at(-1)?.evaluatedAt ?? a.createdAt;
    const bTime = b.decisionHistory.at(-1)?.evaluatedAt ?? b.createdAt;
    return Date.parse(bTime) - Date.parse(aTime);
  })[0];
}
