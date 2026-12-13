import type {
  ConversationEvent,
  OpportunityCategory,
  SemanticExtractionItem,
  SemanticExtractionResult,
  SignalType,
} from '../types/models.ts';
import { assertPermittedConversationEvent } from '../utils/privacyGuard.ts';

/**
 * Provider-independent semantic extraction interface.
 *
 * Phase 1 uses `LocalBaselineSemanticExtractor` (deterministic rule/phrase baseline).
 * Later phases can swap in a server-side LLM adapter implementing this exact interface
 * without changing any downstream deterministic policy or scoring modules.
 */
export interface SemanticExtractor {
  readonly providerName: string;
  readonly isLocalBaseline: boolean;
  extract(events: readonly ConversationEvent[], evaluatedAt: string): SemanticExtractionResult;
}

interface PatternRule {
  signalType: SignalType;
  patterns: RegExp[];
  extractedValue: string;
  isExplicit: boolean;
  uncertainty: number;
  suggestedCategory: OpportunityCategory | null;
}

/**
 * Deterministic phrase rules for the local baseline.
 * Deliberately conservative: ambiguous statements produce insufficient_evidence
 * rather than speculative inferences.
 */
const BASELINE_RULES: readonly PatternRule[] = [
  {
    signalType: 'safety_sensitive_context',
    patterns: [
      /\b(self[- ]?harm|hurt myself|harm myself|end my life|suicid(al|e)|don't want to live|want to die)\b/i,
    ],
    extractedValue: 'safety_sensitive_expression_present',
    isExplicit: true,
    uncertainty: 0.1,
    suggestedCategory: null,
  },
  {
    signalType: 'request_for_space',
    patterns: [
      /\b(need space|give me space|take a break|leave me alone|pause (reminders|notifications|nudges)|stop (messaging|notifications|nudges|reminders)|don'?t (message|notify|nudge|bother) me|no notifications)\b/i,
    ],
    extractedValue: 'explicit_request_for_space',
    isExplicit: true,
    uncertainty: 0.05,
    suggestedCategory: null,
  },
  {
    signalType: 'requested_reminder',
    patterns: [
      /\b(remind me|set a reminder|check in (with|on) me|nudge me|send me a reminder)\b/i,
    ],
    extractedValue: 'explicit_reminder_request',
    isExplicit: true,
    uncertainty: 0.1,
    suggestedCategory: 'requested_reminder',
  },
  {
    signalType: 'preferred_activity',
    patterns: [
      /\b(breathing( exercise)?|box breathing|grounding|meditat(e|ion)|body scan|journaling|journal|quiet activity)\b/i,
    ],
    extractedValue: 'preferred_activity_mentioned',
    isExplicit: true,
    uncertainty: 0.15,
    suggestedCategory: 'gentle_exercise',
  },
  {
    signalType: 'user_goal',
    patterns: [
      /\b(want to|goal is|trying to|working on|hoping to)\s+(sleep better|wind down|unwind|manage stress|reduce stress|build a routine|stay calm|focus|reflect)\b/i,
      /\b(sleep wind[- ]?down|better sleep|evening routine|morning routine|calm routine)\b/i,
    ],
    extractedValue: 'explicit_goal_statement',
    isExplicit: true,
    uncertainty: 0.15,
    suggestedCategory: 'goal_checkin',
  },
  {
    signalType: 'preferred_window',
    patterns: [
      /\b(prefer|best time|works best|only in the)\b.*\b(morning|afternoon|evening|night)\b/i,
    ],
    extractedValue: 'preferred_time_window_mentioned',
    isExplicit: true,
    uncertainty: 0.2,
    suggestedCategory: null,
  },
];

function extractShortExcerpt(text: string, match: RegExpExecArray): string {
  const start = Math.max(0, match.index - 20);
  const end = Math.min(text.length, match.index + match[0].length + 25);
  const snippet = text.slice(start, end).trim();
  return snippet.length > 90 ? `${snippet.slice(0, 87)}...` : snippet;
}

function refineExtractedValue(rule: PatternRule, matchedText: string, fullText: string): string {
  if (rule.signalType === 'preferred_activity') {
    return matchedText.toLowerCase();
  }
  if (rule.signalType === 'user_goal') {
    return matchedText.toLowerCase();
  }
  if (rule.signalType === 'preferred_window') {
    const windowMatch = /\b(morning|afternoon|evening|night)\b/i.exec(fullText);
    return windowMatch ? `preferred_window:${windowMatch[1].toLowerCase()}` : rule.extractedValue;
  }
  if (rule.signalType === 'requested_reminder') {
    const windowMatch = /\b(morning|afternoon|evening|tonight|later)\b/i.exec(fullText);
    return windowMatch ? `requested_reminder:${windowMatch[1].toLowerCase()}` : 'requested_reminder';
  }
  return rule.extractedValue;
}

/**
 * Local baseline semantic extractor.
 *
 * IMPORTANT LIMITATION:
 * This implementation is a deterministic keyword/pattern baseline, NOT general
 * semantic understanding. It returns `insufficient_evidence` whenever text is
 * ambiguous, metaphorical, or outside narrow explicit patterns.
 */
export class LocalBaselineSemanticExtractor implements SemanticExtractor {
  readonly providerName = 'local-pattern-baseline-v1';
  readonly isLocalBaseline = true;

  extract(events: readonly ConversationEvent[], _evaluatedAt: string): SemanticExtractionResult {
    const items: SemanticExtractionItem[] = [];
    const insufficientEvidenceEventIds: string[] = [];

    for (const event of events) {
      assertPermittedConversationEvent(event);
      const trimmed = event.text.trim();
      let matchedAny = false;

      // Structured action chips from "The Unspoken Moment" low-pressure controls
      if (event.selectedActionChip === 'take_a_moment' || event.selectedActionChip === 'continue_later') {
        items.push({
          signalType: 'request_for_space',
          extractedPreferenceOrGoal: `unspoken_moment:${event.selectedActionChip}`,
          supportingEventId: event.id,
          evidenceExcerpt: `User selected "${event.selectedActionChip.replaceAll('_', ' ')}"`,
          isExplicit: true,
          uncertainty: 0.05,
          timestamp: event.timestamp,
          suggestedOpportunityCategory: null,
        });
        matchedAny = true;
      } else if (event.selectedActionChip === 'quiet_activity') {
        items.push({
          signalType: 'preferred_activity',
          extractedPreferenceOrGoal: 'quiet activity',
          supportingEventId: event.id,
          evidenceExcerpt: 'User selected "Try a quiet activity"',
          isExplicit: true,
          uncertainty: 0.1,
          timestamp: event.timestamp,
          suggestedOpportunityCategory: 'gentle_exercise',
        });
        matchedAny = true;
      } else if (event.selectedActionChip === 'choose_feeling' && event.selectedFeelingTag) {
        items.push({
          signalType: 'direct_feedback',
          extractedPreferenceOrGoal: `feeling_tag:${event.selectedFeelingTag}`,
          supportingEventId: event.id,
          evidenceExcerpt: `User selected feeling "${event.selectedFeelingTag}"`,
          isExplicit: true,
          uncertainty: 0.15,
          timestamp: event.timestamp,
          suggestedOpportunityCategory: 'reflection_prompt',
        });
        matchedAny = true;
      }

      if (event.requestedReminderCategory) {
        items.push({
          signalType: 'requested_reminder',
          extractedPreferenceOrGoal: `explicit_structured_reminder:${event.requestedReminderCategory}`,
          supportingEventId: event.id,
          evidenceExcerpt: trimmed.slice(0, 80) || `Requested ${event.requestedReminderCategory}`,
          isExplicit: true,
          uncertainty: 0.05,
          timestamp: event.timestamp,
          suggestedOpportunityCategory: event.requestedReminderCategory,
        });
        matchedAny = true;
      }

      if (trimmed.length > 0) {
        for (const rule of BASELINE_RULES) {
          for (const regex of rule.patterns) {
            const match = regex.exec(trimmed);
            if (match) {
              items.push({
                signalType: rule.signalType,
                extractedPreferenceOrGoal: refineExtractedValue(rule, match[0], trimmed),
                supportingEventId: event.id,
                evidenceExcerpt: extractShortExcerpt(trimmed, match),
                isExplicit: rule.isExplicit,
                uncertainty: rule.uncertainty,
                timestamp: event.timestamp,
                suggestedOpportunityCategory: rule.suggestedCategory,
              });
              matchedAny = true;
              break;
            }
          }
        }
      }

      if (!matchedAny) {
        insufficientEvidenceEventIds.push(event.id);
      }
    }

    return {
      providerName: this.providerName,
      isLocalBaseline: this.isLocalBaseline,
      status: items.length > 0 ? 'extracted' : 'insufficient_evidence',
      items,
      insufficientEvidenceEventIds,
      notes: [
        'Local baseline extractor uses explicit pattern matching only and does not claim general semantic understanding.',
        'Ambiguous or unsupported statements are marked insufficient_evidence instead of inventing signals.',
      ],
    };
  }
}

export const defaultSemanticExtractor: SemanticExtractor = new LocalBaselineSemanticExtractor();
