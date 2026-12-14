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
    bodyTemplate: 'You asked for a check-in about {goal}. Does now still suit you?',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_essential_care_v1',
    category: 'essential_care',
    title: 'Your scheduled check-in',
    bodyTemplate: 'Your scheduled check-in is open whenever you want a minute.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Two minutes for {goal}?',
    bodyTemplate: 'A short {activity} step is ready if it fits your day—feel free to skip.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'Two quiet minutes?',
    bodyTemplate: "A short {activity} break, if you've got the time.",
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'Space for a brief note',
    bodyTemplate: 'A quiet minute to jot one thought down, or leave it blank today.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'X or O?',
    bodyTemplate: 'Fancy a quick round of {activity}? Open only if a short break appeals.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: "Your {activity} is right where you left it, or you can let it go.",
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'A moment to appreciate yourself.',
    bodyTemplate: 'A minute to notice what went well? Optional, anytime.',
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
    bodyTemplate: 'You asked for a check-in about {goal}. Does now still suit you?',
    primaryActionLabel: 'Open activity',
    allowFamiliarRepeat: true,
  },
  {
    id: 'var_req_minimal',
    templateId: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: '{activity} check-in you set for now—open or skip anytime.',
    primaryActionLabel: 'Open activity',
    style: 'minimal',
    allowFamiliarRepeat: true,
  },
  {
    id: 'var_req_evening',
    templateId: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate: 'You asked for an evening check-in around {goal}. Open whenever ready.',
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

  // Goal Check-in (warm/minimal/time-aware without canned platitudes)
  {
    id: 'var_goal_default',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Checking in on your pace',
    bodyTemplate: 'If you have a minute for {goal}, a short step is ready—or feel free to skip.',
    primaryActionLabel: 'Open activity',
    style: 'warm',
  },
  {
    id: 'var_goal_evening',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Winding down tonight?',
    bodyTemplate: 'A short {activity} step for {goal} is here if evening feels open.',
    primaryActionLabel: 'Open activity',
    preferredTimeOfDay: 'evening',
  },
  {
    id: 'var_goal_morning',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Starting slow this morning?',
    bodyTemplate: 'There is a quiet step ready for {goal} if you have a spare minute.',
    primaryActionLabel: 'Open activity',
    preferredTimeOfDay: 'morning',
  },
  {
    id: 'var_goal_minimal',
    templateId: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Quick check-in',
    bodyTemplate: 'A short {goal} step is ready whenever now works.',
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
    bodyTemplate: 'Step away for a brief grounding pause—zero questions asked.',
    primaryActionLabel: 'Take a break',
    activityKeywords: ['pause', 'ground'],
  },
  {
    id: 'var_exercise_default',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'A brief pause?',
    bodyTemplate: "An optional {activity} session is here if it fits your day.",
    primaryActionLabel: 'Open activity',
    style: 'warm',
  },
  {
    id: 'var_exercise_minimal',
    templateId: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'Short {activity} break',
    bodyTemplate: 'Here whenever you want two calm minutes.',
    primaryActionLabel: 'Take a break',
    style: 'minimal',
  },

  // Reflection Prompt
  {
    id: 'var_reflection_default',
    templateId: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'Space for a brief note',
    bodyTemplate: 'One quiet prompt is ready if you feel like noting a thought down.',
    primaryActionLabel: 'Open activity',
    style: 'warm',
  },
  {
    id: 'var_reflection_minimal',
    templateId: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'A quiet minute?',
    bodyTemplate: 'No need to write much—even one line is plenty if it helps.',
    primaryActionLabel: 'Open activity',
    style: 'minimal',
  },

  // Little Moments (light, casual, occasionally playful; strictly matches the exact game)
  {
    id: 'var_lm_ttt_default',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'X or O?',
    bodyTemplate: 'Fancy a quick round of tic-tac-toe? Open only if a short game sounds nice.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    style: 'light_playful',
  },
  {
    id: 'var_lm_ttt_evening',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'Up for a quick game?',
    bodyTemplate: 'Still up for tic-tac-toe tonight? Two quiet minutes, no scores tracked.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    preferredTimeOfDay: 'evening',
  },
  {
    id: 'var_lm_ttt_minimal',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'Tic-tac-toe is open if you feel like a light-hearted minute.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['tic', 'tac', 'xo'],
    style: 'minimal',
  },
  {
    id: 'var_lm_memory_default',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'Have a minute for a memory game? Calm nature cards are ready when you want.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['memory', 'card'],
  },
  {
    id: 'var_lm_memory_alt',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'Up for a quick game?',
    bodyTemplate: 'Match a few calm cards in a memory game—no countdowns, no pressure.',
    primaryActionLabel: "Let's play",
    activityKeywords: ['memory', 'card'],
    style: 'minimal',
  },
  {
    id: 'var_lm_generic',
    templateId: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little play break?',
    bodyTemplate: 'Up for a quick game instead of talking? Open whenever you feel like it.',
    primaryActionLabel: "Let's play",
  },

  // The Open Thread (continuity-oriented; strictly honest about whether step progress is saved)
  {
    id: 'var_ot_preserved_1',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: 'Your {activity} is right where you left it—continue anytime or let it go.',
    primaryActionLabel: 'Continue',
    requiresPreservedProgress: true,
  },
  {
    id: 'var_ot_preserved_2',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Shall we continue?',
    bodyTemplate: 'Feel like continuing your {activity}? Your paused spot is still waiting.',
    primaryActionLabel: 'Continue',
    requiresPreservedProgress: true,
  },
  {
    id: 'var_ot_fresh_1',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate: 'Feel like starting a clean round of {activity}, or letting it go for now?',
    primaryActionLabel: 'Start again',
    requiresPreservedProgress: false,
  },
  {
    id: 'var_ot_fresh_2',
    templateId: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Still interested in {activity}?',
    bodyTemplate: 'You can start {activity} fresh whenever you like, or clear it with no pressure.',
    primaryActionLabel: 'Start again',
    requiresPreservedProgress: false,
  },

  // Small Wins (understated appreciation; strictly lock-screen safe)
  {
    id: 'var_sw_default',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'A moment to appreciate yourself.',
    bodyTemplate: 'A minute to notice what went well? Optional, anytime.',
    primaryActionLabel: 'Take a moment to reflect',
    style: 'warm',
  },
  {
    id: 'var_sw_alt1',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'The little things count, too.',
    bodyTemplate: 'Feel like saving a good moment, or simply letting today be?',
    primaryActionLabel: 'Take a moment to reflect',
    style: 'minimal',
  },
  {
    id: 'var_sw_alt2',
    templateId: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'Pause for something steady',
    bodyTemplate: 'Would a quiet minute to mark what went well feel nice today?',
    primaryActionLabel: 'Take a moment to reflect',
    preferredTimeOfDay: 'evening',
  },
];
