import type { QuietHoursConfig, SimulationState, SupportOpportunity } from '../types/models.ts';
import { formatLocalDateTime } from './humanLabels.ts';

export interface TalkPrototypeResponse {
  text: string;
  needsConfirmation?: boolean;
  confirmationTopic?: string;
}

function formatHourRange(quietHours: QuietHoursConfig): string {
  const fmt = (h: number): string => {
    const hour = ((h % 24) + 24) % 24;
    if (hour === 0) return '12 AM';
    if (hour < 12) return `${hour} AM`;
    if (hour === 12) return '12 PM';
    return `${hour - 12} PM`;
  };
  return `${fmt(quietHours.startHour)}–${fmt(quietHours.endHour)}`;
}

function selectPrimaryLinkedOpportunity(
  opportunities: readonly SupportOpportunity[],
  eventId: string,
): SupportOpportunity | undefined {
  const matching = opportunities.filter((o) => o.supportingEventIds.includes(eventId));
  if (matching.length === 0) return undefined;
  return (
    matching.find((o) => !o.isOptionalNudge && o.status !== 'CANCELLED') ??
    matching.find((o) => !o.isOptionalNudge) ??
    matching[0]
  );
}

/**
 * Translates authoritative runtime state into a calm, consumer-facing conversational
 * acknowledgment. Never exposes raw UTC timestamps, policy codes, or internal IDs.
 */
export function buildTalkResponse(
  state: SimulationState,
  eventId: string,
): TalkPrototypeResponse {
  const tz = state.user.timezone;
  const linkedOpp = selectPrimaryLinkedOpportunity(state.opportunities, eventId);
  const signalsForEvent = state.observedSignals.filter((s) =>
    s.supportingEventIds.includes(eventId),
  );

  const tentativeSig = signalsForEvent.find(
    (s) => s.signalType === 'ambiguous_or_hypothetical' || s.requiresUserConfirmation,
  );
  if (tentativeSig && (!linkedOpp || linkedOpp.status === 'SUPPRESSED')) {
    const topic = tentativeSig.extractedValue
      .replace(/^ambiguous_or_hypothetical:/i, '')
      .trim();
    const label =
      topic && !topic.includes('ambiguous') ? topic : 'a gentle activity';
    return {
      text: `Thanks for sharing that. It sounds tentative, so I haven't set a reminder. Would you like me to remind you about ${label} later?`,
      needsConfirmation: true,
      confirmationTopic: label,
    };
  }

  if (linkedOpp) {
    const topic = linkedOpp.activityHint ?? linkedOpp.associatedGoal;
    const latestReason = linkedOpp.decisionHistory.at(-1)?.reasons[0]?.code;

    if (linkedOpp.status === 'SCHEDULED' && linkedOpp.scheduledFor) {
      const formattedTime = formatLocalDateTime(linkedOpp.scheduledFor, tz);
      if (linkedOpp.timingResolutionStatus === 'approximate_window' && !linkedOpp.requestedFor) {
        return {
          text: topic
            ? `Of course. I've pencilled in a ${topic} reminder for ${formattedTime}.`
            : `Of course. I've pencilled in a reminder for ${formattedTime}.`,
        };
      }
      return {
        text: topic
          ? `Of course. I'll remind you about ${topic} at ${formattedTime}.`
          : `Of course. I'll remind you at ${formattedTime}.`,
      };
    }

    if (linkedOpp.status === 'DELIVERED') {
      return {
        text: topic
          ? `Your ${topic} reminder is ready in your Inbox.`
          : 'Your reminder is ready in your Inbox.',
      };
    }

    if (linkedOpp.status === 'AWAITING_CLARIFICATION') {
      if (latestReason === 'REQUESTED_TIME_IN_QUIET_HOURS') {
        return {
          text: `That falls within your quiet hours (${formatHourRange(state.preferences.quietHours)}). Would you prefer a different time?`,
        };
      }
      if (latestReason === 'REQUESTED_TIME_PAST') {
        return {
          text: 'That time has already passed today. What time would you like me to remind you instead?',
        };
      }
      return {
        text: "I'd be glad to set that reminder—what time would suit you best?",
      };
    }

    if (linkedOpp.status === 'DEFERRED') {
      if (latestReason === 'QUIET_HOURS_ACTIVE' && linkedOpp.nextEvaluationAt) {
        return {
          text: `Since your quiet hours are active right now, I'll check back on this after ${formatLocalDateTime(linkedOpp.nextEvaluationAt, tz)}.`,
        };
      }
      if (latestReason === 'SCHEDULE_CONFLICT_DEFERRED') {
        return {
          text: "Noted—I'll hold off for now and revisit this later.",
        };
      }
      return {
        text: "Got it—I'll wait for a better moment rather than interrupting right now.",
      };
    }

    if (linkedOpp.status === 'CANCELLED') {
      return {
        text: "Understood—I've cancelled that reminder.",
      };
    }

    if (linkedOpp.status === 'SUPPRESSED') {
      if (
        latestReason === 'CONSENT_WITHDRAWN' ||
        latestReason === 'NOTIFICATIONS_DISABLED'
      ) {
        return {
          text: "Noted. Notifications are currently turned off, so I won't schedule any reminders.",
        };
      }
      if (
        latestReason === 'EXPLICIT_SPACE_REQUESTED' ||
        latestReason === 'OPTIONAL_NUDGES_PAUSED'
      ) {
        return {
          text: "Of course—I'll give you space and pause optional reminders.",
        };
      }
      if (latestReason === 'ACTIVITY_ALREADY_COMPLETED') {
        return {
          text: 'Glad you already got to that—no reminder needed.',
        };
      }
      if (
        latestReason === 'REQUIRES_USER_CONFIRMATION' ||
        latestReason === 'CONTRADICTORY_CONTEXT'
      ) {
        return {
          text: 'Thanks for sharing. Would you like me to set a reminder for this, or keep it just as a note?',
        };
      }
      return {
        text: "Thanks for sharing. I've noted that without scheduling any extra reminders.",
      };
    }
  }

  if (signalsForEvent.some((s) => s.signalType === 'request_for_space')) {
    return {
      text: "Of course. I'll give you space and hold off on optional reminders.",
    };
  }
  if (
    signalsForEvent.some(
      (s) => s.signalType === 'stop_reminders' || s.signalType === 'activity_discontinued',
    )
  ) {
    return {
      text: "Understood. I've updated your preferences and turned off those reminders.",
    };
  }
  if (signalsForEvent.some((s) => s.signalType === 'completed_exercise')) {
    return {
      text: 'Glad you already completed that—no extra reminder needed.',
    };
  }
  if (signalsForEvent.some((s) => s.signalType === 'reported_accomplishment')) {
    return {
      text: "Thank you for sharing that moment. I've noted it gently without adding any pressure.",
    };
  }
  if (signalsForEvent.some((s) => s.signalType === 'continue_thread_intent')) {
    return {
      text: 'Your activity is right where you left it whenever you feel like picking it up.',
    };
  }
  if (signalsForEvent.some((s) => s.signalType === 'safety_sensitive_context')) {
    return {
      text: "Thank you for sharing how things feel right now. ATTUNE won't send automated nudges here—if you need immediate human support, please reach out to a trusted person or local care helpline.",
    };
  }

  return {
    text: 'Thanks for sharing that. Your space stays quiet unless you ask for a reminder.',
  };
}
