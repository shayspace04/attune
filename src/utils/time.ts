import type { NotificationWindow, QuietHoursConfig } from '../types/models.ts';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export function parseIsoMs(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid ISO timestamp: "${iso}"`);
  }
  return ms;
}

export function addHoursIso(iso: string, hours: number): string {
  return new Date(parseIsoMs(iso) + hours * MS_PER_HOUR).toISOString();
}

export function addMinutesIso(iso: string, minutes: number): string {
  return new Date(parseIsoMs(iso) + minutes * MS_PER_MINUTE).toISOString();
}

export function hoursBetween(earlierIso: string, laterIso: string): number {
  return (parseIsoMs(laterIso) - parseIsoMs(earlierIso)) / MS_PER_HOUR;
}

export function daysBetween(earlierIso: string, laterIso: string): number {
  return (parseIsoMs(laterIso) - parseIsoMs(earlierIso)) / MS_PER_DAY;
}

/**
 * Extracts local-style hour and minute from an ISO string.
 * When an explicit offset like +05:30 or Z is present, evaluates in UTC unless offset is parsed;
 * to keep tests and simulation completely deterministic across host timezones,
 * we evaluate wall-clock hours in UTC when ending with 'Z', or parse explicit offset if present.
 */
export function getClockMinutesOfDay(iso: string): number {
  // Parse explicit offset if provided (e.g. 2026-12-13T23:30:00+05:30)
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  if (match) {
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return h * 60 + m;
    }
  }
  const date = new Date(parseIsoMs(iso));
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function isSameCalendarDay(isoA: string, isoB: string): boolean {
  const dateA = isoA.slice(0, 10);
  const dateB = isoB.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateA) && /^\d{4}-\d{2}-\d{2}$/.test(dateB)) {
    return dateA === dateB;
  }
  return new Date(parseIsoMs(isoA)).toISOString().slice(0, 10) ===
    new Date(parseIsoMs(isoB)).toISOString().slice(0, 10);
}

/**
 * Checks whether a timestamp falls inside quiet hours, correctly handling
 * windows that cross midnight (e.g., 22:00 -> 07:00) as well as same-day windows (e.g., 13:00 -> 15:00).
 */
export function isWithinQuietHours(iso: string, quietHours: QuietHoursConfig): boolean {
  if (!quietHours.enabled) {
    return false;
  }

  const currentMinutes = getClockMinutesOfDay(iso);
  const startMinutes = quietHours.startHour * 60 + quietHours.startMinute;
  const endMinutes = quietHours.endHour * 60 + quietHours.endMinute;

  if (startMinutes === endMinutes) {
    return false;
  }

  if (startMinutes < endMinutes) {
    // Same-day window, e.g. 13:00 -> 15:00
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  // Midnight-crossing window, e.g. 22:00 -> 07:00
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

/**
 * Computes the next timestamp at or after `fromIso` when quiet hours are no longer active.
 * Adds a 5-minute buffer after quietHours end to avoid boundary jitter.
 */
export function nextQuietHoursEndIso(fromIso: string, quietHours: QuietHoursConfig): string {
  if (!isWithinQuietHours(fromIso, quietHours)) {
    return fromIso;
  }

  const currentMinutes = getClockMinutesOfDay(fromIso);
  const endMinutes = quietHours.endHour * 60 + quietHours.endMinute;

  let deltaMinutes = endMinutes - currentMinutes;
  if (deltaMinutes <= 0) {
    deltaMinutes += 24 * 60;
  }

  return addMinutesIso(fromIso, deltaMinutes + 5);
}

export function isWithinNotificationWindow(iso: string, window: NotificationWindow): boolean {
  const minutes = getClockMinutesOfDay(iso);
  const start = window.startHour * 60;
  const end = window.endHour * 60;

  if (start === end) {
    return true;
  }
  if (start < end) {
    return minutes >= start && minutes < end;
  }
  return minutes >= start || minutes < end;
}

export function isWithinAnyPreferredWindow(
  iso: string,
  windows: readonly NotificationWindow[],
): boolean {
  if (windows.length === 0) {
    return true;
  }
  return windows.some((w) => isWithinNotificationWindow(iso, w));
}

/**
 * Finds the earliest timestamp >= `earliestIso` and < `expiresIso` that is outside quiet hours
 * and (if possible) inside one of the user's preferred windows.
 */
export function findNextEligibleSlot(
  earliestIso: string,
  expiresIso: string,
  quietHours: QuietHoursConfig,
  preferredWindows: readonly NotificationWindow[],
): { slotIso: string | null; matchedPreferredWindow: boolean } {
  const expiresMs = parseIsoMs(expiresIso);
  let candidateIso = earliestIso;

  if (isWithinQuietHours(candidateIso, quietHours)) {
    candidateIso = nextQuietHoursEndIso(candidateIso, quietHours);
  }

  if (parseIsoMs(candidateIso) >= expiresMs) {
    return { slotIso: null, matchedPreferredWindow: false };
  }

  if (
    preferredWindows.length === 0 ||
    isWithinAnyPreferredWindow(candidateIso, preferredWindows)
  ) {
    return { slotIso: candidateIso, matchedPreferredWindow: true };
  }

  // Step forward in 30-minute increments up to 48 hours (or expiresIso) to find a preferred window outside quiet hours.
  const maxProbeMs = Math.min(expiresMs, parseIsoMs(candidateIso) + 48 * MS_PER_HOUR);
  let probeMs = parseIsoMs(candidateIso);
  while (probeMs < maxProbeMs) {
    const probeIso = new Date(probeMs).toISOString();
    if (
      !isWithinQuietHours(probeIso, quietHours) &&
      isWithinAnyPreferredWindow(probeIso, preferredWindows)
    ) {
      return { slotIso: probeIso, matchedPreferredWindow: true };
    }
    probeMs += 30 * MS_PER_MINUTE;
  }

  // Fall back to earliest non-quiet-hour slot if no preferred window falls before expiration.
  return { slotIso: candidateIso, matchedPreferredWindow: false };
}
