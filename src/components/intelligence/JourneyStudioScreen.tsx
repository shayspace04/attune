import { useState } from 'react';
import { Clock, Pause, Play, RotateCcw, SkipForward, Sparkles, UserPlus } from 'lucide-react';
import { SCENARIO_LIBRARY } from '../../data/scenarioLibrary.ts';
import type { MomentPresetId, PlaybackState, RequestStatus } from '../../store/useAttuneStore.ts';
import type { SimulationState } from '../../types/models.ts';
import { formatLocalDateTime, humanExtractionModeLabel } from '../../utils/humanLabels.ts';

interface JourneyStudioScreenProps {
  simulation: SimulationState;
  clockIso: string;
  activeScenarioId: string | null;
  playback: PlaybackState;
  requestStatus: RequestStatus;
  onLoadScenario: (scenarioId: string, replayAll?: boolean, mode?: 'my_space' | 'behind_nudge') => void;
  onLoadLittleMomentsDemo?: () => void;
  onLoadMomentPreset?: (preset: MomentPresetId, nextMode?: 'my_space' | 'behind_nudge') => void;
  onResetPlayback: () => void;
  onStepNext: () => void;
  onTogglePlayback: () => void;
  onStartOnboarding: () => void;
  onCreateInstantUser: (name: string, goal: string, activity: string, tz: string) => void;
  onAdvanceMinutes: (mins: number) => void;
  onAdvanceHours: (hours: number) => void;
  onSetCustomClock: (iso: string) => void;
  onOpenMySpace: () => void;
}

const TIMEZONES = [
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'UTC',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export function JourneyStudioScreen({
  simulation,
  clockIso,
  activeScenarioId,
  playback,
  requestStatus,
  onLoadScenario,
  onLoadLittleMomentsDemo,
  onLoadMomentPreset,
  onResetPlayback,
  onStepNext,
  onTogglePlayback,
  onStartOnboarding,
  onCreateInstantUser,
  onAdvanceMinutes,
  onAdvanceHours,
  onSetCustomClock,
  onOpenMySpace,
}: JourneyStudioScreenProps) {
  const [quickName, setQuickName] = useState('');
  const [quickGoal, setQuickGoal] = useState('');
  const [quickActivity, setQuickActivity] = useState('');
  const [quickTz, setQuickTz] = useState('America/New_York');
  const [customIsoInput, setCustomIsoInput] = useState(clockIso.slice(0, 16));
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [clockError, setClockError] = useState<string | null>(null);

  const tz = simulation.user.timezone;
  const extraction = simulation.lastCycleSummary?.extractionResult;

  const nextEvent =
    playback.cursorIndex < playback.events.length
      ? playback.events[playback.cursorIndex]
      : null;

  // Build concise chronological timeline from actual runtime events
  const timelineItems = [
    ...simulation.conversationEvents.map((c) => ({
      id: c.id,
      ts: c.timestamp,
      kind: 'Message',
      label: c.text,
    })),
    ...simulation.activityEvents.map((a) => ({
      id: a.id,
      ts: a.timestamp,
      kind:
        a.type === 'exercise_completed' || a.type === 'quiet_activity_used'
          ? 'Completed'
          : a.type === 'exercise_unfinished'
            ? 'Paused early'
            : 'Started',
      label: a.activityName,
    })),
    ...simulation.notificationEvents
      .filter((n) => n.origin !== 'imported_history')
      .map((n) => ({
        id: n.id,
        ts: n.timestamp,
        kind: 'Delivered',
        label: n.composedTitle,
      })),
  ].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[#254A42]">Journey Studio</h2>
            <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42]">
              {humanExtractionModeLabel(extraction?.mode)}
            </span>
          </div>
          <p className="text-xs text-[#4D6C65]">
            Select a synthetic journey or create a new person. Every action replays real events through ATTUNE&apos;s decision engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLoadLittleMomentsDemo && (
            <button
              type="button"
              onClick={onLoadLittleMomentsDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD8EC] bg-[#F3F1FA] px-3.5 py-2 text-xs font-medium text-[#254A42] hover:bg-[#EAE6F6]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Play Demo (Theo)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onStartOnboarding}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Guided New User</span>
          </button>
          <button
            type="button"
            onClick={onOpenMySpace}
            className="rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
          >
            Open {simulation.user.displayName}&apos;s Space
          </button>
        </div>
      </section>

      {onLoadMomentPreset && (
        <section
          aria-label="Explore the Five Moments"
          className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-4 sm:p-5 space-y-2.5 shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#254A42]">
                Explore the Five Moments (Unified Engine)
              </h3>
              <p className="text-xs text-[#4D6C65]">
                Jump directly into each support concept routed through the same decision engine and attention budget.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => onLoadMomentPreset('unspoken', 'my_space')}
              className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 font-medium text-[#254A42] hover:bg-[#EBF2EC]"
            >
              1. The Unspoken Moment
            </button>
            <button
              type="button"
              onClick={() => onLoadMomentPreset('little_moments', 'my_space')}
              className="rounded-xl border border-[#DCD8EC] bg-[#F3F1FA] px-3 py-1.5 font-medium text-[#254A42] hover:bg-[#EAE6F6]"
            >
              2. Little Moments (Theo)
            </button>
            <button
              type="button"
              onClick={() => onLoadMomentPreset('open_thread', 'my_space')}
              className="rounded-xl border border-[#C6D8C9] bg-[#EBF2EC] px-3 py-1.5 font-medium text-[#254A42] hover:bg-[#DFECE2]"
            >
              3. The Open Thread (Iris)
            </button>
            <button
              type="button"
              onClick={() => onLoadMomentPreset('small_wins', 'my_space')}
              className="rounded-xl border border-[#E8C9B5] bg-[#F9EFE8] px-3 py-1.5 font-medium text-[#6B3B2B] hover:bg-[#F4E3D7]"
            >
              4. Small Wins (Hannah)
            </button>
            <button
              type="button"
              onClick={() => onLoadMomentPreset('intentional_silence', 'behind_nudge')}
              className="rounded-xl border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 font-medium text-[#4D6C65] hover:bg-[#EFECE5]"
            >
              5. Intentional Silence (Maya)
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Seeded People Cards */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#254A42]">
              Fictional Demo Journeys
            </h3>
            <button
              type="button"
              onClick={() => setShowQuickCreate((v) => !v)}
              className="text-xs font-medium text-[#4D6C65] underline underline-offset-4 hover:text-[#254A42]"
            >
              {showQuickCreate ? 'Hide quick create' : 'Quick create custom user'}
            </button>
          </div>

          {showQuickCreate && (
            <div className="rounded-2xl border border-[#C6D8C9] bg-[#FCFBF8] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#254A42]">
                Quick Create Fictional User (Zero Seeded History)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  aria-label="Quick user display name"
                  value={quickName}
                  onChange={(e) => {
                    setQuickName(e.target.value);
                    if (quickError) setQuickError(null);
                  }}
                  placeholder="Name (e.g. Alex)"
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs text-[#254A42]"
                />
                <select
                  aria-label="Quick user timezone"
                  value={quickTz}
                  onChange={(e) => setQuickTz(e.target.value)}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs text-[#254A42]"
                >
                  {TIMEZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Quick user goal"
                  value={quickGoal}
                  onChange={(e) => setQuickGoal(e.target.value)}
                  placeholder="Goal (optional, e.g. focus)"
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs text-[#254A42]"
                />
                <input
                  type="text"
                  aria-label="Quick user activity"
                  value={quickActivity}
                  onChange={(e) => setQuickActivity(e.target.value)}
                  placeholder="Activity (optional, e.g. grounding)"
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs text-[#254A42]"
                />
              </div>
              {quickError && (
                <p role="alert" className="text-[11px] text-[#7A3529]">
                  {quickError}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!quickName.trim()) {
                    setQuickError('Please enter a fictional display name.');
                    return;
                  }
                  setQuickError(null);
                  onCreateInstantUser(quickName, quickGoal, quickActivity, quickTz);
                  setQuickName('');
                  setQuickGoal('');
                  setQuickActivity('');
                  setShowQuickCreate(false);
                }}
                className="rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                Create User
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SCENARIO_LIBRARY.map((scen) => {
              const selected = activeScenarioId === scen.id;
              return (
                <div
                  key={scen.id}
                  className={`rounded-2xl border p-4 transition ${
                    selected
                      ? 'border-[#254A42] bg-[#EBF2EC]/70'
                      : 'border-[#E4DFD3] bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#254A42]">
                      {scen.title}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#4D6C65] border border-[#E4DFD3]">
                      {scen.historySpanDays} days
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4D6C65]">
                    {scen.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(scen.id, true, 'my_space')}
                      className="rounded-xl bg-[#254A42] px-3 py-1.5 text-[11px] font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
                    >
                      Open Space
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadScenario(scen.id, false, 'behind_nudge')}
                      className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-[11px] font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                    >
                      Step Playback
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Playback, Clock & Chronological Event Timeline */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#254A42]">
                Simulation Clock &amp; Playback
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6C65]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatLocalDateTime(clockIso, tz)}
              </span>
            </div>

            {/* Playback controls */}
            <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#254A42]">
                  Replayed {playback.cursorIndex} of {playback.events.length} events
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={onTogglePlayback}
                    disabled={playback.cursorIndex >= playback.events.length}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#254A42] px-3 py-1.5 text-[11px] font-semibold text-[#F7F5EF] disabled:opacity-40"
                  >
                    {playback.isPlaying ? (
                      <>
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onStepNext}
                    disabled={playback.cursorIndex >= playback.events.length}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 text-[11px] font-medium text-[#254A42] disabled:opacity-40"
                  >
                    <SkipForward className="h-3 w-3" aria-hidden="true" />
                    <span>Next Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetPlayback}
                    disabled={!playback.scenarioId}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-3 py-1.5 text-[11px] font-medium text-[#4D6C65] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
              {nextEvent && (
                <div className="text-[11px] text-[#4D6C65]">
                  Next: {nextEvent.type.toLowerCase().replaceAll('_', ' ')} (
                  {formatLocalDateTime(nextEvent.timestamp, tz)})
                </div>
              )}
            </div>

            {/* Time advance buttons */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#254A42]">Advance simulated time</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onAdvanceMinutes(15)}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                >
                  +15 min
                </button>
                <button
                  type="button"
                  onClick={() => onAdvanceHours(1)}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                >
                  +1 hour
                </button>
                <button
                  type="button"
                  onClick={() => onAdvanceHours(6)}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                >
                  +6 hours
                </button>
                <button
                  type="button"
                  onClick={() => onAdvanceHours(24)}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
                >
                  +1 day
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="datetime-local"
                  aria-label="Custom simulated UTC timestamp"
                  value={customIsoInput}
                  onChange={(e) => {
                    setCustomIsoInput(e.target.value);
                    if (clockError) setClockError(null);
                  }}
                  className="rounded-xl border border-[#D4CEC0] bg-white px-2.5 py-1.5 text-xs text-[#254A42]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const candidateIso = `${customIsoInput}:00.000Z`;
                    if (!customIsoInput || Number.isNaN(Date.parse(candidateIso))) {
                      setClockError('Please select a valid date and time.');
                      return;
                    }
                    setClockError(null);
                    onSetCustomClock(candidateIso);
                  }}
                  className="rounded-xl border border-[#9CB9A3] bg-[#EBF2EC] px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#DCE9DF]"
                >
                  Jump to time
                </button>
              </div>
              {clockError && (
                <p role="alert" className="text-[11px] text-[#7A3529]">
                  {clockError}
                </p>
              )}
            </div>

            {requestStatus.phase === 'loading' && (
              <div className="text-xs text-[#4D6C65] italic">{requestStatus.message}</div>
            )}
          </section>

          {/* Chronological Event Timeline */}
          <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-semibold text-[#254A42]">
              Recent Event Timeline ({timelineItems.length})
            </h3>
            {timelineItems.length === 0 ? (
              <p className="text-xs text-[#4D6C65]">No events recorded yet for this person.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {timelineItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E4DFD3] bg-white px-3 py-2 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#254A42]">{item.kind}</span>
                      <span className="text-[11px] text-[#4D6C65]">
                        {formatLocalDateTime(item.ts, tz)}
                      </span>
                    </div>
                    <div className="text-[#4D6C65] truncate">{item.label}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
