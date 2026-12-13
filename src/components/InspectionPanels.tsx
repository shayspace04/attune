import type {
  FeedbackType,
  OpportunityCategory,
  SimulationState,
} from '../types/models.ts';
import { containsProtectedInformation } from '../utils/privacyGuard.ts';

interface InspectionPanelsProps {
  state: SimulationState;
  onFeedback: (
    type: FeedbackType,
    opportunityId?: string,
    category?: OpportunityCategory,
  ) => void;
}

const STATUS_BADGE: Record<string, string> = {
  DELIVERED: 'bg-emerald-950 text-emerald-300 border-emerald-800',
  SCHEDULED: 'bg-sky-950 text-sky-300 border-sky-800',
  DEFERRED: 'bg-amber-950 text-amber-300 border-amber-800',
  SUPPRESSED: 'bg-slate-800 text-slate-300 border-slate-700',
  CANCELLED: 'bg-rose-950 text-rose-300 border-rose-800',
  EXPIRED: 'bg-zinc-900 text-zinc-400 border-zinc-700',
  DETECTED: 'bg-indigo-950 text-indigo-300 border-indigo-800',
  VALIDATED: 'bg-cyan-950 text-cyan-300 border-cyan-800',
};

const MODE_BADGE: Record<string, string> = {
  llm_live: 'border-emerald-800 bg-emerald-950 text-emerald-300',
  local_baseline: 'border-sky-800 bg-sky-950 text-sky-300',
  local_fallback: 'border-amber-800 bg-amber-950 text-amber-300',
  abstained: 'border-rose-800 bg-rose-950 text-rose-300',
};

export function InspectionPanels({ state, onFeedback }: InspectionPanelsProps) {
  const summary = state.lastCycleSummary;
  const budget = summary?.attentionBudget;
  const extraction = summary?.extractionResult;
  const reconciled = summary?.reconciledContext;
  const latestDelivered =
    state.notificationEvents[state.notificationEvents.length - 1] ?? null;
  const privacyViolations = containsProtectedInformation(state);

  return (
    <div className="space-y-4">
      {/* Semantic Extraction Status & Provenance */}
      {extraction && (
        <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Semantic Intelligence &amp; Extraction Mode
            </h2>
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                MODE_BADGE[extraction.mode] ?? 'border-slate-700 bg-slate-800 text-slate-200'
              }`}
            >
              Mode: {extraction.mode} | Provider: {extraction.providerName}
            </span>
          </div>

          {extraction.fallbackReason && (
            <div className="rounded border border-amber-800/70 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-200">
              Fallback reason ({extraction.errorCode}): {extraction.fallbackReason}
            </div>
          )}

          {extraction.structuredSignals.length > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {extraction.structuredSignals.map((sig) => (
                <div
                  key={sig.signalId}
                  className="rounded border border-slate-800 bg-slate-950/80 p-2 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sky-300">{sig.signalType}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {sig.extractionMethod} | {sig.temporalContext} | {sig.negationOrContradictionStatus} | heuristic uncertainty={sig.uncertaintyLevel}
                    </span>
                  </div>
                  <div className="text-slate-200">Intent: {sig.userIntent}</div>
                  <div className="text-slate-400">
                    Evidence ({sig.sourceConversationEventId}): &ldquo;{sig.supportingTextEvidence}&rdquo;
                    {sig.relevantTimingPreference && (
                      <span className="ml-2 text-sky-300">Timing: {sig.relevantTimingPreference}</span>
                    )}
                    {sig.requiresUserConfirmation && (
                      <span className="ml-2 text-amber-300">[Confirmation required]</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              No structured semantic signals extracted ({extraction.status}).
            </p>
          )}
        </section>
      )}

      {/* Context Reconciliation & Conflicts */}
      {reconciled && (reconciled.supersededSignals.length > 0 || reconciled.conflicts.length > 0 || reconciled.blockedActivitiesOrGoals.length > 0 || reconciled.discontinuedActivitiesOrGoals.length > 0) && (
        <section className="rounded-lg border border-amber-800/60 bg-slate-900/70 p-4 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-amber-200">
            Context Reconciliation &amp; Superseded Preferences
          </h2>
          {reconciled.supersededSignals.map((sup) => (
            <div key={sup.supersededSignalId} className="rounded border border-slate-800 bg-slate-950 p-2 text-slate-300">
              <span className="font-mono text-amber-300">SUPERSEDED</span>{' '}
              <span className="font-mono">{sup.supersededSignalId}</span> → {sup.reason}
            </div>
          ))}
          {reconciled.conflicts.map((conf) => (
            <div key={conf.id} className="rounded border border-rose-800/70 bg-rose-950/40 p-2 text-rose-200">
              <span className="font-mono font-semibold">CONFLICT:</span> {conf.description}
            </div>
          ))}
          {(reconciled.blockedActivitiesOrGoals.length > 0 || reconciled.discontinuedActivitiesOrGoals.length > 0) && (
            <div className="text-slate-300">
              Blocked/Discontinued topics:{' '}
              <span className="font-mono text-rose-300">
                {[...reconciled.blockedActivitiesOrGoals, ...reconciled.discontinuedActivitiesOrGoals].join(', ')}
              </span>
            </div>
          )}
        </section>
      )}

      {/* Attention Budget & Privacy Check */}
      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            Attention Budget ({state.user.timezone}) &amp; Privacy Guard
          </h2>
          <span
            className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
              privacyViolations.length === 0
                ? 'border-emerald-800 bg-emerald-950 text-emerald-300'
                : 'border-rose-800 bg-rose-950 text-rose-300'
            }`}
          >
            {privacyViolations.length === 0
              ? 'Privacy boundary clean (0 draft fields)'
              : `Violations: ${privacyViolations.length}`}
          </span>
        </div>

        {budget && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded border border-slate-800 bg-slate-950 p-2">
              <div className="text-slate-400">Daily Optional</div>
              <div className="font-mono text-slate-100">
                {budget.optionalSentToday} / {budget.effectiveDailyLimit}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2">
              <div className="text-slate-400">Rolling 7d</div>
              <div className="font-mono text-slate-100">
                {budget.optionalSentRolling7Days} / {budget.effectiveRolling7DayLimit}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2">
              <div className="text-slate-400">Cooldown Left</div>
              <div className="font-mono text-slate-100">
                {budget.cooldownRemainingHours}h (min {budget.effectiveCooldownHours}h)
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2">
              <div className="text-slate-400">Can Send Optional</div>
              <div className="font-mono text-slate-100">
                {budget.canSendOptionalNow ? 'YES' : 'NO (Intentional Silence)'}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Observed Signals */}
      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Observed Context Signals ({state.observedSignals.length})
        </h2>
        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
          {state.observedSignals.map((sig) => (
            <div
              key={sig.id}
              className="rounded border border-slate-800 bg-slate-950/80 p-2 text-xs space-y-0.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sky-300">{sig.signalType}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    sig.isExplicit
                      ? 'bg-sky-950 text-sky-200'
                      : 'bg-amber-950 text-amber-200'
                  }`}
                >
                  {sig.signalCategory.toUpperCase()} | uncertainty={sig.uncertainty}
                </span>
              </div>
              <div className="text-slate-200">
                Value: <span className="font-mono">{sig.extractedValue}</span>
              </div>
              {sig.evidenceExcerpt && (
                <div className="text-slate-400">Excerpt: &ldquo;{sig.evidenceExcerpt}&rdquo;</div>
              )}
              {sig.nonDiagnosticNote && (
                <div className="text-amber-300/80 italic">{sig.nonDiagnosticNote}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Support Opportunities Lifecycle */}
      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Support Opportunities &amp; Decision History ({state.opportunities.length})
        </h2>
        {state.opportunities.length === 0 ? (
          <p className="text-xs text-slate-400">
            No support opportunities detected yet (silence / abstention active).
          </p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {state.opportunities.map((opp) => {
              const latestDecision = opp.decisionHistory[opp.decisionHistory.length - 1];
              return (
                <div
                  key={opp.id}
                  className="rounded border border-slate-800 bg-slate-950/90 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-slate-100">
                        {opp.category}
                      </span>{' '}
                      <span className="text-slate-400">
                        ({opp.isOptionalNudge ? 'Optional nudge' : 'Explicit / Essential'})
                      </span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[opp.status] ?? 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      {opp.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                    <div>Score: <span className="font-mono text-slate-200">{opp.relevanceScore}</span></div>
                    <div>Goal/Activity: <span className="text-slate-200">{opp.associatedGoal ?? opp.activityHint ?? '—'}</span></div>
                    <div>Scheduled (UTC): <span className="font-mono text-slate-200">{opp.scheduledFor ?? '—'}</span></div>
                    <div>Expires (UTC): <span className="font-mono text-slate-200">{opp.expiresAt}</span></div>
                  </div>

                  {latestDecision && (
                    <div className="rounded border border-slate-800/80 bg-slate-900/70 p-2 space-y-1">
                      <div className="font-medium text-slate-200">
                        Latest Action: <span className="font-mono text-sky-300">{latestDecision.action}</span>
                        {latestDecision.intentionalSilence && (
                          <span className="ml-2 text-amber-300">[Intentional Silence]</span>
                        )}
                      </div>
                      {latestDecision.reasons.map((r, idx) => (
                        <div key={`${opp.id}_r_${idx}`} className="text-slate-300">
                          <span className="font-mono text-[11px] text-slate-400">[{r.code}]</span>{' '}
                          {r.message}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Latest Delivered Nudge + Adaptive Feedback */}
      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            Delivered Support Nudge &amp; Adaptive Feedback
          </h2>
          <span className="text-[11px] text-slate-400">
            Prototype copy (requires review)
          </span>
        </div>

        {latestDelivered ? (
          <div className="rounded-md border border-sky-800/70 bg-sky-950/30 p-3 space-y-2">
            <div className="text-xs font-semibold text-sky-200">
              {latestDelivered.composedTitle}
            </div>
            <p className="text-xs text-slate-200">{latestDelivered.composedBody}</p>
            <div className="text-[11px] text-slate-400 font-mono">
              Category: {latestDelivered.category} | Outcome: {latestDelivered.outcome} | At: {latestDelivered.timestamp}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onFeedback('helpful', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-emerald-800/80 px-2.5 py-1 text-xs text-white hover:bg-emerald-700"
              >
                Helpful
              </button>
              <button
                type="button"
                onClick={() => onFeedback('not_helpful', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-rose-800/80 px-2.5 py-1 text-xs text-white hover:bg-rose-700"
              >
                Not helpful
              </button>
              <button
                type="button"
                onClick={() => onFeedback('not_now', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-slate-700 px-2.5 py-1 text-xs text-white hover:bg-slate-600"
              >
                Not now
              </button>
              <button
                type="button"
                onClick={() => onFeedback('remind_less', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-amber-800/80 px-2.5 py-1 text-xs text-white hover:bg-amber-700"
              >
                Remind me less often
              </button>
              <button
                type="button"
                onClick={() => onFeedback('disable_category', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-slate-800 border border-slate-600 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Disable this category
              </button>
              <button
                type="button"
                onClick={() => onFeedback('pause_optional', latestDelivered.opportunityId, latestDelivered.category)}
                className="rounded bg-slate-800 border border-slate-600 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Pause optional reminders
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No notification delivered for this user yet. Intentional silence or scheduling is active.
          </p>
        )}
      </section>
    </div>
  );
}
