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
  requirePreferredWindow = false,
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

  if (requirePreferredWindow && preferredWindows.length > 0) {
    return { slotIso: null, matchedPreferredWindow: false };
  }

  return { slotIso: candidateIso, matchedPreferredWindow: false };
}

/**
 * Resolves a wall-clock date/time in an IANA timezone to a UTC ISO timestamp,
 * converging across DST transitions.
 */
export function zonedWallClockToIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = 'UTC',
): string {
  const tz = normalizeTimeZone(timeZone);
  const targetUtcAsLocal = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guessMs = targetUtcAsLocal;

  for (let i = 0; i < 2; i += 1) {
    const parts = getZonedDateParts(new Date(guessMs).toISOString(), tz);
    const observedUtcAsLocal = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      0,
      0,
    );
    const diffMs = targetUtcAsLocal - observedUtcAsLocal;
    if (diffMs === 0) break;
    guessMs += diffMs;
  }

  return new Date(guessMs).toISOString();
}

export interface TemporalResolution {
  kind: 'exact' | 'approximate_window' | 'ambiguous' | 'past' | 'none';
  targetIso: string | null;
  window: {
    label: string;
    startHour: number;
    endHour: number;
    isApproximate: boolean;
  } | null;
  needsClarification: boolean;
  parsedLabel: string | null;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  couple: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  'forty-five': 45,
  fifty: 50,
  sixty: 60,
};

const WEEKDAY_NAMES: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function parseQuantityToken(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return Number(cleaned);
  }
  return NUMBER_WORDS[cleaned] ?? null;
}

function addLocalCalendarDays(
  parts: ZonedDateParts,
  daysToAdd: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + daysToAdd));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Generalized natural-language temporal resolver anchored to the user's simulated
 * local date/time in their IANA timezone.
 */
export function resolveTemporalExpression(
  timingHint: string | null | undefined,
  referenceIso: string,
  timeZone = 'UTC',
  preferredWindows: readonly NotificationWindow[] = [],
): TemporalResolution {
  if (!timingHint || !timingHint.trim()) {
    return {
      kind: 'none',
      targetIso: null,
      window: null,
      needsClarification: false,
      parsedLabel: null,
    };
  }

  const tz = normalizeTimeZone(timeZone);
  const raw = timingHint.trim();
  const lower = raw.toLowerCase();
  const refMs = parseIsoMs(referenceIso);
  const refParts = getZonedDateParts(referenceIso, tz);

  // 1. Structured delay format (+2h, +30m, +0.5h)
  const structuredDelay = /^\+(\d+(?:\.\d+)?)(h|m)$/i.exec(lower);
  if (structuredDelay) {
    const val = Number(structuredDelay[1]);
    const unit = structuredDelay[2].toLowerCase();
    const minutes = unit === 'h' ? Math.round(val * 60) : Math.round(val);
    return {
      kind: 'exact',
      targetIso: addMinutesIso(referenceIso, minutes),
      window: null,
      needsClarification: false,
      parsedLabel: raw,
    };
  }

  // 2. Relative durations ("in two hours", "in 30 minutes", "in half an hour")
  if (/\bin\s+(?:half\s+an?\s+hour|30\s+min(?:ute)?s?)\b/i.test(lower)) {
    return {
      kind: 'exact',
      targetIso: addMinutesIso(referenceIso, 30),
      window: null,
      needsClarification: false,
      parsedLabel: raw,
    };
  }
  const relMatch =
    /\bin\s+(?:a\s+couple\s+(?:of\s+)?|an?\s+)?([a-z0-9-]+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)\b/i.exec(
      lower,
    );
  if (relMatch) {
    const qty = /\ba\s+couple\b/i.test(relMatch[0])
      ? 2
      : /\ban?\s+hour\b/i.test(relMatch[0])
        ? 1
        : parseQuantityToken(relMatch[1]);
    if (qty !== null && qty > 0) {
      const isHours = /^h/i.test(relMatch[2]);
      const mins = isHours ? Math.round(qty * 60) : Math.round(qty);
      return {
        kind: 'exact',
        targetIso: addMinutesIso(referenceIso, mins),
        window: null,
        needsClarification: false,
        parsedLabel: raw,
      };
    }
  }

  // 3. Ambiguous / unspecific expressions requiring clarification
  if (
    /\b(later|sometime|soon|eventually|when i'?m free|whenever|in a while|not sure)\b/i.test(lower) &&
    !/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)|morning|afternoon|evening|tonight|night|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|after work)\b/i.test(
      lower,
    )
  ) {
    return {
      kind: 'ambiguous',
      targetIso: null,
      window: null,
      needsClarification: true,
      parsedLabel: raw,
    };
  }

  // 4. Determine day offset (today, tomorrow, weekday)
  let dayOffset: number | null = null;
  let explicitToday = false;
  if (/\b(today|tonight|this morning|this afternoon|this evening)\b/i.test(lower)) {
    dayOffset = 0;
    explicitToday = /\btoday\b/i.test(lower);
  } else if (/\b(tomorrow|next day)\b/i.test(lower)) {
    dayOffset = 1;
  } else {
    const weekdayMatch =
      /\b(next\s+|this\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(
        lower,
      );
    if (weekdayMatch) {
      const modifier = (weekdayMatch[1] ?? '').trim().toLowerCase();
      const targetDow = WEEKDAY_NAMES[weekdayMatch[2].toLowerCase()];
      const currentDow = new Date(
        Date.UTC(refParts.year, refParts.month - 1, refParts.day),
      ).getUTCDay();
      let delta = (targetDow - currentDow + 7) % 7;
      if (modifier === 'next' && delta === 0) {
        delta = 7;
      } else if (modifier === 'next' && targetDow > currentDow) {
        // e.g. on Sunday saying "next Monday" vs "this Monday" -> upcoming Monday if <= 7 days, or +7 if already later in week
        delta = targetDow - currentDow;
      }
      dayOffset = delta;
    }
  }

  // 5. Explicit clock time (e.g. "7 PM", "7:30 pm", "19:00", "9 AM")
  const clock12Match = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(lower);
  const clock24Match = !clock12Match ? /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(lower) : null;

  if (clock12Match || clock24Match) {
    let hour24 = 0;
    let minute = 0;
    if (clock12Match) {
      const rawHour = Number(clock12Match[1]);
      minute = clock12Match[2] ? Number(clock12Match[2]) : 0;
      const meridiem = clock12Match[3].toLowerCase();
      if (rawHour < 1 || rawHour > 12 || minute > 59) {
        return {
          kind: 'ambiguous',
          targetIso: null,
          window: null,
          needsClarification: true,
          parsedLabel: raw,
        };
      }
      hour24 = rawHour % 12;
      if (meridiem === 'pm') hour24 += 12;
    } else if (clock24Match) {
      hour24 = Number(clock24Match[1]);
      minute = Number(clock24Match[2]);
    }

    const effectiveOffset = dayOffset ?? 0;
    const targetDate = addLocalCalendarDays(refParts, effectiveOffset);
    const targetIso = zonedWallClockToIso(
      targetDate.year,
      targetDate.month,
      targetDate.day,
      hour24,
      minute,
      tz,
    );

    if (parseIsoMs(targetIso) < refMs) {
      return {
        kind: 'past',
        targetIso,
        window: null,
        needsClarification: true,
        parsedLabel: explicitToday ? `${raw}` : `${raw} (already passed today)`,
      };
    }

    return {
      kind: 'exact',
      targetIso,
      window: null,
      needsClarification: false,
      parsedLabel: raw,
    };
  }

  // 6. "after work" — only resolvable if user availability / evening preference is known
  if (/\bafter work\b/i.test(lower)) {
    const afterWorkWindow = preferredWindows.find((w) => w.startHour >= 17);
    if (!afterWorkWindow) {
      return {
        kind: 'ambiguous',
        targetIso: null,
        window: null,
        needsClarification: true,
        parsedLabel: 'after work',
      };
    }
    const effectiveOffset =
      dayOffset ??
      (refParts.hour < afterWorkWindow.endHour ? 0 : 1);
    const targetDate = addLocalCalendarDays(refParts, effectiveOffset);
    let targetIso = zonedWallClockToIso(
      targetDate.year,
      targetDate.month,
      targetDate.day,
      afterWorkWindow.startHour,
      0,
      tz,
    );
    if (parseIsoMs(targetIso) < refMs && effectiveOffset === 0) {
      targetIso = referenceIso;
    }
    return {
      kind: 'approximate_window',
      targetIso,
      window: {
        label: afterWorkWindow.label || 'after work',
        startHour: afterWorkWindow.startHour,
        endHour: afterWorkWindow.endHour,
        isApproximate: true,
      },
      needsClarification: false,
      parsedLabel: raw,
    };
  }

  // 7. Named day periods ("morning", "afternoon", "evening", "tonight", "night")
  let period: { label: string; startHour: number; endHour: number } | null = null;
  if (/\bmorning\b/i.test(lower)) {
    period = { label: 'morning', startHour: 9, endHour: 12 };
  } else if (/\bafternoon\b/i.test(lower)) {
    period = { label: 'afternoon', startHour: 14, endHour: 17 };
  } else if (/\b(evening|tonight)\b/i.test(lower)) {
    period = { label: 'evening', startHour: 18, endHour: 21 };
  } else if (/\bnight\b/i.test(lower)) {
    period = { label: 'night', startHour: 20, endHour: 22 };
  }

  if (period) {
    let effectiveOffset = dayOffset;
    if (effectiveOffset === null) {
      effectiveOffset = refParts.hour < period.endHour ? 0 : 1;
    }
    const targetDate = addLocalCalendarDays(refParts, effectiveOffset);
    let targetIso = zonedWallClockToIso(
      targetDate.year,
      targetDate.month,
      targetDate.day,
      period.startHour,
      0,
      tz,
    );
    if (parseIsoMs(targetIso) < refMs) {
      if (effectiveOffset === 0 && refParts.hour < period.endHour) {
        targetIso = referenceIso;
      } else if (dayOffset === 0) {
        return {
          kind: 'past',
          targetIso,
          window: { ...period, isApproximate: true },
          needsClarification: true,
          parsedLabel: raw,
        };
      }
    }
    return {
      kind: 'approximate_window',
      targetIso,
      window: { ...period, isApproximate: true },
      needsClarification: false,
      parsedLabel: raw,
    };
  }

  // 8. Tomorrow / weekday without period -> approximate daytime window (9 AM - 6 PM)
  if (dayOffset !== null) {
    const targetDate = addLocalCalendarDays(refParts, dayOffset);
    let targetIso = zonedWallClockToIso(
      targetDate.year,
      targetDate.month,
      targetDate.day,
      9,
      0,
      tz,
    );
    if (parseIsoMs(targetIso) < refMs && dayOffset === 0) {
      targetIso = referenceIso;
    }
    return {
      kind: 'approximate_window',
      targetIso,
      window: { label: raw, startHour: 9, endHour: 18, isApproximate: true },
      needsClarification: false,
      parsedLabel: raw,
    };
  }

  return {
    kind: 'ambiguous',
    targetIso: null,
    window: null,
    needsClarification: true,
    parsedLabel: raw,
  };
}

/**
 * Resolves a semantic timing hint (e.g., "today at 7 PM", "tomorrow evening", "in two hours")
 * into an earliest UTC ISO timestamp anchored in the user's IANA timezone.
 */
export function resolveTimingHintToEarliestIso(
  timingHint: string | null | undefined,
  referenceIso: string,
  timeZone = 'UTC',
  preferredWindows: readonly NotificationWindow[] = [],
): string {
  const res = resolveTemporalExpression(timingHint, referenceIso, timeZone, preferredWindows);
  return res.targetIso ?? referenceIso;
}
