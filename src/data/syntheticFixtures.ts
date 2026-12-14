import type { SimulationState } from '../types/models.ts';

/**
 * Factory for creating an arbitrary new user state from scratch.
 * Demonstrates that ATTUNE operates on any newly created user without
 * hardcoded persona branches or scenario logic.
 */
export function createCustomUserState(params: {
  id: string;
  displayName: string;
  nowIso: string;
  timezone?: string;
  selectedGoals?: string[];
  preferredActivities?: string[];
  preferredWindows?: SimulationState['preferences']['preferredWindows'];
  quietHours?: Partial<SimulationState['preferences']['quietHours']>;
  notificationConsent?: boolean;
  notificationsEnabled?: boolean;
  contextObservationConsent?: boolean;
}): SimulationState {
  return {
    user: {
      id: params.id,
      displayName: params.displayName,
      timezone: params.timezone ?? 'UTC',
      createdAt: params.nowIso,
      isSyntheticFixture: false,
    },
    preferences: {
      selectedGoals: params.selectedGoals ?? [],
      preferredActivities: params.preferredActivities ?? [],
      preferredWindows: params.preferredWindows ?? [{ startHour: 9, endHour: 20, label: 'Daytime' }],
      quietHours: {
        enabled: true,
        startHour: 22,
        startMinute: 0,
        endHour: 7,
        endMinute: 0,
        ...params.quietHours,
      },
      disabledCategories: [],
      maxOptionalPerDay: 1,
      maxOptionalRolling7Days: 3,
      cooldownHours: 24,
      lowPressureMode: false,
    },
    consent: {
      notificationConsent: params.notificationConsent ?? true,
      notificationsEnabled: params.notificationsEnabled ?? true,
      contextObservationConsent: params.contextObservationConsent ?? true,
      optionalNudgesPaused: false,
      pausedUntil: null,
      lastUpdatedAt: params.nowIso,
    },
    conversationEvents: [],
    activityEvents: [],
    notificationEvents: [],
    feedbackEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  };
}

/**
 * Synthetic demonstration fixtures for the Phase 1 playground.
 * All data is 100% synthetic. No engine function inspects `user.id`,
 * `user.displayName`, or fixture labels.
 */
export const SYNTHETIC_FIXTURES: readonly SimulationState[] = [
  {
    user: {
      id: 'syn_user_01',
      displayName: 'Synthetic Preset A (Evening Wind-Down)',
      timezone: 'UTC',
      createdAt: '2026-12-10T09:00:00.000Z',
      isSyntheticFixture: true,
    },
    preferences: {
      selectedGoals: ['sleep wind-down'],
      preferredActivities: ['box breathing'],
      preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
      quietHours: {
        enabled: true,
        startHour: 22,
        startMinute: 0,
        endHour: 7,
        endMinute: 0,
      },
      disabledCategories: [],
      maxOptionalPerDay: 1,
      maxOptionalRolling7Days: 3,
      cooldownHours: 24,
      lowPressureMode: false,
    },
    consent: {
      notificationConsent: true,
      notificationsEnabled: true,
      contextObservationConsent: true,
      optionalNudgesPaused: false,
      pausedUntil: null,
      lastUpdatedAt: '2026-12-10T09:00:00.000Z',
    },
    conversationEvents: [
      {
        id: 'conv_syn_01',
        userId: 'syn_user_01',
        submitted: true,
        timestamp: '2026-12-13T10:30:00.000Z',
        text: 'I want to wind down better before bed using box breathing.',
      },
    ],
    activityEvents: [
      {
        id: 'act_syn_01',
        userId: 'syn_user_01',
        type: 'exercise_unfinished',
        timestamp: '2026-12-12T20:00:00.000Z',
        activityName: 'box breathing',
        associatedGoal: 'sleep wind-down',
        durationMinutes: 3,
      },
    ],
    notificationEvents: [],
    feedbackEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  },
  {
    user: {
      id: 'syn_user_02',
      displayName: 'Synthetic Preset B (Requested Space / Low Pressure)',
      timezone: 'UTC',
      createdAt: '2026-12-08T10:00:00.000Z',
      isSyntheticFixture: true,
    },
    preferences: {
      selectedGoals: ['manage stress'],
      preferredActivities: ['journaling'],
      preferredWindows: [{ startHour: 9, endHour: 12, label: 'Morning' }],
      quietHours: {
        enabled: true,
        startHour: 22,
        startMinute: 0,
        endHour: 7,
        endMinute: 0,
      },
      disabledCategories: [],
      maxOptionalPerDay: 1,
      maxOptionalRolling7Days: 3,
      cooldownHours: 24,
      lowPressureMode: false,
    },
    consent: {
      notificationConsent: true,
      notificationsEnabled: true,
      contextObservationConsent: true,
      optionalNudgesPaused: false,
      pausedUntil: null,
      lastUpdatedAt: '2026-12-12T14:00:00.000Z',
    },
    conversationEvents: [
      {
        id: 'conv_syn_02',
        userId: 'syn_user_02',
        submitted: true,
        timestamp: '2026-12-13T08:00:00.000Z',
        text: 'I need space this week and would like to take a break from reminders.',
      },
    ],
    activityEvents: [],
    notificationEvents: [
      {
        id: 'notif_syn_02_1',
        userId: 'syn_user_02',
        opportunityId: 'opp_prior_02',
        category: 'goal_checkin',
        isOptionalNudge: true,
        timestamp: '2026-12-11T09:30:00.000Z',
        outcome: 'dismissed',
        composedTitle: 'Checking in on your pace',
        composedBody: 'If you have a quiet minute for manage stress, a short step is ready.',
      },
    ],
    feedbackEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  },
  {
    user: {
      id: 'syn_user_03',
      displayName: 'Synthetic Preset C (Ambiguous / Minimal Context)',
      timezone: 'UTC',
      createdAt: '2026-12-09T12:00:00.000Z',
      isSyntheticFixture: true,
    },
    preferences: {
      selectedGoals: [],
      preferredActivities: [],
      preferredWindows: [{ startHour: 10, endHour: 18, label: 'Day' }],
      quietHours: {
        enabled: true,
        startHour: 22,
        startMinute: 0,
        endHour: 7,
        endMinute: 0,
      },
      disabledCategories: [],
      maxOptionalPerDay: 1,
      maxOptionalRolling7Days: 3,
      cooldownHours: 24,
      lowPressureMode: false,
    },
    consent: {
      notificationConsent: true,
      notificationsEnabled: true,
      contextObservationConsent: true,
      optionalNudgesPaused: false,
      pausedUntil: null,
      lastUpdatedAt: '2026-12-09T12:00:00.000Z',
    },
    conversationEvents: [
      {
        id: 'conv_syn_03',
        userId: 'syn_user_03',
        submitted: true,
        timestamp: '2026-12-11T15:00:00.000Z',
        text: 'Just checking in for a minute, nothing specific right now.',
      },
    ],
    activityEvents: [
      {
        id: 'act_syn_03',
        userId: 'syn_user_03',
        type: 'mood_checkin',
        timestamp: '2026-12-11T15:05:00.000Z',
        activityName: 'quick check-in',
      },
    ],
    notificationEvents: [],
    feedbackEvents: [],
    observedSignals: [],
    opportunities: [],
    lastEvaluatedAt: null,
    lastCycleSummary: null,
  },
];

/**
 * Creates a clean synthetic starting state for Theo, a user who has opted into
 * optional reminders and prefers non-conversational playful breaks.
 */
export function createLittleMomentsDemoInput(anchorIso: string): {
  theoInitial: SimulationState;
  samInitial: SimulationState;
  sharedEngagementTimestamps: string[];
} {
  const anchorMs = Date.parse(anchorIso);
  const dayMs = 24 * 60 * 60 * 1000;
  const created = new Date(anchorMs - 5 * dayMs).toISOString();
  const t1 = new Date(anchorMs - 4 * dayMs).toISOString();
  const t2 = new Date(anchorMs - 2 * dayMs).toISOString();
  const t3 = new Date(anchorMs - 1 * dayMs).toISOString();

  const buildBase = (id: string, name: string): SimulationState => {
    const s = createCustomUserState({
      id,
      displayName: name,
      nowIso: created,
      notificationConsent: true,
    });
    s.user.isSyntheticFixture = true;
    s.preferences.preferredWindows = [{ startHour: 8, endHour: 21, label: 'Daytime & Evening' }];
    return s;
  };

  return {
    theoInitial: buildBase('syn_lm_theo', 'Theo'),
    samInitial: buildBase('syn_lm_sam', 'Sam'),
    sharedEngagementTimestamps: [t1, t2, t3],
  };
}

/**
 * Builds clean raw initial states and event anchors for Open Thread equal-inactivity
 * comparison (Iris vs Dana) and Small Wins demo (Hannah), strictly without hardcoded decisions.
 */
export function createOpenThreadComparisonInputs(anchorIso: string): {
  irisInitial: SimulationState;
  danaInitial: SimulationState;
  pausedAtIso: string;
} {
  const anchorMs = Date.parse(anchorIso);
  const dayMs = 24 * 60 * 60 * 1000;
  const created = new Date(anchorMs - 7 * dayMs).toISOString();
  const pausedAtIso = new Date(anchorMs - 4 * dayMs).toISOString();

  const iris = createCustomUserState({
    id: 'syn_ot_iris',
    displayName: 'Iris',
    nowIso: created,
    selectedGoals: ['evening reflection'],
    preferredActivities: ['journaling'],
    notificationConsent: true,
  });
  iris.user.isSyntheticFixture = true;
  iris.preferences.preferredWindows = [{ startHour: 8, endHour: 22, label: 'Daytime & Evening' }];

  const dana = createCustomUserState({
    id: 'syn_ot_dana',
    displayName: 'Dana',
    nowIso: created,
    selectedGoals: ['evening reflection'],
    preferredActivities: ['journaling'],
    notificationConsent: true,
  });
  dana.user.isSyntheticFixture = true;
  dana.preferences.preferredWindows = [{ startHour: 8, endHour: 22, label: 'Daytime & Evening' }];

  return { irisInitial: iris, danaInitial: dana, pausedAtIso };
}

export function createSmallWinsDemoInitial(anchorIso: string): {
  initialState: SimulationState;
  eventIso: string;
} {
  const anchorMs = Date.parse(anchorIso);
  const dayMs = 24 * 60 * 60 * 1000;
  const created = new Date(anchorMs - 4 * dayMs).toISOString();
  const eventIso = new Date(anchorMs - 30 * 60 * 1000).toISOString();

  const hannah = createCustomUserState({
    id: 'syn_sw_hannah',
    displayName: 'Hannah',
    nowIso: created,
    selectedGoals: ['stay calm'],
    preferredActivities: ['journaling'],
    notificationConsent: true,
  });
  hannah.user.isSyntheticFixture = true;
  hannah.preferences.preferredWindows = [{ startHour: 8, endHour: 22, label: 'Daytime & Evening' }];

  return { initialState: hannah, eventIso };
}
