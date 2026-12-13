import { useState } from 'react';
import type { ActivityEventType, ConversationEvent, OpportunityCategory } from '../types/models.ts';

interface UnspokenMomentPanelProps {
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
  isSubmitting?: boolean;
}

const FEELING_OPTIONS = ['Calm', 'Tired', 'Unsettled', 'Focused', 'Prefer not to say'] as const;

/**
 * "The Unspoken Moment" Composer & Low-Pressure Alternatives.
 *
 * PRIVACY BOUNDARY:
 * `draftText` is strictly transient React component state.
 * - Never written to SimulationState or localStorage.
 * - Never inspected by semanticExtractor or sent over fetch while unsent.
 * - Clearing a draft simply resets local input state and emits zero events or network calls.
 */
export function UnspokenMomentPanel({
  onSubmitConversation,
  onLogActivity,
  isSubmitting = false,
}: UnspokenMomentPanelProps) {
  const [draftText, setDraftText] = useState('');
  const [localClearNotice, setLocalClearNotice] = useState<string | null>(null);
  const [showFeelingPicker, setShowFeelingPicker] = useState(false);

  const handleSubmit = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      return;
    }
    onSubmitConversation(trimmed);
    setDraftText('');
    setLocalClearNotice(null);
  };

  const handleClearDraft = () => {
    setDraftText('');
    setLocalClearNotice(
      'Draft cleared locally. Unsent text was never stored, analysed, or transmitted.',
    );
  };

  return (
    <section className="rounded-xl border border-[#DFD9CC] bg-[#FAF7F0] p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#183024]">
          The Unspoken Moment
        </h3>
        <span className="rounded-full border border-[#C6D6C9] bg-[#E6EDE7] px-2.5 py-0.5 text-[11px] font-medium text-[#2E5138]">
          Unsent text never analysed
        </span>
      </div>

      <div
        role="note"
        className="rounded-lg border border-[#E2D6B8] bg-[#F8F3E4] px-3 py-2 text-[11px] text-[#5B4922]"
      >
        Synthetic demo only: enter fictional text only. Submitted messages may be sent to the configured semantic endpoint; unsent drafts never leave this input box.
      </div>

      <textarea
        aria-label="Conversation message input"
        value={draftText}
        onChange={(e) => {
          setDraftText(e.target.value);
          if (localClearNotice) setLocalClearNotice(null);
        }}
        rows={3}
        placeholder="Share something optionally (analysed only if you click Submit Message)..."
        className="w-full rounded-lg border border-[#D4CEC0] bg-white p-3 text-sm text-[#183024] placeholder:text-[#7D8C83] focus:border-[#527359] focus:outline-none"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!draftText.trim() || isSubmitting}
          className="rounded-lg bg-[#2E5138] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1E3B28] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSubmitting ? 'Interpreting...' : 'Submit Message'}
        </button>
        <button
          type="button"
          onClick={handleClearDraft}
          disabled={!draftText}
          className="rounded-lg border border-[#D4CEC0] bg-[#F3EFE6] px-3.5 py-1.5 text-xs font-medium text-[#2E4438] transition hover:bg-[#E7E1D4] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Clear Draft
        </button>
      </div>

      {localClearNotice && (
        <p className="rounded-lg border border-[#D1DDD3] bg-[#EFF4F0] px-3 py-2 text-xs text-[#2E5138]">
          {localClearNotice}
        </p>
      )}

      <div className="border-t border-[#E6E0D4] pt-3 space-y-2">
        <p className="text-xs font-medium text-[#465D50]">
          Low-pressure alternatives (always available without typing):
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowFeelingPicker((v) => !v)}
            className="rounded-full border border-[#CFD8D1] bg-[#F3EFE6] px-3 py-1 text-xs font-medium text-[#183024] transition hover:bg-[#E6EDE7]"
          >
            Choose how I&apos;m feeling
          </button>
          <button
            type="button"
            onClick={() =>
              onLogActivity('quiet_activity_used', 'quiet breathing', undefined, 'gentle_exercise')
            }
            className="rounded-full border border-[#CFD8D1] bg-[#F3EFE6] px-3 py-1 text-xs font-medium text-[#183024] transition hover:bg-[#E6EDE7]"
          >
            Try a quiet activity
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('took_a_moment', 'take a moment')}
            className="rounded-full border border-[#CFD8D1] bg-[#F3EFE6] px-3 py-1 text-xs font-medium text-[#183024] transition hover:bg-[#E6EDE7]"
          >
            Take a moment
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('continued_later', 'continue later')}
            className="rounded-full border border-[#CFD8D1] bg-[#F3EFE6] px-3 py-1 text-xs font-medium text-[#183024] transition hover:bg-[#E6EDE7]"
          >
            Continue later
          </button>
        </div>

        {showFeelingPicker && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {FEELING_OPTIONS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  onSubmitConversation(`Selected feeling check-in: ${tag}`, {
                    selectedActionChip: 'choose_feeling',
                    selectedFeelingTag: tag.toLowerCase(),
                  });
                  setShowFeelingPicker(false);
                }}
                className="rounded-full border border-[#B9CDBE] bg-[#E6EDE7] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#D1DDD3]"
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-[#566B5E]">
        Privacy note: Typing speed, keystrokes, clipboard content, and cleared drafts are never recorded, persisted, or analysed. Silence and pauses are respected without prompts.
      </p>
    </section>
  );
}
