import type {
  CommunicationStylePreference,
  ConsentSettings,
  NotificationWindow,
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../../types/models.ts';
import { formatHourRange, humanCategoryLabel } from '../../utils/humanLabels.ts';

interface YouScreenProps {
  simulation: SimulationState;
  preferenceNotice: string | null;
  onUpdateConsent: (partial: Partial<ConsentSettings>, notice?: string) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>, notice?: string) => void;
  onUpdateTimezone: (timezone: string) => void;
  onResetDemoData: () => void;
}

const INTEREST_CHOICES = [
  'evening reflection',
  'sleep wind-down',
  'stay calm',
  'manage stress',
  'focus',
  'light-hearted break',
] as const;

const WINDOW_CHOICES: Array<{ label: string; window: NotificationWindow }> = [
  { label: 'Morning (9 AM – 12 PM)', window: { startHour: 9, endHour: 12, label: 'Morning' } },
  { label: 'Afternoon (12 PM – 5 PM)', window: { startHour: 12, endHour: 17, label: 'Afternoon' } },
  { label: 'Evening (6 PM – 9 PM)', window: { startHour: 18, endHour: 21, label: 'Evening' } },
];

const CATEGORY_CHOICES: OpportunityCategory[] = [
  'goal_checkin',
  'gentle_exercise',
  'reflection_prompt',
  'little_moments',
  'open_thread',
  'small_wins',
];

const TIMEZONES = [
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'UTC',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

const VOICE_CHOICES: Array<{
  id: CommunicationStylePreference;
  label: string;
  desc: string;
}> = [
  { id: 'warm', label: 'Warm & brief', desc: 'Calm conversational invitations' },
  { id: 'minimal', label: 'Minimal', desc: 'Extra-short matter-of-fact notes' },
  { id: 'light_playful', label: 'Light & playful', desc: 'Casual wording for breaks & games' },
];

export function YouScreen({
  simulation,
  preferenceNotice,
  onUpdateConsent,
  onUpdatePreferences,
  onUpdateTimezone,
  onResetDemoData,
}: YouScreenProps) {
  const { consent, preferences, user } = simulation;

  const toggleGoal = (goal: string) => {
    const exists = preferences.selectedGoals.includes(goal);
    const next = exists
      ? preferences.selectedGoals.filter((g) => g !== goal)
      : [...preferences.selectedGoals, goal];
    onUpdatePreferences({ selectedGoals: next }, 'Updated your support interests.');
  };

  const toggleCategory = (cat: OpportunityCategory) => {
    const disabled = preferences.disabledCategories.includes(cat);
    const next = disabled
      ? preferences.disabledCategories.filter((c) => c !== cat)
      : [...preferences.disabledCategories, cat];
    onUpdatePreferences(
      { disabledCategories: next },
      disabled
        ? `Enabled ${humanCategoryLabel(cat).toLowerCase()} reminders.`
        : `Turned off ${humanCategoryLabel(cat).toLowerCase()} reminders and cancelled pending ones.`,
    );
  };

  const activeWindowStart = preferences.preferredWindows[0]?.startHour ?? 18;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-[#254A42]">You &amp; Preferences</h2>
        <p className="text-xs text-[#4D6C65]">
          Changes apply immediately and revalidate any upcoming scheduled reminders.
        </p>
      </div>

      {preferenceNotice && (
        <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC] px-4 py-2.5 text-xs font-medium text-[#254A42]">
          {preferenceNotice}
        </div>
      )}

      {/* Consent & Optional Reminder Controls */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-semibold text-[#254A42]">
          Permissions &amp; Quiet Controls
        </h3>

        <div className="space-y-2.5 text-sm">
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4DFD3] bg-white px-4 py-3 cursor-pointer">
            <div>
              <div className="font-medium text-[#254A42]">Optional personalised reminders</div>
              <div className="text-xs text-[#4D6C65]">
                Turn off to immediately cancel scheduled reminders and keep things silent
              </div>
            </div>
            <input
              type="checkbox"
              checked={consent.notificationConsent}
              onChange={(e) =>
                onUpdateConsent(
                  { notificationConsent: e.target.checked },
                  e.target.checked
                    ? 'Personalised reminders enabled.'
                    : 'Personalised reminders turned off and pending notifications cancelled.',
                )
              }
              className="h-4 w-4 accent-[#254A42]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4DFD3] bg-white px-4 py-3 cursor-pointer">
            <div>
              <div className="font-medium text-[#254A42]">Device notification delivery</div>
              <div className="text-xs text-[#4D6C65]">
                Simulated device-level permission switch
              </div>
            </div>
            <input
              type="checkbox"
              checked={consent.notificationsEnabled}
              onChange={(e) =>
                onUpdateConsent(
                  { notificationsEnabled: e.target.checked },
                  e.target.checked ? 'Device notifications enabled.' : 'Device notifications disabled.',
                )
              }
              className="h-4 w-4 accent-[#254A42]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4DFD3] bg-white px-4 py-3 cursor-pointer">
            <div>
              <div className="font-medium text-[#254A42]">Pause optional reminders</div>
              <div className="text-xs text-[#4D6C65]">
                Keeps explicitly requested reminders active while pausing gentle check-ins
              </div>
            </div>
            <input
              type="checkbox"
              checked={consent.optionalNudgesPaused}
              onChange={(e) =>
                onUpdateConsent(
                  { optionalNudgesPaused: e.target.checked },
                  e.target.checked ? 'Optional reminders paused.' : 'Optional reminders resumed.',
                )
              }
              className="h-4 w-4 accent-[#254A42]"
            />
          </label>
        </div>
      </section>

      {/* Timing, Quiet Hours, Frequency & Timezone */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs text-xs">
        <h3 className="text-sm font-semibold text-[#254A42]">
          Schedule, Quiet Hours &amp; Frequency
        </h3>

        <div className="space-y-2">
          <div className="font-medium text-[#254A42]">Preferred reminder window</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {WINDOW_CHOICES.map((w) => {
              const selected = activeWindowStart === w.window.startHour;
              return (
                <button
                  key={w.label}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences(
                      { preferredWindows: [w.window] },
                      `Preferred reminder window set to ${w.label}.`,
                    )
                  }
                  className={`rounded-xl border px-3 py-2 font-medium transition ${
                    selected
                      ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                      : 'border-[#E4DFD3] bg-white text-[#4D6C65]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 space-y-2">
            <label className="flex items-center justify-between font-medium text-[#254A42]">
              <span>Quiet hours ({formatHourRange(preferences.quietHours.startHour, preferences.quietHours.endHour)})</span>
              <input
                type="checkbox"
                checked={preferences.quietHours.enabled}
                onChange={(e) =>
                  onUpdatePreferences(
                    {
                      quietHours: {
                        ...preferences.quietHours,
                        enabled: e.target.checked,
                      },
                    },
                    e.target.checked ? 'Quiet hours enabled.' : 'Quiet hours disabled.',
                  )
                }
                className="h-4 w-4 accent-[#254A42]"
              />
            </label>
            <div className="flex items-center gap-2 text-[11px] text-[#4D6C65]">
              <span>Start:</span>
              <select
                aria-label="Quiet hours start"
                value={preferences.quietHours.startHour}
                onChange={(e) =>
                  onUpdatePreferences(
                    {
                      quietHours: {
                        ...preferences.quietHours,
                        startHour: Number(e.target.value),
                      },
                    },
                    'Updated quiet hours start time.',
                  )
                }
                className="rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-2 py-1 text-[#254A42]"
              >
                {[20, 21, 22, 23].map((h) => (
                  <option key={h} value={h}>
                    {h}:00
                  </option>
                ))}
              </select>
              <span>End:</span>
              <select
                aria-label="Quiet hours end"
                value={preferences.quietHours.endHour}
                onChange={(e) =>
                  onUpdatePreferences(
                    {
                      quietHours: {
                        ...preferences.quietHours,
                        endHour: Number(e.target.value),
                      },
                    },
                    'Updated quiet hours end time.',
                  )
                }
                className="rounded-lg border border-[#D4CEC0] bg-[#F7F5EF] px-2 py-1 text-[#254A42]"
              >
                {[6, 7, 8, 9].map((h) => (
                  <option key={h} value={h}>
                    {h}:00
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4DFD3] bg-white p-3.5 space-y-2">
            <div className="font-medium text-[#254A42]">Reminder cadence</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdatePreferences(
                    { maxOptionalRolling7Days: 3, cooldownHours: 24, lowPressureMode: false },
                    'Set reminder cadence to Standard (up to 3 per week).',
                  )
                }
                className={`flex-1 rounded-xl border py-1.5 font-medium ${
                  !preferences.lowPressureMode && preferences.maxOptionalRolling7Days >= 3
                    ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                    : 'border-[#E4DFD3] bg-[#F7F5EF] text-[#4D6C65]'
                }`}
              >
                Standard (up to 3/wk)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdatePreferences(
                    { maxOptionalRolling7Days: 1, cooldownHours: 48, lowPressureMode: true },
                    'Reduced optional frequency to Gentle (up to 1 per week).',
                  )
                }
                className={`flex-1 rounded-xl border py-1.5 font-medium ${
                  preferences.lowPressureMode || preferences.maxOptionalRolling7Days <= 1
                    ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                    : 'border-[#E4DFD3] bg-[#F7F5EF] text-[#4D6C65]'
                }`}
              >
                Gentle (1/wk)
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label htmlFor="you-tz" className="font-medium text-[#254A42]">
            Your local timezone
          </label>
          <select
            id="you-tz"
            value={user.timezone}
            onChange={(e) => onUpdateTimezone(e.target.value)}
            className="rounded-xl border border-[#D4CEC0] bg-white px-3 py-1.5 text-xs text-[#254A42]"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-[#E6E0D4] pt-3 space-y-2">
          <div className="font-medium text-[#254A42]">Preferred reminder tone</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {VOICE_CHOICES.map((v) => {
              const activeStyle = preferences.preferredCommunicationStyle ?? 'warm';
              const selected = activeStyle === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onUpdatePreferences(
                      { preferredCommunicationStyle: v.id },
                      `Preferred reminder voice set to ${v.label}.`,
                    )
                  }
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                      : 'border-[#E4DFD3] bg-white text-[#4D6C65]'
                  }`}
                >
                  <div className="font-medium text-[#254A42]">{v.label}</div>
                  <div className="text-[11px] text-[#4D6C65]">{v.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interests & Reminder Categories */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 shadow-xs text-xs">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#254A42]">Support interests</h3>
          <div className="flex flex-wrap gap-2">
            {INTEREST_CHOICES.map((goal) => {
              const active = preferences.selectedGoals.includes(goal);
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => toggleGoal(goal)}
                  className={`rounded-full border px-3 py-1.5 font-medium capitalize transition ${
                    active
                      ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                      : 'border-[#E4DFD3] bg-white text-[#4D6C65]'
                  }`}
                >
                  {goal}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-[#E6E0D4] pt-3">
          <h3 className="text-sm font-semibold text-[#254A42]">Reminder types</h3>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_CHOICES.map((cat) => {
              const disabled = preferences.disabledCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`rounded-full border px-3 py-1.5 font-medium transition ${
                    disabled
                      ? 'border-[#E8C9B5] bg-[#F9EFE8] text-[#6B3B2B]'
                      : 'border-[#9CB9A3] bg-[#EBF2EC] text-[#254A42]'
                  }`}
                >
                  {humanCategoryLabel(cat)}: {disabled ? 'Off' : 'On'}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-[#4D6C65]">
            Intentional Silence (suppressing or cancelling reminders when context doesn&apos;t support them) and Unspoken Moment draft privacy remain permanently active across all support formats.
          </p>
        </div>

        <div className="border-t border-[#E6E0D4] pt-3 flex items-center justify-between">
          <span className="text-[#4D6C65]">
            Synthetic demo profile: <strong className="text-[#254A42]">{user.displayName}</strong>
          </span>
          <button
            type="button"
            onClick={onResetDemoData}
            className="rounded-xl border border-[#D8D1C4] bg-white px-3 py-1.5 font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
          >
            Reset demo data
          </button>
        </div>
      </section>
    </div>
  );
}
