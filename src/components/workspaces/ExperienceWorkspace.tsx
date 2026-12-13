import type { RequestStatus } from '../../store/useAttuneStore.ts';
import type {
  ActivityEventType,
  ConsentSettings,
  ConversationEvent,
  FeedbackType,
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../../types/models.ts';
import { getZonedDateParts } from '../../utils/time.ts';
import { UnspokenMomentPanel } from '../UnspokenMomentPanel.tsx';

interface ExperienceWorkspaceProps {
  simulation: SimulationState;
  clockIso: string;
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
  onRespondNotification: (
    action: 'open' | 'dismiss',
    notificationId: string,
    opportunityId: string,
  ) => void;
  onSubmitFeedback: (
    type: FeedbackType,
    opportunityId?: string,
    category?: OpportunityCategory,
  ) => void;
  onUpdateConsent: (partial: Partial<ConsentSettings>) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
}

const OPTIONAL_CATEGORIES: OpportunityCategory[] = [
  'goal_checkin',
  'gentle_exercise',
  'reflection_prompt',
];

export function ExperienceWorkspace({
  simulation,
  clockIso,
  requestStatus,
  onSubmitConversation,
  onLogActivity,
  onRespondNotification,
  onSubmitFeedback,
  onUpdateConsent,
  onUpdatePreferences,
}: ExperienceWorkspaceProps) {
  const localParts = getZonedDateParts(clockIso, simulation.user.timezone);
  const localTimeLabel = `${String(localParts.hour).padStart(2, '0')}:${String(localParts.minute).padStart(2, '0')}`;

  const extraction = simulation.lastCycleSummary?.extractionResult;
  const activeNotifs = [...simulation.notificationEvents]
    .filter(
      (n) =>
        n.origin !== 'imported_history' &&
        n.outcome !== 'cancelled_before_delivery',
    )
    .reverse();

  const latestNotif = activeNotifs[0] ?? null;
  const latestNotifOpp = latestNotif
    ? simulation.opportunities.find((o) => o.id === latestNotif.opportunityId)
    : null;
  const latestNotifReason = latestNotifOpp?.decisionHistory.at(-1)?.reasons[0]?.message;

  const pendingConfirmationSignal =
    simulation.lastCycleSummary?.reconciledContext?.requiresConfirmationSignals.at(-1) ?? null;

  const toggleCategory = (cat: OpportunityCategory) => {
    const disabled = simulation.preferences.disabledCategories.includes(cat);
    onUpdatePreferences({
      disabledCategories: disabled
        ? simulation.preferences.disabledCategories.filter((c) => c !== cat)
        : [...simulation.preferences.disabledCategories, cat],
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left/Center: Mobile-style User Application */}
      <div className="lg:col-span-6 flex justify-center">
        <div className="w-full max-w-md rounded-3xl border border-[#CFC7B6] bg-[#FAF7F0] p-4 shadow-sm space-y-4">
          {/* Phone status bar */}
          <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-2.5 text-xs text-[#465D50]">
            <span className="font-mono font-medium">{localTimeLabel} ({simulation.user.timezone})</span>
            <span className="rounded-full bg-[#E6EDE7] px-2 py-0.5 text-[10px] font-medium text-[#2E5138]">
              Simulated Mobile View
            </span>
          </div>

          {/* Lock-screen / Simulated Notification Preview */}
          {latestNotif ? (
            <div className="rounded-2xl border border-[#C6D6C9] bg-white p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[10px] text-[#566B5E]">
                <span className="font-semibold uppercase tracking-wide text-[#2E5138]">
                  ATTUNE • Simulated Notification (No OS Push)
                </span>
                <span className="font-mono">{latestNotif.outcome}</span>
              </div>
              <div className="text-sm font-semibold text-[#183024]">
                {latestNotif.composedTitle}
              </div>
              <p className="text-xs text-[#2E4438] leading-relaxed">
                {latestNotif.composedBody}
              </p>
              {latestNotifReason && (
                <div className="rounded-lg bg-[#F3EFE6] px-2.5 py-1.5 text-[11px] text-[#465D50]">
                  Why you received this: {latestNotifReason}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onRespondNotification('open', latestNotif.id, latestNotif.opportunityId)
                  }
                  className="rounded-md bg-[#2E5138] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E3B28]"
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRespondNotification('dismiss', latestNotif.id, latestNotif.opportunityId)
                  }
                  className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D4CEC0] bg-[#F3EFE6]/60 p-3.5 text-xs text-[#465D50]">
              No active lock-screen notification right now. Silence or scheduled timing is active.
            </div>
          )}

          {/* Conversation History + Prototype System Acknowledgments */}
          <div className="rounded-2xl border border-[#E6E0D4] bg-white p-3.5 space-y-2.5 max-h-64 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#183024]">
                Submitted Conversation History ({simulation.conversationEvents.length})
              </span>
              {extraction && (
                <span className="rounded bg-[#E6EDE7] px-1.5 py-0.5 font-mono text-[10px] text-[#2E5138]">
                  {extraction.mode}
                </span>
              )}
            </div>

            {simulation.conversationEvents.length === 0 ? (
              <p className="text-xs text-[#566B5E]">
                No submitted messages yet. You can type optionally below or use a quiet alternative.
              </p>
            ) : (
              simulation.conversationEvents.map((ev) => (
                <div key={ev.id} className="space-y-1">
                  <div className="ml-6 rounded-xl bg-[#E6EDE7] px-3 py-2 text-xs text-[#183024]">
                    <div>{ev.text}</div>
                    <div className="mt-1 font-mono text-[10px] text-[#566B5E]">
                      Submitted {ev.timestamp}
                    </div>
                  </div>
                </div>
              ))
            )}

            {/* Prototype acknowledgment (explicitly NOT a mental-health chatbot) */}
            {(simulation.conversationEvents.length > 0 || pendingConfirmationSignal) && (
              <div className="mr-4 rounded-xl border border-[#DFD9CC] bg-[#FAF7F0] px-3 py-2 text-[11px] text-[#465D50]">
                <span className="font-semibold text-[#183024]">
                  Prototype Orchestrator Status:
                </span>{' '}
                {pendingConfirmationSignal
                  ? `Noted tentative context ("${pendingConfirmationSignal.evidenceExcerpt ?? pendingConfirmationSignal.extractedValue}"). No reminder scheduled without explicit confirmation.`
                  : simulation.lastCycleSummary?.decisions.at(-1)?.reasons[0]?.message ??
                    'Submitted context recorded and evaluated by deterministic policy.'}
              </div>
            )}

            {requestStatus.phase === 'loading' && (
              <div className="text-[11px] font-mono text-[#527359]">
                {requestStatus.message}
              </div>
            )}
            {requestStatus.phase === 'error' && (
              <div className="text-[11px] font-mono text-[#8A3B2B]">
                {requestStatus.message}
              </div>
            )}
          </div>

          {/* The Unspoken Moment Transient Composer */}
          <UnspokenMomentPanel
            onSubmitConversation={onSubmitConversation}
            onLogActivity={onLogActivity}
            isSubmitting={requestStatus.phase === 'loading'}
          />
        </div>
      </div>

      {/* Right column: Preferences & Simulated Notification Inbox + Feedback */}
      <div className="lg:col-span-6 space-y-5">
        <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-3 shadow-xs">
          <h3 className="text-sm font-semibold text-[#183024]">
            User Autonomy, Consent &amp; Preferences
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            <label className="flex items-center gap-2 text-[#183024]">
              <input
                type="checkbox"
                checked={simulation.consent.notificationConsent}
                onChange={(e) => onUpdateConsent({ notificationConsent: e.target.checked })}
              />
              Consent to support reminders
            </label>
            <label className="flex items-center gap-2 text-[#183024]">
              <input
                type="checkbox"
                checked={simulation.consent.notificationsEnabled}
                onChange={(e) => onUpdateConsent({ notificationsEnabled: e.target.checked })}
              />
              Notifications enabled on device
            </label>
            <label className="flex items-center gap-2 text-[#183024]">
              <input
                type="checkbox"
                checked={simulation.consent.contextObservationConsent}
                onChange={(e) =>
                  onUpdateConsent({ contextObservationConsent: e.target.checked })
                }
              />
              Allow context personalisation
            </label>
            <label className="flex items-center gap-2 text-[#183024]">
              <input
                type="checkbox"
                checked={simulation.consent.optionalNudgesPaused}
                onChange={(e) => onUpdateConsent({ optionalNudgesPaused: e.target.checked })}
              />
              Pause optional reminders
            </label>
          </div>

          <div className="border-t border-[#E6E0D4] pt-3 space-y-2 text-xs">
            <div className="font-medium text-[#465D50]">Category preferences:</div>
            <div className="flex flex-wrap gap-2">
              {OPTIONAL_CATEGORIES.map((cat) => {
                const disabled = simulation.preferences.disabledCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      disabled
                        ? 'border-[#D7A9A1] bg-[#F8ECEA] text-[#7B3429]'
                        : 'border-[#B9CDBE] bg-[#E6EDE7] text-[#183024]'
                    }`}
                  >
                    {disabled ? `Disabled: ${cat}` : `Enabled: ${cat}`}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Simulated Notification Inbox */}
        <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#183024]">
              Simulated Notification Inbox ({activeNotifs.length})
            </h3>
            <span className="text-[11px] text-[#566B5E]">
              Feedback immediately updates future decisions
            </span>
          </div>

          {activeNotifs.length === 0 ? (
            <p className="text-xs text-[#566B5E]">
              No simulated notifications delivered yet for this user.
            </p>
          ) : (
            <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
              {activeNotifs.map((notif) => (
                <div
                  key={notif.id}
                  className="rounded-xl border border-[#E6E0D4] bg-[#FAF7F0] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#183024]">{notif.composedTitle}</span>
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] text-[#465D50] border border-[#DFD9CC]">
                      {notif.category} • {notif.outcome}
                    </span>
                  </div>
                  <p className="text-[#2E4438]">{notif.composedBody}</p>
                  <div className="font-mono text-[10px] text-[#566B5E]">
                    Delivered: {notif.timestamp}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('helpful', notif.opportunityId, notif.category)}
                      className="rounded-md bg-[#2E5138] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E3B28]"
                    >
                      Helpful
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('not_helpful', notif.opportunityId, notif.category)}
                      className="rounded-md border border-[#D7A9A1] bg-[#F8ECEA] px-2.5 py-1 text-[11px] font-medium text-[#7B3429] hover:bg-[#F1DDD9]"
                    >
                      Not helpful
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('not_now', notif.opportunityId, notif.category)}
                      className="rounded-md border border-[#D4CEC0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                    >
                      Not now
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('remind_less', notif.opportunityId, notif.category)}
                      className="rounded-md border border-[#D4CEC0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                    >
                      Remind me less often
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('disable_category', notif.opportunityId, notif.category)}
                      className="rounded-md border border-[#D4CEC0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                    >
                      Disable category
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback('pause_optional', notif.opportunityId, notif.category)}
                      className="rounded-md border border-[#D4CEC0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                    >
                      Pause optional
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
