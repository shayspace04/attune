/**
 * Core domain types for ATTUNE — Context-Aware Support Intelligence and Notification Orchestration.
 *
 * Design invariants:
 * 1. Protected information (unsent drafts, deleted drafts, keystrokes, clipboard content)
 *    is excluded from all persisted and engine data structures by design.
 * 2. Explicit signals are strictly distinguished from implicit behavioural signals.
 * 3. Implicit behavioural signals (such as inactivity duration) never encode emotional distress.
 * 4. All weights, limits, and thresholds represent prototype defaults, not clinical parameters.
 */

export type OpportunityCategory =
  | 'requested_reminder'
  | 'essential_care'
  | 'goal_checkin'
  | 'gentle_exercise'
  | 'reflection_prompt';

export type OpportunityStatus =
  | 'DETECTED'
  | 'VALIDATED'
  | 'SCHEDULED'
  | 'DEFERRED'
  | 'DELIVERED'
  | 'SUPPRESSED'
  | 'CANCELLED'
  | 'EXPIRED';

export type DecisionAction =
  | 'SEND'
  | 'SCHEDULE'
  | 'DEFER'
  | 'SUPPRESS'
  | 'CANCEL'
  | 'EXPIRE'
  | 'ABSTAIN';

export type SignalCategory = 'explicit' | 'implicit';

export type SignalType =
  | 'notification_consent'
  | 'requested_reminder'
  | 'user_goal'
  | 'preferred_activity'
  | 'preferred_window'
  | 'quiet_hours'
  | 'request_for_space'
  | 'category_preference'
  | 'direct_feedback'
  | 'safety_sensitive_context'
  | 'engagement_frequency'
  | 'inactivity_duration'
  | 'completed_exercise'
  | 'unfinished_exercise'
  | 'notification_interaction'
  | 'recent_notification_frequency'
  | 'previous_activity_duration';

export type FeedbackType =
  | 'helpful'
  | 'not_helpful'
  | 'not_now'
  | 'remind_less'
  | 'disable_category'
  | 'pause_optional';

export type NotificationWindow = {
  /** Start hour in 24h local time (0-23) */
  startHour: number;
  /** End hour in 24h local time (0-23). Supports midnight crossing when startHour > endHour. */
  endHour: number;
  label?: string;
};

export interface QuietHoursConfig {
  enabled: boolean;
  /** Hour in 24h local time (0-23) */
  startHour: number;
  /** Minute (0-59) */
  startMinute: number;
  /** Hour in 24h local time (0-23). Can be <= startHour to cross midnight (e.g. 22:00 -> 07:00). */
  endHour: number;
  /** Minute (0-59) */
  endMinute: number;
}

export interface UserProfile {
  id: string;
  displayName: string;
  /** IANA timezone string or UTC offset label for display */
  timezone: string;
  createdAt: string;
  /** Explicit note marking synthetic demo fixtures vs newly created users */
  isSyntheticFixture: boolean;
}

export interface UserPreferences {
  selectedGoals: string[];
  preferredActivities: string[];
  preferredWindows: NotificationWindow[];
  quietHours: QuietHoursConfig;
  disabledCategories: OpportunityCategory[];
  /** Adjustable prototype frequency limits (user-modifiable via adaptive feedback) */
  maxOptionalPerDay: number;
  maxOptionalRolling7Days: number;
  cooldownHours: number;
  /** Optional explicit quiet/low-pressure mode without full pause */
  lowPressureMode: boolean;
}

export interface ConsentSettings {
  /** User explicitly consented to support notification orchestration */
  notificationConsent: boolean;
  /** OS/device-level notifications currently enabled */
  notificationsEnabled: boolean;
  /** User consented to permitted context signal observation */
  contextObservationConsent: boolean;
  /** User paused optional nudges indefinitely or until pausedUntil */
  optionalNudgesPaused: boolean;
  pausedUntil: string | null;
  lastUpdatedAt: string;
}

export interface ConversationEvent {
  id: string;
  userId: string;
  /** Must be true — unsent drafts are never allowed into ConversationEvent */
  submitted: true;
  timestamp: string;
  /** Submitted text explicitly sent by the user */
  text: string;
  /** Optional structured intent tags chosen via UI chips (e.g. Unspoken Moment selections) */
  selectedActionChip?: 'choose_feeling' | 'quiet_activity' | 'take_a_moment' | 'continue_later';
  selectedFeelingTag?: string;
  requestedReminderCategory?: OpportunityCategory;
  requestedReminderDelayHours?: number;
}

export type ActivityEventType =
  | 'exercise_started'
  | 'exercise_completed'
  | 'exercise_unfinished'
  | 'goal_updated'
  | 'mood_checkin'
  | 'quiet_activity_used'
  | 'took_a_moment'
  | 'continued_later';

export interface ActivityEvent {
  id: string;
  userId: string;
  type: ActivityEventType;
  timestamp: string;
  activityName: string;
  associatedGoal?: string;
  durationMinutes?: number;
  /** Optional category linked for activity-completion cancellation */
  relatedCategory?: OpportunityCategory;
}

export type NotificationOutcome =
  | 'delivered'
  | 'opened'
  | 'dismissed'
  | 'ignored'
  | 'cancelled_before_delivery';

export interface NotificationEvent {
  id: string;
  userId: string;
  opportunityId: string;
  category: OpportunityCategory;
  isOptionalNudge: boolean;
  timestamp: string;
  outcome: NotificationOutcome;
  composedTitle: string;
  composedBody: string;
}

export interface ContextSignal {
  id: string;
  userId: string;
  signalCategory: SignalCategory;
  signalType: SignalType;
  /** Structured preference, goal, or behavioral observation */
  extractedValue: string;
  /** Supporting event IDs providing provenance */
  supportingEventIds: string[];
  /** Brief excerpt from explicitly submitted content where appropriate */
  evidenceExcerpt: string | null;
  isExplicit: boolean;
  /** 0 = deterministic explicit state, 1 = high uncertainty */
  uncertainty: number;
  timestamp: string;
  suggestedCategory: OpportunityCategory | null;
  /** Non-diagnostic guard label for implicit signals */
  nonDiagnosticNote?: string;
}

export interface RelevanceInputs {
  goalAlignment: number;
  explicitPreferenceAlignment: number;
  evidenceRecency: number;
  priorHelpfulness: number;
  timingSuitability: number;
  notificationFatigue: number;
  contextUncertainty: number;
}

export interface ScoringWeights {
  readonly isPrototypeAssumption: true;
  goalAlignment: number;
  explicitPreferenceAlignment: number;
  evidenceRecency: number;
  priorHelpfulness: number;
  timingSuitability: number;
  notificationFatiguePenalty: number;
  contextUncertaintyPenalty: number;
  minRelevanceThreshold: number;
}

export type DecisionReasonCode =
  | 'CONSENT_WITHDRAWN'
  | 'NOTIFICATIONS_DISABLED'
  | 'CONTEXT_OBSERVATION_DISABLED'
  | 'EXPLICIT_SPACE_REQUESTED'
  | 'OPTIONAL_NUDGES_PAUSED'
  | 'CATEGORY_DISABLED'
  | 'QUIET_HOURS_ACTIVE'
  | 'COOLDOWN_ACTIVE'
  | 'DAILY_BUDGET_REACHED'
  | 'ROLLING_7D_BUDGET_REACHED'
  | 'DUPLICATE_OPPORTUNITY'
  | 'ACTIVITY_ALREADY_COMPLETED'
  | 'OPPORTUNITY_EXPIRED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'SAFETY_SENSITIVE_EXCLUDED'
  | 'RELEVANCE_BELOW_THRESHOLD'
  | 'LOWER_PRIORITY_IN_COMPETITION'
  | 'REPRIORITISED_BY_HIGHER_OPPORTUNITY'
  | 'EXPLICITLY_REQUESTED_REMINDER'
  | 'ELIGIBLE_WITHIN_BUDGET'
  | 'SCHEDULED_FOR_ELIGIBLE_WINDOW'
  | 'REVALIDATED_FOR_DELIVERY'
  | 'INTENTIONAL_SILENCE';

export interface DecisionReason {
  code: DecisionReasonCode;
  message: string;
  observedFact: string;
  policyRule: string;
}

export interface DecisionResult {
  opportunityId: string;
  action: DecisionAction;
  resultingStatus: OpportunityStatus;
  evaluatedAt: string;
  scheduledFor: string | null;
  reasons: DecisionReason[];
  relevanceScore: number;
  /** Marks intentional non-interruption as an affirmative product outcome */
  intentionalSilence: boolean;
  /** Composed lock-screen-safe copy when action === 'SEND' or 'SCHEDULE' */
  composedNotification?: {
    templateId: string;
    title: string;
    body: string;
    isPrototypeContent: true;
  };
}

export interface SupportOpportunity {
  id: string;
  userId: string;
  category: OpportunityCategory;
  /**
   * Explicitly requested reminders and essential care are distinguished from optional nudges.
   * Optional nudges are subject to optional attention budget and optional pause controls.
   */
  isOptionalNudge: boolean;
  supportingEventIds: string[];
  supportingSignalIds: string[];
  associatedGoal: string | null;
  activityHint: string | null;
  createdAt: string;
  earliestEligibleAt: string;
  expiresAt: string;
  relevanceInputs: RelevanceInputs;
  relevanceScore: number;
  status: OpportunityStatus;
  scheduledFor: string | null;
  decisionHistory: DecisionResult[];
}

export interface AttentionBudgetConfig {
  readonly isPrototypeDefault: true;
  maxOptionalPerDay: number;
  maxOptionalRolling7Days: number;
  cooldownHours: number;
  dismissalPenaltyThreshold: number;
  /** Number of days over which recent dismissals tighten the budget */
  dismissalLookbackDays: number;
}

export interface AttentionBudget {
  userId: string;
  evaluatedAt: string;
  effectiveDailyLimit: number;
  effectiveRolling7DayLimit: number;
  effectiveCooldownHours: number;
  optionalSentToday: number;
  optionalSentRolling7Days: number;
  recentDismissalsCount: number;
  hoursSinceLastNotification: number | null;
  cooldownRemainingHours: number;
  canSendOptionalNow: boolean;
  blockingReasons: DecisionReason[];
}

export interface NotificationTemplate {
  id: string;
  category: OpportunityCategory;
  title: string;
  /** Supports optional {goal} or {activity} safe placeholders — never raw conversation text */
  bodyTemplate: string;
  isPrototypeContent: true;
  reviewStatus: 'requires_clinical_and_content_review';
  tone: 'neutral_supportive';
}

export interface FeedbackEvent {
  id: string;
  userId: string;
  timestamp: string;
  type: FeedbackType;
  opportunityId?: string;
  category?: OpportunityCategory;
  note?: string;
}

export interface SemanticExtractionItem {
  signalType: SignalType;
  extractedPreferenceOrGoal: string;
  supportingEventId: string;
  evidenceExcerpt: string;
  isExplicit: boolean;
  uncertainty: number;
  timestamp: string;
  suggestedOpportunityCategory: OpportunityCategory | null;
}

export interface SemanticExtractionResult {
  providerName: string;
  isLocalBaseline: boolean;
  status: 'extracted' | 'insufficient_evidence';
  items: SemanticExtractionItem[];
  insufficientEvidenceEventIds: string[];
  notes: string[];
}

export interface CycleEvaluationSummary {
  evaluatedAt: string;
  signalsObserved: ContextSignal[];
  extractionResult: SemanticExtractionResult;
  attentionBudget: AttentionBudget;
  decisions: DecisionResult[];
}

export interface SimulationState {
  user: UserProfile;
  preferences: UserPreferences;
  consent: ConsentSettings;
  conversationEvents: ConversationEvent[];
  activityEvents: ActivityEvent[];
  notificationEvents: NotificationEvent[];
  feedbackEvents: FeedbackEvent[];
  observedSignals: ContextSignal[];
  opportunities: SupportOpportunity[];
  lastEvaluatedAt: string | null;
  lastCycleSummary: CycleEvaluationSummary | null;
}
