import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import { dispatchSimulationEvent } from '../src/engine/eventDispatcher.ts';
import { runEvaluationCycle } from '../src/engine/simulationEngine.ts';
import { buildNotificationWhyExplanation } from '../src/utils/notificationWhy.ts';
import {
  addHoursIso,
  getZonedDateParts,
  isWithinAnyPreferredWindow,
  isWithinQuietHours,
  zonedWallClockToIso,
} from '../src/utils/time.ts';

describe('Generalised Delivery Timing, Chronological Simulation & Explainability', () => {
  it('delivers an 8 PM reminder at 8 PM (not midnight) when advancing +6h, protects it from Little Moments, and builds grounded Why explanations', () => {
    const timeZones = ['Asia/Kolkata', 'America/New_York', 'Europe/London'];

    for (const tz of timeZones) {
      const sixPmIso = zonedWallClockToIso(2026, 12, 15, 18, 0, tz);
      let state = createCustomUserState({
        id: `u_delivery_${tz.replace(/[^a-z]/gi, '_')}`,
        displayName: 'Samira',
        timezone: tz,
        nowIso: sixPmIso,
        selectedGoals: ['short reflection'],
        preferredActivities: ['short reflection', 'tic-tac-toe'],
        preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening (6 PM – 9 PM)' }],
        quietHours: { startHour: 22, endHour: 7 },
        notificationConsent: true,
      });

      const submitRes = dispatchSimulationEvent(state, {
        type: 'CONVERSATION_SUBMITTED',
        timestamp: sixPmIso,
        text: 'My afternoons are usually quite hectic, but I like having a few minutes to myself after dinner. Could you remind me to journal today at 8 PM?',
      });
      state = submitRes.state;

      // Advance +6h across 8 PM and into midnight quiet hours (6 PM -> 12 AM)
      const midnightIso = addHoursIso(sixPmIso, 6);
      const advRes = dispatchSimulationEvent(state, {
        type: 'TIME_ADVANCED',
        timestamp: midnightIso,
      });
      state = advRes.state;

      const delivered = state.notificationEvents.filter(
        (n) => n.origin !== 'imported_history',
      );
      const explicitDelivered = delivered.find((n) => n.category === 'requested_reminder');
      expect(explicitDelivered).toBeDefined();
      expect(getZonedDateParts(explicitDelivered!.timestamp, tz)).toMatchObject({
        year: 2026,
        month: 12,
        day: 15,
        hour: 20,
        minute: 0,
      });

      // Little Moments must not have fired at 12 PM or alongside the same-day explicit reminder
      const playDeliveredToday = delivered.find((n) => n.category === 'little_moments');
      expect(playDeliveredToday).toBeUndefined();

      const linkedOpp = state.opportunities.find(
        (o) => o.id === explicitDelivered!.opportunityId,
      );
      const why = buildNotificationWhyExplanation(explicitDelivered!, linkedOpp, state);
      expect(why).not.toMatch(/Checked again before sending/i);
      expect(why).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
      expect(why).toMatch(/8:00 PM/i);
      expect(why).toMatch(/requested/i);
    }
  });

  it('produces identical delivery timestamps, lifecycle outcomes, and analytics across 24x+1h, 4x+6h, and 1x+24h advances', () => {
    const tz = 'Asia/Kolkata';
    const startIso = zonedWallClockToIso(2026, 12, 15, 18, 0, tz);

    const buildInitial = () => {
      const base = createCustomUserState({
        id: 'u_step_consistency',
        displayName: 'Kavya',
        timezone: tz,
        nowIso: startIso,
        selectedGoals: ['short reflection'],
        preferredActivities: ['tic-tac-toe'],
        preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
        quietHours: { startHour: 22, endHour: 7 },
        notificationConsent: true,
      });
      return dispatchSimulationEvent(base, {
        type: 'CONVERSATION_SUBMITTED',
        timestamp: startIso,
        text: 'Could you remind me to journal today at 8 PM?',
      }).state;
    };

    const runSteps = (stepHours: number, count: number) => {
      let s = buildInitial();
      let cur = startIso;
      for (let i = 0; i < count; i++) {
        cur = addHoursIso(cur, stepHours);
        s = dispatchSimulationEvent(s, {
          type: 'TIME_ADVANCED',
          timestamp: cur,
        }).state;
      }
      return s;
    };

    const s1h = runSteps(1, 24);
    const s6h = runSteps(6, 4);
    const s24h = runSteps(24, 1);

    const summarize = (s: ReturnType<typeof buildInitial>) => ({
      delivered: s.notificationEvents.map((n) => ({
        category: n.category,
        timestamp: n.timestamp,
      })),
      statuses: s.opportunities.map((o) => ({
        category: o.category,
        status: o.status,
        deliveredAt: o.deliveredAt ?? null,
      })),
      analytics: computeProductAnalytics(s),
    });

    expect(summarize(s6h)).toEqual(summarize(s1h));
    expect(summarize(s24h)).toEqual(summarize(s1h));
  });

  it('does not treat quiet-hours end (7:05 AM) as immediate send permission for optional nudges; waits for preferred window (6 PM)', () => {
    const tz = 'Asia/Kolkata';
    const midnightIso = zonedWallClockToIso(2026, 12, 15, 0, 0, tz);
    let state = createCustomUserState({
      id: 'u_pref_window',
      displayName: 'Rohan',
      timezone: tz,
      nowIso: midnightIso,
      preferredActivities: ['tic-tac-toe'],
      preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening (6 PM – 9 PM)' }],
      quietHours: { startHour: 22, endHour: 7 },
      notificationConsent: true,
    });

    state = runEvaluationCycle(state, midnightIso);
    // At midnight, quiet hours defer it
    expect(state.notificationEvents).toHaveLength(0);

    // Advance to 12:00 PM (outside quiet hours, but BEFORE 6 PM–9 PM preferred window)
    const noonIso = zonedWallClockToIso(2026, 12, 15, 12, 0, tz);
    state = dispatchSimulationEvent(state, {
      type: 'TIME_ADVANCED',
      timestamp: noonIso,
    }).state;
    expect(state.notificationEvents).toHaveLength(0);

    // Advance to 7:00 PM (inside 6 PM–9 PM preferred window) -> delivers at 6:00 PM!
    const sevenPmIso = zonedWallClockToIso(2026, 12, 15, 19, 0, tz);
    state = dispatchSimulationEvent(state, {
      type: 'TIME_ADVANCED',
      timestamp: sevenPmIso,
    }).state;
    expect(state.notificationEvents).toHaveLength(1);
    const deliveredAt = getZonedDateParts(state.notificationEvents[0].timestamp, tz);
    expect(deliveredAt.hour).toBeGreaterThanOrEqual(18);
    expect(deliveredAt.hour).toBeLessThan(21);
  });

  it('enforces quiet-hours, preferred-window, and explanation invariants across randomized configurations', () => {
    const zones = ['UTC', 'Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
    fc.assert(
      fc.property(
        fc.constantFrom(...zones),
        fc.constantFrom(1, 6, 12, 24),
        fc.integer({ min: 8, max: 19 }),
        (tz, stepHours, reqHour) => {
          const startIso = zonedWallClockToIso(2026, 12, 15, 0, 0, tz);
          let state = createCustomUserState({
            id: 'u_prop_deliv',
            displayName: 'Avery',
            timezone: tz,
            nowIso: startIso,
            preferredActivities: ['tic-tac-toe'],
            preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
            quietHours: { startHour: 22, endHour: 7 },
            notificationConsent: true,
          });
          const label12 = reqHour > 12 ? `${reqHour - 12} PM` : `${reqHour} AM`;
          state = dispatchSimulationEvent(state, {
            type: 'CONVERSATION_SUBMITTED',
            timestamp: startIso,
            text: `Could you remind me to journal today at ${label12}?`,
          }).state;

          const steps = Math.round(24 / stepHours);
          let cur = startIso;
          for (let i = 0; i < steps; i++) {
            cur = addHoursIso(cur, stepHours);
            state = dispatchSimulationEvent(state, {
              type: 'TIME_ADVANCED',
              timestamp: cur,
            }).state;
          }

          for (const notif of state.notificationEvents) {
            expect(isWithinQuietHours(notif.timestamp, state.preferences.quietHours, tz)).toBe(false);
            if (notif.isOptionalNudge) {
              expect(
                isWithinAnyPreferredWindow(notif.timestamp, state.preferences.preferredWindows, tz),
              ).toBe(true);
            }
            const opp = state.opportunities.find((o) => o.id === notif.opportunityId);
            const why = buildNotificationWhyExplanation(notif, opp, state);
            expect(why).not.toMatch(/Checked again before sending/i);
            expect(why).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
          }
        },
      ),
      { numRuns: 20 },
    );
  });
});
