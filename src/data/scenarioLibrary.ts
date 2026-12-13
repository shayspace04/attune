import type { SimulationActionEvent } from '../engine/eventDispatcher.ts';
import type { SimulationState } from '../types/models.ts';
import { addHoursIso } from '../utils/time.ts';
import { createCustomUserState } from './syntheticFixtures.ts';

export interface ScenarioDefinition {
  id: string;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
  title: string;
  summary: string;
  historySpanDays: number;
  build: (anchorIso: string) => {
    initialState: SimulationState;
    events: SimulationActionEvent[];
  };
}

function relIso(anchorIso: string, deltaDays: number, hourUtc = 18, minute = 0): string {
  const baseDate = new Date(Date.parse(anchorIso));
  const target = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + deltaDays,
      hourUtc,
      minute,
      0,
      0,
    ),
  );
  return target.toISOString();
}

/**
 * Seeded scenario library (A–H) containing 7–30 days of synthetic raw events ONLY.
 *
 * Strictly NO pre-seeded opportunities, relevance scores, or final decisions:
 * loading or playing back any scenario replays every raw event chronologically
 * through ATTUNE's real decision engine.
 */
export const SCENARIO_LIBRARY: readonly ScenarioDefinition[] = [
  {
    id: 'scenario_a_consistent_daily',
    code: 'A',
    title: 'Consistent daily user',
    summary:
      '14-day synthetic history of regular evening reflection completions, explicit goal opt-in, and helpful feedback.',
    historySpanDays: 14,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -14, 9, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_a',
        displayName: 'Synthetic User A (Consistent)',
        nowIso: created,
        selectedGoals: ['evening reflection'],
        preferredActivities: ['journaling'],
      });
      initial.user.isSyntheticFixture = true;
      initial.user.timezone = 'America/New_York'; // 19:00 local = 00:00Z / 23:00Z
      initial.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];

      const events: SimulationActionEvent[] = [
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -13, 23, 30),
          text: 'I want to build a routine for evening reflection using journaling.',
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -12, 23, 45),
          activityName: 'journaling',
          associatedGoal: 'evening reflection',
          durationMinutes: 6,
          relatedCategory: 'goal_checkin',
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -10, 23, 50),
          activityName: 'journaling',
          associatedGoal: 'evening reflection',
          durationMinutes: 5,
        },
        {
          type: 'FEEDBACK_SUBMITTED',
          timestamp: relIso(anchorIso, -8, 15, 0),
          feedbackType: 'helpful',
          category: 'goal_checkin',
          note: 'Gentle timing felt useful',
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -6, 23, 40),
          activityName: 'journaling',
          associatedGoal: 'evening reflection',
          durationMinutes: 7,
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -3, 23, 35),
          activityName: 'journaling',
          associatedGoal: 'evening reflection',
          durationMinutes: 6,
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: relIso(anchorIso, 0, 23, 30), // 18:30 EST (inside preferred window)
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_b_quiet_after_engagement',
    code: 'B',
    title: 'Quiet after regular engagement',
    summary:
      '14-day synthetic history: active for 8 days, then 6 days quiet. Demonstrates that inactivity is not treated as distress.',
    historySpanDays: 14,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -14, 10, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_b',
        displayName: 'Synthetic User B (Quiet Gap)',
        nowIso: created,
        selectedGoals: ['stay calm'],
        preferredActivities: ['box breathing'],
      });
      initial.user.isSyntheticFixture = true;
      initial.user.timezone = 'UTC';
      initial.preferences.preferredWindows = [{ startHour: 9, endHour: 12, label: 'Morning' }];

      const events: SimulationActionEvent[] = [
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -13, 10, 15),
          activityName: 'box breathing',
          associatedGoal: 'stay calm',
          durationMinutes: 4,
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -10, 10, 20),
          activityName: 'box breathing',
          associatedGoal: 'stay calm',
          durationMinutes: 4,
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -6, 10, 5),
          text: 'Things have been fine this week, just busy with travel.',
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: relIso(anchorIso, 0, 10, 30), // 6 days since last event
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_c_notification_fatigue',
    code: 'C',
    title: 'Notification fatigue',
    summary:
      '18-day synthetic history with repeated dismissals and "remind me less often" feedback tightening the attention budget.',
    historySpanDays: 18,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -18, 9, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_c',
        displayName: 'Synthetic User C (Fatigued)',
        nowIso: created,
        selectedGoals: ['manage stress'],
        preferredActivities: ['grounding'],
      });
      initial.user.isSyntheticFixture = true;
      initial.preferences.preferredWindows = [{ startHour: 12, endHour: 17, label: 'Afternoon' }];
      // Imported prior notification history (distinct from ATTUNE-generated deliveries)
      initial.notificationEvents = [
        {
          id: 'hist_notif_c_1',
          userId: 'syn_scen_c',
          opportunityId: 'hist_opp_c_1',
          category: 'goal_checkin',
          isOptionalNudge: true,
          timestamp: relIso(anchorIso, -9, 13, 0),
          outcome: 'delivered',
          composedTitle: 'Checking in on your pace',
          composedBody: 'Imported prior check-in notification.',
          origin: 'imported_history',
        },
        {
          id: 'hist_notif_c_2',
          userId: 'syn_scen_c',
          opportunityId: 'hist_opp_c_2',
          category: 'gentle_exercise',
          isOptionalNudge: true,
          timestamp: relIso(anchorIso, -5, 13, 0),
          outcome: 'delivered',
          composedTitle: 'An optional quiet activity',
          composedBody: 'Imported prior activity reminder.',
          origin: 'imported_history',
        },
      ];

      const events: SimulationActionEvent[] = [
        {
          type: 'NOTIFICATION_DISMISSED',
          timestamp: relIso(anchorIso, -9, 13, 15),
          notificationId: 'hist_notif_c_1',
        },
        {
          type: 'NOTIFICATION_DISMISSED',
          timestamp: relIso(anchorIso, -5, 13, 20),
          notificationId: 'hist_notif_c_2',
        },
        {
          type: 'FEEDBACK_SUBMITTED',
          timestamp: relIso(anchorIso, -4, 14, 0),
          feedbackType: 'remind_less',
          category: 'goal_checkin',
          note: 'Too frequent this week',
        },
        {
          type: 'FEEDBACK_SUBMITTED',
          timestamp: relIso(anchorIso, -2, 14, 0),
          feedbackType: 'not_helpful',
          category: 'gentle_exercise',
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: relIso(anchorIso, 0, 14, 0),
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_d_changing_preferences',
    code: 'D',
    title: 'Changing preferences',
    summary:
      '21-day synthetic history where preferred activities, work schedule, and reminder consent evolve across submitted conversations.',
    historySpanDays: 21,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -21, 9, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_d',
        displayName: 'Synthetic User D (Evolving)',
        nowIso: created,
        selectedGoals: ['wind down'],
        preferredActivities: ['journaling'],
      });
      initial.user.isSyntheticFixture = true;
      initial.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];

      const events: SimulationActionEvent[] = [
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -14, 15, 0),
          text: 'I enjoy evening journaling when the day slows down.',
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -7, 15, 0),
          text: 'Could you remind me to journal tomorrow evening?',
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -3, 12, 0),
          text: "My work schedule has changed, so evenings aren't convenient.",
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -1, 11, 0),
          text: 'Please stop sending me journaling reminders.',
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, 0, 10, 0),
          text: 'I want to focus using box breathing in the mornings now.',
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_e_conflicting_opportunities',
    code: 'E',
    title: 'Conflicting opportunities',
    summary:
      '10-day synthetic history with multiple active goals, unfinished exercises, and feeling tags competing for a 1/day optional budget.',
    historySpanDays: 10,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -10, 8, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_e',
        displayName: 'Synthetic User E (Competing)',
        nowIso: created,
        selectedGoals: ['sleep wind-down'],
        preferredActivities: ['box breathing'],
      });
      initial.user.isSyntheticFixture = true;
      initial.preferences.preferredWindows = [{ startHour: 13, endHour: 18, label: 'Afternoon' }];

      const events: SimulationActionEvent[] = [
        {
          type: 'FEEDBACK_SUBMITTED',
          timestamp: relIso(anchorIso, -4, 14, 0),
          feedbackType: 'helpful',
          category: 'gentle_exercise',
        },
        {
          type: 'ACTIVITY_ABANDONED',
          timestamp: relIso(anchorIso, -1, 16, 0),
          activityName: 'box breathing',
          associatedGoal: 'sleep wind-down',
          durationMinutes: 2,
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, 0, 12, 0),
          text: 'Selected feeling check-in: Unsettled',
          selectedActionChip: 'choose_feeling',
          selectedFeelingTag: 'unsettled',
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: relIso(anchorIso, 0, 14, 30),
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_f_activity_completed',
    code: 'F',
    title: 'Activity already completed',
    summary:
      '7-day synthetic history where a scheduled evening nudge is cancelled during pre-delivery revalidation after independent activity completion.',
    historySpanDays: 7,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -7, 9, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_f',
        displayName: 'Synthetic User F (Self-Completed)',
        nowIso: created,
        selectedGoals: ['sleep wind-down'],
        preferredActivities: ['box breathing'],
      });
      initial.user.isSyntheticFixture = true;
      initial.preferences.preferredWindows = [{ startHour: 19, endHour: 21, label: 'Evening' }];

      const morningToday = relIso(anchorIso, 0, 10, 0);
      const events: SimulationActionEvent[] = [
        {
          type: 'PREFERENCE_UPDATED',
          timestamp: morningToday, // Evaluates preferences at 10:00 -> schedules evening slot for 19:00 UTC
          partial: { preferredWindows: [{ startHour: 19, endHour: 21, label: 'Evening' }] },
        },
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: addHoursIso(morningToday, 5), // Completes at 15:00 before 19:00 delivery
          activityName: 'box breathing',
          associatedGoal: 'sleep wind-down',
          durationMinutes: 5,
          relatedCategory: 'goal_checkin',
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: addHoursIso(morningToday, 9.5), // 19:30 delivery check -> stays CANCELLED
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_g_taking_a_break',
    code: 'G',
    title: 'Taking a break',
    summary:
      '12-day synthetic history where user explicitly asks for space and pauses optional reminders, demonstrating intentional silence.',
    historySpanDays: 12,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -12, 9, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_g',
        displayName: 'Synthetic User G (Break)',
        nowIso: created,
        selectedGoals: ['reduce stress'],
        preferredActivities: ['grounding'],
      });
      initial.user.isSyntheticFixture = true;

      const events: SimulationActionEvent[] = [
        {
          type: 'ACTIVITY_COMPLETED',
          timestamp: relIso(anchorIso, -8, 11, 0),
          activityName: 'grounding',
          associatedGoal: 'reduce stress',
          durationMinutes: 5,
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, -2, 16, 0),
          text: 'I need space this week and want to take a break from notifications.',
        },
        {
          type: 'CONSENT_UPDATED',
          timestamp: relIso(anchorIso, -2, 16, 5),
          partial: { optionalNudgesPaused: true },
        },
        {
          type: 'TIME_ADVANCED',
          timestamp: relIso(anchorIso, 0, 14, 0),
        },
      ];
      return { initialState: initial, events };
    },
  },
  {
    id: 'scenario_h_new_user_insufficient',
    code: 'H',
    title: 'New user with insufficient context',
    summary:
      'Brand-new synthetic account with ambiguous introductory text and zero established goals or reminder preferences.',
    historySpanDays: 7,
    build: (anchorIso) => {
      const created = relIso(anchorIso, -1, 10, 0);
      const initial = createCustomUserState({
        id: 'syn_scen_h',
        displayName: 'Synthetic User H (Minimal Context)',
        nowIso: created,
        selectedGoals: [],
        preferredActivities: [],
      });
      initial.user.isSyntheticFixture = true;

      const events: SimulationActionEvent[] = [
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: relIso(anchorIso, 0, 11, 0),
          text: 'Just looking around today to see what this space feels like.',
        },
      ];
      return { initialState: initial, events };
    },
  },
];
