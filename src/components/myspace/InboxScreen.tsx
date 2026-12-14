import { useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Clock, HelpCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { AttuneLogo } from '../AttuneLogo.tsx';
import { extractOpenThreads, normalizeThreadActivity } from '../../engine/openThread.ts';
import type {
  FeedbackType,
  OpportunityCategory,
  SimulationState,
} from '../../types/models.ts';
import {
  formatLocalDateTime,
  humanCategoryLabel,
  humanReasonLabel,
} from '../../utils/humanLabels.ts';

interface InboxScreenProps {
  simulation: SimulationState;
  onRespondNotification: (
    action: 'open' | 'dismiss',
    notificationId: string,
    opportunityId: string,
    suggestedActivity?: string | null,
  ) => void;
  onSubmitFeedback: (
    type: FeedbackType,
    opportunityId?: string,
    category?: OpportunityCategory,
  ) => void;
  onReleaseThread?: (activityName: string, associatedGoal?: string) => void;
}

export function InboxScreen({
  simulation,
  onRespondNotification,
  onSubmitFeedback,
  onReleaseThread,
}: InboxScreenProps) {
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);
  const [expandedOptionsId, setExpandedOptionsId] = useState<string | null>(null);
  const [actionConfirm, setActionConfirm] = useState<string | null>(null);

  const tz = simulation.user.timezone;
  const openThreads = extractOpenThreads(simulation);

  // Delivered notifications ONLY (never mix in scheduled or imported history)
  const delivered = [...simulation.notificationEvents]
    .filter(
      (n) =>
        n.origin !== 'imported_history' &&
        n.outcome !== 'cancelled_before_delivery',
    )
    .reverse();

  // Separate upcoming scheduled reminders
  const upcomingScheduled = simulation.opportunities.filter(
    (o) => o.status === 'SCHEDULED',
  );

  const handleFeedbackClick = (
    type: FeedbackType,
    oppId: string,
    cat: OpportunityCategory,
    confirmationMsg: string,
  ) => {
    onSubmitFeedback(type, oppId, cat);
    setActionConfirm(confirmationMsg);
    setExpandedOptionsId(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-[#254A42]">Inbox</h2>
          <p className="text-xs text-[#4D6C65]">
            Simulated personal reminders delivered when timing and preferences aligned.
          </p>
        </div>
        <span className="rounded-full border border-[#E4DFD3] bg-[#FCFBF8] px-3 py-1 text-[11px] font-medium text-[#4D6C65]">
          Simulated inbox (no OS push)
        </span>
      </div>

      {actionConfirm && (
        <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC] px-4 py-2.5 text-xs font-medium text-[#254A42]">
          {actionConfirm}
        </div>
      )}

      {/* Delivered Notifications */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#254A42]">
          Delivered reminders ({delivered.length})
        </h3>

        {delivered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#D8D1C4] bg-[#FCFBF8] p-8 text-center space-y-2">
            <Bell className="mx-auto h-6 w-6 text-[#9CB9A3]" aria-hidden="true" />
            <div className="text-sm font-medium text-[#254A42]">
              Your inbox is quiet right now
            </div>
            <p className="mx-auto max-w-sm text-xs text-[#4D6C65]">
              ATTUNE only delivers a reminder after checking your consent, quiet hours, and recent attention budget.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {delivered.map((notif) => {
              const linkedOpp = simulation.opportunities.find(
                (o) => o.id === notif.opportunityId,
              );
              const latestReasons = linkedOpp?.decisionHistory.at(-1)?.reasons ?? [];
              const whyText =
                latestReasons.length > 0
                  ? Array.from(
                      new Set(
                        latestReasons.map((r) => humanReasonLabel(r.code, r.message)),
                      ),
                    ).join(' • ')
                  : 'Matched your active preferences and timing window.';

              const isWhyOpen = expandedWhyId === notif.id;
              const isOptionsOpen = expandedOptionsId === notif.id;
              const isUnread = notif.outcome === 'delivered';
              const isPlayInvite = notif.category === 'little_moments';
              const isOpenThread = notif.category === 'open_thread';
              const isSmallWins = notif.category === 'small_wins';
              const playTargetHint =
                linkedOpp?.activityHint ??
                (notif.composedBody.toLowerCase().includes('memory') ? 'memory match' : 'tic-tac-toe');
              const threadActivityName =
                linkedOpp?.activityHint ?? linkedOpp?.associatedGoal ?? 'short reflection';
              const matchedThread = isOpenThread
                ? openThreads.find(
                    (t) =>
                      normalizeThreadActivity(t.activityName) ===
                      normalizeThreadActivity(threadActivityName),
                  ) ?? openThreads[0]
                : undefined;
              const openActionTarget = isPlayInvite
                ? playTargetHint
                : isSmallWins
                  ? 'small win reflection'
                  : linkedOpp?.activityHint ?? linkedOpp?.associatedGoal;
              const openActionLabel =
                notif.primaryActionLabel ??
                (isPlayInvite
                  ? "Let's play"
                  : isOpenThread
                    ? matchedThread && !matchedThread.canResumePartial
                      ? 'Start again'
                      : 'Continue'
                    : isSmallWins
                      ? 'Take a moment to reflect'
                      : 'Open activity');
              const existingFeedback = simulation.feedbackEvents.filter(
                (f) => f.opportunityId === notif.opportunityId,
              );

              return (
                <article
                  key={notif.id}
                  className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AttuneLogo size={18} />
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          isUnread
                            ? 'bg-[#254A42] text-[#F7F5EF]'
                            : 'bg-[#EBF2EC] text-[#4D6C65]'
                        }`}
                      >
                        {isUnread
                          ? 'New'
                          : notif.outcome === 'opened'
                            ? 'Opened'
                            : 'Dismissed'}
                      </span>
                      <span className="text-xs font-medium text-[#4D6C65]">
                        {humanCategoryLabel(notif.category)}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#4D6C65]">
                      {formatLocalDateTime(notif.timestamp, tz)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-semibold text-[#254A42]">
                      {notif.composedTitle}
                    </h4>
                    <p className="text-sm leading-relaxed text-[#3B5951]">
                      {notif.composedBody}
                    </p>
                  </div>

                  {/* Why this reminder? */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedWhyId(isWhyOpen ? null : notif.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#F3EFE6] hover:text-[#254A42]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Why this reminder?</span>
                    </button>
                    {isWhyOpen && (
                      <div className="mt-2 rounded-2xl bg-[#F3F1FA] px-3.5 py-2.5 text-xs text-[#254A42]">
                        {whyText}
                      </div>
                    )}
                  </div>

                  {/* Concise Primary Actions + Secondary Adjustments Menu */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#ECE7DC]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onRespondNotification(
                            'open',
                            notif.id,
                            notif.opportunityId,
                            openActionTarget,
                          )
                        }
                        className="rounded-xl bg-[#254A42] px-3.5 py-1.5 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
                      >
                        {openActionLabel}
                      </button>

                      {isOpenThread && onReleaseThread ? (
                        <button
                          type="button"
                          onClick={() => {
                            onReleaseThread(
                              matchedThread?.activityName ?? threadActivityName,
                              linkedOpp?.associatedGoal ?? undefined,
                            );
                            setActionConfirm(
                              'Let go of this activity thread—future continuation reminders for it were cleared.',
                            );
                          }}
                          className="rounded-xl border border-[#E8C9B5] bg-[#FBF2ED] px-3 py-1.5 text-xs font-medium text-[#6B3B2B] hover:bg-[#F9EFE8]"
                        >
                          Let this go
                        </button>
                      ) : null}

                      <button
                        type="button"
                        aria-pressed={existingFeedback.some((f) => f.type === 'helpful')}
                        onClick={() =>
                          handleFeedbackClick(
                            'helpful',
                            notif.opportunityId,
                            notif.category,
                            isPlayInvite
                              ? 'Thanks—glad you enjoyed that little break.'
                              : 'Thanks—marked helpful for future reminders.',
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          existingFeedback.some((f) => f.type === 'helpful')
                            ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                            : 'border-[#D8D1C4] bg-white text-[#254A42] hover:bg-[#EBF2EC]'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isPlayInvite ? 'I enjoyed this' : 'Helpful'}</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={existingFeedback.some((f) => f.type === 'not_helpful')}
                        onClick={() =>
                          handleFeedbackClick(
                            'not_helpful',
                            notif.opportunityId,
                            notif.category,
                            isPlayInvite
                              ? 'Noted—this game is not for you right now. Future play invitations will adapt.'
                              : 'Noted—marked not helpful. Future reminders will adapt.',
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          existingFeedback.some((f) => f.type === 'not_helpful')
                            ? 'border-[#D19D8B] bg-[#F9EFE8] text-[#6B3B2B]'
                            : 'border-[#D8D1C4] bg-white text-[#4D6C65] hover:bg-[#F9EFE8]'
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isPlayInvite ? 'Not for me' : 'Not helpful'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onRespondNotification('dismiss', notif.id, notif.opportunityId);
                          setActionConfirm(
                            'Notification dismissed—this does not mark the activity complete.',
                          );
                        }}
                        className="rounded-xl border border-[#D8D1C4] bg-white px-3 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#F7F5EF]"
                      >
                        Dismiss
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedOptionsId(isOptionsOpen ? null : notif.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#F3EFE6] hover:text-[#254A42]"
                    >
                      <span>More options</span>
                      {isOptionsOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isOptionsOpen && (
                    <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleFeedbackClick(
                            'not_relevant',
                            notif.opportunityId,
                            notif.category,
                            'Noted—marked not relevant. Future suggestions for this topic will lower.',
                          )
                        }
                        className="rounded-lg border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                      >
                        Not relevant
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleFeedbackClick(
                            'bad_timing',
                            notif.opportunityId,
                            notif.category,
                            'Noted—bad timing. Adjusted cooldown & avoided this hour without removing the activity.',
                          )
                        }
                        className="rounded-lg border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                      >
                        Bad timing
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleFeedbackClick(
                            'not_now',
                            notif.opportunityId,
                            notif.category,
                            'Noted—spaced out optional reminders (36h cooldown) without rescheduling this item.',
                          )
                        }
                        className="rounded-lg border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                      >
                        {isPlayInvite ? 'Maybe another time' : 'Not now'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleFeedbackClick(
                            'remind_less',
                            notif.opportunityId,
                            notif.category,
                            'Adjusted—too many reminders; ATTUNE will remind you less often.',
                          )
                        }
                        className="rounded-lg border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                      >
                        {isPlayInvite ? 'Fewer invitations like this' : 'Remind me less often (too many)'}
                      </button>
                      {notif.isOptionalNudge && (
                        <button
                          type="button"
                          onClick={() =>
                            handleFeedbackClick(
                              'disable_category',
                              notif.opportunityId,
                              notif.category,
                              isPlayInvite
                                ? 'Turned off Little Moments play invitations.'
                                : `Turned off ${humanCategoryLabel(notif.category).toLowerCase()} reminders.`,
                            )
                          }
                          className="rounded-lg border border-[#E8C9B5] bg-[#F9EFE8] px-3 py-1.5 text-xs font-medium text-[#5E3A26] hover:bg-[#F3E1D4]"
                        >
                          {isPlayInvite
                            ? 'Disable Little Moments'
                            : `Disable ${humanCategoryLabel(notif.category).toLowerCase()}`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleFeedbackClick(
                            'pause_optional',
                            notif.opportunityId,
                            notif.category,
                            'Paused optional reminders for now.',
                          )
                        }
                        className="rounded-lg border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                      >
                        Pause optional reminders
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Scheduled Reminders (Distinct from Delivered Notifications) */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#254A42]">
            Upcoming scheduled reminders ({upcomingScheduled.length})
          </h3>
          <span className="text-[11px] text-[#4D6C65]">
            Checked again before sending
          </span>
        </div>

        {upcomingScheduled.length === 0 ? (
          <p className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] px-4 py-3 text-xs text-[#4D6C65]">
            No upcoming reminders queued.
          </p>
        ) : (
          <div className="space-y-2">
            {upcomingScheduled.map((opp) => (
              <div
                key={opp.id}
                className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-[#4D6C65]" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-[#254A42]">
                      {humanCategoryLabel(opp.category)}
                      {opp.activityHint || opp.associatedGoal
                        ? ` — ${opp.activityHint ?? opp.associatedGoal}`
                        : ''}
                    </div>
                    <div className="text-[#4D6C65]">
                      Scheduled (not yet delivered) •{' '}
                      {opp.scheduledFor
                        ? formatLocalDateTime(opp.scheduledFor, tz)
                        : 'Pending suitable window'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
