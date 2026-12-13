import { useState } from 'react';
import { InspectionPanels } from '../components/InspectionPanels.tsx';
import { UnspokenMomentPanel } from '../components/UnspokenMomentPanel.tsx';
import { SYNTHETIC_FIXTURES } from '../data/syntheticFixtures.ts';
import { useSimulationStore } from '../store/useSimulationStore.ts';
import type { OpportunityCategory } from '../types/models.ts';

const OPTIONAL_CATEGORIES: OpportunityCategory[] = [
  'goal_checkin',
  'gentle_exercise',
  'reflection_prompt',
];

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'Australia/Sydney',
] as const;

export function PlaygroundPage() {
  const {
    state,
    simulatedClock,
    useServerLlm,
    setUseServerLlm,
    isEvaluating,
    loadPreset,
    createNewUser,
    evaluateNow,
    revalidateNow,
    advanceClockHours,
    submitMessage,
    logActivity,
    sendFeedback,
    patchConsent,
    patchPreferences,
    setUserTimezone,
  } = useSimulationStore();

  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newActivity, setNewActivity] = useState('');

  const toggleCategoryOptOut = (cat: OpportunityCategory) => {
    const exists = state.preferences.disabledCategories.includes(cat);
    patchPreferences({
      disabledCategories: exists
        ? state.preferences.disabledCategories.filter((c) => c !== cat)
        : [...state.preferences.disabledCategories, cat],
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-white">ATTUNE</h1>
              <span className="rounded border border-sky-800 bg-sky-950 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                Phase 2 Semantic &amp; Context Playground
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Support that listens before it acts. Independent prototype using synthetic data only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200">
              <input
                type="checkbox"
                checked={useServerLlm}
                onChange={(e) => setUseServerLlm(e.target.checked)}
              />
              Use Server LLM Adapter (/api/extract-context)
            </label>
            <span className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-slate-200">
              UTC Clock: {simulatedClock}
            </span>
            <button
              type="button"
              onClick={() => advanceClockHours(1)}
              className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              +1h
            </button>
            <button
              type="button"
              onClick={() => advanceClockHours(6)}
              className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              +6h
            </button>
            <button
              type="button"
              onClick={() => advanceClockHours(24)}
              className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              +24h
            </button>
            <button
              type="button"
              onClick={() => evaluateNow(true)}
              className="rounded bg-sky-600 px-3 py-1 font-medium text-white hover:bg-sky-500"
            >
              Run Evaluation
            </button>
            <button
              type="button"
              onClick={revalidateNow}
              className="rounded border border-sky-700 bg-sky-950 px-3 py-1 font-medium text-sky-200 hover:bg-sky-900"
            >
              Revalidate Scheduled
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-100">
              Synthetic Presets, Timezone &amp; Custom User
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {SYNTHETIC_FIXTURES.map((fixture, idx) => (
                <button
                  key={fixture.user.id}
                  type="button"
                  onClick={() => loadPreset(idx)}
                  className={`rounded border px-2.5 py-1 text-xs ${
                    state.user.id === fixture.user.id
                      ? 'border-sky-500 bg-sky-950 text-sky-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {fixture.user.displayName}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="tz-select" className="text-slate-300">
                User IANA Timezone:
              </label>
              <select
                id="tz-select"
                value={state.user.timezone}
                onChange={(e) => setUserTimezone(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Create arbitrary new user (zero persona hardcoding):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Name"
                  className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={newGoal}
                  onChange={(e) => setNewGoal(e.target.value)}
                  placeholder="Goal (optional)"
                  className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={newActivity}
                  onChange={(e) => setNewActivity(e.target.value)}
                  placeholder="Activity (optional)"
                  className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  createNewUser(newName, newGoal, newActivity, state.user.timezone);
                  setNewName('');
                  setNewGoal('');
                  setNewActivity('');
                }}
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Create &amp; Evaluate User
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold text-slate-100">
              Consent, Quiet Hours &amp; Category Controls
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.consent.notificationConsent}
                  onChange={(e) => patchConsent({ notificationConsent: e.target.checked })}
                />
                Notification consent
              </label>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.consent.notificationsEnabled}
                  onChange={(e) => patchConsent({ notificationsEnabled: e.target.checked })}
                />
                OS notifications enabled
              </label>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.consent.contextObservationConsent}
                  onChange={(e) => patchConsent({ contextObservationConsent: e.target.checked })}
                />
                Context observation
              </label>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.consent.optionalNudgesPaused}
                  onChange={(e) => patchConsent({ optionalNudgesPaused: e.target.checked })}
                />
                Pause optional nudges
              </label>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.preferences.quietHours.enabled}
                  onChange={(e) =>
                    patchPreferences({
                      quietHours: {
                        ...state.preferences.quietHours,
                        enabled: e.target.checked,
                      },
                    })
                  }
                />
                Quiet hours ({state.preferences.quietHours.startHour}:00–
                {state.preferences.quietHours.endHour}:00 local)
              </label>
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={state.preferences.lowPressureMode}
                  onChange={(e) => patchPreferences({ lowPressureMode: e.target.checked })}
                />
                Low-pressure mode
              </label>
            </div>

            <div className="border-t border-slate-800 pt-2">
              <div className="text-slate-400 mb-1">Opt out of optional categories:</div>
              <div className="flex flex-wrap gap-2">
                {OPTIONAL_CATEGORIES.map((cat) => {
                  const disabled = state.preferences.disabledCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategoryOptOut(cat)}
                      className={`rounded border px-2 py-0.5 text-[11px] ${
                        disabled
                          ? 'border-rose-700 bg-rose-950 text-rose-200'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {disabled ? `Disabled: ${cat}` : `Active: ${cat}`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-800 pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  logActivity(
                    'exercise_completed',
                    state.preferences.preferredActivities[0] ?? 'box breathing',
                    state.preferences.selectedGoals[0],
                    'gentle_exercise',
                  )
                }
                className="rounded border border-emerald-800 bg-emerald-950/70 px-2.5 py-1 text-emerald-200 hover:bg-emerald-900/70"
              >
                Log Completed Activity
              </button>
              <button
                type="button"
                onClick={() =>
                  submitMessage('Please remind me later about my routine.', {
                    requestedReminderCategory: 'requested_reminder',
                    requestedReminderDelayHours: 2,
                  })
                }
                className="rounded border border-sky-800 bg-sky-950/70 px-2.5 py-1 text-sky-200 hover:bg-sky-900/70"
              >
                Request Reminder (+2h)
              </button>
            </div>
          </section>

          <UnspokenMomentPanel
            onSubmitConversation={submitMessage}
            onLogActivity={logActivity}
            isSubmitting={isEvaluating}
          />
        </div>

        <div className="lg:col-span-7">
          <InspectionPanels state={state} onFeedback={sendFeedback} />
        </div>
      </main>
    </div>
  );
}
