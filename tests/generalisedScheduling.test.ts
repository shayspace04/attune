import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import {
  recordActivityEvent,
  runDeliveryRevalidation,
  runEvaluationCycle,
  submitConversationEvent,
} from '../src/engine/simulationEngine.ts';
import { buildTalkResponse } from '../src/utils/talkResponse.ts';
import {
  getZonedDateParts,
  resolveTemporalExpression,
  zonedWallClockToIso,
} from '../src/utils/time.ts';

describe('Generalised Scheduling, Context Reconciliation & Consumer Responses', () => {
  it('resolves natural-language temporal expressions in user local IANA timezone without hardcoding', () => {
    const tz = 'Asia/Kolkata';
    // 2026-12-15 00:00 IST = 2026-12-14T18:30:00.000Z (Tuesday Dec 15 in IST!)
    const midnightIstIso = zonedWallClockToIso(2026, 12, 15, 0, 0, tz);
    const eveningWindow = [{ startHour: 18, endHour: 21, label: 'Evening' }];

    const today7pm = resolveTemporalExpression('today at 7 PM', midnightIstIso, tz, eveningWindow);
    expect(today7pm.kind).toBe('exact');
    expect(today7pm.needsClarification).toBe(false);
    const parts7pm = getZonedDateParts(today7pm.targetIso!, tz);
    expect(parts7pm).toMatchObject({ year: 2026, month: 12, day: 15, hour: 19, minute: 0 });

    const tomorrow9am = resolveTemporalExpression('tomorrow at 9 AM', midnightIstIso, tz);
    expect(tomorrow9am.kind).toBe('exact');
    const parts9am = getZonedDateParts(tomorrow9am.targetIso!, tz);
    expect(parts9am).toMatchObject({ year: 2026, month: 12, day: 16, hour: 9, minute: 0 });

    const in2h = resolveTemporalExpression('in two hours', midnightIstIso, tz);
    expect(in2h.kind).toBe('exact');
    expect(getZonedDateParts(in2h.targetIso!, tz)).toMatchObject({ hour: 2, minute: 0 });

    const in30m = resolveTemporalExpression('in thirty minutes', midnightIstIso, tz);
    expect(in30m.kind).toBe('exact');
    expect(getZonedDateParts(in30m.targetIso!, tz)).toMatchObject({ hour: 0, minute: 30 });

    const tonight = resolveTemporalExpression('tonight', midnightIstIso, tz);
    expect(tonight.kind).toBe('approximate_window');
    expect(tonight.window).toMatchObject({ startHour: 18, endHour: 21, isApproximate: true });

    const tomorrowEve = resolveTemporalExpression('tomorrow evening', midnightIstIso, tz);
    expect(tomorrowEve.kind).toBe('approximate_window');
    expect(getZonedDateParts(tomorrowEve.targetIso!, tz)).toMatchObject({
      year: 2026,
      month: 12,
      day: 16,
      hour: 18,
    });

    const fridayAfternoon = resolveTemporalExpression('Friday afternoon', midnightIstIso, tz);
    expect(fridayAfternoon.kind).toBe('approximate_window');
    // Dec 15 2026 is Tuesday -> Friday is Dec 18
    expect(getZonedDateParts(fridayAfternoon.targetIso!, tz)).toMatchObject({
      year: 2026,
      month: 12,
      day: 18,
      hour: 14,
    });

    const nextMondayMorning = resolveTemporalExpression('next Monday morning', midnightIstIso, tz);
    expect(nextMondayMorning.kind).toBe('approximate_window');
    // Dec 15 2026 is Tuesday -> next Monday is Dec 21
    expect(getZonedDateParts(nextMondayMorning.targetIso!, tz)).toMatchObject({
      year: 2026,
      month: 12,
      day: 21,
      hour: 9,
    });

    const afterWorkKnown = resolveTemporalExpression('after work', midnightIstIso, tz, eveningWindow);
    expect(afterWorkKnown.kind).toBe('approximate_window');
    expect(afterWorkKnown.needsClarification).toBe(false);

    const afterWorkUnknown = resolveTemporalExpression('after work', midnightIstIso, tz, [
      { startHour: 9, endHour: 12, label: 'Morning' },
    ]);
    expect(afterWorkUnknown.kind).toBe('ambiguous');
    expect(afterWorkUnknown.needsClarification).toBe(true);
  });

  it('schedules a 7 PM reminder requested at midnight during quiet hours without rewriting to 7:05 AM or duplicating candidates', () => {
    const timeZones = [
      'Asia/Kolkata',
      'America/New_York',
      'Europe/London',
      'UTC',
      'Asia/Tokyo',
      'Australia/Sydney',
    ];

    for (const tz of timeZones) {
      const midnightIso = zonedWallClockToIso(2026, 12, 15, 0, 0, tz);
      let state = createCustomUserState({
        id: `u_sched_${tz.replace(/[^a-z]/gi, '_')}`,
        displayName: 'Alex',
        timezone: tz,
        nowIso: midnightIso,
        notificationConsent: true,
        preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
        quietHours: { startHour: 22, endHour: 7 },
      });

      state = submitConversationEvent(state, {
        id: `conv_req_${tz}`,
        userId: state.user.id,
        timestamp: midnightIso,
        text: "I've been having quite busy days lately. I enjoy journaling when things settle down in the evening. Could you remind me to do a short reflection today at 7 PM?",
        submitted: true,
      });
      state = runEvaluationCycle(state, midnightIso);

      const activeOpps = state.opportunities.filter(
        (o) => o.status === 'SCHEDULED' || o.status === 'DEFERRED',
      );
      expect(activeOpps).toHaveLength(1);
      const opp = activeOpps[0];
      expect(opp.category).toBe('requested_reminder');
      expect(opp.status).toBe('SCHEDULED');
      expect(opp.scheduledFor).not.toBeNull();
      expect(opp.requestedFor).toBe(opp.scheduledFor);
      expect(opp.nextEvaluationAt).toBeNull();

      const scheduledLocal = getZonedDateParts(opp.scheduledFor!, tz);
      expect(scheduledLocal).toMatchObject({
        year: 2026,
        month: 12,
        day: 15,
        hour: 19,
        minute: 0,
      });

      const talkResp = buildTalkResponse(state, `conv_req_${tz}`);
      expect(talkResp.text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
      expect(talkResp.text).not.toMatch(/deferring until|Quiet hours active in/i);
      expect(talkResp.text).toMatch(/7:00 PM/i);
    }
  });

  it('asks for clarification instead of silently substituting times for quiet-hours conflicts, past times, or ambiguous hints', () => {
    const tz = 'America/New_York';
    const afternoonIso = zonedWallClockToIso(2026, 12, 15, 14, 0, tz);

    // 1. Exact time inside quiet hours (11 PM when quiet hours are 10 PM - 7 AM)
    let sQuiet = createCustomUserState({
      id: 'u_qh_conflict',
      displayName: 'Samira',
      timezone: tz,
      nowIso: afternoonIso,
      notificationConsent: true,
      quietHours: { startHour: 22, endHour: 7 },
    });
    sQuiet = submitConversationEvent(sQuiet, {
      id: 'conv_11pm',
      userId: sQuiet.user.id,
      timestamp: afternoonIso,
      text: 'Could you remind me to do box breathing today at 11 PM?',
      submitted: true,
    });
    sQuiet = runEvaluationCycle(sQuiet, afternoonIso);
    expect(sQuiet.opportunities[0].status).toBe('AWAITING_CLARIFICATION');
    expect(sQuiet.opportunities[0].scheduledFor).toBeNull();
    expect(getZonedDateParts(sQuiet.opportunities[0].requestedFor!, tz).hour).toBe(23);
    expect(buildTalkResponse(sQuiet, 'conv_11pm').text).toMatch(/quiet hours/i);

    // 2. Past time (9 AM when it is 2 PM)
    let sPast = createCustomUserState({
      id: 'u_past_time',
      displayName: 'Noah',
      timezone: tz,
      nowIso: afternoonIso,
      notificationConsent: true,
    });
    sPast = submitConversationEvent(sPast, {
      id: 'conv_past',
      userId: sPast.user.id,
      timestamp: afternoonIso,
      text: 'Please remind me to stretch today at 9 AM.',
      submitted: true,
    });
    sPast = runEvaluationCycle(sPast, afternoonIso);
    expect(sPast.opportunities[0].status).toBe('AWAITING_CLARIFICATION');
    expect(sPast.opportunities[0].scheduledFor).toBeNull();
    expect(buildTalkResponse(sPast, 'conv_past').text).toMatch(/already passed/i);

    // 3. Ambiguous timing ("later")
    let sAmbig = createCustomUserState({
      id: 'u_ambig_time',
      displayName: 'Maya',
      timezone: tz,
      nowIso: afternoonIso,
      notificationConsent: true,
    });
    sAmbig = submitConversationEvent(sAmbig, {
      id: 'conv_later',
      userId: sAmbig.user.id,
      timestamp: afternoonIso,
      text: 'Could you remind me to do grounding later?',
      submitted: true,
    });
    sAmbig = runEvaluationCycle(sAmbig, afternoonIso);
    expect(sAmbig.opportunities[0].status).toBe('AWAITING_CLARIFICATION');
    expect(sAmbig.opportunities[0].scheduledFor).toBeNull();
    expect(buildTalkResponse(sAmbig, 'conv_later').text).toMatch(/what time/i);
  });

  it('revalidates before, at, and after requested time and cancels if completed early', () => {
    const tz = 'Europe/London';
    const midnightIso = zonedWallClockToIso(2026, 12, 15, 0, 0, tz);
    const sixPmIso = zonedWallClockToIso(2026, 12, 15, 18, 0, tz);
    const sevenPmIso = zonedWallClockToIso(2026, 12, 15, 19, 0, tz);

    let state = createCustomUserState({
      id: 'u_lifecycle',
      displayName: 'Elena',
      timezone: tz,
      nowIso: midnightIso,
      notificationConsent: true,
      quietHours: { startHour: 22, endHour: 7 },
    });
    state = submitConversationEvent(state, {
      id: 'conv_reflect',
      userId: state.user.id,
      timestamp: midnightIso,
      text: 'Please remind me to do reflection today at 7 PM.',
      submitted: true,
    });
    state = runEvaluationCycle(state, midnightIso);
    expect(state.opportunities[0].status).toBe('SCHEDULED');

    // Before 7 PM -> still scheduled, not delivered
    const beforeOut = runDeliveryRevalidation(state, sixPmIso);
    expect(beforeOut.opportunities[0].status).toBe('SCHEDULED');
    expect(beforeOut.notificationEvents).toHaveLength(0);

    // At 7 PM -> delivered once
    const atOut = runDeliveryRevalidation(beforeOut, sevenPmIso);
    expect(atOut.opportunities[0].status).toBe('DELIVERED');
    expect(atOut.opportunities[0].deliveredAt).toBe(sevenPmIso);
    expect(atOut.notificationEvents).toHaveLength(1);

    // Completing reflection at 6 PM cancels before 7 PM
    const completedBefore = recordActivityEvent(beforeOut, {
      id: 'act_done_early',
      userId: state.user.id,
      timestamp: sixPmIso,
      type: 'exercise_completed',
      activityName: 'reflection',
    });
    const revalAfterComplete = runDeliveryRevalidation(completedBefore, sevenPmIso);
    expect(revalAfterComplete.opportunities[0].status).toBe('CANCELLED');
    expect(revalAfterComplete.notificationEvents).toHaveLength(0);
  });

  it('maintains separation invariants across randomized timezones and clock hours', () => {
    const zones = ['UTC', 'Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
    fc.assert(
      fc.property(
        fc.constantFrom(...zones),
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 7, max: 21 }),
        (tz, reqHour, targetHour) => {
          const reqIso = zonedWallClockToIso(2026, 12, 15, reqHour, 0, tz);
          let state = createCustomUserState({
            id: 'u_prop',
            displayName: 'Jordan',
            timezone: tz,
            nowIso: reqIso,
            notificationConsent: true,
            quietHours: { startHour: 22, endHour: 7 },
          });
          const label12 =
            targetHour === 12
              ? '12 PM'
              : targetHour > 12
                ? `${targetHour - 12} PM`
                : `${targetHour} AM`;
          state = submitConversationEvent(state, {
            id: 'conv_prop',
            userId: state.user.id,
            timestamp: reqIso,
            text: `Could you remind me to do box breathing today at ${label12}?`,
            submitted: true,
          });
          state = runEvaluationCycle(state, reqIso);

          for (const opp of state.opportunities) {
            if (opp.status === 'DEFERRED' || opp.status === 'AWAITING_CLARIFICATION') {
              expect(opp.scheduledFor).toBeNull();
            }
          }
          const resp = buildTalkResponse(state, 'conv_prop');
          expect(resp.text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
        },
      ),
      { numRuns: 25 },
    );
  });
});
