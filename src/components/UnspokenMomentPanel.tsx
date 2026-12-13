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
 * - Never inspected by semanticExtractor or sent to any network endpoint while unsent.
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
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          The Unspoken Moment &amp; Message Input
        </h2>
        <span className="rounded bg-emerald-950 px-2 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-800/70">
          Unsent text never analysed
        </span>
      </div>

      <div
        role="note"
        className="rounded border border-amber-800/70 bg-amber-950/40 px-2.5 py-1.5 text-[11px] text-amber-200"
      >
        Synthetic data only: please enter fictional demonstration messages only—do not enter real personal or clinical health details.
      </div>

      <p className="text-xs text-slate-400">
        Draft text stays strictly in transient input state until you explicitly click Submit Message.
      </p>

      <textarea
        aria-label="Conversation message input"
        value={draftText}
        onChange={(e) => {
          setDraftText(e.target.value);
          if (localClearNotice) setLocalClearNotice(null);
        }}
        rows={3}
        placeholder="Enter synthetic message (e.g. 'Could you remind me to journal tomorrow evening?')..."
        className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!draftText.trim() || isSubmitting}
          className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Extracting...' : 'Submit Message'}
        </button>
        <button
          type="button"
          onClick={handleClearDraft}
          disabled={!draftText}
          className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Clear Draft
        </button>
      </div>

      {localClearNotice && (
        <p className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300">
          {localClearNotice}
        </p>
      )}

      <div className="border-t border-slate-800 pt-3 space-y-2">
        <p className="text-xs font-medium text-slate-300">
          Low-pressure alternatives to typing:
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowFeelingPicker((v) => !v)}
            className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            Choose how I&apos;m feeling
          </button>
          <button
            type="button"
            onClick={() =>
              onLogActivity('quiet_activity_used', 'quiet breathing', undefined, 'gentle_exercise')
            }
            className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            Try a quiet activity
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('took_a_moment', 'take a moment')}
            className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            Take a moment
          </button>
          <button
            type="button"
            onClick={() => onLogActivity('continued_later', 'continue later')}
            className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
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
                className="rounded border border-sky-800/70 bg-sky-950/60 px-2.5 py-1 text-xs text-sky-200 hover:bg-sky-900/70"
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
