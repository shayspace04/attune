import { PROTOTYPE_NOTIFICATION_TEMPLATES } from '../data/templates.ts';
import type {
  NotificationTemplate,
  SupportOpportunity,
} from '../types/models.ts';

export interface ComposedNotification {
  templateId: string;
  title: string;
  body: string;
  isPrototypeContent: true;
  reviewStatus: 'requires_clinical_and_content_review';
}

const DISALLOWED_COPY_PATTERNS: readonly RegExp[] = [
  /\b(depress(ed|ion)|anxiety disorder|diagnos(e|is)|mental illness|suicid|self[- ]?harm)\b/i,
  /\b(streak|you missed|don't break|disappoint|guilt|must reply|urgent|act now)\b/i,
  /\b(we noticed you'?re struggling|you seem distressed|are you okay\?)\b/i,
  /\b(you seem lonely|lonely|loneliness|cures? loneliness|haven'?t spoken to me|i miss you|need your attention)\b/i,
  /\b(we miss you|falling behind|haven'?t checked in for|achieve more|high score|must stay positive)\b/i,
];

function sanitizePlaceholder(value: string | null, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const cleaned = value.replace(/[^a-zA-Z0-9 -]/g, '').trim();
  if (cleaned.length === 0 || cleaned.length > 36) {
    return fallback;
  }
  return cleaned.toLowerCase();
}

export function validateNotificationCopy(
  title: string,
  body: string,
  submittedConversationTexts: readonly string[] = [],
): { valid: boolean; violations: string[] } {
  const combined = `${title} ${body}`;
  const violations: string[] = [];

  for (const pattern of DISALLOWED_COPY_PATTERNS) {
    if (pattern.test(combined)) {
      violations.push(`Disallowed copy pattern matched: ${pattern.source}`);
    }
  }

  for (const rawText of submittedConversationTexts) {
    const trimmed = rawText.trim();
    if (trimmed.length >= 16 && combined.toLowerCase().includes(trimmed.toLowerCase())) {
      violations.push('Lock-screen copy must not echo private conversation text.');
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

/**
 * Selects an illustrative prototype template and composes lock-screen-safe copy
 * without leaking private conversation text or assuming emotional distress.
 */
export function composeNotification(
  opportunity: SupportOpportunity,
  templates: readonly NotificationTemplate[] = PROTOTYPE_NOTIFICATION_TEMPLATES,
): ComposedNotification {
  const template =
    templates.find((t) => t.category === opportunity.category) ?? templates[0];

  const safeGoal = sanitizePlaceholder(opportunity.associatedGoal, 'your goal');
  const safeActivity = sanitizePlaceholder(opportunity.activityHint, 'breathing');

  let title = template.title;
  let body = template.bodyTemplate
    .replaceAll('{goal}', safeGoal)
    .replaceAll('{activity}', safeActivity);

  if (opportunity.category === 'little_moments') {
    const hint = (opportunity.activityHint ?? opportunity.associatedGoal ?? '').toLowerCase();
    if (/tic|tac|\bxo\b/.test(hint)) {
      title = 'A light play break';
      body = 'Fancy a quick round of tic-tac-toe? Open only if a playful minute feels good right now.';
    } else if (/memory|card/.test(hint)) {
      title = 'A light play break';
      body = 'Have a minute for a memory game? A calm card match is ready whenever you like.';
    } else {
      title = 'A little moment';
      body = "A little play break, whenever you're ready—no conversation needed.";
    }
  } else if (opportunity.category === 'open_thread') {
    title = 'Pick up where you left off?';
    body = `Your ${safeActivity} is here whenever you're ready—or feel free to let it go.`;
  } else if (opportunity.category === 'small_wins') {
    // Strictly lock-screen safe: never expose the user's specific accomplishment detail
    title = 'A moment to appreciate yourself.';
    body = 'Would you like to reflect on something that went well? Optional, anytime.';
  }

  const check = validateNotificationCopy(title, body);
  if (!check.valid) {
    throw new Error(`Unsafe notification copy rejected: ${check.violations.join('; ')}`);
  }

  return {
    templateId: template.id,
    title,
    body,
    isPrototypeContent: template.isPrototypeContent,
    reviewStatus: template.reviewStatus,
  };
}
