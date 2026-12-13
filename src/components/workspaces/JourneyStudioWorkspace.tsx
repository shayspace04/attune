import { useState } from 'react';
import { SCENARIO_LIBRARY } from '../../data/scenarioLibrary.ts';
import type { PlaybackState, RequestStatus } from '../../store/useAttuneStore.ts';
import type {
  ActivityEventType,
  ConsentSettings,
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../../types/models.ts';
import { getZonedDateParts } from '../../utils/time.ts';

interface JourneyStudioProps {
  simulation: SimulationState;
  clockIso: string;
  activeScenarioId: string | null;
  playback: PlaybackState;
  requestStatus: RequestStatus;
  onLoadScenario: (scenarioId: string, replayAll?: boolean) => void;
  onResetPlayback: () => void;
  onStepNext: () => void;
  onTogglePlayback: () => void;
  onCreateNewUser: (name: string, goal: string, activity: string, timezone: string) => void;
  onAdvanceMinutes: (mins: number) => void;
  onAdvanceHours: (hours: number) => void;
  onSetCustomClock: (iso: string) => void;
  onLogActivity: (
    type: ActivityEventType,
    activityName: string,
    associatedGoal?: string,
    relatedCategory?: OpportunityCategory,
  ) => void;
  onUpdateConsent: (partial: Partial<ConsentSettings>) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onUpdateTimezone: (tz: string) => void;
  onSubmitReminder: (text: string, delayHours: number) => void;
  onOpenExperience: () => void;
}

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export function JourneyStudioWorkspace({
  simulation,
  clockIso,
  activeScenarioId,
  playback,
  requestStatus,
  onLoadScenario,
  onResetPlayback,
  onStepNext,
  onTogglePlayback,
  onCreateNewUser,
  onAdvanceMinutes,
  onAdvanceHours,
  onSetCustomClock,
  onLogActivity,
  onUpdateConsent,
  onUpdatePreferences,
  onUpdateTimezone,
  onSubmitReminder,
  onOpenExperience,
}: JourneyStudioProps) {
  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newActivity, setNewActivity] = useState('');
  const [newTimezone, setNewTimezone] = useState('America/New_York');
  const [customIsoInput, setCustomIsoInput] = useState(clockIso.slice(0, 16));
  const [competingGoal, setCompetingGoal] = useState('calm breathing');
  const [showGuide, setShowGuide] = useState(true);

  const localParts = getZonedDateParts(clockIso, simulation.user.timezone);
  const formattedLocal = `${localParts.year}-${String(localParts.month).padStart(2, '0')}-${String(localParts.day).padStart(2, '0')} ${String(localParts.hour).padStart(2, '0')}:${String(localParts.minute).padStart(2, '0')} (${simulation.user.timezone})`;

  const nextEvent =
    playback.cursorIndex < playback.events.length
      ? playback.events[playback.cursorIndex]
      : null;

  return (
    <div className="space-y-6">
      {/* Intro & Live Pipeline Status */}
      <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold text-[#183024]">
              Journey Studio — Dynamic Scenario &amp; Event Simulator
            </h2>
            <p className="text-xs leading-relaxed text-[#465D50]">
              Every seeded scenario contains raw synthetic inputs only (7–21 days relative to simulation start). Loading or stepping through playback replays every event through ATTUNE&apos;s real context observer, semantic extractor, governance checks, and attention budget.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-3 py-2 text-xs font-medium text-[#183024] transition hover:bg-[#E6EDE7]"
            >
              {showGuide ? 'Hide Reviewer Guide' : 'Show Reviewer Guide'}
            </button>
            <button
              type="button"
              onClick={onOpenExperience}
              className="rounded-lg bg-[#2E5138] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1E3B28]"
            >
              Open User Experience View
            </button>
          </div>
        </div>

        {showGuide && (
          <div className="mt-4 rounded-lg border border-[#C6D6C9] bg-[#F3F7F4] p-3.5 text-xs text-[#183024] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                7-Step Reviewer Quick Start (Synthetic Data • Simulated Delivery • Transparent AI Mode)
              </span>
              <span className="font-mono text-[11px] text-[#2E5138]">
                Mode: {simulation.lastCycleSummary?.extractionResult.mode ?? 'local_baseline'}
              </span>
            </div>
            <ol className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 list-decimal pl-4 text-[11px] text-[#2E4438]">
              <li>Select a seeded fictional user (A–H) or create a clean custom user.</li>
              <li>Explore their existing signals &amp; lifecycle in <strong>Support Intelligence</strong>.</li>
              <li>Continue the conversation or change consent/activity in <strong>Experience</strong>.</li>
              <li>Observe the resulting decision &amp; reasons in <strong>Decisions</strong>.</li>
              <li>Advance simulated time (<code>+1h</code>, <code>+6h</code>, <code>+24h</code>) to trigger scheduling.</li>
              <li>Inspect why a nudge was delivered, deferred, or cancelled at revalidation.</li>
              <li>Submit feedback in the inbox and watch future scoring &amp; <strong>Insights</strong> adapt.</li>
            </ol>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
            <div className="text-[#566B5E]">Active User</div>
            <div className="mt-0.5 font-semibold text-[#183024] truncate">
              {simulation.user.displayName}
            </div>
            <div className="text-[11px] text-[#566B5E]">
              {simulation.user.isSyntheticFixture ? 'Seeded synthetic history' : 'Custom runtime user'}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
            <div className="text-[#566B5E]">Simulated Local Time</div>
            <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#183024]">
              {formattedLocal}
            </div>
            <div className="text-[11px] font-mono text-[#566B5E] truncate">
              UTC: {clockIso}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
            <div className="text-[#566B5E]">Opportunities / Delivered</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#183024]">
              {simulation.opportunities.length} / {simulation.notificationEvents.length}
            </div>
            <div className="text-[11px] text-[#566B5E]">
              Scheduled pending: {simulation.opportunities.filter((o) => o.status === 'SCHEDULED').length}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F0] p-3">
            <div className="text-[#566B5E]">Semantic Extractor</div>
            <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#183024]">
              {simulation.lastCycleSummary?.extractionResult.mode ?? 'ready'}
            </div>
            <div className="text-[11px] text-[#566B5E] truncate">
              {requestStatus.message ?? simulation.lastCycleSummary?.extractionResult.providerName ?? 'Local baseline ready'}
            </div>
          </div>
        </div>
      </section>

      {/* Chronological Scenario Playback & Time Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#183024]">
              Seeded Scenario Library (Raw Event Histories A–H)
            </h3>
            <span className="text-[11px] text-[#566B5E]">
              Replay derives current state dynamically
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SCENARIO_LIBRARY.map((scen) => {
              const isSelected = activeScenarioId === scen.id;
              return (
                <div
                  key={scen.id}
                  className={`rounded-lg border p-3 transition ${
                    isSelected
                      ? 'border-[#527359] bg-[#E6EDE7]/70'
                      : 'border-[#E6E0D4] bg-[#FAF7F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#183024]">
                      {scen.code}. {scen.title}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#465D50] border border-[#DFD9CC]">
                      {scen.historySpanDays}d
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#465D50]">
                    {scen.summary}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(scen.id, true)}
                      className="rounded-md bg-[#2E5138] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E3B28]"
                    >
                      Load &amp; Replay
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadScenario(scen.id, false)}
                      className="rounded-md border border-[#C7C0B0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#183024] hover:bg-[#F3EFE6]"
                    >
                      Step Mode
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Playback bar */}
          <div className="rounded-lg border border-[#DFD9CC] bg-[#F3EFE6] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-medium text-[#183024]">
                Chronological Playback:{' '}
                <span className="font-mono">
                  {playback.cursorIndex} / {playback.events.length} events
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlayback}
                  disabled={playback.cursorIndex >= playback.events.length}
                  className="rounded-md bg-[#2E5138] px-3 py-1 text-xs font-medium text-white hover:bg-[#1E3B28] disabled:opacity-40"
                >
                  {playback.isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={onStepNext}
                  disabled={playback.cursorIndex >= playback.events.length}
                  className="rounded-md border border-[#C7C0B0] bg-white px-3 py-1 text-xs font-medium text-[#183024] hover:bg-[#FAF7F0] disabled:opacity-40"
                >
                  Next Event
                </button>
                <button
                  type="button"
                  onClick={onResetPlayback}
                  disabled={!playback.scenarioId}
                  className="rounded-md border border-[#C7C0B0] bg-white px-3 py-1 text-xs font-medium text-[#183024] hover:bg-[#FAF7F0] disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            </div>
            {nextEvent ? (
              <div className="text-[11px] text-[#465D50] font-mono">
                Next queued event: {nextEvent.type} @ {nextEvent.timestamp}
              </div>
            ) : (
              <div className="text-[11px] text-[#566B5E]">
                {playback.events.length > 0
                  ? 'All scenario events replayed through engine.'
                  : 'Custom user mode — add events or conversations directly.'}
              </div>
            )}
          </div>
        </section>

        {/* Right column: New User + Simulation Clock + Quick Events */}
        <div className="lg:col-span-5 space-y-5">
          {/* Create Brand-New User */}
          <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-semibold text-[#183024]">
              Create Arbitrary New User
            </h3>
            <p className="text-[11px] text-[#465D50]">
              Zero seeded history. Proves ATTUNE generates opportunities and decisions strictly from runtime events.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                aria-label="New user display name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Display name (e.g. Jordan)"
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1.5 text-xs text-[#183024]"
              />
              <select
                aria-label="New user timezone"
                value={newTimezone}
                onChange={(e) => setNewTimezone(e.target.value)}
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1.5 text-xs text-[#183024]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="New user goal"
                value={newGoal}
                onChange={(e) => setNewGoal(e.target.value)}
                placeholder="Goal (optional, e.g. focus)"
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1.5 text-xs text-[#183024]"
              />
              <input
                type="text"
                aria-label="New user preferred activity"
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)}
                placeholder="Activity (optional, e.g. grounding)"
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1.5 text-xs text-[#183024]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onCreateNewUser(newName, newGoal, newActivity, newTimezone);
                setNewName('');
                setNewGoal('');
                setNewActivity('');
              }}
              className="rounded-lg bg-[#2E5138] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3B28]"
            >
              Create Clean User
            </button>
          </section>

          {/* Simulation Clock Controls */}
          <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-semibold text-[#183024]">
              Simulated User Clock &amp; Revalidation
            </h3>
            <p className="text-[11px] text-[#465D50]">
              Advancing simulated time triggers pre-delivery revalidation and scheduled delivery immediately without waiting real hours.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onAdvanceMinutes(15)}
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#E6EDE7]"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => onAdvanceHours(1)}
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#E6EDE7]"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => onAdvanceHours(6)}
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#E6EDE7]"
              >
                +6h
              </button>
              <button
                type="button"
                onClick={() => onAdvanceHours(24)}
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#E6EDE7]"
              >
                +24h
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="datetime-local"
                aria-label="Custom simulated UTC timestamp"
                value={customIsoInput}
                onChange={(e) => setCustomIsoInput(e.target.value)}
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2 py-1 text-xs font-mono text-[#183024]"
              />
              <button
                type="button"
                onClick={() => onSetCustomClock(`${customIsoInput}:00.000Z`)}
                className="rounded-md border border-[#527359] bg-[#E6EDE7] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#D1DDD3]"
              >
                Jump to Timestamp (UTC)
              </button>
            </div>
          </section>

          {/* Live Event Injector */}
          <section className="rounded-xl border border-[#DFD9CC] bg-white p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-semibold text-[#183024]">
              Live Event &amp; Governance Controls
            </h3>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="studio-tz" className="text-[#465D50]">
                User Timezone:
              </label>
              <select
                id="studio-tz"
                value={simulation.user.timezone}
                onChange={(e) => onUpdateTimezone(e.target.value)}
                className="rounded-lg border border-[#D4CEC0] bg-[#FAF7F0] px-2 py-1 text-xs text-[#183024]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 text-[#183024]">
                <input
                  type="checkbox"
                  checked={simulation.consent.notificationConsent}
                  onChange={(e) => onUpdateConsent({ notificationConsent: e.target.checked })}
                />
                Notification consent
              </label>
              <label className="flex items-center gap-2 text-[#183024]">
                <input
                  type="checkbox"
                  checked={simulation.consent.notificationsEnabled}
                  onChange={(e) => onUpdateConsent({ notificationsEnabled: e.target.checked })}
                />
                Notifications enabled
              </label>
              <label className="flex items-center gap-2 text-[#183024]">
                <input
                  type="checkbox"
                  checked={simulation.consent.optionalNudgesPaused}
                  onChange={(e) => onUpdateConsent({ optionalNudgesPaused: e.target.checked })}
                />
                Pause optional nudges
              </label>
              <label className="flex items-center gap-2 text-[#183024]">
                <input
                  type="checkbox"
                  checked={simulation.preferences.quietHours.enabled}
                  onChange={(e) =>
                    onUpdatePreferences({
                      quietHours: {
                        ...simulation.preferences.quietHours,
                        enabled: e.target.checked,
                      },
                    })
                  }
                />
                Quiet hours ({simulation.preferences.quietHours.startHour}:00–{simulation.preferences.quietHours.endHour}:00)
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  onLogActivity(
                    'exercise_completed',
                    simulation.preferences.preferredActivities[0] ?? 'box breathing',
                    simulation.preferences.selectedGoals[0],
                    'gentle_exercise',
                  )
                }
                className="rounded-md border border-[#9EC0A6] bg-[#E6EDE7] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#D1DDD3]"
              >
                Complete Activity
              </button>
              <button
                type="button"
                onClick={() =>
                  onLogActivity(
                    'exercise_unfinished',
                    simulation.preferences.preferredActivities[0] ?? 'box breathing',
                    simulation.preferences.selectedGoals[0],
                  )
                }
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#F3EFE6]"
              >
                Abandon Activity
              </button>
              <button
                type="button"
                onClick={() =>
                  onSubmitReminder('Please remind me about my routine in 2 hours.', 2)
                }
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#F3EFE6]"
              >
                Request Reminder (+2h)
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextGoal = competingGoal === 'calm breathing' ? 'evening wind-down' : 'calm breathing';
                  setCompetingGoal(nextGoal);
                  onUpdatePreferences({
                    selectedGoals: Array.from(
                      new Set([...simulation.preferences.selectedGoals, nextGoal]),
                    ),
                    preferredActivities: Array.from(
                      new Set([...simulation.preferences.preferredActivities, 'grounding']),
                    ),
                  });
                }}
                className="rounded-md border border-[#D4CEC0] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#183024] hover:bg-[#F3EFE6]"
              >
                Add Competing Opportunity
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
