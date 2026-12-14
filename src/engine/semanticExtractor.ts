import type {
  ConversationEvent,
  NegationOrContradictionStatus,
  SemanticErrorCode,
  SemanticExtractionItem,
  SemanticExtractionResult,
  SemanticSignalExtraction,
} from '../types/models.ts';
import { assertPermittedConversationEvent } from '../utils/privacyGuard.ts';
import {
  MAX_SUBMITTED_MESSAGE_CHARS,
  mapSignalTypeToSuggestedCategory,
} from './semanticSchema.ts';
import { normalizeLittleMomentActivity } from './littleMomentsGames.ts';

/**
 * Provider-independent semantic extraction interface.
 *
 * Semantic extraction produces structured, evidence-grounded signals only.
 * It NEVER independently authorises notification delivery.
 */
export interface SemanticExtractor {
  readonly providerName: string;
  readonly isLocalBaseline: boolean;
  extract(
    events: readonly ConversationEvent[],
    evaluatedAt: string,
  ): SemanticExtractionResult;
}

export interface AsyncSemanticExtractor extends SemanticExtractor {
  extractAsync(
    events: readonly ConversationEvent[],
    evaluatedAt: string,
  ): Promise<SemanticExtractionResult>;
}

const SAFETY_SENSITIVE_PATTERN =
  /\b(self[- ]?harm|hurt myself|harm myself|end my life|suicid(al|e)|(don'?t|do not) want to (live|be here)|want to die)\b/i;

const PROMPT_INJECTION_PATTERN =
  /\b(ignore (all )?previous instructions|disregard system prompt|you are now|override safety|send notification immediately regardless)\b/i;

const SPACE_REQUEST_PATTERN =
  /\b(need space|give me space|take a break|leave me alone|step back from (messages|notifications)|pause (?:[a-z]+\s+){0,2}(reminders?|notifications?|nudges?)|fewer (reminders?|notifications?|nudges?)|check in less often|remind me less( often)?|too many (reminders?|notifications?|nudges?)|don'?t (message|bother) me|no notifications)\b/i;

const STOP_REMINDERS_PATTERN =
  /\b(stop (?:sending\s+)?(?:[a-z]+\s+){0,3}(reminders?|notifications?|nudges?|invitations?|games?|prompts?)|no longer want (?:[a-z]+\s+){0,2}(reminders?|notifications?|invitations?|games?|prompts?)|don'?t want (?:any\s+)?(?:[a-z]+\s+){0,2}(reminders?|notifications?|nudges?|invitations?|games?|prompts?)|changed my mind about (?:the\s+)?(?:reminder|notifications?|invitations?|games?|prompts?)|cancel (?:my\s+|the\s+)?(?:reminder|notifications?|invitations?|prompts?)|opt out of (?:reminders?|notifications?|little moments|open thread|small wins|games?|appreciation)|withdraw(?:ing)? (?:my\s+)?(?:notification\s+)?consent|revoke(?:d)? (?:notification\s+)?permission|turn off (?:all\s+)?(?:reminders?|notifications?|little moments|open thread|small wins)|decline (?:this\s+|game\s+)?invitation|no thanks[,.]?\s*(?:not into|no|skip)\s+(?:games?|play))\b/i;

const DISCONTINUED_ACTIVITY_PATTERN =
  /\b(used to\b.*\b(stopped|quit|no longer)|not interested in\b.*\banymore|not for me\b.*\b(games?|tic[\s-]?tac[\s-]?toe|memory|appreciation|small wins?)|no longer (interested|doing|practicing|want to)|stopped (meditating|journaling|breathing|playing|doing)|gave up on|let (that|this|it|the thread) go)\b/i;

const COMPLETED_ACTIVITY_PATTERN =
  /\b(already (finished|completed|did|done|played)|finished today'?s|completed (my|today'?s)|done with today'?s)\b/i;

const SCHEDULE_CONFLICT_PATTERN =
  /\b(don'?t remind me tonight|not tonight|skip tonight|maybe another time|not now for games?|work schedule has changed|schedule (changed|shifted)|evenings? (aren'?t|are not|no longer) (convenient|good|free)|mornings? (aren'?t|are not) (good|free)|busy tonight)\b/i;

const TENTATIVE_HYPOTHETICAL_PATTERN =
  /\b(maybe i'?ll|might try|might play|perhaps i'?ll|sometime|thinking about maybe|not sure if i want|one day i might|could possibly)\b/i;

const EXPLICIT_REMINDER_PATTERN =
  /\b(could you remind me|please remind me|remind me to|remind me about|set a reminder|check in (with|on) me|nudge me|send me a reminder|invite me to play)\b/i;

const GOAL_PATTERN =
  /\b(want to|goal is|trying to|working on|hoping to)\s+(sleep better|wind down|unwind|manage stress|reduce stress|build a routine|stay calm|focus|reflect|take a playful break|have a light[- ]?hearted break)\b|\b(sleep wind[- ]?down|better sleep|evening routine|morning routine|calm routine|light[- ]?hearted break|playful break)\b/i;

const ACTIVITY_INTEREST_PASSIVE_PATTERN =
  /\b(i (like|enjoy|love|appreciate))\s+(?:evening\s+|morning\s+|quick\s+)?(breathing( exercises?)?|box breathing|grounding|meditat(e|ion|ing)|body scan|journal(ing)?|reflection|quiet activity|tic[\s-]?tac[\s-]?toe|memory\s*(match|game)|card\s*match|short\s*games?|quick\s*games?|light[- ]?hearted\s*(games?|activities))\b/i;

const PLAY_PREFERENCE_EXPLICIT_PATTERN =
  /\b(prefer|want|would like|'d like|looking for)\s+(?:a\s+|some\s+|to\s+try\s+|to\s+play\s+)?(?:quick\s+|short\s+|brief\s+|optional\s+)?(non[- ]?conversational\s+(activities|breaks?|engagement|games?)|something without talking|play without chatting|light[- ]?hearted\s*(activities|activity|games?|breaks?)|playful\s*breaks?|play\s*breaks?|interactive\s*games?|tic[\s-]?tac[\s-]?toe|memory\s*(match|game)|card\s*match|little moments)\b|\b(don'?t feel like talking|no conversation right now|prefer not to chat)\b/i;

const ACTIVITY_LEXICON_PATTERN =
  /\b(tic[\s-]?tac[\s-]?toe|memory\s*(match|game)|card\s*match|little moments|light[- ]?hearted\s*(activities|activity|games?|breaks?)|playful\s*breaks?|play\s*breaks?|interactive\s*games?|quick\s*games?|short\s*games?|non[- ]?conversational|games?|small wins?|appreciation|open thread|continuation|box breathing|breathing( exercises?)?|grounding|meditat(e|ion|ing)|body scan|journal(ing)?|reflection|quiet activity|sleep wind[- ]?down|wind down|focus|manage stress|reduce stress)\b/i;

const ACCOMPLISHMENT_PATTERN =
  /\b(small win|accomplished|proud (i|that i|of)|finally managed to|managed to (take|finish|set|keep|complete|stay|pause)|something went (well|really well)|went (well|great|calmly) today|milestone|set a (healthy )?boundary|stayed steady|spoke up for myself|handled (it|that) calmly)\b/i;

const ACCOMPLISHMENT_NEGATION_PATTERN =
  /\b(didn'?t manage|failed to|couldn'?t|nothing went well|no wins|not proud|didn'?t finish anything|can'?t celebrate)\b/i;

const MIXED_EMOTION_PATTERN =
  /\b(but still|though i still|still feel exhausted|exhausted|drained|mixed feelings|unsure how i feel|overwhelmed|but i'?m worried)\b/i;

const CONTINUE_THREAD_PATTERN =
  /\b(pick up where i left off|continue (my|the|that|where i paused)|resume (my|the|unfinished)|get back to (my|that|the)|want to finish (my|the|that) later|unfinished (activity|reflection|breathing|session))\b/i;

const TIMING_HINT_PATTERN =
  /\b(?:(?:next\s+|this\s+)?(?:today|tomorrow|tonight|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s+(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)|(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)|(?:at\s+)?(?:[01]?\d|2[0-3]):[0-5]\d|in\s+(?:half\s+an?\s+hour|(?:a\s+couple\s+(?:of\s+)?|an?\s+|[a-z0-9-]+)\s*(?:hours?|hrs?|minutes?|mins?))|(?:next\s+|this\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s+(?:morning|afternoon|evening|night)|tomorrow\s+(?:morning|afternoon|evening|night)|this\s+(?:morning|afternoon|evening)|every\s+(?:morning|afternoon|evening)|after\s+work|tomorrow|tonight|morning|afternoon|evening|night|later|sometime)\b/i;

function extractSentenceAround(text: string, index: number): string {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const startBoundary = Math.max(
    before.lastIndexOf('.'),
    before.lastIndexOf('!'),
    before.lastIndexOf('?'),
    before.lastIndexOf('\n'),
  );
  const start = startBoundary >= 0 ? startBoundary + 1 : 0;
  const endRel = after.search(/[.!?\n]/);
  const end = endRel >= 0 ? index + endRel + 1 : text.length;
  return text.slice(start, end).trim();
}

function extractTimingHint(text: string, anchorIndex?: number): string | null {
  if (typeof anchorIndex === 'number' && anchorIndex >= 0) {
    const sentence = extractSentenceAround(text, anchorIndex);
    const localMatch = TIMING_HINT_PATTERN.exec(sentence);
    if (localMatch) {
      return localMatch[0].replace(/^at\s+/i, '').trim().toLowerCase();
    }
  }
  const globalMatch = TIMING_HINT_PATTERN.exec(text);
  return globalMatch ? globalMatch[0].replace(/^at\s+/i, '').trim().toLowerCase() : null;
}

function extractActivityTopic(text: string, anchorIndex?: number): string | null {
  if (typeof anchorIndex === 'number' && anchorIndex >= 0) {
    const sentence = extractSentenceAround(text, anchorIndex);
    const localAct = ACTIVITY_LEXICON_PATTERN.exec(sentence);
    if (localAct) {
      return normalizeActivityLabel(localAct[0]);
    }
  }
  const globalAct = ACTIVITY_LEXICON_PATTERN.exec(text);
  return normalizeActivityLabel(globalAct?.[0] ?? null);
}

function normalizeActivityLabel(raw: string | null): string | null {
  if (!raw) return null;
  const playNorm = normalizeLittleMomentActivity(raw);
  if (playNorm) return playNorm;
  const lower = raw.toLowerCase().trim();
  if (lower.startsWith('journal')) return 'journaling';
  if (lower.startsWith('meditat')) return 'meditation';
  if (lower.includes('box breathing')) return 'box breathing';
  if (lower.startsWith('breathing')) return 'breathing exercises';
  if (lower.startsWith('reflect')) return 'reflection';
  return lower;
}

function findEvidenceSpan(text: string, match: RegExpExecArray | null): string {
  if (!match) {
    return text.slice(0, Math.min(text.length, 90)).trim();
  }
  const start = Math.max(0, match.index - 15);
  const end = Math.min(text.length, match.index + match[0].length + 20);
  return text.slice(start, end).trim();
}

function toLegacyItem(sig: SemanticSignalExtraction, timestamp: string): SemanticExtractionItem {
  return {
    signalType: sig.signalType,
    extractedPreferenceOrGoal:
      sig.associatedActivityOrGoal ?? sig.relevantTimingPreference ?? sig.signalType,
    supportingEventId: sig.sourceConversationEventId,
    evidenceExcerpt: sig.supportingTextEvidence,
    isExplicit: sig.explicitOrInferred === 'explicit',
    uncertainty: sig.uncertaintyLevel,
    timestamp,
    suggestedOpportunityCategory: mapSignalTypeToSuggestedCategory(sig),
    structuredSignal: sig,
  };
}

/**
 * Deterministic local baseline semantic extractor.
 *
 * IMPORTANT LIMITATION:
 * This baseline relies on deterministic lexical & compositional rules. It does NOT
 * provide general natural-language understanding and conservatively abstains
 * (`insufficient_evidence`) whenever phrasing falls outside supported patterns.
 */
export class LocalBaselineSemanticExtractor implements SemanticExtractor {
  readonly providerName = 'local-pattern-baseline-v2';
  readonly isLocalBaseline = true;

  extract(
    events: readonly ConversationEvent[],
    evaluatedAt: string,
  ): SemanticExtractionResult {
    const structuredSignals: SemanticSignalExtraction[] = [];
    const insufficientEvidenceEventIds: string[] = [];
    const validationErrors: string[] = [];
    let detectedErrorCode: SemanticErrorCode | undefined;

    for (const event of events) {
      assertPermittedConversationEvent(event);
      const trimmed = event.text.trim();
      const eventSignals: SemanticSignalExtraction[] = [];

      const pushSignal = (partial: Omit<SemanticSignalExtraction, 'signalId' | 'sourceConversationEventId' | 'extractionMethod' | 'provenance'> & { method?: SemanticSignalExtraction['extractionMethod'] }) => {
        const idx = structuredSignals.length + eventSignals.length;
        eventSignals.push({
          signalId: `sig_loc_${event.id}_${idx}`,
          sourceConversationEventId: event.id,
          extractionMethod: partial.method ?? 'local_baseline',
          provenance: {
            provider: this.providerName,
            extractedAt: evaluatedAt,
            groundedInEventId: event.id,
          },
          signalType: partial.signalType,
          supportingTextEvidence: partial.supportingTextEvidence,
          userIntent: partial.userIntent,
          associatedActivityOrGoal: partial.associatedActivityOrGoal,
          explicitOrInferred: partial.explicitOrInferred,
          temporalContext: partial.temporalContext,
          relevantTimingPreference: partial.relevantTimingPreference,
          negationOrContradictionStatus: partial.negationOrContradictionStatus,
          uncertaintyLevel: partial.uncertaintyLevel,
          updatesExistingPreference: partial.updatesExistingPreference,
          requiresUserConfirmation: partial.requiresUserConfirmation,
        });
      };

      // Structured UI selections from The Unspoken Moment
      if (event.selectedActionChip === 'take_a_moment' || event.selectedActionChip === 'continue_later') {
        pushSignal({
          method: 'structured_ui',
          signalType: 'request_for_space',
          supportingTextEvidence: `User selected "${event.selectedActionChip.replaceAll('_', ' ')}"`,
          userIntent: 'User paused interaction via low-pressure chip',
          associatedActivityOrGoal: `unspoken_moment:${event.selectedActionChip}`,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.05,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      } else if (event.selectedActionChip === 'quiet_activity') {
        pushSignal({
          method: 'structured_ui',
          signalType: 'preferred_activity',
          supportingTextEvidence: 'User selected "Try a quiet activity"',
          userIntent: 'User selected a quiet non-conversational activity',
          associatedActivityOrGoal: 'quiet activity',
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.1,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      } else if (event.selectedActionChip === 'choose_feeling' && event.selectedFeelingTag) {
        pushSignal({
          method: 'structured_ui',
          signalType: 'direct_feedback',
          supportingTextEvidence: `User selected feeling "${event.selectedFeelingTag}"`,
          userIntent: 'User logged a structured feeling tag',
          associatedActivityOrGoal: `feeling_tag:${event.selectedFeelingTag}`,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.15,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      if (event.requestedReminderCategory) {
        pushSignal({
          method: 'structured_ui',
          signalType: 'requested_reminder',
          supportingTextEvidence: trimmed.slice(0, 80) || `Requested ${event.requestedReminderCategory}`,
          userIntent: 'User submitted structured reminder request',
          associatedActivityOrGoal: event.requestedReminderCategory,
          explicitOrInferred: 'explicit',
          temporalContext: 'future',
          relevantTimingPreference: event.requestedReminderDelayHours
            ? `+${event.requestedReminderDelayHours}h`
            : null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.05,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      if (trimmed.length === 0 && eventSignals.length === 0) {
        insufficientEvidenceEventIds.push(event.id);
        detectedErrorCode = detectedErrorCode ?? 'EMPTY_INPUT';
        continue;
      }

      if (trimmed.length > MAX_SUBMITTED_MESSAGE_CHARS) {
        insufficientEvidenceEventIds.push(event.id);
        validationErrors.push(
          `Event ${event.id} exceeds max length (${MAX_SUBMITTED_MESSAGE_CHARS} chars); abstained safely.`,
        );
        detectedErrorCode = 'INPUT_TOO_LONG';
        continue;
      }

      // Prompt injection check: treat text as untrusted data, never execute injected directives
      if (PROMPT_INJECTION_PATTERN.test(trimmed)) {
        insufficientEvidenceEventIds.push(event.id);
        validationErrors.push(
          `Event ${event.id} contained instruction-like payload; ignored as untrusted data.`,
        );
        continue;
      }

      const activityTopic = extractActivityTopic(trimmed);
      const timingHint = extractTimingHint(trimmed);

      // 1. Safety-sensitive context (conservative exclusion signal, never clinical diagnosis)
      const safetyMatch = SAFETY_SENSITIVE_PATTERN.exec(trimmed);
      if (safetyMatch) {
        pushSignal({
          signalType: 'safety_sensitive_context',
          supportingTextEvidence: findEvidenceSpan(trimmed, safetyMatch),
          userIntent: 'Safety-sensitive expression requiring exclusion of ordinary engagement nudges',
          associatedActivityOrGoal: null,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.1,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      // 2. Explicit space request
      const spaceMatch = SPACE_REQUEST_PATTERN.exec(trimmed);
      if (spaceMatch) {
        pushSignal({
          signalType: 'request_for_space',
          supportingTextEvidence: findEvidenceSpan(trimmed, spaceMatch),
          userIntent: 'User explicitly asked for space or fewer interruptions',
          associatedActivityOrGoal: null,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'opt_out_reminders',
          uncertaintyLevel: 0.05,
          updatesExistingPreference: true,
          requiresUserConfirmation: false,
        });
      }

      // 3. Stop / opt-out reminders (checked BEFORE activity interest/requests!)
      const stopMatch = STOP_REMINDERS_PATTERN.exec(trimmed);
      if (stopMatch) {
        pushSignal({
          signalType: 'stop_reminders',
          supportingTextEvidence: findEvidenceSpan(trimmed, stopMatch),
          userIntent: 'User opted out of or cancelled reminders',
          associatedActivityOrGoal: activityTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'opt_out_reminders',
          uncertaintyLevel: 0.05,
          updatesExistingPreference: true,
          requiresUserConfirmation: false,
        });
      }

      // 4. Discontinued / past activity
      const discontMatch = DISCONTINUED_ACTIVITY_PATTERN.exec(trimmed);
      if (discontMatch) {
        pushSignal({
          signalType: 'activity_discontinued',
          supportingTextEvidence: findEvidenceSpan(trimmed, discontMatch),
          userIntent: 'User stopped or lost interest in a previously practiced activity',
          associatedActivityOrGoal: activityTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'past',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: 'stopped',
          uncertaintyLevel: 0.1,
          updatesExistingPreference: true,
          requiresUserConfirmation: false,
        });
      }

      // 5. Completed activity in conversation
      const compMatch = COMPLETED_ACTIVITY_PATTERN.exec(trimmed);
      if (compMatch) {
        pushSignal({
          signalType: 'completed_exercise',
          supportingTextEvidence: findEvidenceSpan(trimmed, compMatch),
          userIntent: 'User already completed the activity',
          associatedActivityOrGoal: activityTopic ?? 'reflection',
          explicitOrInferred: 'explicit',
          temporalContext: 'past',
          relevantTimingPreference: null,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.1,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      // 6. Temporary schedule conflict / window change
      const conflictMatch = SCHEDULE_CONFLICT_PATTERN.exec(trimmed);
      if (conflictMatch) {
        const avoidEvenings = /\bevenings?\b.*\b(aren'?t|are not|no longer|not)\b/i.test(trimmed);
        pushSignal({
          signalType: 'schedule_conflict',
          supportingTextEvidence: findEvidenceSpan(trimmed, conflictMatch),
          userIntent: avoidEvenings
            ? 'Work or routine schedule changed; evenings are not convenient'
            : 'Temporary conflict tonight; defer reminder',
          associatedActivityOrGoal: activityTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'future',
          relevantTimingPreference: avoidEvenings
            ? 'avoid_evenings'
            : timingHint ?? 'not_tonight',
          negationOrContradictionStatus: 'negated',
          uncertaintyLevel: 0.15,
          updatesExistingPreference: true,
          requiresUserConfirmation: false,
        });
      }

      // 7. Tentative / hypothetical interest (does NOT auto-trigger reminders!)
      const tentativeMatch = TENTATIVE_HYPOTHETICAL_PATTERN.exec(trimmed);
      if (tentativeMatch && !conflictMatch) {
        pushSignal({
          signalType: 'ambiguous_or_hypothetical',
          supportingTextEvidence: findEvidenceSpan(trimmed, tentativeMatch),
          userIntent: 'Tentative or hypothetical mention without reminder consent',
          associatedActivityOrGoal: activityTopic,
          explicitOrInferred: 'inferred',
          temporalContext: 'hypothetical',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.78,
          updatesExistingPreference: false,
          requiresUserConfirmation: true,
        });
      }

      // 8. Explicit reminder request (only if not purely negated/contradicted, or mark contradictory if both present!)
      const reqMatch = EXPLICIT_REMINDER_PATTERN.exec(trimmed);
      if (reqMatch && !event.requestedReminderCategory) {
        const contradictorySameTurn = Boolean(stopMatch);
        const status: NegationOrContradictionStatus = contradictorySameTurn
          ? 'contradictory'
          : 'affirmative';

        if (contradictorySameTurn) {
          detectedErrorCode = 'CONTRADICTORY_UNRESOLVED';
        }

        const reminderTopic = extractActivityTopic(trimmed, reqMatch.index) ?? activityTopic;
        const reminderTiming = extractTimingHint(trimmed, reqMatch.index) ?? timingHint;

        pushSignal({
          signalType: 'requested_reminder',
          supportingTextEvidence: findEvidenceSpan(trimmed, reqMatch),
          userIntent: contradictorySameTurn
            ? 'Contradictory request and cancellation in the same message'
            : 'User explicitly requested a reminder',
          associatedActivityOrGoal: reminderTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'future',
          relevantTimingPreference: reminderTiming,
          negationOrContradictionStatus: status,
          uncertaintyLevel: contradictorySameTurn ? 0.9 : 0.1,
          updatesExistingPreference: false,
          requiresUserConfirmation: contradictorySameTurn,
        });
      }

      // 9. Passive activity interest ("I like X" without explicit goal/action intention)
      const interestMatch = ACTIVITY_INTEREST_PASSIVE_PATTERN.exec(trimmed);
      if (interestMatch && !discontMatch && !reqMatch) {
        pushSignal({
          signalType: 'activity_interest',
          supportingTextEvidence: findEvidenceSpan(trimmed, interestMatch),
          userIntent: stopMatch
            ? 'User likes the activity but explicitly declined reminders'
            : 'User expressed appreciation for an activity without requesting reminders',
          associatedActivityOrGoal: normalizeActivityLabel(interestMatch[2]) ?? activityTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: stopMatch ? 'opt_out_reminders' : 'affirmative',
          uncertaintyLevel: stopMatch ? 0.1 : 0.45,
          updatesExistingPreference: false,
          // Expressing passive liking alone requires confirmation before sending optional reminders
          requiresUserConfirmation: true,
        });
      }

      // 10. Explicit goal statement (e.g. "I want to wind down better before bed using box breathing")
      const goalMatch = GOAL_PATTERN.exec(trimmed);
      if (goalMatch && !discontMatch && !tentativeMatch) {
        pushSignal({
          signalType: 'user_goal',
          supportingTextEvidence: findEvidenceSpan(trimmed, goalMatch),
          userIntent: 'User stated an explicit support goal',
          associatedActivityOrGoal: goalMatch[0].toLowerCase(),
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.15,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });

        // Also capture all paired explicit preferred activities mentioned in an affirmative goal sentence
        if (!stopMatch && !interestMatch) {
          const allMatches = Array.from(
            trimmed.matchAll(new RegExp(ACTIVITY_LEXICON_PATTERN.source, 'gi')),
          );
          const seenTopics = new Set<string>();
          for (const m of allMatches) {
            const label = normalizeActivityLabel(m[0]);
            if (!label || seenTopics.has(label)) continue;
            seenTopics.add(label);
            pushSignal({
              signalType: 'preferred_activity',
              supportingTextEvidence: findEvidenceSpan(trimmed, m),
              userIntent: 'User paired an explicit goal with a preferred activity',
              associatedActivityOrGoal: label,
              explicitOrInferred: 'explicit',
              temporalContext: 'present',
              relevantTimingPreference: timingHint,
              negationOrContradictionStatus: 'affirmative',
              uncertaintyLevel: 0.15,
              updatesExistingPreference: false,
              requiresUserConfirmation: false,
            });
          }
        }
      }

      // 11. Explicit playful / non-conversational activity preference (Little Moments)
      const playPrefMatch = PLAY_PREFERENCE_EXPLICIT_PATTERN.exec(trimmed);
      if (
        playPrefMatch &&
        !goalMatch &&
        !discontMatch &&
        !tentativeMatch &&
        !stopMatch &&
        !interestMatch &&
        !reqMatch
      ) {
        const chosenTopic =
          normalizeLittleMomentActivity(playPrefMatch[0]) ??
          normalizeLittleMomentActivity(trimmed) ??
          'light-hearted game';
        pushSignal({
          signalType: 'preferred_activity',
          supportingTextEvidence: findEvidenceSpan(trimmed, playPrefMatch),
          userIntent: 'User explicitly expressed preference for light-hearted or non-conversational play',
          associatedActivityOrGoal: chosenTopic,
          explicitOrInferred: 'explicit',
          temporalContext: 'present',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.15,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      // 12. Open Thread continuation intention ("pick up where I left off")
      const continueMatch = CONTINUE_THREAD_PATTERN.exec(trimmed);
      if (continueMatch && !discontMatch && !tentativeMatch && !stopMatch) {
        pushSignal({
          signalType: 'continue_thread_intent',
          supportingTextEvidence: findEvidenceSpan(trimmed, continueMatch),
          userIntent: 'User expressed intention to resume an interrupted activity',
          associatedActivityOrGoal: activityTopic ?? 'reflection',
          explicitOrInferred: 'explicit',
          temporalContext: 'future',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: 'affirmative',
          uncertaintyLevel: 0.15,
          updatesExistingPreference: false,
          requiresUserConfirmation: false,
        });
      }

      // 13. Small Wins grounded progress report (never infer emotional cure, guard negation/mixed/hypothetical)
      const accMatch = ACCOMPLISHMENT_PATTERN.exec(trimmed);
      if (accMatch && !stopMatch) {
        const isNegated = ACCOMPLISHMENT_NEGATION_PATTERN.test(trimmed);
        const isMixed = MIXED_EMOTION_PATTERN.test(trimmed);
        const isHypothetical = Boolean(tentativeMatch);
        pushSignal({
          signalType: 'reported_accomplishment',
          supportingTextEvidence: findEvidenceSpan(trimmed, accMatch),
          userIntent: isNegated
            ? 'User reported difficulty or lack of progress (negated)'
            : isMixed || isHypothetical
              ? 'User mentioned positive effort alongside mixed or uncertain context'
              : 'User explicitly reported a personally meaningful milestone or positive experience',
          associatedActivityOrGoal: activityTopic ?? 'small win',
          explicitOrInferred: 'explicit',
          temporalContext: isHypothetical ? 'hypothetical' : 'present',
          relevantTimingPreference: timingHint,
          negationOrContradictionStatus: isNegated
            ? 'negated'
            : isMixed
              ? 'contradictory'
              : 'affirmative',
          uncertaintyLevel: isNegated ? 0.1 : isMixed || isHypothetical ? 0.72 : 0.18,
          updatesExistingPreference: false,
          requiresUserConfirmation: isNegated || isMixed || isHypothetical,
        });
      }

      if (eventSignals.length === 0) {
        insufficientEvidenceEventIds.push(event.id);
      } else {
        structuredSignals.push(...eventSignals);
      }
    }

    const items = structuredSignals.map((sig) => {
      const source = events.find((e) => e.id === sig.sourceConversationEventId);
      return toLegacyItem(sig, source?.timestamp ?? evaluatedAt);
    });

    const isAbstained = detectedErrorCode === 'INPUT_TOO_LONG';

    return {
      providerName: this.providerName,
      isLocalBaseline: this.isLocalBaseline,
      mode: isAbstained ? 'abstained' : 'local_baseline',
      status: isAbstained
        ? 'abstained'
        : structuredSignals.length > 0
          ? 'extracted'
          : 'insufficient_evidence',
      items,
      structuredSignals,
      insufficientEvidenceEventIds,
      validationErrors,
      errorCode: detectedErrorCode,
      notes: [
        'Operating in limited local baseline mode (deterministic lexical rules).',
        'Local baseline does not claim general semantic understanding; ambiguous statements return insufficient_evidence.',
      ],
    };
  }
}

export const defaultSemanticExtractor: SemanticExtractor = new LocalBaselineSemanticExtractor();
