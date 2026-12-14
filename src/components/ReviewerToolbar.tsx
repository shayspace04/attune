import { Clock, Eye, RotateCcw, SlidersHorizontal, UserPlus } from 'lucide-react';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import type { ProductMode } from '../store/useAttuneStore.ts';
import type { SimulationState } from '../types/models.ts';
import {
  formatLocalDateTime,
  humanActionLabel,
  humanStatusLabel,
  selectFocusOpportunity,
} from '../utils/humanLabels.ts';

declare const __APP_COMMIT__: string | undefined;

interface ReviewerToolbarProps {
  open: boolean;
  onToggleOpen: () => void;
  productMode: ProductMode;
  onSwitchMode: (mode: ProductMode) => void;
  simulation: SimulationState;
  clockIso: string;
  activeScenarioId: string | null;
  onSelectScenario: (id: string) => void;
  onStartNewUserOnboarding: () => void;
  onAdvanceHours: (hours: number) => void;
  onResetJourney: () => void;
  onOpenDecisionTrace: () => void;
}

export function ReviewerToolbar({
  open,
  onToggleOpen,
  productMode,
  onSwitchMode,
  simulation,
  clockIso,
  activeScenarioId,
  onSelectScenario,
  onStartNewUserOnboarding,
  onAdvanceHours,
  onResetJourney,
  onOpenDecisionTrace,
}: ReviewerToolbarProps) {
  const latestOpp = selectFocusOpportunity(simulation);
  const latestDecision =
    latestOpp?.decisionHistory.at(-1) ??
    simulation.lastCycleSummary?.decisions.at(-1) ??
    null;

  return (
    <div className="border-t border-[#E4DFD3] bg-[#FCFBF8] text-xs text-[#254A42]">
      <div className="mx-auto max-w-6xl px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium text-[#4D6C65] hover:bg-[#EBF2EC] hover:text-[#254A42]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{open ? 'Hide Reviewer Tools' : 'Reviewer Walkthrough Tools'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4D6C65]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatLocalDateTime(clockIso, simulation.user.timezone)}
          </span>
          {latestOpp && (
            <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 font-medium text-[#254A42]">
              Latest: {humanStatusLabel(latestOpp.status)}
            </span>
          )}
          <span
            className="rounded-full border border-[#E4DFD3] bg-white px-2 py-0.5 font-mono text-[10px] text-[#4D6C65]"
            title="Deployed build commit"
          >
            {typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : 'local'}
          </span>
        </div>
      </div>

      {open && (
        <div className="border-t border-[#E4DFD3] bg-[#F7F5EF] px-4 py-3">
          <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onSwitchMode(productMode === 'my_space' ? 'behind_nudge' : 'my_space')
                }
                className="rounded-lg bg-[#254A42] px-3 py-1.5 font-medium text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                {productMode === 'my_space' ? 'View Behind the Nudge' : 'Return to My Space'}
              </button>

              <select
                aria-label="Reviewer select seeded user"
                value={activeScenarioId ?? '__custom'}
                onChange={(e) => {
                  if (e.target.value !== '__custom') {
                    onSelectScenario(e.target.value);
                  }
                }}
                className="rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 text-xs text-[#254A42]"
              >
                {!activeScenarioId && (
                  <option value="__custom">Custom: {simulation.user.displayName}</option>
                )}
                {SCENARIO_LIBRARY.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code}. {s.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onStartNewUserOnboarding}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium text-[#254A42] hover:bg-[#EBF2EC]"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New User</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#4D6C65] mr-1">Advance time:</span>
              <button
                type="button"
                onClick={() => onAdvanceHours(1)}
                className="rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium hover:bg-[#EBF2EC]"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => onAdvanceHours(6)}
                className="rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium hover:bg-[#EBF2EC]"
              >
                +6h
              </button>
              <button
                type="button"
                onClick={() => onAdvanceHours(24)}
                className="rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium hover:bg-[#EBF2EC]"
              >
                +24h
              </button>

              <button
                type="button"
                onClick={onOpenDecisionTrace}
                className="inline-flex items-center gap-1 rounded-lg border border-[#9CB9A3] bg-[#EBF2EC] px-2.5 py-1.5 font-medium text-[#254A42] hover:bg-[#DCE9DF]"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {latestDecision
                    ? `Trace (${humanActionLabel(latestDecision.action)})`
                    : 'Decision Trace'}
                </span>
              </button>

              <button
                type="button"
                onClick={onResetJourney}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4CEC0] bg-white px-2.5 py-1.5 font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
