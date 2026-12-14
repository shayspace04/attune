import type {
  CommunicationStylePreference,
  NotificationTemplate,
  OpportunityCategory,
} from '../types/models.ts';

export interface CuratedNotificationVariant {
  id: string;
  templateId: string;
  category: OpportunityCategory;
  title: string;
  bodyTemplate: string;
  primaryActionLabel: string;
  style?: CommunicationStylePreference;
  preferredTimeOfDay?: 'morning' | 'afternoon' | 'evening';
  activityKeywords?: readonly string[];
  requiresPreservedProgress?: boolean;
  /** True when the copy mentions a familiar requested reminder (safe to repeat calmly) */
  allowFamiliarRepeat?: boolean;
}

/**
 * Illustrative prototype notification templates.
 *
 * All copy follows ATTUNE's human-centred voice standard:
 * - Warm, brief, optional, conversational without over-familiarity
 * - Zero wellness platitudes, streak pressure, guilt, emojis, exclamation spam, or clinical claims
 * - Strict lock-screen privacy: never echoes raw submitted conversation excerpts or sensitive details
 */
export const PROTOTYPE_NOTIFICATION_TEMPLATES: readonly NotificationTemplate[] = [
  {
    id: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: 'You asked for a reminder {goalAction}. Does now suit?',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_essential_care_v1',
    category: 'essential_care',
    title: 'Your scheduled check-in',
    bodyTemplate: 'Your scheduled check-in is ready whenever you have a minute.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Have a quiet minute?',
    bodyTemplate: 'Here if you want a moment {goalAction}.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'Two quiet minutes?',
    bodyTemplate: 'A short breathing break, if you have the time.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'Space for a brief note',
    bodyTemplate: 'One quiet prompt, if you feel like jotting something down.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'X or O?',
    bodyTemplate: 'Fancy a quick round of {activity}?',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: 'Your {activitySubject} is right where you left it.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'A moment to appreciate yourself.',
    bodyTemplate: 'Want a minute to notice what went well today?',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
];

/**
 * Curated context-aware notification microcopy variants aligned to each ATTUNE support concept.
 * Selected deterministically from context (activity, timing, preserved progress, communication style,
 * feedback, and recently delivered copy) rather than random rotation.
 */
export const CURATED_NOTIFICATION_VARIANTS: readonly CuratedNotificationVariant[] = [
  // Requested Reminders (familiar clarity is welcomed; never force awkward novelty)
  {
    id: 'var_req_default',
    templateId: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: 'You asked for a reminder {goalAction}. Does now suit?',
    primaryActionLabel: 'Open activity',
    allowFamiliarRepeat: true,
  },
  {
    id: 'var_req_minimal',
    templateId: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: 'You asked for a reminder {goalAction}.',
    primaryActionLabel: 'Open activity',
    style: 'minimal',
    allowFamiliarRepeat: true,
  },
  {
    id: 'var_req_evening',
    templateId: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: 'You asked for a reminder {goalAction} tonight.',
    primaryActionLabel: 'Open activity',
    preferredTimeOfDay: 'evening',
    allowFamiliarRepeat: true,
  },

  // Essential Care
  {
    id: 'var_essential_default',
    templateId: 'tpl_essential_care_v1',
    category: 'essential_care',
    title: 'Your scheduled check-in',
    bodyTemplate: 'Your scheduled check-in is open whenever you want a minute.',
    primaryActionLabel: 'Open activity',
    allowFamiliarRepeat: true,
  },

  // Goal Check-in (natural invitations without awkward "for stay calm" or "step" filler)
  {
    id: 'var_goal_default',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Have a quiet minute?',
    bodyTemplate: 'Here if you want a moment {goalAction}.',
    primaryActionLabel: 'Open activity',
  },
  {
    id: 'var_goal_evening',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Winding down tonight?',
    bodyTemplate: 'Here for {activityNoun} when tonight feels quiet.',
    primaryActionLabel: 'Open activity',
    preferredTimeOfDay: 'evening',
  },
  {
    id: 'var_goal_morning',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Starting slow this morning?',
    bodyTemplate: 'Here whenever you want a minute {goalAction}.',
    primaryActionLabel: 'Open activity',
    preferredTimeOfDay: 'morning',
  },
  {
    id: 'var_goal_minimal',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Quick check-in',
    bodyTemplate: 'Ready {goalAction} whenever you want.',
    primaryActionLabel: 'Open activity',
    style: 'minimal',
  },

  // Gentle Exercise (concise low-pressure breaks)
  {
    id: 'var_exercise_breathing',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'Two quiet minutes?',
    bodyTemplate: "A short breathing break, if you've got the time.",
    primaryActionLabel: 'Take a break',
    activityKeywords: ['breath', 'box breathing', 'wind down'],
  },
  {
    id: 'var_exercise_pause',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'One quiet minute?',
    bodyTemplate: 'A brief pause away from screens, nothing needed from you.',
    primaryActionLabel: 'Take a break',
    activityKeywords: ['pause', 'ground'],
  },
  {
    id: 'var_exercise_default',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'A brief pause?',
    bodyTemplate: 'Time for {activityNoun} whenever you want a short reset.',
    primaryActionLabel: 'Open activity',
    style: 'warm',
  },
  {
    id: 'var_exercise_minimal',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'Quick break?',
    bodyTemplate: "Two minutes for {activityNoun}, if you'd like.",
    primaryActionLabel: 'Take a break',
    style: 'minimal',
  },

  // Reflection Prompt
  {
    id: 'var_reflection_default',
    templateId: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'Space for a brief note',
    bodyTemplate: 'One quiet prompt, if you feel like writing something down.',
    primaryActionLabel: 'Open activity',
    style: 'warm',
  },
  {
    id: 'var_reflection_minimal',
    templateId: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'A quiet minute?',
    bodyTemplate: 'One line is plenty if anything is on your mind.',
    primaryActionLabel: 'Open activity',
    style: 'minimal',
  },

  // Little Moments (light, casual, occasionally playful; strictly matches the exact game)
  {
    id: 'var_lm_ttt_default',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'X or O?',
    bodyTemplate: 'Fancy a quick round of tic-tac-toe?',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    style: 'light_playful',
  },
  {
    id: 'var_lm_ttt_evening',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'Up for a quick game?',
    bodyTemplate: 'Still up for a round of tic-tac-toe tonight?',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    preferredTimeOfDay: 'evening',
  },
  {
    id: 'var_lm_ttt_minimal',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'A quick game of tic-tac-toe is ready.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    style: 'minimal',
  },
  {
    id: 'var_lm_memory_default',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'Have a minute for a memory game?',
    primaryActionLabel: "Let's play",
    activityKeywords: ['memory', 'card'],
  },
  {
    id: 'var_lm_memory_alt',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'Up for a quick game?',
    bodyTemplate: 'A few calm card pairs whenever you want a break.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['memory', 'card'],
    style: 'minimal',
  },
  {
    id: 'var_lm_generic',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'Up for a quick game instead of talking?',
    primaryActionLabel: "Let's play",
  },

  // The Open Thread (continuity-oriented; strictly honest about whether step progress is saved)
  {
    id: 'var_ot_preserved_1',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: 'Your {activitySubject} is right where you left it.',
    primaryActionLabel: 'Continue',
    requiresPreservedProgress: true,
  },
  {
    id: 'var_ot_preserved_2',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Shall we continue?',
    bodyTemplate: 'Your {activitySubject} paused spot is still waiting.',
    primaryActionLabel: 'Continue',
    requiresPreservedProgress: true,
  },
  {
    id: 'var_ot_fresh_1',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: 'Want to start {activityNoun} fresh from the top?',
    primaryActionLabel: 'Start again',
    requiresPreservedProgress: false,
  },
  {
    id: 'var_ot_fresh_2',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Still want to try {activityNoun}?',
    bodyTemplate: 'Ready to start {activityNoun} from the beginning whenever you like.',
    primaryActionLabel: 'Start again',
    requiresPreservedProgress: false,
  },

  // Small Wins (understated appreciation; strictly lock-screen safe)
  {
    id: 'var_sw_default',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'A moment to appreciate yourself.',
    bodyTemplate: 'Want a minute to notice what went well today?',
    primaryActionLabel: 'Take a moment to reflect',
    style: 'warm',
  },
  {
    id: 'var_sw_alt1',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'The little things count, too.',
    bodyTemplate: 'A minute to save a good moment, if you feel like it.',
    primaryActionLabel: 'Take a moment to reflect',
    style: 'minimal',
  },
  {
    id: 'var_sw_alt2',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'Pause for something steady',
    bodyTemplate: 'Care to note one thing that went well tonight?',
    primaryActionLabel: 'Take a moment to reflect',
    preferredTimeOfDay: 'evening',
  },
];
