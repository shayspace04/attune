import { useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp, ShieldAlert, Smartphone } from 'lucide-react';
import { AttuneLogo } from '../AttuneLogo.tsx';
import { DEFAULT_SCORING_WEIGHTS } from '../../engine/relevanceScorer.ts';
import type { RequestStatus } from '../../store/useAttuneStore.ts';
import type { SimulationState } from '../../types/models.ts';
import {
  formatLocalDateTime,
  humanCategoryLabel,
  humanExtractionModeLabel,
  humanReasonLabel,
  humanStatusLabel,
  resolveOpportunityConcept,
  selectFocusOpportunity,
} from '../../utils/humanLabels.ts';
import { isWithinQuietHours } from '../../utils/time.ts';

interface DecisionsScreenProps {
  simulation: SimulationState;
  clockIso: string;
  lastChangeSummary: string;
  requestStatus: RequestStatus;
  extractionModePref: 'auto_server' | 'local_only';
  onChangeExtractionModePref: (pref: 'auto_server' | 'local_only') => void;
}

export function DecisionsScreen({
  simulation,
  clockIso,
  lastChangeSummary,
  requestStatus,
  extractionModePref,
  onChangeExtractionModePref,
}: DecisionsScreenProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const tz = simulation.user.timezone;
  const summary = simulation.lastCycleSummary;
  const extraction = summary?.extractionResult;
  const reconciled = summary?.reconciledContext;
  const budget = summary?.attentionBudget;

  const quietNow = isWithinQuietHours(clockIso, simulation.preferences.quietHours, tz);
  const safetyExcluded = simulation.observedSignals.some(
    (s) => s.signalType === 'safety_sensitive_context',
  );

  const focusOpportunity = selectFocusOpportunity(simulation);
  const conceptInfo = focusOpportunity ? resolveOpportunityConcept(focusOpportunity) : null;
  const competingWithheld = simulation.opportunities.filter(
    (o) =>
      focusOpportunity &&
      o.id !== focusOpportunity.id &&
      (o.status === 'SUPPRESSED' ||
        o.status === 'DEFERRED' ||
        o.status === 'CANCELLED' ||
        o.status === 'EXPIRED'),
  );

  const focusLatestDecision = focusOpportunity?.decisionHistory.at(-1) ?? null;
  const focusReason = focusLatestDecision?.reasons[0];

  const matchingSimulatedNotif = focusOpportunity
    ? [...simulation.notificationEvents]
        .reverse()
        .find(
          (n) =>
            n.opportunityId === focusOpportunity.id &&
            n.origin !== 'imported_history' &&
            n.outcome !== 'cancelled_before_delivery',
        )
    : undefined;

  const fallbackDeliveredNotif = [...simulation.notificationEvents]
    .filter(
      (n) =>
        n.origin !== 'imported_history' &&
        n.outcome !== 'cancelled_before_delivery',
    )
    .at(-1);

  const previewNotification =
    focusOpportunity?.status === 'DELIVERED' && (matchingSimulatedNotif ?? fallbackDeliveredNotif)
      ? {
          title: (matchingSimulatedNotif ?? fallbackDeliveredNotif)!.composedTitle,
          body: (matchingSimulatedNotif ?? fallbackDeliveredNotif)!.composedBody,
          statusLabel: `Delivered ${formatLocalDateTime((matchingSimulatedNotif ?? fallbackDeliveredNotif)!.timestamp, tz)}`,
        }
      : focusOpportunity?.status === 'SCHEDULED' &&
          focusLatestDecision?.composedNotification &&
          focusOpportunity.scheduledFor
        ? {
            title: focusLatestDecision.composedNotification.title,
            body: focusLatestDecision.composedNotification.body,
            statusLabel: `Preview — Scheduled for ${formatLocalDateTime(focusOpportunity.scheduledFor, tz)}`,
          }
        : null;

  const checks = [
    {
      label: 'Permission',
      ok: simulation.consent.notificationConsent && simulation.consent.notificationsEnabled,
      detail: !simulation.consent.notificationConsent
        ? 'Reminders turned off'
        : !simulation.consent.notificationsEnabled
          ? 'Device notifications off'
          : 'Active consent granted',
    },
    {
      label: 'Safety & Space',
      ok: !safetyExcluded && !simulation.consent.optionalNudgesPaused,
      detail: safetyExcluded
        ? 'Safety hold active'
        : simulation.consent.optionalNudgesPaused
          ? 'Optional nudges paused'
          : 'Clear to consider',
    },
    {
      label: 'Timing & Quiet Hours',
      ok: !quietNow,
      detail: quietNow ? `Currently in quiet hours (${tz})` : `Outside quiet hours (${tz})`,
    },
    {
      label: 'Attention Budget',
      ok: budget ? budget.canSendOptionalNow : true,
      detail: budget
        ? `${Math.max(0, budget.effectiveDailyLimit - budget.optionalSentToday)}/${budget.effectiveDailyLimit} daily • ${Math.max(0, budget.effectiveRolling7DayLimit - budget.optionalSentRolling7Days)}/${budget.effectiveRolling7DayLimit} weekly left`
        : 'Within gentle limits',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#254A42]">Decisions</h2>
          <p className="text-xs text-[#4D6C65]">
            How ATTUNE moved from context to its current support decision.
          </p>
        </div>

        <span className="rounded-full border border-[#E4DFD3] bg-[#FCFBF8] px-3 py-1 text-xs font-medium text-[#254A42]">
          {humanExtractionModeLabel(extraction?.mode)}
        </span>
      </div>

      {/* Narrative Pathway: What changed -> Considered -> Decided -> Why */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#4D6C65]">
            1. What changed?
          </div>
          <div className="text-sm font-semibold text-[#254A42]">{lastChangeSummary}</div>
          <div className="text-xs text-[#4D6C65]">
            {formatLocalDateTime(clockIso, tz)}
          </div>
        </section>

        <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#4D6C65]">
            2. What ATTUNE considered
          </div>
          <div className="text-sm font-semibold text-[#254A42]">
            {conceptInfo
              ? `${conceptInfo.label} (${simulation.opportunities.length} candidate${simulation.opportunities.length === 1 ? '' : 's'})`
              : simulation.opportunities.length > 0
                ? `${simulation.opportunities.length} candidate reminder(s)`
                : 'Current conversation & preferences'}
          </div>
          <div className="text-xs text-[#4D6C65]">
            {conceptInfo
              ? `${conceptInfo.tagline} • ${extraction ? `${extraction.structuredSignals.length} grounded signal(s)` : 'Checked policy & budget'}`
              : extraction
                ? `${extraction.structuredSignals.length} grounded signal(s) via ${humanExtractionModeLabel(extraction.mode).toLowerCase()}`
                : 'Checked consent, timing & attention budget'}
          </div>
        </section>

        <section className="rounded-3xl border border-[#C6D8C9] bg-[#EBF2EC]/70 p-4 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#254A42]">
            3. What ATTUNE decided
          </div>
          <div className="text-sm font-semibold text-[#254A42]">
            {focusOpportunity
              ? conceptInfo?.silenceApplied
                ? `Intentional Silence (${humanStatusLabel(focusOpportunity.status)})`
                : `${humanCategoryLabel(focusOpportunity.category)}: ${humanStatusLabel(focusOpportunity.status)}`
              : 'Intentional Silence — no interruption'}
          </div>
          <div className="text-xs text-[#4D6C65]">
            {focusOpportunity?.status === 'DELIVERED'
              ? 'Delivered to simulated inbox'
              : focusOpportunity?.scheduledFor
                ? `Scheduled for ${formatLocalDateTime(focusOpportunity.scheduledFor, tz)}`
                : 'Nothing sent to user'}
          </div>
        </section>

        <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#4D6C65]">
            4. Why
          </div>
          <div className="text-sm font-medium text-[#254A42]">
            {focusReason
              ? humanReasonLabel(focusReason.code, focusReason.message)
              : 'Not enough clear context to warrant an interruption.'}
          </div>
        </section>
      </div>

      {/* Visual Context -> Opportunity -> Decision Pathway & Understandable Checks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
          <h3 className="text-sm font-semibold text-[#254A42]">
            Policy &amp; Timing Checks
          </h3>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {checks.map((c) => (
              <div
                key={c.label}
                className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 flex items-start gap-2.5"
              >
                {c.ok ? (
                  <Check className="h-4 w-4 shrink-0 text-[#254A42] mt-0.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#994D3B] mt-0.5" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#254A42]">{c.label}</div>
                  <div className="text-xs text-[#4D6C65] break-words">{c.detail}</div>
                </div>
              </div>
            ))}
          </div>

          {focusOpportunity && (
            <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 flex flex-wrap items-center gap-2 text-xs text-[#254A42]">
              <span className="font-medium">Pathway:</span>
              <span className="rounded-lg bg-[#F7F5EF] px-2.5 py-1">
                {focusOpportunity.supportingEventIds.length > 0 ? 'Submitted context' : 'Profile goal'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#4D6C65]" aria-hidden="true" />
              <span className="rounded-lg bg-[#F7F5EF] px-2.5 py-1">
                {humanCategoryLabel(focusOpportunity.category)}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#4D6C65]" aria-hidden="true" />
              <span className="rounded-lg bg-[#EBF2EC] px-2.5 py-1 font-semibold">
                {humanStatusLabel(focusOpportunity.status)}
              </span>
            </div>
          )}

          {reconciled && reconciled.supersededSignals.length > 0 && (
            <div className="rounded-2xl border border-[#E8C9B5] bg-[#F9EFE8] px-3.5 py-2.5 text-xs text-[#5B3A26]">
              Earlier preferences were updated based on newer messages ({reconciled.supersededSignals.length} superseded).
            </div>
          )}

          {competingWithheld.length > 0 && (
            <div className="rounded-2xl border border-[#E4DFD3] bg-white px-3.5 py-2.5 text-xs space-y-1">
              <div className="font-semibold text-[#254A42]">
                Other candidates held back under shared Attention Budget ({competingWithheld.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {competingWithheld.map((o) => {
                  const oReason = o.decisionHistory.at(-1)?.reasons[0];
                  return (
                    <span
                      key={o.id}
                      className="rounded-lg bg-[#F7F5EF] px-2.5 py-1 text-[11px] text-[#4D6C65]"
                    >
                      {humanCategoryLabel(o.category)} ({humanStatusLabel(o.status)}
                      {oReason ? `: ${humanReasonLabel(oReason.code, oReason.message)}` : ''})
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Reviewer Lock-Screen Notification Preview */}
        <section className="lg:col-span-5 rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#254A42] inline-flex items-center gap-1.5">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>Lock-Screen Preview</span>
            </h3>
            <span className="text-[11px] text-[#4D6C65]">Simulated only</span>
          </div>

          {previewNotification ? (
            <div className="rounded-2xl border border-[#C6D8C9] bg-white p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-medium text-[#4D6C65]">
                <span className="inline-flex items-center gap-1.5">
                  <AttuneLogo size={16} />
                  <span>ATTUNE</span>
                </span>
                <span>{previewNotification.statusLabel}</span>
              </div>
              <div className="text-sm font-semibold text-[#254A42]">
                {previewNotification.title}
              </div>
              <p className="text-xs leading-relaxed text-[#3B5951]">
                {previewNotification.body}
              </p>
              <div className="text-[10px] text-[#4D6C65] pt-1">
                Privacy check: no private conversation details appear on the lock screen.
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D8D1C4] bg-white p-5 text-center text-xs text-[#4D6C65]">
              No notification preview right now—ATTUNE chose silence or cancelled pending reminders.
            </div>
          )}
        </section>
      </div>

      {/* Expandable Advanced Technical Details Drawer */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 shadow-xs">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full py-1.5 flex items-center justify-between text-xs font-semibold text-[#254A42]"
        >
          <span>Advanced technical details (semantic provider, thresholds &amp; raw codes)</span>
          {showAdvanced ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-4 space-y-3 border-t border-[#E6E0D4] pt-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="adv-ext-mode" className="text-[#4D6C65]">
                Extraction mode preference:
              </label>
              <select
                id="adv-ext-mode"
                value={extractionModePref}
                onChange={(e) =>
                  onChangeExtractionModePref(e.target.value as 'auto_server' | 'local_only')
                }
                className="rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1 text-xs text-[#254A42]"
              >
                <option value="auto_server">Server Endpoint (/api/extract-context + Fallback)</option>
                <option value="local_only">Limited Local Baseline Only</option>
              </select>
            </div>

            {extraction && (
              <div className="rounded-xl border border-[#E4DFD3] bg-white p-3 font-mono text-[11px] text-[#4D6C65] space-y-1 break-words">
                <div>
                  mode={extraction.mode} | provider={extraction.providerName} | status={extraction.status}
                  {requestStatus.latencyMs !== null ? ` | latency=${requestStatus.latencyMs}ms` : ''}
                </div>
                {extraction.fallbackReason && (
                  <div className="text-[#7A3529]">
                    fallbackReason ({extraction.errorCode}): {extraction.fallbackReason}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-[#E4DFD3] bg-white p-3 font-mono text-[11px] text-[#4D6C65]">
              Prototype threshold: minRelevance={DEFAULT_SCORING_WEIGHTS.minRelevanceThreshold} |
              Latest raw action: {focusLatestDecision ? `${focusLatestDecision.action} (${focusLatestDecision.resultingStatus})` : 'ABSTAIN'}
              {focusReason ? ` | code=${focusReason.code}` : ''}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
