/**
 * Core domain types for ATTUNE — Context-Aware Support Intelligence and Notification Orchestration.
 *
 * Design invariants:
 * 1. Protected information (unsent drafts, deleted drafts, keystrokes, clipboard content)
 *    is excluded from all persisted and engine data structures by design.
 * 2. Explicit signals are strictly distinguished from implicit behavioural signals.
 * 3. Implicit behavioural signals (such as inactivity duration) never encode emotional distress.
 * 4. All weights, limits, and thresholds represent prototype defaults, not clinical parameters.
 * 5. Semantic uncertainty values are heuristic indicators, not calibrated clinical confidence.
 */

export type OpportunityCategory =
  | 'requested_reminder'
  | 'essential_care'
  | 'goal_checkin'
  | 'gentle_exercise'
  | 'reflection_prompt'
  | 'little_moments'
  | 'open_thread'
  | 'small_wins';

export type SupportConcept =
  | 'unspoken_moment'
  | 'little_moments'
  | 'open_thread'
  | 'small_wins'
  | 'intentional_silence';

export type LittleMomentGameKey = 'tic_tac_toe' | 'memory_match';

export type OpportunityStatus =
  | 'DETECTED'
  | 'VALIDATED'
  | 'AWAITING_CLARIFICATION'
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
  | 'activity_interest'
  | 'preferred_window'
  | 'schedule_conflict'
  | 'quiet_hours'
  | 'request_for_space'
  | 'stop_reminders'
  | 'activity_discontinued'
  | 'category_preference'
  | 'direct_feedback'
  | 'safety_sensitive_context'
  | 'ambiguous_or_hypothetical'
  | 'engagement_frequency'
  | 'inactivity_duration'
  | 'completed_exercise'
  | 'unfinished_exercise'
  | 'continue_thread_intent'
  | 'reported_accomplishment'
  | 'notification_interaction'
  | 'recent_notification_frequency'
  | 'previous_activity_duration';

export type TemporalContext =
  | 'past'
  | 'present'
  | 'future'
  | 'hypothetical'
  | 'unspecified';

export type NegationOrContradictionStatus =
  | 'affirmative'
  | 'negated'
  | 'stopped'
  | 'opt_out_reminders'
  | 'contradictory';

export type ExtractionMethod = 'llm_adapter' | 'local_baseline' | 'structured_ui';

export interface SemanticProvenance {
  provider: string;
  model?: string;
  extractedAt: string;
  groundedInEventId: string;
}

/**
 * Phase 2 schema-validated structured semantic extraction output.
 * Every field is validated and grounded against the exact submitted ConversationEvent.
 */
export interface SemanticSignalExtraction {
  signalId: string;
  sourceConversationEventId: string;
  signalType: SignalType;
  supportingTextEvidence: string;
  userIntent: string;
  associatedActivityOrGoal: string | null;
  explicitOrInferred: 'explicit' | 'inferred';
  temporalContext: TemporalContext;
  relevantTimingPreference: string | null;
  negationOrContradictionStatus: NegationOrContradictionStatus;
  /** Heuristic indicator in [0, 1]; NOT calibrated clinical confidence */
  uncertaintyLevel: number;
  updatesExistingPreference: boolean;
  requiresUserConfirmation: boolean;
  extractionMethod: ExtractionMethod;
  provenance: SemanticProvenance;
}

export type SemanticErrorCode =
  | 'MISSING_CREDENTIALS'
  | 'INVALID_CREDENTIALS'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'INVALID_JSON'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'HALLUCINATED_EVIDENCE'
  | 'CONTRADICTORY_UNRESOLVED'
  | 'EMPTY_INPUT'
  | 'INPUT_TOO_LONG';

export type FeedbackType =
  | 'helpful'
  | 'not_helpful'
  | 'not_relevant'
  | 'bad_timing'
  | 'not_now'
  | 'remind_less'
  | 'disable_category'
  | 'pause_optional';

export type CommunicationStylePreference = 'warm' | 'minimal' | 'light_playful';

export type NotificationWindow = {
  /** Start hour in user's local IANA timezone (0-23) */
  startHour: number;
  /** End hour in user's local IANA timezone (0-23). Supports midnight crossing when startHour > endHour. */
  endHour: number;
  label?: string;
};

export interface QuietHoursConfig {
  enabled: boolean;
  /** Hour in user's local IANA timezone (0-23) */
  startHour: number;
  /** Minute (0-59) */
  startMinute: number;
  /** Hour in user's local IANA timezone (0-23). Can be <= startHour to cross midnight (e.g. 22:00 -> 07:00). */
  endHour: number;
  /** Minute (0-59) */
  endMinute: number;
}

export interface UserProfile {
  id: string;
  displayName: string;
  /** Valid IANA timezone identifier (e.g., "UTC", "America/New_York", "Asia/Kolkata") */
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
  /** Optional explicitly selected communication style preference (never inferred from cadence) */
  preferredCommunicationStyle?: CommunicationStylePreference;
  /** Local hours (0-23) where user previously indicated "Bad timing" */
  avoidTimingHours?: number[];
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
  | 'thread_released'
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
  /** Preserved remaining countdown seconds when a timed activity is paused */
  pausedRemainingSeconds?: number;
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
  /** Curated copy variant identifier used for linguistic repetition checks */
  templateVariantId?: string;
  /** Primary action label shown with the delivered notification */
  primaryActionLabel?: string;
  /** Distinguishes pre-existing imported synthetic history from ATTUNE simulation deliveries */
  origin?: 'imported_history' | 'attune_simulated';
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
  /** 0 = deterministic explicit state, 1 = high uncertainty (heuristic, non-clinical) */
  uncertainty: number;
  timestamp: string;
  suggestedCategory: OpportunityCategory | null;
  /** Non-diagnostic guard label for implicit signals */
  nonDiagnosticNote?: string;
  /** Phase 2 reconciliation & confirmation metadata */
  temporalContext?: TemporalContext;
  negationStatus?: NegationOrContradictionStatus;
  requiresUserConfirmation?: boolean;
  supersededBySignalId?: string;
  suppressionReason?: string;
  extractionMethod?: ExtractionMethod;
}

export interface SupersededSignalRecord {
  supersededSignalId: string;
  supersededBySignalId: string;
  targetActivityOrGoal: string | null;
  reason: string;
  reconciledAt: string;
}

export interface ReconciliationConflict {
  id: string;
  signalIds: string[];
  targetActivityOrGoal: string | null;
  description: string;
  requiresConfirmation: boolean;
}

export interface ReconciledContext {
  activeSignals: ContextSignal[];
  supersededSignals: SupersededSignalRecord[];
  conflicts: ReconciliationConflict[];
  blockedActivitiesOrGoals: string[];
  discontinuedActivitiesOrGoals: string[];
  completedTodayActivities: string[];
  deferUntilIso: string | null;
  avoidEveningWindows: boolean;
  requiresConfirmationSignals: ContextSignal[];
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
  | 'INTENTIONAL_SILENCE'
  | 'REQUIRES_USER_CONFIRMATION'
  | 'PREFERENCE_SUPERSEDED'
  | 'CONTRADICTORY_CONTEXT'
  | 'EXTRACTION_FAILED_ABSTAINED'
  | 'SCHEDULE_CONFLICT_DEFERRED'
  | 'REQUESTED_TIME_IN_QUIET_HOURS'
  | 'REQUESTED_TIME_PAST'
  | 'AMBIGUOUS_TIMING_CLARIFICATION';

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
    templateVariantId?: string;
    title: string;
    body: string;
    primaryActionLabel?: string;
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
  /** Original exact delivery ISO requested by the user (preserved across lifecycle transitions) */
  requestedFor?: string | null;
  /** Approximate time window when user requested a general period rather than an exact clock time */
  requestedWindow?: {
    label: string;
    startHour: number;
    endHour: number;
    isApproximate: boolean;
  } | null;
  earliestEligibleAt: string;
  /** Next re-evaluation checkpoint when deferred; never displayed as a confirmed delivery time */
  nextEvaluationAt?: string | null;
  expiresAt: string;
  relevanceInputs: RelevanceInputs;
  relevanceScore: number;
  status: OpportunityStatus;
  /** Confirmed scheduled delivery time (populated only when status is SCHEDULED or DELIVERED) */
  scheduledFor: string | null;
  /** Actual delivery timestamp recorded upon simulated delivery */
  deliveredAt?: string | null;
  /** How the timing expression was resolved */
  timingResolutionStatus?:
    | 'exact'
    | 'approximate_window'
    | 'ambiguous'
    | 'past_time'
    | 'quiet_hours_conflict'
    | 'immediate';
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
  /** Optional Phase 2 enriched metadata */
  structuredSignal?: SemanticSignalExtraction;
}

export interface SemanticExtractionResult {
  providerName: string;
  isLocalBaseline: boolean;
  mode: 'llm_live' | 'local_baseline' | 'local_fallback' | 'abstained';
  status: 'extracted' | 'insufficient_evidence' | 'failed_fallback' | 'abstained';
  items: SemanticExtractionItem[];
  structuredSignals: SemanticSignalExtraction[];
  insufficientEvidenceEventIds: string[];
  validationErrors: string[];
  errorCode?: SemanticErrorCode;
  fallbackReason?: string;
  notes: string[];
}

export interface CycleEvaluationSummary {
  evaluatedAt: string;
  signalsObserved: ContextSignal[];
  extractionResult: SemanticExtractionResult;
  reconciledContext?: ReconciledContext;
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
