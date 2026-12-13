import { useState } from 'react';
import type { OnboardingSubmission } from '../store/useAttuneStore.ts';
import type { NotificationWindow, QuietHoursConfig } from '../types/models.ts';

interface OnboardingFlowProps {
  onComplete: (submission: OnboardingSubmission) => void;
  onCancelToEntry: () => void;
}

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern Time (America/New_York)' },
  { value: 'Europe/London', label: 'London (Europe/London)' },
  { value: 'Asia/Kolkata', label: 'India Standard Time (Asia/Kolkata)' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (Asia/Tokyo)' },
  { value: 'Australia/Sydney', label: 'Sydney (Australia/Sydney)' },
] as const;

const INTEREST_OPTIONS = [
  { id: 'reflection', label: 'Short reflection', goal: 'evening reflection', activity: 'journaling' },
  { id: 'breathing', label: 'Two-minute breathing', goal: 'stay calm', activity: 'box breathing' },
  { id: 'quiet_pause', label: 'Quiet pause', goal: 'take a breath', activity: 'quiet pause' },
  { id: 'wind_down', label: 'Evening wind-down', goal: 'sleep wind-down', activity: 'grounding' },
  { id: 'little_moments', label: 'Little moments (quick games)', goal: 'light-hearted break', activity: 'tic-tac-toe' },
] as const;

const WINDOW_PRESETS: Array<{ id: string; label: string; window: NotificationWindow }> = [
  { id: 'morning', label: 'Morning (9 AM – 12 PM)', window: { startHour: 9, endHour: 12, label: 'Morning' } },
  { id: 'afternoon', label: 'Afternoon (12 PM – 5 PM)', window: { startHour: 12, endHour: 17, label: 'Afternoon' } },
  { id: 'evening', label: 'Evening (6 PM – 9 PM)', window: { startHour: 18, endHour: 21, label: 'Evening' } },
];

const QUIET_PRESETS: Array<{ id: string; label: string; config: QuietHoursConfig }> = [
  {
    id: 'standard',
    label: '10:00 PM – 7:00 AM',
    config: { enabled: true, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0 },
  },
  {
    id: 'late',
    label: '11:00 PM – 8:00 AM',
    config: { enabled: true, startHour: 23, startMinute: 0, endHour: 8, endMinute: 0 },
  },
  {
    id: 'off',
    label: 'No quiet hours',
    config: { enabled: false, startHour: 22, startMinute: 0, endHour: 7, endMinute: 0 },
  },
];

export function OnboardingFlow({ onComplete, onCancelToEntry }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('America/New_York');
  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>([]);
  const [selectedWindowId, setSelectedWindowId] = useState('evening');
  const [selectedQuietId, setSelectedQuietId] = useState('standard');
  // Must NEVER be preselected
  const [notificationConsent, setNotificationConsent] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const toggleInterest = (id: string) => {
    setSelectedInterestIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleFinish = () => {
    const chosen = INTEREST_OPTIONS.filter((opt) => selectedInterestIds.includes(opt.id));
    const chosenWin =
      WINDOW_PRESETS.find((w) => w.id === selectedWindowId)?.window ??
      WINDOW_PRESETS[2].window;
    const chosenQuiet =
      QUIET_PRESETS.find((q) => q.id === selectedQuietId)?.config ??
      QUIET_PRESETS[0].config;

    onComplete({
      displayName: displayName.trim() || 'Guest',
      timezone,
      selectedGoals: chosen.map((c) => c.goal),
      preferredActivities: chosen.map((c) => c.activity),
      preferredWindows: [chosenWin],
      quietHours: chosenQuiet,
      notificationConsent,
    });
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#254A42] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-7 sm:p-9 shadow-xs space-y-6">
        <div className="flex items-center justify-between text-xs text-[#4D6C65]">
          <button
            type="button"
            onClick={onCancelToEntry}
            className="rounded-lg px-2 py-1.5 hover:bg-[#EBF2EC] hover:text-[#254A42] underline underline-offset-4"
          >
            Exit setup
          </button>
          <span className="font-medium">Step {step} of 4</span>
        </div>

        {/* Progress dots */}
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((num) => (
            <div
              key={num}
              className={`h-1.5 flex-1 rounded-full ${
                num <= step ? 'bg-[#254A42]' : 'bg-[#E4DFD3]'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#254A42]">
                Let&apos;s set up your space
              </h2>
              <p className="text-sm text-[#4D6C65]">
                Choose a fictional name and your local timezone for this demo space.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="onb-name" className="block text-xs font-medium text-[#254A42] mb-1">
                  Display name
                </label>
                <input
                  id="onb-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="e.g. Jordan"
                  className="w-full rounded-xl border border-[#D8D1C4] bg-white px-3.5 py-2.5 text-sm text-[#254A42] focus:border-[#254A42] focus:outline-none"
                />
                {nameError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#7A3529]">
                    {nameError}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="onb-tz" className="block text-xs font-medium text-[#254A42] mb-1">
                  Local timezone
                </label>
                <select
                  id="onb-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-[#D8D1C4] bg-white px-3.5 py-2.5 text-sm text-[#254A42] focus:border-[#254A42] focus:outline-none"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  if (!displayName.trim()) {
                    setNameError('Please enter a fictional display name to continue.');
                    return;
                  }
                  setNameError(null);
                  setStep(2);
                }}
                className="rounded-xl bg-[#254A42] px-5 py-2.5 text-sm font-medium text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#254A42]">
                What feels helpful right now?
              </h2>
              <p className="text-sm text-[#4D6C65]">
                Optional—you can skip this or change interests anytime. No personal details needed.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {INTEREST_OPTIONS.map((opt) => {
                const selected = selectedInterestIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleInterest(opt.id)}
                    className={`rounded-2xl border p-3.5 text-left text-sm font-medium transition ${
                      selected
                        ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                        : 'border-[#E4DFD3] bg-white text-[#4D6C65] hover:bg-[#F7F5EF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-sm text-[#4D6C65] hover:text-[#254A42]"
              >
                Back
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInterestIds([]);
                    setStep(3);
                  }}
                  className="rounded-xl border border-[#D8D1C4] bg-white px-4 py-2 text-sm font-medium text-[#4D6C65] hover:bg-[#F7F5EF]"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-xl bg-[#254A42] px-5 py-2 text-sm font-medium text-[#F7F5EF] hover:bg-[#1B3832]"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#254A42]">
                When is a good time?
              </h2>
              <p className="text-sm text-[#4D6C65]">
                Choose your preferred window and quiet hours so ATTUNE never interrupts at the wrong moment.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-[#254A42] mb-1.5">
                  Preferred reminder window
                </div>
                <div className="space-y-2">
                  {WINDOW_PRESETS.map((win) => (
                    <button
                      key={win.id}
                      type="button"
                      onClick={() => setSelectedWindowId(win.id)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                        selectedWindowId === win.id
                          ? 'border-[#254A42] bg-[#EBF2EC] font-medium text-[#254A42]'
                          : 'border-[#E4DFD3] bg-white text-[#4D6C65]'
                      }`}
                    >
                      {win.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#254A42] mb-1.5">
                  Quiet hours
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {QUIET_PRESETS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setSelectedQuietId(q.id)}
                      className={`rounded-xl border px-3 py-2 text-xs transition ${
                        selectedQuietId === q.id
                          ? 'border-[#254A42] bg-[#EBF2EC] font-medium text-[#254A42]'
                          : 'border-[#E4DFD3] bg-white text-[#4D6C65]'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-sm text-[#4D6C65] hover:text-[#254A42]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="rounded-xl bg-[#254A42] px-5 py-2 text-sm font-medium text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-[#254A42]">
                Your permission comes first
              </h2>
              <p className="text-sm text-[#4D6C65]">
                Optional gentle reminders are turned off by default. Turn them on only if you&apos;d like ATTUNE to check in when context fits.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-2xl border border-[#D8D1C4] bg-white p-4 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Allow optional personalised reminders"
                checked={notificationConsent}
                onChange={(e) => setNotificationConsent(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#254A42]"
              />
              <span className="text-sm leading-relaxed text-[#254A42]">
                Yes, allow optional personalised reminders in my simulated inbox. (You can pause or turn this off anytime.)
              </span>
            </label>

            <div className="rounded-xl bg-[#F3F1FA] px-3.5 py-2.5 text-xs text-[#3C4652]">
              Privacy promise: Your words stay yours until you choose to share them. Unsent drafts are never read or saved.
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="text-sm text-[#4D6C65] hover:text-[#254A42]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleFinish}
                className="rounded-xl bg-[#254A42] px-5 py-2.5 text-sm font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
              >
                Enter My Space
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
