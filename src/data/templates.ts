import type { NotificationTemplate } from '../types/models.ts';

/**
 * Illustrative prototype notification templates.
 *
 * All templates are strictly labelled as prototype content requiring clinical,
 * editorial, and safety review prior to any production deployment.
 *
 * Copy rules enforced:
 * - Never reveal private conversation details on lock screens.
 * - Never assume emotional distress or diagnose mental-health conditions.
 * - Never use guilt, urgency, streaks, or pressure to disclose information.
 */
export const PROTOTYPE_NOTIFICATION_TEMPLATES: readonly NotificationTemplate[] = [
  {
    id: 'tpl_requested_reminder_v1',
    category: 'requested_reminder',
    title: 'A reminder you asked for',
    bodyTemplate:
      'You asked for a gentle check-in around {goal}. Open only if now still feels right.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_essential_care_v1',
    category: 'essential_care',
    title: 'Your scheduled check-in',
    bodyTemplate:
      'Your scheduled support check-in is available whenever you are ready.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_goal_checkin_v1',
    category: 'goal_checkin',
    title: 'Checking in on your pace',
    bodyTemplate:
      'If you have a quiet minute for {goal}, a short step is ready—or feel free to skip today.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_gentle_exercise_v1',
    category: 'gentle_exercise',
    title: 'An optional quiet activity',
    bodyTemplate:
      'A brief {activity} session is here if it fits your day. No pressure to reply.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_reflection_prompt_v1',
    category: 'reflection_prompt',
    title: 'Space for a brief note',
    bodyTemplate:
      'You can pick up where you left off or choose a quiet check-in whenever it suits you.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_little_moments_v1',
    category: 'little_moments',
    title: 'A little moment',
    bodyTemplate:
      'A little play break, whenever you are ready. Open {activity} anytime, with zero pressure.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_open_thread_v1',
    category: 'open_thread',
    title: 'Pick up where you left off?',
    bodyTemplate:
      'Your {activity} is here whenever you are ready—or let it go anytime.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
  {
    id: 'tpl_small_wins_v1',
    category: 'small_wins',
    title: 'A moment to appreciate yourself',
    bodyTemplate:
      'Would you like to reflect on something that went well? Completely optional, anytime.',
    isPrototypeContent: true,
    reviewStatus: 'requires_clinical_and_content_review',
    tone: 'neutral_supportive',
  },
];
