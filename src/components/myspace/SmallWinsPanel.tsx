import { useState } from 'react';
import { CheckCircle2, HeartHandshake, XCircle } from 'lucide-react';
import type { FeedbackType, OpportunityCategory } from '../../types/models.ts';

interface SmallWinsPanelProps {
  onCompleteSmallWin: () => void;
  onExitSmallWin: () => void;
  onSubmitFeedback?: (
    type: FeedbackType,
    category: OpportunityCategory,
    note: string,
  ) => void;
}

const APPRECIATION_PROMPTS = [
  'What helped make that steady moment possible?',
  'Name one quiet effort you gave yourself today.',
  'Simply pause for a breath—no need to write anything.',
] as const;

/**
 * Optional, local-only reflection activity for Small Wins.
 * Any typed note stays strictly inside transient React component state
 * and is never sent to AI extraction or stored externally.
 */
export function SmallWinsPanel({
  onCompleteSmallWin,
  onExitSmallWin,
  onSubmitFeedback,
}: SmallWinsPanelProps) {
  const [selectedPrompt, setSelectedPrompt] = useState<string>(APPRECIATION_PROMPTS[0]);
  const [localReflectionNote, setLocalReflectionNote] = useState('');
  const [completed, setCompleted] = useState(false);
  const [feedbackChosen, setFeedbackChosen] = useState<string | null>(null);

  const finishMoment = () => {
    if (!completed) {
      setCompleted(true);
      setLocalReflectionNote('');
      onCompleteSmallWin();
    }
  };

  return (
    <section
      aria-label="Small Wins reflection activity"
      className="rounded-3xl border border-[#E8C9B5] bg-[#FCFBF8] p-5 sm:p-7 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F9EFE8] px-3 py-1 text-xs font-medium text-[#6B3B2B]">
          <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Small Wins • Appreciation without pressure</span>
        </span>
        <span className="text-[11px] text-[#4D6C65]">Stays local • Optional</span>
      </div>

      <div className="space-y-1">
        <h3 className="text-base font-semibold text-[#254A42]">
          A moment to appreciate your effort
        </h3>
        <p className="text-xs text-[#4D6C65]">
          Choose a prompt if you want, pause without writing anything, or skip anytime. No scores or streaks.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {APPRECIATION_PROMPTS.map((prompt) => {
          const active = selectedPrompt === prompt;
          return (
            <button
              key={prompt}
              type="button"
              onClick={() => setSelectedPrompt(prompt)}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                active
                  ? 'border-[#254A42] bg-[#EBF2EC] font-medium text-[#254A42]'
                  : 'border-[#E4DFD3] bg-white text-[#4D6C65] hover:bg-[#F7F5EF]'
              }`}
            >
              {prompt}
            </button>
          );
        })}
      </div>

      {!completed ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="small-win-local-note" className="sr-only">
              Optional private appreciation note
            </label>
            <textarea
              id="small-win-local-note"
              rows={2}
              value={localReflectionNote}
              onChange={(e) => setLocalReflectionNote(e.target.value)}
              placeholder={`${selectedPrompt} (optional—stays strictly in local state)`}
              className="w-full rounded-2xl border border-[#DFD9CC] bg-white px-3.5 py-2.5 text-sm text-[#254A42] placeholder:text-[#7E948E] focus:border-[#254A42] focus:outline-none"
            />
            <p className="text-[11px] text-[#4D6C65]">
              This note stays strictly local in your current view and is never analysed, stored externally, or shown on lock screens.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {localReflectionNote.trim().length > 0 && (
              <button
                type="button"
                onClick={finishMoment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Done reflecting</span>
              </button>
            )}
            <button
              type="button"
              onClick={finishMoment}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
                localReflectionNote.trim().length > 0
                  ? 'border border-[#D4CEC0] bg-white text-[#254A42] hover:bg-[#F7F5EF]'
                  : 'bg-[#254A42] text-[#F7F5EF] hover:bg-[#1B3832]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Finish without writing</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLocalReflectionNote('');
                onExitSmallWin();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Skip / Leave</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC] p-4 space-y-2.5 text-xs text-[#254A42]">
          <div className="font-semibold">
            Thank you for taking a brief moment to appreciate your effort.
          </div>
          {onSubmitFeedback && !feedbackChosen && (
            <div className="space-y-1.5">
              <div className="text-[#4D6C65]">Optional: did this prompt feel relevant?</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackChosen('Helpful');
                    onSubmitFeedback('helpful', 'small_wins', 'Small Wins reflection felt helpful');
                  }}
                  className="rounded-xl border border-[#C6D8C9] bg-white px-3 py-1.5 font-medium text-[#254A42] hover:bg-[#F7F5EF]"
                >
                  Helpful
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackChosen('Not helpful');
                    onSubmitFeedback('not_helpful', 'small_wins', 'Small Wins reflection was not relevant');
                  }}
                  className="rounded-xl border border-[#E8C9B5] bg-white px-3 py-1.5 font-medium text-[#6B3B2B] hover:bg-[#F9EFE8]"
                >
                  Not helpful
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackChosen('Fewer like this');
                    onSubmitFeedback('remind_less', 'small_wins', 'Fewer Small Wins invitations');
                  }}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 font-medium text-[#4D6C65] hover:bg-[#F7F5EF]"
                >
                  Fewer like this
                </button>
              </div>
            </div>
          )}
          {feedbackChosen && (
            <div className="text-[#4D6C65]">
              Noted ({feedbackChosen}). Future Small Wins invitations will adapt.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
