import { Activity, BarChart3, Compass, GitBranch, Smartphone } from 'lucide-react';
import { useAttuneStore, type WorkspaceTab } from '../store/useAttuneStore.ts';
import { DecisionsWorkspace } from './workspaces/DecisionsWorkspace.tsx';
import { ExperienceWorkspace } from './workspaces/ExperienceWorkspace.tsx';
import { InsightsWorkspace } from './workspaces/InsightsWorkspace.tsx';
import { JourneyStudioWorkspace } from './workspaces/JourneyStudioWorkspace.tsx';
import { SupportIntelligenceWorkspace } from './workspaces/SupportIntelligenceWorkspace.tsx';

const TABS: Array<{ id: WorkspaceTab; label: string; Icon: typeof Compass }> = [
  { id: 'journey', label: 'Journey Studio', Icon: Compass },
  { id: 'experience', label: 'Experience', Icon: Smartphone },
  { id: 'intelligence', label: 'Support Intelligence', Icon: GitBranch },
  { id: 'decisions', label: 'Decisions', Icon: Activity },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
];

export function AttuneShell() {
  const {
    activeTab,
    setActiveTab,
    simulation,
    clockIso,
    activeScenarioId,
    playback,
    extractionModePref,
    setExtractionModePref,
    requestStatus,
    analytics,
    strategyComparison,
    loadScenario,
    resetPlayback,
    stepNextEvent,
    togglePlayback,
    createNewUser,
    advanceMinutes,
    advanceHours,
    setCustomClockIso,
    submitMessage,
    logActivity,
    respondToNotification,
    submitFeedback,
    updateConsent,
    updatePreferences,
    updateTimezone,
  } = useAttuneStore();

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#183024]">
      <header className="border-b border-[#DFD9CC] bg-[#F3EFE6]/90 backdrop-blur-xs">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-[#183024]">
                  ATTUNE
                </h1>
                <span className="rounded-full border border-[#B9CDBE] bg-[#E6EDE7] px-2.5 py-0.5 text-[11px] font-medium text-[#2E5138]">
                  Independent Prototype • Synthetic Data Only
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#465D50]">
                Support that listens before it acts. Context-aware support intelligence &amp; notification orchestration.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="rounded-lg border border-[#D4CEC0] bg-white px-3 py-1.5 font-mono text-[11px] text-[#183024]">
                Sim Clock: {clockIso}
              </div>
              <div className="rounded-lg border border-[#D4CEC0] bg-white px-3 py-1.5 text-[11px] text-[#465D50]">
                User: <span className="font-semibold text-[#183024]">{simulation.user.displayName}</span>
              </div>
            </div>
          </div>

          {/* 5 Workspace Tabs */}
          <nav
            aria-label="ATTUNE Workspaces"
            className="mt-4 flex flex-wrap gap-1.5 border-t border-[#E6E0D4] pt-3"
          >
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#2E5138] text-white shadow-xs'
                      : 'border border-[#D4CEC0] bg-white text-[#2E4438] hover:bg-[#E6EDE7]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'journey' && (
          <JourneyStudioWorkspace
            simulation={simulation}
            clockIso={clockIso}
            activeScenarioId={activeScenarioId}
            playback={playback}
            requestStatus={requestStatus}
            onLoadScenario={loadScenario}
            onResetPlayback={resetPlayback}
            onStepNext={stepNextEvent}
            onTogglePlayback={togglePlayback}
            onCreateNewUser={createNewUser}
            onAdvanceMinutes={advanceMinutes}
            onAdvanceHours={advanceHours}
            onSetCustomClock={setCustomClockIso}
            onLogActivity={logActivity}
            onUpdateConsent={updateConsent}
            onUpdatePreferences={updatePreferences}
            onUpdateTimezone={updateTimezone}
            onSubmitReminder={(text, delayHours) =>
              submitMessage(text, {
                requestedReminderCategory: 'requested_reminder',
                requestedReminderDelayHours: delayHours,
              })
            }
            onOpenExperience={() => setActiveTab('experience')}
          />
        )}

        {activeTab === 'experience' && (
          <ExperienceWorkspace
            simulation={simulation}
            clockIso={clockIso}
            requestStatus={requestStatus}
            onSubmitConversation={submitMessage}
            onLogActivity={logActivity}
            onRespondNotification={respondToNotification}
            onSubmitFeedback={submitFeedback}
            onUpdateConsent={updateConsent}
            onUpdatePreferences={updatePreferences}
          />
        )}

        {activeTab === 'intelligence' && (
          <SupportIntelligenceWorkspace simulation={simulation} />
        )}

        {activeTab === 'decisions' && (
          <DecisionsWorkspace
            simulation={simulation}
            clockIso={clockIso}
            requestStatus={requestStatus}
            extractionModePref={extractionModePref}
            onChangeExtractionModePref={setExtractionModePref}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsWorkspace
            analytics={analytics}
            comparison={strategyComparison}
          />
        )}
      </main>
    </div>
  );
}
