import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ProductAnalyticsReport } from '../../engine/analyticsEngine.ts';
import type { StrategyComparisonReport } from '../../engine/strategyComparison.ts';

interface InsightsScreenProps {
  analytics: ProductAnalyticsReport;
  comparison: StrategyComparisonReport;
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

export function InsightsScreen({ analytics, comparison }: InsightsScreenProps) {
  const [showMethodology, setShowMethodology] = useState(false);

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
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Notification Balance Chart */}
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
            <h3 className="text-sm font-semibold text-[#254A42]">
              Notification Balance &amp; Restraint
            </h3>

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

            <div className="space-y-3 pt-1">
              <ProportionBar
                label="7-day notification burden"
                value={analytics.notificationBurdenLast7Days}
                max={3}
                detail={`${analytics.notificationBurdenLast7Days} delivered in last 7 days (default cap: 3)`}
                barColor="bg-[#9CB9A3]"
              />
              <ProportionBar
                label="Opportunities withheld vs. total evaluated"
                value={withheldCount}
                max={Math.max(1, analytics.totalEvaluatedOpportunities)}
                detail={`${withheldCount} of ${analytics.totalEvaluatedOpportunities} held back or cancelled`}
                barColor="bg-[#254A42]"
              />
            </div>
          </section>

          {/* Helpfulness & Participation */}
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
            <h3 className="text-sm font-semibold text-[#254A42]">
              Helpfulness &amp; Participation
            </h3>

            {analytics.deliveredNotifications === 0 || !analytics.hasFeedbackData ? (
              <div className="rounded-2xl border border-dashed border-[#D8D1C4] bg-white p-5 text-xs text-[#4D6C65] space-y-1">
                <div className="font-semibold text-[#254A42]">Not enough feedback yet</div>
                <p>
                  {analytics.deliveredNotifications === 0
                    ? 'No notifications have been delivered yet for this user.'
                    : `${analytics.deliveredNotifications} notification(s) delivered, with 0 feedback responses recorded so far.`}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <ProportionBar
                  label="Helpfulness among respondents"
                  value={analytics.helpfulFeedbackCount}
                  max={Math.max(1, polarityTotal)}
                  detail={
                    polarityTotal > 0
                      ? `${analytics.helpfulFeedbackCount} helpful of ${polarityTotal} response(s) (${Math.round((analytics.helpfulFeedbackCount / polarityTotal) * 100)}%)`
                      : 'No helpful/not-helpful votes yet'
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
                <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                  <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                    <div className="text-[#4D6C65]">Helpful per 100 delivered</div>
                    <div className="mt-0.5 text-base font-semibold text-[#254A42]">
                      {analytics.helpfulPer100Delivered ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3">
                    <div className="text-[#4D6C65]">Category opt-outs</div>
                    <div className="mt-0.5 text-base font-semibold text-[#254A42]">
                      {analytics.categoryOptOutsCount}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="text-[11px] text-[#4D6C65]">
              Activities completed within 24h after a delivery (observational, non-causal):{' '}
              <strong className="text-[#254A42]">
                {analytics.activityCompletionAfterDeliveryCount}
              </strong>
              {analytics.importedHistoricalNotifications > 0 && (
                <span>
                  {' '}
                  • Pre-existing imported notifications excluded from deliveries:{' '}
                  {analytics.importedHistoricalNotifications}
                </span>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Strategy Comparison */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#254A42]">
            Strategy Comparison ({comparison.probeWindowDays}-Day Equivalent Exogenous Inputs)
          </h3>
          <p className="text-xs text-[#4D6C65]">
            Simulated deliveries under identical consent, preferences, and user events. Exceedances are measured against ATTUNE&apos;s proposed optional budget policy, not clinical standards.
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

      {/* Expandable Methodology & Assumptions */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 shadow-xs">
        <button
          type="button"
          onClick={() => setShowMethodology((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#254A42]"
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
              • All strategies enforce identical privacy, consent, and safety-exclusion rules. Counterfactual user reactions cannot be observed offline and remain marked Unknown.
            </p>
            <p>
              • ATTUNE has not demonstrated real-world clinical improvement or retention gains; all figures derive strictly from synthetic simulation state.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
