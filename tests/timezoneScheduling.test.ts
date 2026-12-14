import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import {
  runDeliveryRevalidation,
  runEvaluationCycle,
  updateUserTimezone,
} from '../src/engine/simulationEngine.ts';
import {
  getClockMinutesOfDay,
  isSameCalendarDay,
  isWithinQuietHours,
  nextQuietHoursEndIso,
} from '../src/utils/time.ts';

describe('ATTUNE Phase 2 — IANA Timezone-Aware & DST Scheduling', () => {
  const quiet22to07 = {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 7,
    endMinute: 0,
  };

  it('evaluates quiet hours and calendar days in user IANA timezone rather than UTC or host timezone', () => {
    // 2026-12-13T18:30:00.000Z is:
    // - 18:30 UTC (not quiet)
    // - 13:30 America/New_York (EST, UTC-5, not quiet)
    // - 00:00+1 Asia/Kolkata (IST, UTC+5:30 -> Dec 14 00:00, INSIDE 22:00-07:00 quiet hours!)
    const instant = '2026-12-13T18:30:00.000Z';

    expect(isWithinQuietHours(instant, quiet22to07, 'UTC')).toBe(false);
    expect(isWithinQuietHours(instant, quiet22to07, 'America/New_York')).toBe(false);
    expect(isWithinQuietHours(instant, quiet22to07, 'Asia/Kolkata')).toBe(true);

    // Calendar day check in Asia/Kolkata vs UTC
    expect(isSameCalendarDay('2026-12-13T18:00:00.000Z', '2026-12-13T19:00:00.000Z', 'UTC')).toBe(true);
    expect(isSameCalendarDay('2026-12-13T18:00:00.000Z', '2026-12-13T19:00:00.000Z', 'Asia/Kolkata')).toBe(false);
  });

  it('defers or delivers differently for identical UTC timestamps across user timezones', () => {
    const evalUtc = '2026-12-13T18:30:00.000Z';

    // User in America/New_York (13:30 local) -> eligible immediately
    const nyUser = createCustomUserState({
      id: 'u_ny',
      displayName: 'NY User',
      nowIso: '2026-12-10T10:00:00.000Z',
      selectedGoals: ['focus'],
    });
    nyUser.user.timezone = 'America/New_York';
    nyUser.preferences.preferredWindows = [{ startHour: 12, endHour: 16 }];
    const nyOut = runEvaluationCycle(nyUser, evalUtc);
    expect(nyOut.notificationEvents).toHaveLength(1);

    // User in Asia/Kolkata (00:00 local Dec 14) -> inside quiet hours 22:00-07:00 -> DEFERRED!
    const istUser = createCustomUserState({
      id: 'u_ist',
      displayName: 'IST User',
      nowIso: '2026-12-10T10:00:00.000Z',
      selectedGoals: ['focus'],
    });
    istUser.user.timezone = 'Asia/Kolkata';
    istUser.preferences.preferredWindows = [{ startHour: 9, endHour: 18 }];
    const istOut = runEvaluationCycle(istUser, evalUtc);
    expect(istOut.notificationEvents).toHaveLength(0);
    expect(istOut.opportunities[0].status).toBe('DEFERRED');
    // 07:05 IST = 01:35 UTC on Dec 14
    expect(istOut.opportunities[0].scheduledFor).toBeNull();
    expect(istOut.opportunities[0].nextEvaluationAt).toBe('2026-12-14T01:35:00.000Z');
  });

  it('re-evaluates scheduled opportunities cleanly when a user changes timezone', () => {
    // Scheduled at 17:00 UTC (17:00 in UTC, daytime)
    let user = createCustomUserState({
      id: 'u_tz_shift',
      displayName: 'Traveller',
      nowIso: '2026-12-13T10:00:00.000Z',
      selectedGoals: ['focus'],
    });
    user.preferences.preferredWindows = [{ startHour: 16, endHour: 19 }];
    user = runEvaluationCycle(user, '2026-12-13T10:00:00.000Z');
    expect(user.opportunities[0].status).toBe('SCHEDULED');
    expect(user.opportunities[0].scheduledFor).toBe('2026-12-13T16:00:00.000Z');

    // User travels to Asia/Tokyo (UTC+9): 16:00 UTC is 01:00 JST -> inside 22:00-07:00 quiet hours!
    user = updateUserTimezone(user, 'Asia/Tokyo');
    user = runDeliveryRevalidation(user, '2026-12-13T15:30:00.000Z');
    expect(user.opportunities[0].status).toBe('DEFERRED');
    // 07:05 JST Dec 14 = 22:05 UTC Dec 13
    expect(user.opportunities[0].scheduledFor).toBeNull();
    expect(user.opportunities[0].nextEvaluationAt).toBe('2026-12-13T22:05:00.000Z');
  });

  it('handles Daylight Saving Time spring-forward and fall-back transitions accurately in America/New_York', () => {
    // Spring-forward: 2026-03-08, 02:00 EST jumps to 03:00 EDT
    // 2026-03-08T06:30:00.000Z is 01:30 EST
    const springNight = '2026-03-08T06:30:00.000Z';
    const springEnd = nextQuietHoursEndIso(springNight, quiet22to07, 'America/New_York');
    // 07:05 EDT (UTC-4) = 11:05 UTC
    expect(springEnd).toBe('2026-03-08T11:05:00.000Z');
    expect(getClockMinutesOfDay(springEnd, 'America/New_York')).toBe(7 * 60 + 5);
    expect(isWithinQuietHours(springEnd, quiet22to07, 'America/New_York')).toBe(false);

    // Fall-back: 2026-11-01, 02:00 EDT falls back to 01:00 EST
    // 2026-11-01T05:30:00.000Z is 01:30 EDT (first 1:30)
    const fallNight = '2026-11-01T05:30:00.000Z';
    const fallEnd = nextQuietHoursEndIso(fallNight, quiet22to07, 'America/New_York');
    // 07:05 EST (UTC-5) = 12:05 UTC
    expect(fallEnd).toBe('2026-11-01T12:05:00.000Z');
    expect(getClockMinutesOfDay(fallEnd, 'America/New_York')).toBe(7 * 60 + 5);
    expect(isWithinQuietHours(fallEnd, quiet22to07, 'America/New_York')).toBe(false);
  });
});
