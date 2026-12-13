import type { NotificationWindow, QuietHoursConfig } from '../types/models.ts';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function isValidIanaTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(timeZone?: string): string {
  if (timeZone && isValidIanaTimeZone(timeZone)) {
    return timeZone;
  }
  return 'UTC';
}

function getZonedFormatter(timeZone: string): Intl.DateTimeFormat {
  const tz = normalizeTimeZone(timeZone);
  let fmt = formatterCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(tz, fmt);
  }
  return fmt;
}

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
 * Extracts wall-clock date & time components in the specified IANA timezone,
 * handling Daylight Saving Time transitions deterministically via Intl.DateTimeFormat.
 */
export function getZonedDateParts(iso: string, timeZone = 'UTC'): ZonedDateParts {
  const ms = parseIsoMs(iso);
  const fmt = getZonedFormatter(timeZone);
  const parts = fmt.formatToParts(new Date(ms));

  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
    else if (part.type === 'hour') hour = Number(part.value) % 24;
    else if (part.type === 'minute') minute = Number(part.value);
    else if (part.type === 'second') second = Number(part.value);
  }

  return { year, month, day, hour, minute, second };
}

export function getClockMinutesOfDay(iso: string, timeZone = 'UTC'): number {
  const parts = getZonedDateParts(iso, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function getZonedDateKey(iso: string, timeZone = 'UTC'): string {
  const p = getZonedDateParts(iso, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function isSameCalendarDay(isoA: string, isoB: string, timeZone = 'UTC'): boolean {
  return getZonedDateKey(isoA, timeZone) === getZonedDateKey(isoB, timeZone);
}

/**
 * Checks whether a UTC ISO timestamp falls inside quiet hours in the user's IANA timezone,
 * correctly handling windows that cross midnight (e.g., 22:00 -> 07:00) as well as same-day windows.
 */
export function isWithinQuietHours(
  iso: string,
  quietHours: QuietHoursConfig,
  timeZone = 'UTC',
): boolean {
  if (!quietHours.enabled) {
    return false;
  }

  const currentMinutes = getClockMinutesOfDay(iso, timeZone);
  const startMinutes = quietHours.startHour * 60 + quietHours.startMinute;
  const endMinutes = quietHours.endHour * 60 + quietHours.endMinute;

  if (startMinutes === endMinutes) {
    return false;
  }

  if (startMinutes < endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

/**
 * Computes the next UTC ISO timestamp at or after `fromIso` when quiet hours end
 * in `timeZone`, accounting for DST spring-forward/fall-back offset shifts.
 * Adds a 5-minute buffer past quietHours end to avoid boundary jitter.
 */
export function nextQuietHoursEndIso(
  fromIso: string,
  quietHours: QuietHoursConfig,
  timeZone = 'UTC',
): string {
  if (!isWithinQuietHours(fromIso, quietHours, timeZone)) {
    return fromIso;
  }

  const currentMinutes = getClockMinutesOfDay(fromIso, timeZone);
  const endMinutes = quietHours.endHour * 60 + quietHours.endMinute;
  const targetMinutes = (endMinutes + 5) % (24 * 60);

  let deltaMinutes = targetMinutes - currentMinutes;
  if (deltaMinutes <= 0) {
    deltaMinutes += 24 * 60;
  }

  let candidateIso = addMinutesIso(fromIso, deltaMinutes);

  // Refine up to 2 iterations for DST transitions where UTC elapsed != local clock elapsed
  for (let i = 0; i < 2; i++) {
    const actualMinutes = getClockMinutesOfDay(candidateIso, timeZone);
    let diff = targetMinutes - actualMinutes;
    if (diff > 720) diff -= 1440;
    if (diff < -720) diff += 1440;
    if (diff === 0) break;
    candidateIso = addMinutesIso(candidateIso, diff);
  }

  // Safety guard: ensure candidate is strictly after fromIso and outside quiet hours
  while (
    parseIsoMs(candidateIso) <= parseIsoMs(fromIso) ||
    isWithinQuietHours(candidateIso, quietHours, timeZone)
  ) {
    candidateIso = addMinutesIso(candidateIso, 15);
  }

  return candidateIso;
}

export function isWithinNotificationWindow(
  iso: string,
  window: NotificationWindow,
  timeZone = 'UTC',
): boolean {
  const minutes = getClockMinutesOfDay(iso, timeZone);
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
  timeZone = 'UTC',
): boolean {
  if (windows.length === 0) {
    return true;
  }
  return windows.some((w) => isWithinNotificationWindow(iso, w, timeZone));
}

/**
 * Finds the earliest UTC ISO timestamp >= `earliestIso` and < `expiresIso`
 * that is outside quiet hours and (when possible) inside one of the user's
 * preferred windows in their IANA timezone.
 */
export function findNextEligibleSlot(
  earliestIso: string,
  expiresIso: string,
  quietHours: QuietHoursConfig,
  preferredWindows: readonly NotificationWindow[],
  timeZone = 'UTC',
): { slotIso: string | null; matchedPreferredWindow: boolean } {
  const expiresMs = parseIsoMs(expiresIso);
  let candidateIso = earliestIso;

  if (isWithinQuietHours(candidateIso, quietHours, timeZone)) {
    candidateIso = nextQuietHoursEndIso(candidateIso, quietHours, timeZone);
  }

  if (parseIsoMs(candidateIso) >= expiresMs) {
    return { slotIso: null, matchedPreferredWindow: false };
  }

  if (
    preferredWindows.length === 0 ||
    isWithinAnyPreferredWindow(candidateIso, preferredWindows, timeZone)
  ) {
    return { slotIso: candidateIso, matchedPreferredWindow: true };
  }

  // Step forward in 15-minute increments up to 48 hours (or expiresIso) to find a preferred window outside quiet hours.
  const maxProbeMs = Math.min(expiresMs, parseIsoMs(candidateIso) + 48 * MS_PER_HOUR);
  let probeMs = parseIsoMs(candidateIso);
  while (probeMs < maxProbeMs) {
    const probeIso = new Date(probeMs).toISOString();
    if (
      !isWithinQuietHours(probeIso, quietHours, timeZone) &&
      isWithinAnyPreferredWindow(probeIso, preferredWindows, timeZone)
    ) {
      return { slotIso: probeIso, matchedPreferredWindow: true };
    }
    probeMs += 15 * MS_PER_MINUTE;
  }

  return { slotIso: candidateIso, matchedPreferredWindow: false };
}

/**
 * Resolves a semantic timing hint (e.g., "tomorrow evening", "tomorrow morning", "evening", "tonight")
 * into an earliest UTC ISO timestamp anchored in the user's IANA timezone.
 */
export function resolveTimingHintToEarliestIso(
  timingHint: string | null | undefined,
  referenceIso: string,
  timeZone = 'UTC',
): string {
  if (!timingHint) {
    return referenceIso;
  }
  const lower = timingHint.toLowerCase();
  const isTomorrow = /\b(tomorrow|next day)\b/.test(lower);

  let targetHour: number | null = null;
  if (/\bmorning\b/.test(lower)) targetHour = 9;
  else if (/\bafternoon\b/.test(lower)) targetHour = 14;
  else if (/\b(evening|tonight|night)\b/.test(lower)) targetHour = 18;

  if (targetHour === null && !isTomorrow) {
    return referenceIso;
  }

  const baseIso = isTomorrow ? addHoursIso(referenceIso, 24) : referenceIso;
  if (targetHour === null) {
    return baseIso;
  }

  const refDateKey = getZonedDateKey(referenceIso, timeZone);
  const currentMinutes = getClockMinutesOfDay(referenceIso, timeZone);
  const targetMinutes = targetHour * 60;

  // Step forward from referenceIso in 30-min increments up to 48h to hit target local day & hour
  const startMs = parseIsoMs(referenceIso);
  for (let mins = 0; mins <= 48 * 60; mins += 30) {
    const probeIso = new Date(startMs + mins * MS_PER_MINUTE).toISOString();
    const probeDateKey = getZonedDateKey(probeIso, timeZone);
    const probeMins = getClockMinutesOfDay(probeIso, timeZone);

    if (isTomorrow) {
      if (probeDateKey > refDateKey && probeMins >= targetMinutes) {
        return probeIso;
      }
    } else if (probeDateKey === refDateKey && probeMins >= targetMinutes && currentMinutes <= targetMinutes) {
      return probeIso;
    }
  }

  return baseIso;
}
