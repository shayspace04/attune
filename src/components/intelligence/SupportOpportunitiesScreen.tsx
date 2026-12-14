import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { SimulationState, SupportOpportunity } from '../../types/models.ts';
import {
  formatLocalDateTime,
  humanActionLabel,
  humanCategoryLabel,
  humanReasonLabel,
  humanStatusLabel,
  resolveOpportunityConcept,
} from '../../utils/humanLabels.ts';

interface SupportOpportunitiesScreenProps {
  simulation: SimulationState;
}

const PILL_STYLES: Record<SupportOpportunity['status'], string> = {
  DELIVERED: 'bg-[#EBF2EC] text-[#1E472D] border-[#9CB9A3]',
  SCHEDULED: 'bg-[#F3F1FA] text-[#3C355E] border-[#DCD8EC]',
  AWAITING_CLARIFICATION: 'bg-[#FBF6F1] text-[#6B4226] border-[#E8C9B5]',
  DEFERRED: 'bg-[#F9EFE8] text-[#6B4226] border-[#E8C9B5]',
  SUPPRESSED: 'bg-[#F3EFE6] text-[#4D6C65] border-[#DFD9CC]',
  CANCELLED: 'bg-[#F9EFE8] text-[#7A3529] border-[#DFB5A7]',
  EXPIRED: 'bg-[#EFECE5] text-[#5B5B56] border-[#D0CBC0]',
  DETECTED: 'bg-[#FCFBF8] text-[#254A42] border-[#C6D8C9]',
  VALIDATED: 'bg-[#EBF2EC] text-[#254A42] border-[#9CB9A3]',
};

export function SupportOpportunitiesScreen({
  simulation,
}: SupportOpportunitiesScreenProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const tz = simulation.user.timezone;
  const signalMap = new Map(simulation.observedSignals.map((s) => [s.id, s]));

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-[#254A42]">
          Support Opportunities ({simulation.opportunities.length})
        </h2>
        <p className="text-xs text-[#4D6C65]">
          Each potential reminder is tracked through detection, policy checks, scheduling, and pre-delivery revalidation.
        </p>
      </div>

      {simulation.opportunities.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8D1C4] bg-[#FCFBF8] p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-[#254A42]">
            Quiet by design — no opportunities generated
          </div>
          <p className="mx-auto max-w-md text-xs text-[#4D6C65]">
            No clear, consented support signal warranted creating a reminder candidate in the latest evaluation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {simulation.opportunities.map((opp) => {
            const latestDecision = opp.decisionHistory.at(-1);
            const primaryReason = latestDecision?.reasons[0];
            const isOpen = expandedId === opp.id;
            const conceptInfo = resolveOpportunityConcept(opp);
            const supportingSignals = opp.supportingSignalIds
              .map((id) => signalMap.get(id))
              .filter((s): s is NonNullable<typeof s> => Boolean(s));

            const relevantTime =
              opp.status === 'DELIVERED' && opp.deliveredAt
                ? `Delivered ${formatLocalDateTime(opp.deliveredAt, tz)}`
                : opp.status === 'SCHEDULED' && opp.scheduledFor
                  ? `Scheduled for ${formatLocalDateTime(opp.scheduledFor, tz)}`
                  : opp.status === 'DEFERRED' && opp.nextEvaluationAt
                    ? `Next evaluation ${formatLocalDateTime(opp.nextEvaluationAt, tz)}`
                    : opp.status === 'AWAITING_CLARIFICATION'
                      ? opp.requestedFor
                        ? `Requested ${formatLocalDateTime(opp.requestedFor, tz)} (needs confirmation)`
                        : 'Needs time clarification'
                      : `Expires ${formatLocalDateTime(opp.expiresAt, tz)}`;

            return (
              <article
                key={opp.id}
                className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#254A42]">
                        {humanCategoryLabel(opp.category)}
                        {opp.activityHint || opp.associatedGoal
                          ? ` — ${opp.activityHint ?? opp.associatedGoal}`
                          : ''}
                      </h3>
                      <span className="rounded-full bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-medium text-[#4D6C65] border border-[#E4DFD3]">
                        {opp.isOptionalNudge ? 'Optional gentle nudge' : 'Requested reminder'}
                      </span>
                      <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42] border border-[#C6D8C9]">
                        {conceptInfo.label}
                      </span>
                      {conceptInfo.silenceApplied && (
                        <span className="rounded-full bg-[#F9EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B3B2B] border border-[#E8C9B5]">
                          Intentional Silence
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#4D6C65]">{relevantTime}</div>
                  </div>

                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      PILL_STYLES[opp.status]
                    }`}
                  >
                    {humanStatusLabel(opp.status)}
                  </span>
                </div>

                <p className="text-sm text-[#254A42]">
                  {primaryReason
                    ? humanReasonLabel(primaryReason.code, primaryReason.message)
                    : 'Evaluated against current preferences.'}
                </p>

                {/* Visual lifecycle transitions */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {opp.decisionHistory.map((step, idx) => (
                    <span
                      key={`${opp.id}_step_${idx}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E4DFD3] px-2.5 py-1 text-[#4D6C65]"
                    >
                      <span className="font-medium text-[#254A42]">
                        {humanActionLabel(step.action)}
                      </span>
                      <span>({formatLocalDateTime(step.evaluatedAt, tz)})</span>
                    </span>
                  ))}
                </div>

                {/* Expandable Technical Details & Provenance Drawer */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : opp.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#F3EFE6] hover:text-[#254A42]"
                  >
                    <span>{isOpen ? 'Hide technical details' : 'Technical details & provenance'}</span>
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="mt-3 rounded-2xl border border-[#E4DFD3] bg-white p-4 text-xs space-y-3">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 font-mono text-[11px] text-[#4D6C65]">
                        <div>Opportunity ID: {opp.id}</div>
                        <div>Category key: {opp.category}</div>
                        <div>Support concept: {conceptInfo.label}</div>
                        <div>Tagline: {conceptInfo.tagline}</div>
                        <div>Created (UTC): {opp.createdAt}</div>
                        <div>Expires (UTC): {opp.expiresAt}</div>
                        <div>Source events: {opp.supportingEventIds.join(', ') || 'Profile prefs'}</div>
                        <div>Composite score: {opp.relevanceScore}</div>
                      </div>

                      {supportingSignals.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-[#254A42]">Evidence provenance:</div>
                          {supportingSignals.map((sig) => (
                            <div
                              key={sig.id}
                              className="rounded-lg bg-[#F7F5EF] px-2.5 py-1.5 text-[11px] text-[#254A42]"
                            >
                              <span className="font-mono">{sig.signalType}</span>
                              {sig.evidenceExcerpt ? ` — "${sig.evidenceExcerpt}"` : ''}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 font-mono text-[11px] text-[#4D6C65]">
                        <div>goalAlignment: {opp.relevanceInputs.goalAlignment}</div>
                        <div>explicitPref: {opp.relevanceInputs.explicitPreferenceAlignment}</div>
                        <div>recency: {opp.relevanceInputs.evidenceRecency}</div>
                        <div>helpfulness: {opp.relevanceInputs.priorHelpfulness}</div>
                        <div>timing: {opp.relevanceInputs.timingSuitability}</div>
                        <div>fatigue: {opp.relevanceInputs.notificationFatigue}</div>
                        <div>uncertainty: {opp.relevanceInputs.contextUncertainty}</div>
                      </div>

                      <div className="space-y-1">
                        <div className="font-semibold text-[#254A42]">Raw decision history:</div>
                        {opp.decisionHistory.map((d, i) => (
                          <div
                            key={`${opp.id}_raw_${i}`}
                            className="rounded-lg bg-[#F7F5EF] px-2.5 py-1.5 font-mono text-[11px] text-[#4D6C65]"
                          >
                            #{i + 1} {d.action} → {d.resultingStatus} @ {d.evaluatedAt} |{' '}
                            {d.reasons.map((r) => `[${r.code}] ${r.observedFact}`).join('; ')}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
