import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Equal, RotateCcw } from 'lucide-react';
import type { ProductAnalyticsReport } from '../../engine/analyticsEngine.ts';
import {
  buildDailyVsQuietComparison,
  buildLittleMomentsComparison,
  buildOpenThreadComparison,
  type ComparisonInputModifier,
} from '../../engine/dailyQuietComparison.ts';
import type { StrategyComparisonReport } from '../../engine/strategyComparison.ts';
import type { MomentPresetId } from '../../store/useAttuneStore.ts';
import { humanReasonLabel } from '../../utils/humanLabels.ts';

interface InsightsScreenProps {
  analytics: ProductAnalyticsReport;
  comparison: StrategyComparisonReport;
  clockIso?: string;
  onOpenComparisonProfile?: (scenarioId: string) => void;
  onOpenLittleMomentsProfile?: (profileId: 'theo' | 'sam') => void;
  onLoadMomentPreset?: (preset: MomentPresetId) => void;
}

function ProportionBar({
  label,
  value,
  max,
  detail,
  barColor = 'bg-[#254A42]',
}: {
  label: string;
  value: number;
  max: number;
  detail: string;
  barColor?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#254A42]">{label}</span>
        <span className="text-[#4D6C65]">{detail}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE5]">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function InsightsScreen({
  analytics,
  comparison,
  clockIso,
  onOpenComparisonProfile,
  onOpenLittleMomentsProfile,
  onLoadMomentPreset,
}: InsightsScreenProps) {
  const [showMethodology, setShowMethodology] = useState(false);
  const [modifiers, setModifiers] = useState<ComparisonInputModifier>({
    equalizeInactivityDays: null,
    forceSpaceRequestIds: [],
    extraDismissalIds: [],
    morningWindowIds: [],
  });

  const comparisonAnchor = clockIso ?? comparison.evaluatedAt;
  const dailyQuietReport = useMemo(
    () => buildDailyVsQuietComparison(comparisonAnchor, modifiers),
    [comparisonAnchor, modifiers],
  );
  const littleMomentsProfiles = useMemo(
    () => buildLittleMomentsComparison(comparisonAnchor),
    [comparisonAnchor],
  );
  const openThreadProfiles = useMemo(
    () => buildOpenThreadComparison(comparisonAnchor),
    [comparisonAnchor],
  );

  const toggleIdInModifier = (
    key: 'forceSpaceRequestIds' | 'extraDismissalIds' | 'morningWindowIds',
    id: string,
  ) => {
    setModifiers((prev) => {
      const list = prev[key] ?? [];
      const exists = list.includes(id);
      return {
        ...prev,
        [key]: exists ? list.filter((item) => item !== id) : [...list, id],
      };
    });
  };

  const withheldCount =
    analytics.suppressedOpportunities +
    analytics.cancelledOpportunities +
    analytics.deferredOpportunities +
    analytics.expiredOpportunities;

  const polarityTotal = analytics.helpfulFeedbackCount + analytics.unhelpfulFeedbackCount;
  const maxDeliveredInComparison = Math.max(
    1,
    ...comparison.strategies.map((s) => s.notificationsDelivered),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[#254A42]">Insights</h2>
          <p className="text-xs text-[#4D6C65]">
            Computed from recorded simulation events. Counts and denominators are shown together so small samples stay honest.
          </p>
        </div>
        <span className="rounded-full border border-[#E4DFD3] bg-[#FCFBF8] px-3 py-1 text-[11px] font-medium text-[#4D6C65]">
          Simulated data only
        </span>
      </div>

      {!analytics.hasData ? (
        <div className="rounded-3xl border border-dashed border-[#D8D1C4] bg-[#FCFBF8] p-8 text-center text-xs text-[#4D6C65]">
          No simulated opportunities, activities, or notifications recorded yet for this person. Interact in My Space or Journey Studio to see live insights.
        </div>
      ) : (
        <>
          {/* Category 1 & Category 4 Top Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* 1. Primary Proposed Success & Supporting Value Metrics */}
            <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#254A42]">
                  1. Primary Value &amp; Helpfulness
                </h3>
                <span className="text-[11px] text-[#4D6C65]">Success &amp; relevance</span>
              </div>

              {analytics.deliveredNotifications === 0 || !analytics.hasFeedbackData ? (
                <div className="rounded-2xl border border-dashed border-[#D8D1C4] bg-white p-5 text-xs text-[#4D6C65] space-y-1">
                  <div className="font-semibold text-[#254A42]">Insufficient feedback data</div>
                  <p>
                    {analytics.deliveredNotifications === 0
                      ? '0 notifications delivered yet — percentages are hidden until real deliveries and feedback exist.'
                      : `${analytics.deliveredNotifications} notification(s) delivered, with 0 feedback responses recorded so far.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC]/60 p-3.5">
                      <div className="text-[#254A42] font-medium">Primary: Helpful / 100 delivered</div>
                      <div className="mt-1 text-2xl font-semibold text-[#254A42]">
                        {analytics.helpfulPer100Delivered ?? '—'}
                      </div>
                      <div className="text-[11px] text-[#4D6C65]">
                        {analytics.helpfulFeedbackCount} helpful across {analytics.deliveredNotifications} delivered
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5">
                      <div className="text-[#4D6C65]">User-reported relevance</div>
                      <div className="mt-1 text-lg font-semibold text-[#254A42]">
                        {analytics.helpfulFeedbackCount} helpful / {analytics.unhelpfulFeedbackCount} not helpful
                      </div>
                      <div className="text-[11px] text-[#4D6C65]">
                        {polarityTotal > 0 ? `${polarityTotal} direct relevance vote(s)` : 'Insufficient polarity votes'}
                      </div>
                    </div>
                  </div>

                  <ProportionBar
                    label="Helpfulness among respondents"
                    value={analytics.helpfulFeedbackCount}
                    max={Math.max(1, polarityTotal)}
                    detail={
                      polarityTotal > 0
                        ? `${analytics.helpfulFeedbackCount} helpful of ${polarityTotal} response(s) (${Math.round((analytics.helpfulFeedbackCount / polarityTotal) * 100)}%)`
                        : 'Insufficient data (0 polarity votes)'
                    }
                    barColor="bg-[#254A42]"
                  />
                  <ProportionBar
                    label="Feedback participation"
                    value={Math.round((analytics.feedbackResponseRate ?? 0) * analytics.deliveredNotifications)}
                    max={analytics.deliveredNotifications}
                    detail={`${Math.round((analytics.feedbackResponseRate ?? 0) * 100)}% across ${analytics.deliveredNotifications} delivered`}
                    barColor="bg-[#9CB9A3]"
                  />
                </div>
              )}

              <div className="rounded-2xl border border-[#E4DFD3] bg-white px-3.5 py-2.5 text-[11px] text-[#4D6C65] space-y-1">
                <div>
                  Activities completed within 24h after delivery (observational, non-causal):{' '}
                  <strong className="text-[#254A42]">
                    {analytics.activityCompletionAfterDeliveryCount}
                  </strong>
                </div>
                {analytics.importedHistoricalNotifications > 0 && (
                  <div>
                    Pre-existing imported notifications excluded from ATTUNE deliveries:{' '}
                    {analytics.importedHistoricalNotifications}
                  </div>
                )}
              </div>

              {analytics.littleMoments.hasLittleMomentsData && (
                <div className="rounded-2xl border border-[#DCD8EC] bg-[#F3F1FA]/70 px-3.5 py-3 text-[11px] text-[#254A42] space-y-1">
                  <div className="font-semibold">Little Moments Telemetry</div>
                  <div className="text-[#4D6C65]">
                    {analytics.littleMoments.invitationsDelivered} delivered •{' '}
                    {analytics.littleMoments.gameStarts} starts •{' '}
                    {analytics.littleMoments.gamesCompleted} completed •{' '}
                    {analytics.littleMoments.enjoyedCount} enjoyed •{' '}
                    {analytics.littleMoments.invitationsDismissed} dismissed •{' '}
                    {analytics.littleMoments.categoryOptOut ? 'category opted out' : 'category active'}
                  </div>
                  <div className="text-[10px] text-[#4D6C65]">
                    Duration of play is never treated as proof of wellbeing improvement.
                  </div>
                </div>
              )}
            </section>

            {/* 2. Decision-Quality & Restraint Metrics */}
            <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#254A42]">
                  2. Decision Quality &amp; Restraint
                </h3>
                <span className="text-[11px] text-[#4D6C65]">Orchestration precision</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5">
                  <div className="text-[#4D6C65]">Notifications delivered</div>
                  <div className="mt-1 text-2xl font-semibold text-[#254A42]">
                    {analytics.deliveredNotifications}
                  </div>
                  <div className="text-[11px] text-[#4D6C65]">
                    of {analytics.totalEvaluatedOpportunities} evaluated
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5">
                  <div className="text-[#4D6C65]">Withheld or cancelled</div>
                  <div className="mt-1 text-2xl font-semibold text-[#254A42]">
                    {withheldCount}
                  </div>
                  <div className="text-[11px] text-[#4D6C65]">
                    {analytics.cancelledOpportunities} cancelled • {analytics.suppressedOpportunities} held back • {analytics.expiredOpportunities} expired
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-2xl border border-[#E4DFD3] bg-white p-2.5">
                  <div className="text-[11px] text-[#4D6C65]">Deferred windows</div>
                  <div className="mt-0.5 text-base font-semibold text-[#254A42]">
                    {analytics.deferredDecisionCount}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E4DFD3] bg-white p-2.5">
                  <div className="text-[11px] text-[#4D6C65]">Duplicates blocked</div>
                  <div className="mt-0.5 text-base font-semibold text-[#254A42]">
                    {analytics.duplicatePreventedCount}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E4DFD3] bg-white p-2.5">
                  <div className="text-[11px] text-[#4D6C65]">Pending queue</div>
                  <div className="mt-0.5 text-base font-semibold text-[#254A42]">
                    {analytics.scheduledPendingOpportunities}
                  </div>
                </div>
              </div>

              <ProportionBar
                label="Opportunities withheld vs. total evaluated"
                value={withheldCount}
                max={Math.max(1, analytics.totalEvaluatedOpportunities)}
                detail={`${withheldCount} of ${analytics.totalEvaluatedOpportunities} held back or cancelled`}
                barColor="bg-[#254A42]"
              />
            </section>
          </div>

          {/* 3. Annoyance & Trust Guardrails */}
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#254A42]">
                  3. Annoyance &amp; Trust Guardrails
                </h3>
                <p className="text-xs text-[#4D6C65]">
                  Monitors fatigue, opt-outs, category disables, and privacy/budget violations. Silence or app opens never count as improved wellbeing.
                </p>
              </div>
              <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42]">
                {analytics.privacyViolationCount} privacy violations
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">Dismissal rate</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.dismissalRate !== null
                    ? `${Math.round(analytics.dismissalRate * 100)}%`
                    : '—'}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  {analytics.dismissedNotificationsCount} of {analytics.deliveredNotifications} delivered
                </div>
              </div>
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">Fewer reminders</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.remindLessCount}
                </div>
                <div className="text-[11px] text-[#4D6C65]">direct requests</div>
              </div>
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">Opt-outs / pauses</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.optOutOrPauseCount}
                </div>
                <div className="text-[11px] text-[#4D6C65]">consent or pause events</div>
              </div>
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">Categories disabled</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.categoryOptOutsCount}
                </div>
                <div className="text-[11px] text-[#4D6C65]">user opt-outs</div>
              </div>
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">7-day burden / user</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.notificationBurdenLast7Days}
                </div>
                <div className="text-[11px] text-[#4D6C65]">default budget cap: 3</div>
              </div>
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                <div className="text-[#4D6C65]">Budget exceedances</div>
                <div className="mt-1 text-lg font-semibold text-[#254A42]">
                  {analytics.attentionBudgetViolations}
                </div>
                <div className="text-[11px] text-[#4D6C65]">repeated / cap breaches</div>
              </div>
            </div>
          </section>

          {/* 3b. Five Moments Telemetry & Intentional Silence Breakdown */}
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#254A42]">
                Five Moments Telemetry &amp; Intentional Silence
              </h3>
              <p className="text-xs text-[#4D6C65]">
                Event-derived counts per support concept. Play duration, open-thread resumption, and withheld nudges are never treated as proof of improved wellbeing.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3 space-y-1">
                <div className="font-semibold text-[#254A42]">1. Unspoken Moment</div>
                <div className="text-lg font-semibold text-[#254A42]">
                  {analytics.unspokenMoment.alternativesSelected}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  voluntary calm choices • 0 unsent drafts logged
                </div>
              </div>

              <div className="rounded-2xl border border-[#DCD8EC] bg-white p-3 space-y-1">
                <div className="font-semibold text-[#254A42]">2. Little Moments</div>
                <div className="text-lg font-semibold text-[#254A42]">
                  {analytics.littleMoments.gamesCompleted}/{analytics.littleMoments.gameStarts}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  completed/started • {analytics.littleMoments.invitationsDelivered} invites •{' '}
                  {analytics.littleMoments.enjoyedCount} enjoyed
                </div>
              </div>

              <div className="rounded-2xl border border-[#C6D8C9] bg-white p-3 space-y-1">
                <div className="font-semibold text-[#254A42]">3. The Open Thread</div>
                <div className="text-lg font-semibold text-[#254A42]">
                  {analytics.openThread.resumedCompletedCount}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  completed/resumed • {analytics.openThread.releasedCount} let go •{' '}
                  {analytics.openThread.invitationsDelivered} invites
                </div>
              </div>

              <div className="rounded-2xl border border-[#E8C9B5] bg-white p-3 space-y-1">
                <div className="font-semibold text-[#254A42]">4. Small Wins</div>
                <div className="text-lg font-semibold text-[#254A42]">
                  {analytics.smallWins.reflectionsCompleted}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  optional moments • {analytics.smallWins.invitationsDelivered} invites •{' '}
                  {analytics.smallWins.helpfulCount} helpful
                </div>
              </div>

              <div className="rounded-2xl border border-[#DFD9CC] bg-white p-3 space-y-1">
                <div className="font-semibold text-[#254A42]">5. Intentional Silence</div>
                <div className="text-lg font-semibold text-[#254A42]">
                  {analytics.intentionalSilence.withheldTotal}
                </div>
                <div className="text-[11px] text-[#4D6C65]">
                  held back/cancelled • {analytics.intentionalSilence.duplicatesPrevented} dupes prevented
                </div>
              </div>
            </div>

            {analytics.intentionalSilence.reasonBreakdown.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-medium text-[#4D6C65] mr-1">Silence reasons:</span>
                {analytics.intentionalSilence.reasonBreakdown.map((item) => (
                  <span
                    key={item.code}
                    className="rounded-full border border-[#E4DFD3] bg-white px-2.5 py-0.5 text-[#254A42]"
                  >
                    {humanReasonLabel(item.code)} ({item.count})
                  </span>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* 4. Daily User vs. Quiet User Runtime Comparison */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#254A42]">
              Daily User vs. Quiet User Comparison (Runtime-Derived)
            </h3>
            <p className="text-xs text-[#4D6C65]">
              Replays actual seeded histories dynamically—no predetermined messages or outcomes. Toggle equal inactivity or feedback below to see how decisions adapt.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() =>
                setModifiers((prev) => ({
                  ...prev,
                  equalizeInactivityDays: prev.equalizeInactivityDays === 6 ? null : 6,
                }))
              }
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-medium transition ${
                modifiers.equalizeInactivityDays === 6
                  ? 'border-[#254A42] bg-[#254A42] text-[#F7F5EF]'
                  : 'border-[#D4CEC0] bg-white text-[#254A42] hover:bg-[#EBF2EC]'
              }`}
            >
              <Equal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {modifiers.equalizeInactivityDays === 6
                  ? 'Equal Inactivity: 6d On'
                  : 'Compare Equal 6d Inactivity'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                toggleIdInModifier('forceSpaceRequestIds', 'scenario_b_quiet_after_engagement')
              }
              className={`rounded-xl border px-3 py-1.5 font-medium transition ${
                modifiers.forceSpaceRequestIds?.includes('scenario_b_quiet_after_engagement')
                  ? 'border-[#E8C9B5] bg-[#F9EFE8] text-[#6B3B2B]'
                  : 'border-[#D4CEC0] bg-white text-[#254A42] hover:bg-[#F3EFE6]'
              }`}
            >
              Noah asks for space
            </button>
            <button
              type="button"
              onClick={() =>
                toggleIdInModifier('extraDismissalIds', 'scenario_a_consistent_daily')
              }
              className={`rounded-xl border px-3 py-1.5 font-medium transition ${
                modifiers.extraDismissalIds?.includes('scenario_a_consistent_daily')
                  ? 'border-[#E8C9B5] bg-[#F9EFE8] text-[#6B3B2B]'
                  : 'border-[#D4CEC0] bg-white text-[#254A42] hover:bg-[#F3EFE6]'
              }`}
            >
              Add dismissals to Mira
            </button>
            {(modifiers.equalizeInactivityDays !== null ||
              (modifiers.forceSpaceRequestIds?.length ?? 0) > 0 ||
              (modifiers.extraDismissalIds?.length ?? 0) > 0 ||
              (modifiers.morningWindowIds?.length ?? 0) > 0) && (
              <button
                type="button"
                onClick={() =>
                  setModifiers({
                    equalizeInactivityDays: null,
                    forceSpaceRequestIds: [],
                    extraDismissalIds: [],
                    morningWindowIds: [],
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium text-[#4D6C65] hover:text-[#254A42]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset inputs</span>
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dailyQuietReport.profiles.map((prof) => (
              <article
                key={prof.scenarioId}
                className="rounded-2xl border border-[#E4DFD3] bg-white p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-sm text-[#254A42]">
                      {prof.displayName}
                    </span>
                    <span className="ml-2 text-[#4D6C65]">• {prof.roleLabel}</span>
                  </div>
                  <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#254A42]">
                    {prof.finalDecision}
                  </span>
                </div>

                <div className="space-y-1 text-[#4D6C65]">
                  <div>
                    <strong className="text-[#254A42]">Engagement:</strong> {prof.recentEngagementPattern}
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Chat context:</strong> &ldquo;{prof.relevantConversationContext}&rdquo;
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Preferences:</strong> {prof.notificationPreferences}
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Opportunity:</strong>{' '}
                    {prof.supportOpportunity
                      ? `${prof.supportOpportunity.categoryLabel} (${prof.supportOpportunity.statusLabel})`
                      : 'None generated'}
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Proposed message:</strong>{' '}
                    {prof.proposedMessage
                      ? `"${prof.proposedMessage.title}" — ${prof.proposedMessage.body}`
                      : 'None (silence selected)'}
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Timing:</strong> {prof.deliveryTiming}
                  </div>
                  <div>
                    <strong className="text-[#254A42]">Why:</strong> {prof.reason}
                  </div>
                </div>

                {onOpenComparisonProfile && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenComparisonProfile(prof.scenarioId)}
                      className="rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 text-[11px] font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                    >
                      Open {prof.displayName}&apos;s Space
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
          <p className="text-[11px] text-[#4D6C65]">
            Note: &ldquo;Open &lt;Name&gt;&apos;s Space&rdquo; loads the unmodified seeded baseline cleanly so comparison toggles stay isolated here without overwriting your main session.
          </p>
        </div>

        {/* Same Cadence, Different Play Preferences (Theo vs Sam) */}
        <div className="border-t border-[#E6E0D4] pt-4 space-y-3">
          <div>
            <h4 className="text-xs font-semibold text-[#254A42]">
              Same Engagement Pattern, Different Play Preferences (Little Moments Runtime Check)
            </h4>
            <p className="text-[11px] text-[#4D6C65]">
              Both fictional users have 3 completed sessions over 5 days and zero prior dismissals, yet diverge dynamically based on stated preferences.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {littleMomentsProfiles.map((p) => (
              <article
                key={p.profileId}
                className="rounded-2xl border border-[#DCD8EC] bg-white p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#254A42]">{p.displayName}</span>
                  <span className="rounded-full bg-[#F3F1FA] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42]">
                    {p.finalDecision}
                  </span>
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Engagement:</strong> {p.engagementSummary}
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Preference:</strong> &ldquo;{p.chatContext}&rdquo;
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Decision:</strong> {p.opportunityLabel} — {p.reason}
                </div>
                {p.proposedCopy && (
                  <div className="text-[#4D6C65]">
                    <strong className="text-[#254A42]">Invitation:</strong> &ldquo;{p.proposedCopy.title}&rdquo; — {p.proposedCopy.body}
                  </div>
                )}
                {onOpenLittleMomentsProfile && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenLittleMomentsProfile(p.profileId)}
                      className="rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 text-[11px] font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                    >
                      Open {p.displayName}&apos;s Space
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>

        {/* Same Inactivity Duration (4d), Different Open Thread Decisions (Iris vs Dana) */}
        <div className="border-t border-[#E6E0D4] pt-4 space-y-3">
          <div>
            <h4 className="text-xs font-semibold text-[#254A42]">
              Same 4-Day Inactivity, Different Continuity Decisions (The Open Thread Runtime Check)
            </h4>
            <p className="text-[11px] text-[#4D6C65]">
              Both fictional users paused &ldquo;Short reflection&rdquo; 4 days ago, yet diverge based on explicit goals and whether the thread was let go.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {openThreadProfiles.map((p) => (
              <article
                key={p.profileId}
                className="rounded-2xl border border-[#C6D8C9] bg-white p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#254A42]">{p.displayName}</span>
                  <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42]">
                    {p.decisionLabel}
                  </span>
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Unfinished state:</strong> {p.threadSummary} ({p.inactivityDays}d since pause)
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Preferences:</strong> {p.preferencesSummary}
                </div>
                <div className="text-[#4D6C65]">
                  <strong className="text-[#254A42]">Reason:</strong> {p.reason}
                </div>
                {p.proposedCopy && (
                  <div className="text-[#4D6C65]">
                    <strong className="text-[#254A42]">Invitation:</strong> &ldquo;{p.proposedCopy.title}&rdquo; — {p.proposedCopy.body}
                  </div>
                )}
                {onLoadMomentPreset && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onLoadMomentPreset(
                          p.profileId === 'iris' ? 'open_thread' : 'open_thread_released',
                        )
                      }
                      className="rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 text-[11px] font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                    >
                      Open {p.displayName}&apos;s Space
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Experimentation Plan & Strategy Comparison */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#254A42]">
            5. Experimentation Plan &amp; Strategy Comparison ({comparison.probeWindowDays}-Day Equivalent Exogenous Inputs)
          </h3>
          <p className="text-xs text-[#4D6C65]">
            <strong className="text-[#254A42]">Hypothesis:</strong> Context-aware opportunity lifecycles may increase user-reported helpfulness while reducing unwanted interruptions compared to fixed or behaviour-only reminders. All strategies enforce identical privacy, consent, and safety rules.
          </p>
        </div>

        <div className="space-y-3">
          {comparison.strategies.map((st) => (
            <div key={st.strategyId} className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#254A42]">{st.strategyName}</span>
                <span className="text-[#4D6C65]">
                  {st.notificationsDelivered} delivered • {st.suppressedOrAbstained} withheld •{' '}
                  {st.cancelledBeforeDelivery} cancelled
                </span>
              </div>
              <ProportionBar
                label="Relative notification volume"
                value={st.notificationsDelivered}
                max={maxDeliveredInComparison}
                detail={`${st.deliveriesDuringUncertainOrSupersededContext} during uncertain/superseded context • Counterfactual user reaction: ${st.counterfactualUserReaction}`}
                barColor={st.strategyId === 'attune_lifecycle' ? 'bg-[#254A42]' : 'bg-[#E8C9B5]'}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Expandable Methodology, Prototype vs. Real-World Separation & Assumptions */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 shadow-xs">
        <button
          type="button"
          onClick={() => setShowMethodology((v) => !v)}
          className="w-full py-1.5 flex items-center justify-between text-xs font-semibold text-[#254A42]"
        >
          <span>Methodology, assumptions &amp; limitations</span>
          {showMethodology ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showMethodology && (
          <div className="mt-3 space-y-2 border-t border-[#E6E0D4] pt-3 text-xs text-[#4D6C65]">
            <p>
              • Scoring weights, uncertainty levels, and optional limits (1/day, 3/7d, 24h cooldown) are unvalidated prototype defaults.
            </p>
            <p>
              • Prototype metrics are derived strictly from synthetic events; longitudinal real-world helpfulness, retention, and opt-out elasticity require an appropriately consented live controlled study after clinical/content review.
            </p>
            <p>
              • Exceedances in Strategy Comparison reflect ATTUNE&apos;s proposed optional budget policy, not clinical standards, and counterfactual user reactions remain Unknown offline.
            </p>
            <p>
              • ATTUNE does not infer emotional distress from inactivity, silence, or app opens, and never claims clinical improvement.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
