import { DEFAULT_SCORING_WEIGHTS } from '../../engine/relevanceScorer.ts';
import type { RequestStatus } from '../../store/useAttuneStore.ts';
import type { SimulationState } from '../../types/models.ts';
import { isWithinQuietHours } from '../../utils/time.ts';

interface DecisionsWorkspaceProps {
  simulation: SimulationState;
  clockIso: string;
  requestStatus: RequestStatus;
  extractionModePref: 'auto_server' | 'local_only';
  onChangeExtractionModePref: (pref: 'auto_server' | 'local_only') => void;
}

export function DecisionsWorkspace({
  simulation,
  clockIso,
  requestStatus,
  extractionModePref,
  onChangeExtractionModePref,
}: DecisionsWorkspaceProps) {
  const summary = simulation.lastCycleSummary;
  const extraction = summary?.extractionResult;
  const reconciled = summary?.reconciledContext;
  const budget = summary?.attentionBudget;

  const quietNow = isWithinQuietHours(
    clockIso,
    simulation.preferences.quietHours,
    simulation.user.timezone,
  );
  const safetySignal = simulation.observedSignals.some(
    (s) => s.signalType === 'safety_sensitive_context',
  );
  const spaceSignal = simulation.observedSignals.some(
    (s) => s.signalType === 'request_for_space',
  );

  const selectedDecision =
    summary?.decisions.find((d) => d.action === 'SEND' || d.action === 'SCHEDULE') ??
    summary?.decisions[0] ??
    null;

  const rejectedOrDeferred = simulation.opportunities.filter(
    (o) =>
      o.status === 'SUPPRESSED' ||
      o.status === 'DEFERRED' ||
      o.status === 'CANCELLED' ||
      o.status === 'EXPIRED',
  );

  return (
    <div className="space-y-6 text-xs">
      {/* Semantic Extractor & Mode Banner */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#183024]">
              Decision Intelligence &amp; Explainability
            </h2>
            <p className="text-[#465D50]">
              Semantic interpretation proposes structured evidence; deterministic governance authorises or withholds every decision.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="ext-mode-select" className="text-[#465D50]">
              Extraction mode:
            </label>
            <select
              id="ext-mode-select"
              value={extractionModePref}
              onChange={(e) =>
                onChangeExtractionModePref(e.target.value as 'auto_server' | 'local_only')
              }
              className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs text-[#183024]"
            >
              <option value="auto_server">Server Endpoint (/api/extract-context + Fallback)</option>
              <option value="local_only">Limited Local Baseline Only</option>
            </select>
          </div>
        </div>

        {extraction && (
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#183024]">
                Active Extraction Mode:{' '}
                <span className="font-mono text-[#2E5138]">{extraction.mode}</span> (
                {extraction.providerName})
              </span>
              {requestStatus.latencyMs !== null && (
                <span className="font-mono text-[#566B5E]">
                  Latency: {requestStatus.latencyMs}ms
                </span>
              )}
            </div>
            {extraction.fallbackReason && (
              <div className="rounded border border-[#DFCBA0] bg-[#F8F1E0] px-2.5 py-1.5 text-[#664D1B]">
                Fallback notice ({extraction.errorCode}): {extraction.fallbackReason}
              </div>
            )}
            <div className="text-[#465D50]">
              Structured signals extracted: {extraction.structuredSignals.length} | Insufficient evidence events: {extraction.insufficientEvidenceEventIds.length}
            </div>
          </div>
        )}
      </section>

      {/* Governance Checks & Attention Budget */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-semibold text-[#183024]">
            Deterministic Consent, Safety &amp; Timing Checks
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">Notification Consent</div>
              <div className="font-mono font-semibold text-[#183024]">
                {simulation.consent.notificationConsent ? 'GRANTED' : 'WITHDRAWN'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">OS Permission</div>
              <div className="font-mono font-semibold text-[#183024]">
                {simulation.consent.notificationsEnabled ? 'ENABLED' : 'DISABLED'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">Safety Exclusion Check</div>
              <div className="font-mono font-semibold text-[#183024]">
                {safetySignal ? 'SAFETY_SENSITIVE_EXCLUDED' : 'CLEAR (no safety hold)'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">Pause / Space Request</div>
              <div className="font-mono font-semibold text-[#183024]">
                {simulation.consent.optionalNudgesPaused || spaceSignal ? 'PAUSED / SPACE ACTIVE' : 'OPEN'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">Quiet Hours ({simulation.user.timezone})</div>
              <div className="font-mono font-semibold text-[#183024]">
                {quietNow ? 'ACTIVE NOW (defer)' : 'OUTSIDE QUIET HOURS'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
              <div className="text-[#566B5E]">Min Relevance Threshold</div>
              <div className="font-mono font-semibold text-[#183024]">
                {DEFAULT_SCORING_WEIGHTS.minRelevanceThreshold} (Prototype default)
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-semibold text-[#183024]">
            Attention Budget &amp; Fatigue Signals
          </h3>
          {budget ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                  <div className="text-[#566B5E]">Daily Optional Remaining</div>
                  <div className="font-mono font-semibold text-[#183024]">
                    {Math.max(0, budget.effectiveDailyLimit - budget.optionalSentToday)} of {budget.effectiveDailyLimit}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                  <div className="text-[#566B5E]">Rolling 7d Remaining</div>
                  <div className="font-mono font-semibold text-[#183024]">
                    {Math.max(0, budget.effectiveRolling7DayLimit - budget.optionalSentRolling7Days)} of {budget.effectiveRolling7DayLimit}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                  <div className="text-[#566B5E]">Cooldown Remaining</div>
                  <div className="font-mono font-semibold text-[#183024]">
                    {budget.cooldownRemainingHours}h (min {budget.effectiveCooldownHours}h)
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                  <div className="text-[#566B5E]">Recent Dismissals (7d)</div>
                  <div className="font-mono font-semibold text-[#183024]">
                    {budget.recentDismissalsCount}
                  </div>
                </div>
              </div>
              {budget.blockingReasons.length > 0 && (
                <div className="rounded-lg border border-[#DFCBA0] bg-[#F8F1E0] p-2.5 text-[#664D1B] space-y-1">
                  {budget.blockingReasons.map((r, i) => (
                    <div key={`b_${i}`}>
                      <span className="font-mono">[{r.code}]</span> {r.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[#566B5E]">Run an evaluation cycle to inspect budget status.</p>
          )}
        </section>
      </div>

      {/* Selected Decision & Rejected Alternatives */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-semibold text-[#183024]">
          Latest Cycle Decision &amp; Rejected / Deferred Alternatives
        </h3>
        {selectedDecision ? (
          <div className="rounded-lg border border-[#C6D6C9] bg-[#E6EDE7]/50 p-3 space-y-1">
            <div className="font-mono font-semibold text-[#183024]">
              Selected Action: {selectedDecision.action} → {selectedDecision.resultingStatus} (score {selectedDecision.relevanceScore})
            </div>
            {selectedDecision.reasons.map((r, idx) => (
              <div key={`sel_r_${idx}`} className="text-[#2E4438]">
                <span className="font-mono">[{r.code}]</span> {r.message}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 text-[#465D50]">
            No active interruption authorised in latest cycle (Intentional Silence / Abstention).
          </div>
        )}

        {reconciled && (reconciled.supersededSignals.length > 0 || reconciled.conflicts.length > 0) && (
          <div className="rounded-lg border border-[#DFCBA0] bg-[#F8F1E0] p-3 space-y-1 text-[#664D1B]">
            <div className="font-semibold">Context Reconciliation Updates:</div>
            {reconciled.supersededSignals.map((s) => (
              <div key={s.supersededSignalId}>
                Superseded <span className="font-mono">{s.supersededSignalId}</span>: {s.reason}
              </div>
            ))}
            {reconciled.conflicts.map((c) => (
              <div key={c.id}>Conflict: {c.description}</div>
            ))}
          </div>
        )}

        {rejectedOrDeferred.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="font-semibold text-[#183024]">
              Non-Delivered / Alternative Opportunities ({rejectedOrDeferred.length}):
            </div>
            {rejectedOrDeferred.map((opp) => {
              const last = opp.decisionHistory.at(-1);
              return (
                <div
                  key={opp.id}
                  className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#183024]">{opp.category}</span>{' '}
                    <span className="text-[#465D50]">({opp.status})</span> —{' '}
                    {last?.reasons[0]?.message ?? 'Withheld by policy'}
                  </div>
                  <span className="font-mono text-[#566B5E]">score={opp.relevanceScore}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
