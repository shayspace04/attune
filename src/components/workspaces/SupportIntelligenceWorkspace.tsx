import type { SimulationState, SupportOpportunity } from '../../types/models.ts';

interface SupportIntelligenceProps {
  simulation: SimulationState;
}

const LIFECYCLE_BADGE: Record<SupportOpportunity['status'], string> = {
  DELIVERED: 'border-[#9EC0A6] bg-[#E6EDE7] text-[#1E472D]',
  SCHEDULED: 'border-[#B6C8D4] bg-[#EAF1F5] text-[#22465D]',
  DEFERRED: 'border-[#DFCBA0] bg-[#F8F1E0] text-[#664D1B]',
  SUPPRESSED: 'border-[#CFC7B6] bg-[#F3EFE6] text-[#465D50]',
  CANCELLED: 'border-[#D7A9A1] bg-[#F8ECEA] text-[#7B3429]',
  EXPIRED: 'border-[#D0CBC0] bg-[#EFECE5] text-[#5B5B56]',
  DETECTED: 'border-[#C6D6C9] bg-[#FAF7F0] text-[#2E5138]',
  VALIDATED: 'border-[#9EC0A6] bg-[#EFF6F0] text-[#1E472D]',
};

export function SupportIntelligenceWorkspace({ simulation }: SupportIntelligenceProps) {
  const signalMap = new Map(simulation.observedSignals.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-2">
        <h2 className="text-base font-semibold text-[#183024]">
          Support Intelligence — Opportunity Lifecycle ({simulation.opportunities.length})
        </h2>
        <p className="text-xs text-[#465D50]">
          Every candidate opportunity tracks source events, verbatim supporting evidence, dynamic relevance factors, expiry windows, and every lifecycle transition (<code>DETECTED → VALIDATED → SCHEDULED / DEFERRED / DELIVERED / SUPPRESSED / CANCELLED / EXPIRED</code>).
        </p>
      </section>

      {simulation.opportunities.length === 0 ? (
        <section className="rounded-xl border border-dashed border-[#CFC7B6] bg-[#F3EFE6]/60 p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-[#183024]">
            Intentional Silence — Zero Support Opportunities Generated
          </div>
          <p className="mx-auto max-w-lg text-xs text-[#465D50]">
            Based on the user&apos;s current permitted context, consent settings, or insufficient/tentative evidence, ATTUNE determined that this moment does not warrant creating an interruption candidate.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {simulation.opportunities.map((opp) => {
            const supportingSignals = opp.supportingSignalIds
              .map((id) => signalMap.get(id))
              .filter((s): s is NonNullable<typeof s> => Boolean(s));

            return (
              <article
                key={opp.id}
                className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#183024]">
                        {opp.category}
                      </span>
                      <span className="rounded bg-[#F3EFE6] px-2 py-0.5 text-[11px] text-[#465D50]">
                        {opp.isOptionalNudge ? 'Optional Engagement Nudge' : 'Explicitly Requested / Essential'}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#566B5E]">
                      ID: {opp.id}
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${LIFECYCLE_BADGE[opp.status]}`}
                  >
                    {opp.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                    <div className="text-[#566B5E]">Goal / Activity</div>
                    <div className="mt-0.5 font-medium text-[#183024]">
                      {opp.associatedGoal ?? opp.activityHint ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                    <div className="text-[#566B5E]">Created</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#183024]">
                      {opp.createdAt}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                    <div className="text-[#566B5E]">Eligible / Scheduled</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#183024]">
                      {opp.scheduledFor ?? opp.earliestEligibleAt}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-2.5">
                    <div className="text-[#566B5E]">Expires</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#183024]">
                      {opp.expiresAt}
                    </div>
                  </div>
                </div>

                {/* Supporting Evidence & Dynamic Relevance */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 space-y-1.5">
                    <div className="font-semibold text-[#183024]">
                      Source Events &amp; Supporting Evidence
                    </div>
                    <div className="text-[11px] font-mono text-[#566B5E]">
                      Event IDs: {opp.supportingEventIds.length > 0 ? opp.supportingEventIds.join(', ') : 'Preference/Goal config'}
                    </div>
                    {supportingSignals.map((sig) => (
                      <div key={sig.id} className="rounded bg-white p-2 border border-[#E6E0D4] text-[11px]">
                        <span className="font-mono font-semibold text-[#2E5138]">{sig.signalType}</span>
                        {sig.evidenceExcerpt && (
                          <span className="text-[#465D50]"> — &ldquo;{sig.evidenceExcerpt}&rdquo;</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#183024]">
                        Dynamic Relevance Breakdown (Prototype Weights)
                      </span>
                      <span className="font-mono font-semibold text-[#2E5138]">
                        Score: {opp.relevanceScore}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono text-[#465D50]">
                      <div>goalAlignment: {opp.relevanceInputs.goalAlignment}</div>
                      <div>explicitPref: {opp.relevanceInputs.explicitPreferenceAlignment}</div>
                      <div>recency: {opp.relevanceInputs.evidenceRecency}</div>
                      <div>helpfulness: {opp.relevanceInputs.priorHelpfulness}</div>
                      <div>timing: {opp.relevanceInputs.timingSuitability}</div>
                      <div>fatiguePenalty: {opp.relevanceInputs.notificationFatigue}</div>
                      <div>uncertaintyPenalty: {opp.relevanceInputs.contextUncertainty}</div>
                    </div>
                  </div>
                </div>

                {/* Decision History Timeline */}
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 space-y-2">
                  <div className="font-semibold text-[#183024]">
                    Decision History ({opp.decisionHistory.length} transitions)
                  </div>
                  <div className="space-y-1.5">
                    {opp.decisionHistory.map((dec, idx) => (
                      <div
                        key={`${opp.id}_hist_${idx}`}
                        className="rounded border border-[#E6E0D4] bg-white p-2.5 text-[11px] space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#183024]">
                            #{idx + 1} {dec.action} → {dec.resultingStatus}
                            {dec.intentionalSilence && (
                              <span className="ml-2 text-[#664D1B]">[Intentional Silence]</span>
                            )}
                          </span>
                          <span className="font-mono text-[#566B5E]">{dec.evaluatedAt}</span>
                        </div>
                        {dec.reasons.map((r, rIdx) => (
                          <div key={`${opp.id}_h_${idx}_r_${rIdx}`} className="text-[#465D50]">
                            <span className="font-mono text-[#2E5138]">[{r.code}]</span> {r.message}{' '}
                            <span className="text-[#566B5E]">({r.observedFact})</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
