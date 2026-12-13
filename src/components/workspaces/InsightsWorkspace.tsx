import type { ProductAnalyticsReport } from '../../engine/analyticsEngine.ts';
import type { StrategyComparisonReport } from '../../engine/strategyComparison.ts';

interface InsightsWorkspaceProps {
  analytics: ProductAnalyticsReport;
  comparison: StrategyComparisonReport;
}

function formatPct(value: number | null): string {
  if (value === null) return 'Insufficient data';
  return `${Math.round(value * 100)}%`;
}

export function InsightsWorkspace({ analytics, comparison }: InsightsWorkspaceProps) {
  return (
    <div className="space-y-6 text-xs">
      {/* Computed Product Analytics */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#183024]">
              Product Analytics (Computed From Recorded Synthetic Events)
            </h2>
            <p className="text-[#465D50]">
              All metrics derive strictly from actual runtime events in the active user state. Pre-existing imported history is excluded from ATTUNE delivery counts.
            </p>
          </div>
          <span className="rounded-full border border-[#DFD9CC] bg-[#FAF7F0] px-2.5 py-0.5 text-[11px] font-medium text-[#465D50]">
            Synthetic / Simulated Metrics
          </span>
        </div>

        {!analytics.hasData ? (
          <div className="rounded-lg border border-dashed border-[#CFC7B6] bg-[#FAF7F0] p-6 text-center text-[#465D50]">
            No evaluated opportunities, activities, or notifications recorded yet for this user. Interact in Journey Studio or Experience to observe live computed metrics.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Evaluated Opportunities</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.totalEvaluatedOpportunities}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">ATTUNE Delivered / Imported</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.deliveredNotifications} / {analytics.importedHistoricalNotifications}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Deferred / Suppressed</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.deferredOpportunities} / {analytics.suppressedOpportunities}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Cancelled / Expired</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.cancelledOpportunities} / {analytics.expiredOpportunities}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">7d Notification Burden</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.notificationBurdenLast7Days}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Helpful / Unhelpful</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.hasFeedbackData
                  ? `${analytics.helpfulFeedbackCount} / ${analytics.unhelpfulFeedbackCount}`
                  : 'Insufficient data'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Helpful per 100 Delivered</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#183024]">
                {analytics.helpfulPer100Delivered !== null
                  ? analytics.helpfulPer100Delivered
                  : 'Insufficient data'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Helpfulness (Respondents)</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#183024]">
                {formatPct(analytics.helpfulnessAmongRespondents)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Feedback Response Rate</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#183024]">
                {formatPct(analytics.feedbackResponseRate)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Dismissal Rate</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#183024]">
                {formatPct(analytics.dismissalRate)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Category Opt-outs</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.categoryOptOutsCount}
              </div>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
              <div className="text-[#566B5E]">Budget Violations</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#183024]">
                {analytics.attentionBudgetViolations}
              </div>
            </div>
          </div>
        )}

        <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 text-[#465D50]">
          <span className="font-semibold text-[#183024]">
            Activity completion within 24h after delivery (observational):
          </span>{' '}
          <span className="font-mono font-semibold text-[#183024]">
            {analytics.activityCompletionAfterDeliveryCount}
          </span>{' '}
          — Co-occurrence only; this prototype never claims notification delivery caused activity completion.
        </div>
      </section>

      {/* 3-Strategy Runtime Comparison */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#183024]">
            Runtime Strategy Comparison ({comparison.probeWindowDays}-Day Equivalent Exogenous Baseline)
          </h3>
          <p className="text-[#465D50]">
            All three strategies receive identical initial consent, preferences, imported history, conversations, and activities, excluding counterfactual interactive feedback.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DFD9CC] bg-[#FAF7F0] text-[#465D50]">
                <th className="p-2.5 font-semibold">Strategy</th>
                <th className="p-2.5 font-semibold">Attempted</th>
                <th className="p-2.5 font-semibold">Delivered</th>
                <th className="p-2.5 font-semibold">Suppressed / Deferred</th>
                <th className="p-2.5 font-semibold">Cancelled Pre-Delivery</th>
                <th className="p-2.5 font-semibold">Uncertain / Superseded Sends</th>
                <th className="p-2.5 font-semibold">Budget Exceedances</th>
                <th className="p-2.5 font-semibold">Counterfactual User Reaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5]">
              {comparison.strategies.map((st) => (
                <tr key={st.strategyId} className="hover:bg-[#FAF7F0]">
                  <td className="p-2.5">
                    <div className="font-semibold text-[#183024]">{st.strategyName}</div>
                    <div className="text-[11px] text-[#566B5E]">{st.description}</div>
                  </td>
                  <td className="p-2.5 font-mono">{st.notificationsAttempted}</td>
                  <td className="p-2.5 font-mono">{st.notificationsDelivered}</td>
                  <td className="p-2.5 font-mono">{st.suppressedOrAbstained}</td>
                  <td className="p-2.5 font-mono">{st.cancelledBeforeDelivery}</td>
                  <td className="p-2.5 font-mono">
                    {st.deliveriesDuringUncertainOrSupersededContext}
                  </td>
                  <td className="p-2.5 font-mono">{st.attentionBudgetExceedances}</td>
                  <td className="p-2.5 text-[#566B5E]">{st.counterfactualUserReaction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3 text-[11px] text-[#465D50] space-y-1">
          {comparison.methodologicalNotes.map((note, idx) => (
            <div key={`mn_${idx}`}>• {note}</div>
          ))}
        </div>
      </section>

      {/* Assumptions & Privacy Trade-offs */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs space-y-2">
        <h3 className="text-sm font-semibold text-[#183024]">
          Prototype Assumptions &amp; Rejected Approaches
        </h3>
        <ul className="list-disc pl-5 space-y-1 text-[#465D50]">
          <li>
            All scoring weights, uncertainty heuristics, and attention budget defaults (<code>1/day</code>, <code>3/7d</code>, <code>24h</code> cooldown) are exploratory prototype assumptions, not clinically validated parameters.
          </li>
          <li>
            Analysing unsent message drafts, deleted drafts, typing speed, or draft abandonment was explicitly rejected to prevent surveillance harm; &ldquo;The Unspoken Moment&rdquo; provides non-intrusive alternatives instead.
          </li>
          <li>
            ATTUNE is an independent prototype using synthetic data only and does not imply affiliation with Wysa or claim these capabilities are absent from Wysa&apos;s existing product.
          </li>
        </ul>
      </section>
    </div>
  );
}
