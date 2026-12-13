import type {
  ConversationEvent,
  ExtractionMethod,
  NegationOrContradictionStatus,
  OpportunityCategory,
  SemanticErrorCode,
  SemanticSignalExtraction,
  SignalType,
  TemporalContext,
} from '../types/models.ts';
import { isLittleMomentsTopic } from './littleMomentsGames.ts';

export const ALLOWED_SEMANTIC_SIGNAL_TYPES: readonly SignalType[] = [
  'requested_reminder',
  'user_goal',
  'preferred_activity',
  'activity_interest',
  'preferred_window',
  'schedule_conflict',
  'request_for_space',
  'stop_reminders',
  'activity_discontinued',
  'completed_exercise',
  'continue_thread_intent',
  'reported_accomplishment',
  'safety_sensitive_context',
  'ambiguous_or_hypothetical',
  'direct_feedback',
];

export const ALLOWED_TEMPORAL_CONTEXTS: readonly TemporalContext[] = [
  'past',
  'present',
  'future',
  'hypothetical',
  'unspecified',
];

export const ALLOWED_NEGATION_STATUSES: readonly NegationOrContradictionStatus[] = [
  'affirmative',
  'negated',
  'stopped',
  'opt_out_reminders',
  'contradictory',
];

export const MAX_SUBMITTED_MESSAGE_CHARS = 2000;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Verifies that `evidence` actually appears inside the submitted event's text
 * (case- and whitespace-normalized), rejecting hallucinated quotes.
 */
export function isEvidenceGroundedInEvent(
  evidence: string,
  event: ConversationEvent,
): boolean {
  const normEvidence = normalizeWhitespace(evidence);
  const normSource = normalizeWhitespace(event.text);

  if (!normEvidence || !normSource) {
    return false;
  }

  return normSource.includes(normEvidence);
}

export function mapSignalTypeToSuggestedCategory(
  signal: SemanticSignalExtraction,
): OpportunityCategory | null {
  if (
    signal.negationOrContradictionStatus === 'negated' ||
    signal.negationOrContradictionStatus === 'stopped' ||
    signal.negationOrContradictionStatus === 'opt_out_reminders' ||
    signal.negationOrContradictionStatus === 'contradictory' ||
    signal.temporalContext === 'past' ||
    signal.temporalContext === 'hypothetical' ||
    signal.requiresUserConfirmation
  ) {
    return null;
  }

  switch (signal.signalType) {
    case 'requested_reminder':
      return 'requested_reminder';
    case 'user_goal':
      return isLittleMomentsTopic(signal.associatedActivityOrGoal)
        ? 'little_moments'
        : 'goal_checkin';
    case 'preferred_activity':
      return isLittleMomentsTopic(signal.associatedActivityOrGoal)
        ? 'little_moments'
        : 'gentle_exercise';
    case 'direct_feedback':
      return signal.associatedActivityOrGoal?.startsWith('feeling_tag:')
        ? 'reflection_prompt'
        : null;
    case 'continue_thread_intent':
      return 'open_thread';
    case 'reported_accomplishment':
      return 'small_wins';
    default:
      return null;
  }
}

export interface SchemaValidationOutcome {
  valid: boolean;
  signals: SemanticSignalExtraction[];
  errors: string[];
  errorCode?: SemanticErrorCode;
}

export interface RawCandidateSignal {
  signalId?: unknown;
  sourceConversationEventId?: unknown;
  signalType?: unknown;
  supportingTextEvidence?: unknown;
  userIntent?: unknown;
  associatedActivityOrGoal?: unknown;
  explicitOrInferred?: unknown;
  temporalContext?: unknown;
  relevantTimingPreference?: unknown;
  negationOrContradictionStatus?: unknown;
  uncertaintyLevel?: unknown;
  updatesExistingPreference?: unknown;
  requiresUserConfirmation?: unknown;
}

/**
 * Validates and grounds an untrusted raw semantic response (e.g. from an LLM API)
 * against submitted ConversationEvents.
 */
export function validateAndGroundSemanticPayload(
  rawPayload: unknown,
  submittedEvents: readonly ConversationEvent[],
  metadata: {
    extractionMethod: ExtractionMethod;
    provider: string;
    model?: string;
    extractedAt: string;
  },
): SchemaValidationOutcome {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      valid: false,
      signals: [],
      errors: ['Semantic payload must be a JSON object with a "signals" array.'],
      errorCode: 'SCHEMA_VALIDATION_FAILED',
    };
  }

  const obj = rawPayload as Record<string, unknown>;
  if (!Array.isArray(obj.signals)) {
    return {
      valid: false,
      signals: [],
      errors: ['Semantic payload missing required "signals" array.'],
      errorCode: 'SCHEMA_VALIDATION_FAILED',
    };
  }

  const eventMap = new Map(submittedEvents.map((e) => [e.id, e]));
  const validated: SemanticSignalExtraction[] = [];
  const errors: string[] = [];
  let errorCode: SemanticErrorCode | undefined;

  for (let idx = 0; idx < obj.signals.length; idx++) {
    const raw = obj.signals[idx] as RawCandidateSignal;
    if (!raw || typeof raw !== 'object') {
      errors.push(`Signal[${idx}] is not an object.`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    const sourceId = raw.sourceConversationEventId;
    if (typeof sourceId !== 'string' || !eventMap.has(sourceId)) {
      errors.push(`Signal[${idx}] references non-existent sourceConversationEventId "${String(sourceId)}".`);
      errorCode = 'HALLUCINATED_EVIDENCE';
      continue;
    }

    const sourceEvent = eventMap.get(sourceId)!;

    if (
      typeof raw.signalType !== 'string' ||
      !ALLOWED_SEMANTIC_SIGNAL_TYPES.includes(raw.signalType as SignalType)
    ) {
      errors.push(`Signal[${idx}] has unsupported signalType "${String(raw.signalType)}".`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (typeof raw.supportingTextEvidence !== 'string' || raw.supportingTextEvidence.trim().length === 0) {
      errors.push(`Signal[${idx}] missing supportingTextEvidence.`);
      errorCode = 'HALLUCINATED_EVIDENCE';
      continue;
    }

    if (
      metadata.extractionMethod !== 'structured_ui' &&
      !isEvidenceGroundedInEvent(raw.supportingTextEvidence, sourceEvent)
    ) {
      errors.push(
        `Signal[${idx}] evidence "${raw.supportingTextEvidence}" does not exist in source event ${sourceId}.`,
      );
      errorCode = 'HALLUCINATED_EVIDENCE';
      continue;
    }

    if (typeof raw.userIntent !== 'string' || raw.userIntent.trim().length === 0) {
      errors.push(`Signal[${idx}] missing userIntent.`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (raw.explicitOrInferred !== 'explicit' && raw.explicitOrInferred !== 'inferred') {
      errors.push(`Signal[${idx}] invalid explicitOrInferred "${String(raw.explicitOrInferred)}".`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (
      typeof raw.temporalContext !== 'string' ||
      !ALLOWED_TEMPORAL_CONTEXTS.includes(raw.temporalContext as TemporalContext)
    ) {
      errors.push(`Signal[${idx}] invalid temporalContext "${String(raw.temporalContext)}".`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (
      typeof raw.negationOrContradictionStatus !== 'string' ||
      !ALLOWED_NEGATION_STATUSES.includes(
        raw.negationOrContradictionStatus as NegationOrContradictionStatus,
      )
    ) {
      errors.push(
        `Signal[${idx}] invalid negationOrContradictionStatus "${String(raw.negationOrContradictionStatus)}".`,
      );
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (
      typeof raw.uncertaintyLevel !== 'number' ||
      Number.isNaN(raw.uncertaintyLevel) ||
      raw.uncertaintyLevel < 0 ||
      raw.uncertaintyLevel > 1
    ) {
      errors.push(`Signal[${idx}] uncertaintyLevel must be a number between 0 and 1.`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    if (
      typeof raw.updatesExistingPreference !== 'boolean' ||
      typeof raw.requiresUserConfirmation !== 'boolean'
    ) {
      errors.push(`Signal[${idx}] updatesExistingPreference and requiresUserConfirmation must be booleans.`);
      errorCode = errorCode ?? 'SCHEMA_VALIDATION_FAILED';
      continue;
    }

    const associatedActivityOrGoal =
      raw.associatedActivityOrGoal === null || raw.associatedActivityOrGoal === undefined
        ? null
        : typeof raw.associatedActivityOrGoal === 'string'
          ? raw.associatedActivityOrGoal.trim() || null
          : null;

    const relevantTimingPreference =
      raw.relevantTimingPreference === null || raw.relevantTimingPreference === undefined
        ? null
        : typeof raw.relevantTimingPreference === 'string'
          ? raw.relevantTimingPreference.trim() || null
          : null;

    const signalId =
      typeof raw.signalId === 'string' && raw.signalId.trim().length > 0
        ? raw.signalId.trim()
        : `sem_${sourceId}_${idx}`;

    validated.push({
      signalId,
      sourceConversationEventId: sourceId,
      signalType: raw.signalType as SignalType,
      supportingTextEvidence: raw.supportingTextEvidence.trim(),
      userIntent: raw.userIntent.trim(),
      associatedActivityOrGoal,
      explicitOrInferred: raw.explicitOrInferred,
      temporalContext: raw.temporalContext as TemporalContext,
      relevantTimingPreference,
      negationOrContradictionStatus: raw.negationOrContradictionStatus as NegationOrContradictionStatus,
      uncertaintyLevel: Number(raw.uncertaintyLevel.toFixed(3)),
      updatesExistingPreference: raw.updatesExistingPreference,
      requiresUserConfirmation:
        raw.requiresUserConfirmation ||
        raw.negationOrContradictionStatus === 'contradictory' ||
        raw.temporalContext === 'hypothetical',
      extractionMethod: metadata.extractionMethod,
      provenance: {
        provider: metadata.provider,
        model: metadata.model,
        extractedAt: metadata.extractedAt,
        groundedInEventId: sourceId,
      },
    });
  }

  return {
    valid: errors.length === 0,
    signals: validated,
    errors,
    errorCode,
  };
}
