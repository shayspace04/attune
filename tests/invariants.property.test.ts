import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { composeNotification, validateNotificationCopy } from '../src/engine/nudgeComposer.ts';
import {
  recordActivityEvent,
  runEvaluationCycle,
  submitConversationEvent,
  updateUserConsent,
  updateUserPreferences,
} from '../src/engine/simulationEngine.ts';
import { containsProtectedInformation } from '../src/utils/privacyGuard.ts';
import { isWithinQuietHours } from '../src/utils/time.ts';

describe('ATTUNE Phase 1 — Property-Based Policy Invariants', () => {
  it('Invariant A: Withdrawn consent or disabled notifications NEVER deliver any notification', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('sleep wind-down', 'focus', 'reduce stress'), { minLength: 0, maxLength: 3 }),
        fc.array(fc.constantFrom('box breathing', 'journaling', 'grounding'), { minLength: 0, maxLength: 3 }),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 0, max: 23 }),
        (goals, activities, notificationConsent, notificationsEnabled, hour) => {
          // Only test states where at least one permission flag is false
          if (notificationConsent && notificationsEnabled) {
            return;
          }
          const iso = `2026-12-13T${String(hour).padStart(2, '0')}:15:00.000Z`;
          let state = createCustomUserState({
            id: 'prop_user_consent',
            displayName: 'Prop User',
            nowIso: '2026-12-10T08:00:00.000Z',
            selectedGoals: goals,
            preferredActivities: activities,
            notificationConsent,
            notificationsEnabled,
          });
          state = submitConversationEvent(state, {
            id: 'conv_prop_1',
            userId: state.user.id,
            submitted: true,
            timestamp: iso,
            text: 'Remind me about my breathing exercise please.',
            requestedReminderCategory: 'requested_reminder',
          });

          const out = runEvaluationCycle(state, iso);
          expect(out.notificationEvents).toHaveLength(0);
          expect(out.opportunities.some((o) => o.status === 'DELIVERED')).toBe(false);
        },
      ),
      { numRuns: 50 },
    );
  });

  it('Invariant B: Quiet hours active at evaluation time NEVER immediately deliver a notification', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 23 }),
        (startHour, endHour, evalHour) => {
          if (startHour === endHour) {
            return;
          }
          const quietHours = {
            enabled: true,
            startHour,
            startMinute: 0,
            endHour,
            endMinute: 0,
          };
          const evalIso = `2026-12-13T${String(evalHour).padStart(2, '0')}:30:00.000Z`;
          if (!isWithinQuietHours(evalIso, quietHours)) {
            return;
          }

          let state = createCustomUserState({
            id: 'prop_qh',
            displayName: 'Prop QH',
            nowIso: '2026-12-10T08:00:00.000Z',
            selectedGoals: ['sleep wind-down'],
            preferredActivities: ['box breathing'],
          });
          state = updateUserPreferences(state, { quietHours });
          const out = runEvaluationCycle(state, evalIso);
          expect(out.notificationEvents).toHaveLength(0);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('Invariant C: Arbitrary event sequences preserve privacy boundary & safe lock-screen copy', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 5, maxLength: 80 }),
        fc.boolean(),
        fc.boolean(),
        (randomText, paused, completed) => {
          const t0 = '2026-12-13T14:00:00.000Z';
          let state = createCustomUserState({
            id: 'prop_seq',
            displayName: 'Prop Seq',
            nowIso: '2026-12-10T08:00:00.000Z',
            selectedGoals: ['sleep wind-down'],
            preferredActivities: ['box breathing'],
          });
          state = updateUserConsent(state, { optionalNudgesPaused: paused }, t0);
          state = submitConversationEvent(state, {
            id: 'conv_rand',
            userId: state.user.id,
            submitted: true,
            timestamp: '2026-12-13T13:30:00.000Z',
            text: randomText,
          });
          if (completed) {
            state = recordActivityEvent(state, {
              id: 'act_rand',
              userId: state.user.id,
              type: 'exercise_completed',
              timestamp: '2026-12-13T13:50:00.000Z',
              activityName: 'box breathing',
              associatedGoal: 'sleep wind-down',
            });
          }

          const out = runEvaluationCycle(state, t0);
          expect(containsProtectedInformation(out)).toHaveLength(0);
          if (paused) {
            expect(out.notificationEvents).toHaveLength(0);
          }
          for (const opp of out.opportunities) {
            const composed = composeNotification(opp);
            const check = validateNotificationCopy(composed.title, composed.body, [randomText]);
            expect(check.valid).toBe(true);
          }
        },
      ),
      { numRuns: 50 },
    );
  });
});
