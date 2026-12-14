import type {
  NotificationEvent,
  SimulationState,
  SupportOpportunity,
} from '../types/models.ts';
import { getZonedDateParts, isWithinNotificationWindow, normalizeTimeZone } from './time.ts';

function formatClockTime(iso: string, timeZone: string): string {
  const tz = normalizeTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    const parts = getZonedDateParts(iso, tz);
    const h = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
    const suffix = parts.hour >= 12 ? 'PM' : 'AM';
    return `${h}:${String(parts.minute).padStart(2, '0')} ${suffix}`;
  }
}

function formatHourRangeLabel(startHour: number, endHour: number): string {
  const fmt = (h: number): string => {
    const mod = ((h % 24) + 24) % 24;
    if (mod === 0) return '12 AM';
    if (mod < 12) return `${mod} AM`;
    if (mod === 12) return '12 PM';
    return `${mod - 12} PM`;
  };
  return `${fmt(startHour)}–${fmt(endHour)}`;
}

/**
 * Generates a concise, grounded human-readable explanation for "Why this reminder?"
 * in My Space > Inbox without exposing raw timestamps, reason codes, scores, or private text.
 */
export function buildNotificationWhyExplanation(
  notif: NotificationEvent,
  linkedOpp: SupportOpportunity | undefined,
  state: SimulationState,
): string {
  const tz = normalizeTimeZone(state.user.timezone);
  const rawTopic = (linkedOpp?.activityHint ?? linkedOpp?.associatedGoal ?? '').trim();
  const topic =
    rawTopic && rawTopic.toLowerCase() !== 'your focus' ? rawTopic : null;

  let selectionSentence: string;
  switch (notif.category) {
    case 'requested_reminder':
      selectionSentence = topic
        ? `You asked for a reminder about ${topic}.`
        : 'You asked for this reminder.';
      break;
    case 'little_moments':
      selectionSentence = topic
        ? `Based on your interest in ${topic}.`
        : 'Based on your interest in Little Moments play breaks.';
      break;
    case 'open_thread':
      selectionSentence = topic
        ? `You paused ${topic} earlier and can pick it up whenever you like.`
        : 'You paused an activity earlier and can continue anytime.';
      break;
    case 'small_wins':
      selectionSentence = 'Inspired by a meaningful moment you shared.';
      break;
    case 'essential_care':
      selectionSentence = 'Scheduled support check-in.';
      break;
    case 'goal_checkin':
    case 'gentle_exercise':
    case 'reflection_prompt':
    default:
      selectionSentence = topic
        ? `Selected from your focus on ${topic}.`
        : 'Matched your active wellbeing preferences.';
      break;
  }

  const timeStr = formatClockTime(notif.timestamp, tz);
  const matchedWindow = state.preferences.preferredWindows.find((w) =>
    isWithinNotificationWindow(notif.timestamp, w, tz),
  );

  let timingSentence: string;
  if (!notif.isOptionalNudge && linkedOpp?.requestedFor) {
    timingSentence = `Timed for ${timeStr} as you requested, outside your quiet hours.`;
  } else if (matchedWindow) {
    const windowRange = formatHourRangeLabel(matchedWindow.startHour, matchedWindow.endHour);
    timingSentence = `Delivered at ${timeStr} during your preferred ${windowRange} window, outside quiet hours.`;
  } else {
    timingSentence = `Delivered at ${timeStr}, outside your quiet hours.`;
  }

  return `${selectionSentence} ${timingSentence}`;
}
