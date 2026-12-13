import { useState } from 'react';
import { Send } from 'lucide-react';
import type { RequestStatus } from '../../store/useAttuneStore.ts';
import type {
  ActivityEventType,
  ConversationEvent,
  OpportunityCategory,
  SimulationState,
} from '../../types/models.ts';
import {
  formatLocalDateTime,
  humanCategoryLabel,
  humanExtractionModeLabel,
} from '../../utils/humanLabels.ts';

interface TalkScreenProps {
  simulation: SimulationState;
  requestStatus: RequestStatus;
  onSubmitConversation: (
    text: string,
    options?: Pick<
      ConversationEvent,
      'selectedActionChip' | 'selectedFeelingTag' | 'requestedReminderCategory' | 'requestedReminderDelayHours'
    >,
  ) => void;
  onLogActivity: (
    type: ActivityEventType,
    activityName: string,
    associatedGoal?: string,
    relatedCategory?: OpportunityCategory,
  ) => void;
  onOpenActivity: (activityKey: string) => void;
  externalSendAcknowledged?: boolean;
  onChangeExternalSendAck?: (acknowledged: boolean) => void;
}

const FEELING_CHIPS = ['Calm', 'Tired', 'Unsettled', 'Focused', 'Prefer not to say'] as const;

function buildPrototypeAcknowledgment(
  simulation: SimulationState,
  event: ConversationEvent,
  isLatest: boolean,
): { text: string; needsConfirmationTopic?: string | null } {
  const tz = simulation.user.timezone;

  if (event.selectedActionChip === 'take_a_moment') {
    return { text: 'Take all the time you need. Things will stay quiet here.' };
  }
  if (event.selectedActionChip === 'continue_later') {
    return { text: "No rush at all—we'll leave things right here until you come back." };
  }
  if (event.selectedActionChip === 'choose_feeling') {
    return {
      text: `Thank you for checking in (${event.selectedFeelingTag ?? 'noted'}). You can keep things quiet or try a short activity anytime.`,
    };
  }

  // Dynamic check against runtime opportunities linked to this conversation event
  const linkedOpp = simulation.opportunities.find((o) =>
    o.supportingEventIds.includes(event.id),
  );
  if (linkedOpp) {
    const labelLower =
      linkedOpp.category === 'little_moments'
        ? 'Little Moments invitation'
        : humanCategoryLabel(linkedOpp.category).toLowerCase();
    if (linkedOpp.status === 'CANCELLED') {
      return {
        text: `Got it—I've cancelled the ${labelLower} for ${linkedOpp.activityHint ?? linkedOpp.associatedGoal ?? 'that activity'}.`,
      };
    }
    if (linkedOpp.status === 'SCHEDULED' && linkedOpp.scheduledFor) {
      const topic = linkedOpp.activityHint ?? linkedOpp.associatedGoal;
      return {
        text: topic
          ? `I've scheduled a gentle reminder (${topic}) for around ${formatLocalDateTime(linkedOpp.scheduledFor, tz)}.`
          : `I've scheduled your reminder for around ${formatLocalDateTime(linkedOpp.scheduledFor, tz)}.`,
      };
    }
    if (linkedOpp.status === 'DELIVERED') {
      return {
        text: `Your ${labelLower} was delivered to your inbox.`,
      };
    }
    if (linkedOpp.status === 'SUPPRESSED' || linkedOpp.status === 'DEFERRED') {
      const reason = linkedOpp.decisionHistory.at(-1)?.reasons[0]?.message;
      return {
        text: reason ?? 'Noted. Holding back reminders right now to respect your space and preferences.',
      };
    }
  }

  if (isLatest) {
    const summary = simulation.lastCycleSummary;
    const confirmationSig =
      summary?.reconciledContext?.requiresConfirmationSignals.find(
        (s) => s.supportingEventIds.includes(event.id),
      );
    if (confirmationSig) {
      return {
        text: `I noticed you mentioned ${confirmationSig.extractedValue} tentatively. Would you like a gentle reminder later, or should we keep reminders off for this?`,
        needsConfirmationTopic: confirmationSig.extractedValue,
      };
    }

    const latestCancelled = simulation.opportunities
      .filter((o) => o.status === 'CANCELLED')
      .at(-1);
    if (
      latestCancelled &&
      summary?.reconciledContext?.supersededSignals.some(
        (s) => s.reconciledAt === summary.evaluatedAt,
      )
    ) {
      return {
        text: `Understood—I've updated your preferences and cancelled the earlier ${humanCategoryLabel(latestCancelled.category).toLowerCase()}.`,
      };
    }
  }

  return {
    text: 'Thank you for sharing. Everything stays calm and quiet unless you explicitly ask for a reminder or activity.',
  };
}

/**
 * Consumer-facing Talk experience with integrated "The Unspoken Moment".
 *
 * PRIVACY INVARIANT:
 * - `draftText` exists ONLY in local React component state until submitted.
 * - Clearing the draft resets local state quietly with ZERO pop-ups, logging,
 *   network requests, storage writes, or behavioural inferences.
 */
export function TalkScreen({
  simulation,
  requestStatus,
  onSubmitConversation,
  onLogActivity,
  onOpenActivity,
  externalSendAcknowledged,
  onChangeExternalSendAck,
}: TalkScreenProps) {
  const [draftText, setDraftText] = useState('');
  const [showFeelings, setShowFeelings] = useState(false);
  const [quietNote, setQuietNote] = useState<string | null>(null);
  const [localAck, setLocalAck] = useState(false);

  const isSendAcknowledged = externalSendAcknowledged ?? localAck;
  const setSendAcknowledged = onChangeExternalSendAck ?? setLocalAck;

  const tz = simulation.user.timezone;
  const extraction = simulation.lastCycleSummary?.extractionResult;

  const handleSubmit = () => {
    const trimmed = draftText.trim();
    if (!trimmed || !isSendAcknowledged) return;
    setQuietNote(null);
    onSubmitConversation(trimmed);
    setDraftText('');
  };

  // Deliberately silent reset: zero pop-up, zero special response, zero telemetry
  const handleClearDraft = () => {
    setDraftText('');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-xl font-semibold text-[#254A42]">Talk</h2>
          <p className="text-xs text-[#4D6C65]">
            Share a preference, ask for a reminder, or use a quiet option below without typing.
          </p>
        </div>
        {extraction && (
          <span
            title={extraction.fallbackReason ?? extraction.providerName}
            className="rounded-full border border-[#E4DFD3] bg-[#FCFBF8] px-3 py-1 text-[11px] font-medium text-[#4D6C65]"
          >
            {humanExtractionModeLabel(extraction.mode)}
          </span>
        )}
      </div>

      {/* Conversation Transcript */}
      <div className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 sm:p-5 space-y-4 min-h-[260px] max-h-[420px] overflow-y-auto">
        {simulation.conversationEvents.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#254A42]">
              Whenever you feel ready to share
            </p>
            <p className="mx-auto max-w-sm text-xs text-[#4D6C65]">
              You can ask for a reminder, let ATTUNE know your schedule changed, or simply choose a low-pressure option below.
            </p>
          </div>
        ) : (
          simulation.conversationEvents.map((ev, index) => {
            const isLatest = index === simulation.conversationEvents.length - 1;
            const ack = buildPrototypeAcknowledgment(simulation, ev, isLatest);
            return (
              <div key={ev.id} className="space-y-2.5">
                {/* User bubble */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#EBF2EC] px-4 py-2.5 text-sm text-[#254A42]">
                    <div>{ev.text}</div>
                    <div className="mt-1 text-[10px] text-[#4D6C65]">
                      {formatLocalDateTime(ev.timestamp, tz)}
                    </div>
                  </div>
                </div>

                {/* Prototype assistant acknowledgment (not therapy) */}
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-[#E4DFD3] bg-white px-4 py-2.5 text-sm text-[#254A42] space-y-2">
                    <div>{ack.text}</div>
                    {ack.needsConfirmationTopic && isLatest && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSubmitConversation(
                              `Yes, please remind me about ${ack.needsConfirmationTopic} tomorrow evening.`,
                              {
                                requestedReminderCategory: 'requested_reminder',
                                requestedReminderDelayHours: 24,
                              },
                            )
                          }
                          className="rounded-full bg-[#254A42] px-3 py-1 text-xs font-medium text-[#F7F5EF] hover:bg-[#1B3832]"
                        >
                          Yes, set a reminder
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onLogActivity('took_a_moment', 'keep things quiet')
                          }
                          className="rounded-full border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                        >
                          Keep things quiet
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {requestStatus.phase === 'loading' && (
          <div className="text-xs text-[#4D6C65] italic">Listening and checking your preferences...</div>
        )}
        {requestStatus.phase === 'error' && requestStatus.message && (
          <div className="rounded-xl border border-[#E8C9B5] bg-[#F9EFE8] px-3 py-2 text-xs text-[#5B3A26]">
            {requestStatus.message}
          </div>
        )}
        {quietNote && (
          <div className="rounded-xl bg-[#F3F1FA] px-3 py-2 text-xs text-[#254A42]">
            {quietNote}
          </div>
        )}
      </div>

      {/* Low-pressure Unspoken Moment Options + Natural Composer */}
      <div className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setQuietNote(
                "That's completely okay. You never have to find the right words—try a short activity or take a quiet pause whenever it helps.",
              )
            }
            className="rounded-full border border-[#DFD9CC] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            I don&apos;t know what to say
          </button>
          <button
            type="button"
            onClick={() => setShowFeelings((v) => !v)}
            className="rounded-full border border-[#DFD9CC] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            Choose how I&apos;m feeling
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('took_a_moment', 'take a quiet moment')}
            className="rounded-full border border-[#DFD9CC] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            Take a quiet moment
          </button>
          <button
            type="button"
            onClick={() => onOpenActivity('breathing')}
            className="rounded-full border border-[#DFD9CC] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            Try a short activity
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('continued_later', 'continue later')}
            className="rounded-full border border-[#DFD9CC] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            Continue later
          </button>
        </div>

        {showFeelings && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {FEELING_CHIPS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  onSubmitConversation(`Checking in: feeling ${tag.toLowerCase()}`, {
                    selectedActionChip: 'choose_feeling',
                    selectedFeelingTag: tag.toLowerCase(),
                  });
                  setShowFeelings(false);
                }}
                className="rounded-full bg-[#DCD8EC]/70 px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#DCD8EC]"
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <textarea
            aria-label="Conversation message input"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={2}
            placeholder="Write a synthetic message if you'd like (e.g. 'Remind me to stretch tomorrow evening')..."
            className="w-full rounded-2xl border border-[#D8D1C4] bg-white px-3.5 py-2.5 text-sm text-[#254A42] placeholder:text-[#7D918A] focus:border-[#254A42] focus:outline-none"
          />

          <label className="flex items-start gap-2 rounded-2xl border border-[#E4DFD3] bg-[#F7F5EF] px-3 py-2 text-[11px] text-[#3B5951] cursor-pointer">
            <input
              type="checkbox"
              checked={isSendAcknowledged}
              onChange={(e) => setSendAcknowledged(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#254A42]"
            />
            <span>
              <strong>Synthetic data only:</strong> Do not enter real sensitive information. I acknowledge that submitted messages may be processed by ATTUNE&apos;s semantic endpoint (unsent drafts stay strictly local).
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#4D6C65]">
              Your words stay yours until you choose to share them.
            </p>
            <div className="flex items-center gap-2">
              {draftText.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearDraft}
                  className="rounded-xl border border-[#D8D1C4] bg-white px-3 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#F7F5EF]"
                >
                  Clear Draft
                </button>
              )}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!draftText.trim() || !isSendAcknowledged || requestStatus.phase === 'loading'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#254A42] px-4 py-1.5 text-xs font-semibold text-[#F7F5EF] transition hover:bg-[#1B3832] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{requestStatus.phase === 'loading' ? 'Sending...' : 'Send'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
