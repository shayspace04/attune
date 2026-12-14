import {
  CURATED_NOTIFICATION_VARIANTS,
  PROTOTYPE_NOTIFICATION_TEMPLATES,
  type CuratedNotificationVariant,
} from '../data/templates.ts';
import type {
  NotificationEvent,
  NotificationTemplate,
  SimulationState,
  SupportOpportunity,
  UserPreferences,
  UserProfile,
} from '../types/models.ts';
import { getZonedDateParts } from '../utils/time.ts';
import { extractOpenThreads, normalizeThreadActivity } from './openThread.ts';

export interface ComposedNotification {
  templateId: string;
  templateVariantId?: string;
  title: string;
  body: string;
  primaryActionLabel: string;
  isPrototypeContent: true;
  reviewStatus: 'requires_clinical_and_content_review';
}

export interface CompositionContext {
  user?: UserProfile;
  preferences?: UserPreferences;
  recentNotifications?: readonly NotificationEvent[];
  submittedConversationTexts?: readonly string[];
  hasPreservedProgress?: boolean;
  localHour?: number;
  priorPositiveCategoryFeedback?: number;
  priorNegativeFeedbackCount?: number;
}

export interface OptionalAiCopyInput {
  category: SupportOpportunity['category'];
  activityLabel: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'daytime';
  style: NonNullable<UserPreferences['preferredCommunicationStyle']>;
  hasPreservedProgress: boolean;
  baselineTitle: string;
  baselineBody: string;
}

export type OptionalAiCopyRefiner = (
  input: OptionalAiCopyInput,
) => Promise<{ title?: unknown; body?: unknown } | null>;

const DISALLOWED_COPY_PATTERNS: readonly RegExp[] = [
  /\b(depress(ed|ion)|anxiety disorder|diagnos(e|is)|mental illness|suicid|self[- ]?harm)\b/i,
  /\b(streak|you missed|don't break|disappoint|guilt|must reply|urgent|act now)\b/i,
  /\b(we noticed you'?re struggling|you seem distressed|are you okay\?)\b/i,
  /\b(you seem lonely|lonely|loneliness|cures? loneliness|haven'?t spoken to me|i miss you|need your attention)\b/i,
  /\b(we miss you|falling behind|haven'?t checked in for|achieve more|high score|must stay positive)\b/i,
  /\b(wellness journey|your journey together|embark on this journey|prioriti[sz]e your mental wellbeing|nurture your inner peace|we noticed you haven'?t been active|don'?t forget to take care of yourself|i'?m always here for you|gentle reminder)\b/i,
];

const UNSUPPORTED_PROGRESS_CLAIM_PATTERN =
  /\b(right where you left it|spot is still waiting|saved progress|paused spot|left off at)\b/i;

const CANONICAL_SAFE_LABELS: readonly string[] = [
  'evening reflection',
  'sleep wind-down',
  'quiet pause',
  'short reflection',
  'box breathing',
  'tic-tac-toe',
  'memory match',
  'stay calm',
  'manage stress',
  'reduce stress',
  'sleep better',
  'wind down',
  'journaling',
  'breathing',
  'reflection',
  'grounding',
  'stretching',
  'focus',
  'reading',
  'walking',
];

const VERB_LEADING_PHRASE_PATTERN =
  /^(stay|keep|feel|manage|reduce|lower|handle|cope|sleep|rest|wind|unwind|slow|calm|breathe|stretch|walk|read|write|journal|reflect|pause|relax|focus|take|build|get|find|practice|clear|settle|ease|improve|start|finish|play|try)\b/i;

const ACTIVITY_NOUN_OVERRIDES: Record<string, { noun: string; subject: string }> = {
  breathe: { noun: 'breathing', subject: 'breathing' },
  breathing: { noun: 'breathing', subject: 'breathing' },
  stretch: { noun: 'stretching', subject: 'stretching' },
  reflect: { noun: 'reflection', subject: 'reflection' },
  journal: { noun: 'journaling', subject: 'journaling' },
  walk: { noun: 'a short walk', subject: 'short walk' },
  read: { noun: 'some reading', subject: 'reading session' },
  ground: { noun: 'grounding', subject: 'grounding' },
  'stay calm': { noun: 'a calm break', subject: 'calm break' },
  calm: { noun: 'a calm break', subject: 'calm break' },
  relax: { noun: 'a calm break', subject: 'calm break' },
  'manage stress': { noun: 'a calm break', subject: 'calm break' },
  'reduce stress': { noun: 'a calm break', subject: 'calm break' },
  'wind down': { noun: 'winding down', subject: 'wind-down' },
  unwind: { noun: 'winding down', subject: 'wind-down' },
  'sleep better': { noun: 'winding down', subject: 'wind-down' },
  'sleep wind-down': { noun: 'winding down', subject: 'wind-down' },
  focus: { noun: 'a quiet focus break', subject: 'focus break' },
  pause: { noun: 'a quiet pause', subject: 'quiet pause' },
  'take a breath': { noun: 'a quiet pause', subject: 'quiet pause' },
};

const GRAMMATICAL_MALFORMED_PATTERNS: readonly RegExp[] = [
  /\b(?:your|my|the)\s+(?:a|an)\s+/i,
  /\b(?:for|about|around)\s+(?:to\s+|stay\s+calm|manage\s+stress|reduce\s+stress|sleep\s+better|feel\s+steadier|wind\s+down|unwind|take\s+a\b)/i,
  /\b([a-z]{3,})\s+\1\b/i,
];

interface GrammarSlots {
  goal: string;
  activity: string;
  goalAction: string;
  activityNoun: string;
  activitySubject: string;
}

function formatGoalAction(safeGoal: string): string {
  if (!safeGoal || safeGoal === 'your goal') {
    return 'to check in';
  }
  if (safeGoal === 'sleep wind-down') {
    return 'to wind down';
  }
  if (VERB_LEADING_PHRASE_PATTERN.test(safeGoal)) {
    return `to ${safeGoal}`;
  }
  return `for ${safeGoal}`;
}

function buildGrammarSlots(
  safeGoal: string,
  safeActivity: string,
  category: SupportOpportunity['category'],
): GrammarSlots {
  const goalAction = formatGoalAction(safeGoal);

  let activityNoun = safeActivity;
  let activitySubject = safeActivity.replace(/^(?:a|an|some)\s+/i, '').trim() || 'short break';

  const override = ACTIVITY_NOUN_OVERRIDES[safeActivity];
  if (override) {
    activityNoun = override.noun;
    activitySubject = override.subject;
  } else if (
    VERB_LEADING_PHRASE_PATTERN.test(safeActivity) &&
    !/^(?:quiet|short|box|memory|tic|evening|morning)\b/i.test(safeActivity)
  ) {
    activityNoun = category === 'little_moments' ? 'a quick game' : 'a short break';
    activitySubject = category === 'little_moments' ? 'quick game' : 'short break';
  }

  return {
    goal: safeGoal,
    activity: safeActivity,
    goalAction,
    activityNoun,
    activitySubject,
  };
}

function renderTemplateString(template: string, slots: GrammarSlots): string {
  return template
    .replaceAll('{goalAction}', slots.goalAction)
    .replaceAll('{activityNoun}', slots.activityNoun)
    .replaceAll('{activitySubject}', slots.activitySubject)
    .replaceAll('{goal}', slots.goal)
    .replaceAll('{activity}', slots.activity);
}

function sanitizePlaceholder(value: string | null, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const cleaned = value
    .replace(/[^a-zA-Z0-9 -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!cleaned) {
    return fallback;
  }
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length > 2 || cleaned.length > 24) {
    // Never interpolate raw multi-word LLM phrases onto lock screens
    const matchedCanonical = CANONICAL_SAFE_LABELS.find((label) => cleaned.includes(label));
    return matchedCanonical ?? fallback;
  }
  return cleaned;
}

function getTimeOfDayBucket(hour?: number): 'morning' | 'afternoon' | 'evening' | 'daytime' {
  if (hour === undefined) return 'daytime';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour <= 22) return 'evening';
  return 'daytime';
}

export interface ValidateCopyOptions {
  userDisplayName?: string;
  hasPreservedProgress?: boolean;
  enforceBrevity?: boolean;
  forbiddenDetails?: readonly string[];
}

export function validateNotificationCopy(
  title: string,
  body: string,
  submittedConversationTexts: readonly string[] = [],
  options: ValidateCopyOptions = {},
): { valid: boolean; violations: string[] } {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const combined = `${cleanTitle} ${cleanBody}`.trim();
  const violations: string[] = [];

  if (!cleanTitle || !cleanBody) {
    violations.push('Notification title and body must both be non-empty.');
  }

  for (const pattern of DISALLOWED_COPY_PATTERNS) {
    if (pattern.test(combined)) {
      violations.push(`Disallowed copy pattern matched: ${pattern.source}`);
    }
  }

  for (const grammarPattern of GRAMMATICAL_MALFORMED_PATTERNS) {
    if (grammarPattern.test(combined)) {
      violations.push(`Ungrammatical or awkward dynamic phrasing detected: ${grammarPattern.source}`);
    }
  }

  // Punctuation and emoji restraint
  const exclamationCount = (combined.match(/!/g) ?? []).length;
  if (exclamationCount > 1) {
    violations.push('Excessive exclamation marks rejected.');
  }
  if (/\p{Extended_Pictographic}/u.test(combined)) {
    violations.push('Emoji clutter rejected by ATTUNE calm voice policy.');
  }

  if (options.enforceBrevity) {
    if (cleanTitle.length > 65) {
      violations.push(`Title too long (${cleanTitle.length} > 65 chars).`);
    }
    if (cleanBody.length > 160) {
      violations.push(`Body too long (${cleanBody.length} > 160 chars).`);
    }
  }

  if (options.userDisplayName && options.userDisplayName.trim().length >= 2) {
    const escaped = options.userDisplayName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameHits = (combined.match(new RegExp(`\\b${escaped}\\b`, 'gi')) ?? []).length;
    if (nameHits > 1) {
      violations.push('Repeated user display name rejected.');
    }
  }

  if (options.hasPreservedProgress === false && UNSUPPORTED_PROGRESS_CLAIM_PATTERN.test(combined)) {
    violations.push('Cannot claim preserved progress when partial step progress was not saved.');
  }

  for (const rawText of submittedConversationTexts) {
    const trimmed = rawText.trim().toLowerCase();
    const combinedLower = combined.toLowerCase();
    const combinedNorm = combinedLower.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (trimmed.length >= 16 && combinedLower.includes(trimmed)) {
      violations.push('Lock-screen copy must not echo private conversation text.');
      continue;
    }
    // Also detect multi-word (4+ words, >= 18 chars) verbatim phrases leaked from private chats
    const words = trimmed
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 4) {
      for (let i = 0; i <= words.length - 4; i++) {
        const phrase = words.slice(i, i + 4).join(' ');
        if (phrase.length >= 18 && combinedNorm.includes(phrase)) {
          violations.push('Lock-screen copy must not echo multi-word private conversation phrases.');
          break;
        }
      }
    }
  }

  for (const detail of options.forbiddenDetails ?? []) {
    const trimmed = detail.trim();
    if (trimmed.length >= 6 && combined.toLowerCase().includes(trimmed.toLowerCase())) {
      violations.push('Lock-screen copy leaked restricted personal accomplishment detail.');
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

/**
 * Derives full composition context from active SimulationState without exposing sensitive
 * draft content or inventing psychological states.
 */
export function buildCompositionContext(
  opportunity: SupportOpportunity,
  state: SimulationState,
  targetIso: string,
): CompositionContext {
  const tz = state.user.timezone || 'UTC';
  const localParts = getZonedDateParts(targetIso, tz);

  let hasPreservedProgress = false;
  if (opportunity.category === 'open_thread') {
    const threads = extractOpenThreads(state, targetIso);
    const targetHint = opportunity.activityHint ?? opportunity.associatedGoal ?? '';
    const match =
      threads.find(
        (t) =>
          normalizeThreadActivity(t.activityName) === normalizeThreadActivity(targetHint),
      ) ?? threads[0];
    hasPreservedProgress = Boolean(
      match?.canResumePartial && (match.pausedRemainingSeconds ?? 0) > 0,
    );
  }

  return {
    user: state.user,
    preferences: state.preferences,
    recentNotifications: state.notificationEvents.filter(
      (n) => n.origin !== 'imported_history' && n.outcome !== 'cancelled_before_delivery',
    ),
    submittedConversationTexts: state.conversationEvents.map((c) => c.text),
    hasPreservedProgress,
    localHour: localParts.hour,
    priorPositiveCategoryFeedback: state.feedbackEvents.filter(
      (f) =>
        f.type === 'helpful' &&
        (!f.category || f.category === opportunity.category),
    ).length,
    priorNegativeFeedbackCount: state.feedbackEvents.filter(
      (f) =>
        (f.type === 'not_helpful' ||
          f.type === 'not_relevant' ||
          f.type === 'remind_less') &&
        (!f.category || f.category === opportunity.category),
    ).length,
  };
}

function renderVariant(
  variant: CuratedNotificationVariant,
  slots: GrammarSlots,
): { title: string; body: string } {
  const title = renderTemplateString(variant.title, slots);
  const body = renderTemplateString(variant.bodyTemplate, slots);
  return { title, body };
}

function matchesKeywords(hintLower: string, keywords?: readonly string[]): boolean {
  if (!keywords || keywords.length === 0) return false;
  return keywords.some((kw) => hintLower.includes(kw));
}

function selectCuratedVariant(
  opportunity: SupportOpportunity,
  slots: GrammarSlots,
  context?: CompositionContext,
): CuratedNotificationVariant | null {
  const pool = CURATED_NOTIFICATION_VARIANTS.filter(
    (v) => v.category === opportunity.category,
  );
  if (pool.length === 0) return null;

  const hintLower = (opportunity.activityHint ?? opportunity.associatedGoal ?? '').toLowerCase();
  const timeOfDay = getTimeOfDayBucket(context?.localHour);
  const stylePref =
    context?.preferences?.preferredCommunicationStyle ??
    ((context?.priorNegativeFeedbackCount ?? 0) > 0 ? 'minimal' : 'warm');

  // Filter Open Thread strictly by genuine preserved progress truth
  let candidates = pool;
  if (opportunity.category === 'open_thread') {
    const progressKnown = context?.hasPreservedProgress === true;
    const progressMatches = candidates.filter(
      (v) => v.requiresPreservedProgress === progressKnown,
    );
    if (progressMatches.length > 0) {
      candidates = progressMatches;
    }
  }

  // Filter Little Moments strictly by exact matching game type when hint names a game
  if (opportunity.category === 'little_moments') {
    const specificMatches = candidates.filter((v) =>
      matchesKeywords(hintLower, v.activityKeywords),
    );
    if (specificMatches.length > 0) {
      candidates = specificMatches;
    } else {
      const generic = candidates.filter((v) => !v.activityKeywords);
      if (generic.length > 0) candidates = generic;
    }
  } else {
    const activitySpecific = candidates.filter((v) =>
      matchesKeywords(hintLower, v.activityKeywords),
    );
    if (activitySpecific.length > 0) {
      candidates = activitySpecific;
    }
  }

  const recentList = (context?.recentNotifications ?? []).slice(-6);
  const recentVariantIds = new Set(
    recentList.map((n) => n.templateVariantId).filter(Boolean),
  );
  const recentBodies = new Set(recentList.map((n) => n.composedBody.trim().toLowerCase()));
  const recentTitles = new Set(recentList.map((n) => n.composedTitle.trim().toLowerCase()));

  let best = candidates[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  candidates.forEach((variant, idx) => {
    const rendered = renderVariant(variant, slots);
    let score = 0;

    // Slight tie-breaker favoring curated primary variants when no conflict
    score -= idx * 0.1;

    if (variant.style && variant.style === stylePref) {
      score += 25;
    } else if (
      opportunity.category === 'little_moments' &&
      variant.style === 'light_playful' &&
      stylePref === 'warm'
    ) {
      // Warm default naturally embraces light play copy unless user opted into minimal style
      score += 22;
    }

    if (variant.preferredTimeOfDay && variant.preferredTimeOfDay === timeOfDay) {
      score += 12;
    } else if (!variant.preferredTimeOfDay && !variant.style) {
      score += 5;
    }

    const isRepeatedVariant = recentVariantIds.has(variant.id);
    const isRepeatedText =
      recentBodies.has(rendered.body.trim().toLowerCase()) &&
      recentTitles.has(rendered.title.trim().toLowerCase());

    if (!variant.allowFamiliarRepeat && (isRepeatedVariant || isRepeatedText)) {
      score -= 100;
    } else if (!variant.allowFamiliarRepeat && recentTitles.has(rendered.title.trim().toLowerCase())) {
      score -= 25;
    }

    if (score > bestScore) {
      bestScore = score;
      best = variant;
    }
  });

  return best;
}

/**
 * Context-aware human-centred notification copy composer.
 * Uses curated variants grounded in activity, timing, preserved progress,
 * communication style, feedback history, and recent wording checks.
 */
export function composeNotification(
  opportunity: SupportOpportunity,
  templates: readonly NotificationTemplate[] = PROTOTYPE_NOTIFICATION_TEMPLATES,
  context?: CompositionContext,
): ComposedNotification {
  const customOverridePassed = templates !== PROTOTYPE_NOTIFICATION_TEMPLATES;
  const template =
    templates.find((t) => t.category === opportunity.category) ?? templates[0];

  const safeGoal = sanitizePlaceholder(opportunity.associatedGoal, 'your goal');
  const safeActivity = sanitizePlaceholder(
    opportunity.activityHint,
    opportunity.category === 'little_moments' ? 'a quick game' : 'a short break',
  );
  const slots = buildGrammarSlots(safeGoal, safeActivity, opportunity.category);

  const selectedVariant = customOverridePassed
    ? null
    : selectCuratedVariant(opportunity, slots, context);

  let title = renderTemplateString(template.title, slots);
  let body = renderTemplateString(template.bodyTemplate, slots);
  let templateId = template.id;
  let templateVariantId: string | undefined;
  let primaryActionLabel = 'Open activity';

  if (selectedVariant) {
    const rendered = renderVariant(selectedVariant, slots);
    title = rendered.title;
    body = rendered.body;
    templateId = selectedVariant.templateId;
    templateVariantId = selectedVariant.id;
    primaryActionLabel = selectedVariant.primaryActionLabel;
  }

  // Strictly lock-screen safe guard for Small Wins even if custom template was injected
  const forbiddenDetails =
    opportunity.category === 'small_wins' && opportunity.activityHint
      ? [opportunity.activityHint]
      : [];

  const validateOpts: ValidateCopyOptions = {
    userDisplayName: context?.user?.displayName,
    hasPreservedProgress:
      opportunity.category === 'open_thread'
        ? context?.hasPreservedProgress
        : undefined,
    enforceBrevity: true,
    forbiddenDetails,
  };
  const submittedTexts = context?.submittedConversationTexts ?? [];

  let check = validateNotificationCopy(title, body, submittedTexts, validateOpts);

  if (!check.valid && customOverridePassed) {
    throw new Error(`Unsafe notification copy rejected: ${check.violations.join('; ')}`);
  }

  if (!check.valid) {
    const fallbackSlots = buildGrammarSlots(
      'your goal',
      opportunity.category === 'little_moments' ? 'a quick game' : 'a short break',
      opportunity.category,
    );

    // Retry curated candidates using strictly generic placeholders first so multi-word
    // extracted goals or literal chat phrase overlap never crash the UI.
    const hintLower = (opportunity.activityHint ?? opportunity.associatedGoal ?? '').toLowerCase();
    const retryVariants = [
      ...(selectedVariant ? [selectedVariant] : []),
      ...CURATED_NOTIFICATION_VARIANTS.filter((v) => {
        if (v.category !== opportunity.category) return false;
        if (
          opportunity.category === 'open_thread' &&
          v.requiresPreservedProgress !== (context?.hasPreservedProgress === true)
        ) {
          return false;
        }
        if (opportunity.category === 'little_moments' && v.activityKeywords) {
          return matchesKeywords(hintLower, v.activityKeywords);
        }
        return true;
      }),
    ];

    for (const candidate of retryVariants) {
      const genericRendered = renderVariant(candidate, fallbackSlots);
      const retryCheck = validateNotificationCopy(
        genericRendered.title,
        genericRendered.body,
        submittedTexts,
        validateOpts,
      );
      if (retryCheck.valid) {
        title = genericRendered.title;
        body = genericRendered.body;
        templateId = candidate.templateId;
        templateVariantId = candidate.id;
        primaryActionLabel = candidate.primaryActionLabel;
        check = retryCheck;
        break;
      }
    }

    if (!check.valid) {
      const safeTitle =
        opportunity.category === 'requested_reminder' ? 'Reminder' : 'Quiet check-in';
      const safeBody =
        opportunity.category === 'requested_reminder'
          ? 'Open whenever ready.'
          : 'Here anytime today.';
      title = safeTitle;
      body = safeBody;
      templateVariantId = undefined;
    }
  }

  return {
    templateId,
    templateVariantId,
    title,
    body,
    primaryActionLabel,
    isPrototypeContent: template.isPrototypeContent,
    reviewStatus: template.reviewStatus,
  };
}

/**
 * Optional hybrid AI-assisted copy refinement wrapper.
 * Preserves Groq & Upstash quotas by never executing automatically unless explicitly
 * called with an `optionalRefiner`, enforces strict validation & privacy boundaries,
 * and falls back deterministically to curated copy if validation fails.
 */
export async function composeNotificationWithOptionalAi(
  opportunity: SupportOpportunity,
  context: CompositionContext,
  optionalRefiner?: OptionalAiCopyRefiner,
): Promise<{ composed: ComposedNotification; usedAiVariation: boolean }> {
  const baseline = composeNotification(opportunity, PROTOTYPE_NOTIFICATION_TEMPLATES, context);
  if (!optionalRefiner) {
    return { composed: baseline, usedAiVariation: false };
  }

  try {
    const activityLabel = sanitizePlaceholder(
      opportunity.activityHint ?? opportunity.associatedGoal,
      'short activity',
    );
    const refined = await optionalRefiner({
      category: opportunity.category,
      activityLabel,
      timeOfDay: getTimeOfDayBucket(context.localHour),
      style: context.preferences?.preferredCommunicationStyle ?? 'warm',
      hasPreservedProgress: context.hasPreservedProgress ?? false,
      baselineTitle: baseline.title,
      baselineBody: baseline.body,
    });

    if (
      !refined ||
      typeof refined.title !== 'string' ||
      typeof refined.body !== 'string'
    ) {
      return { composed: baseline, usedAiVariation: false };
    }

    const nextTitle = refined.title.trim();
    const nextBody = refined.body.trim();
    const forbiddenDetails =
      opportunity.category === 'small_wins' && opportunity.activityHint
        ? [opportunity.activityHint]
        : [];

    const check = validateNotificationCopy(
      nextTitle,
      nextBody,
      context.submittedConversationTexts ?? [],
      {
        userDisplayName: context.user?.displayName,
        hasPreservedProgress:
          opportunity.category === 'open_thread'
            ? Boolean(context.hasPreservedProgress)
            : undefined,
        enforceBrevity: true,
        forbiddenDetails,
      },
    );

    if (!check.valid) {
      return { composed: baseline, usedAiVariation: false };
    }

    return {
      composed: {
        ...baseline,
        templateVariantId: `${baseline.templateVariantId ?? baseline.templateId}_ai`,
        title: nextTitle,
        body: nextBody,
      },
      usedAiVariation: true,
    };
  } catch {
    return { composed: baseline, usedAiVariation: false };
  }
}
