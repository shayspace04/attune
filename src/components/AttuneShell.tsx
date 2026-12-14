import {
  Activity,
  BarChart3,
  Bell,
  Compass,
  GitBranch,
  Home,
  Layers,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  Settings2,
  Sparkles,
  User,
} from 'lucide-react';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import {
  useAttuneStore,
  type BehindTab,
  type MySpaceTab,
} from '../store/useAttuneStore.ts';
import {
  formatLocalDateTime,
  humanActionLabel,
  humanCategoryLabel,
  humanExtractionModeLabel,
  humanReasonLabel,
  humanStatusLabel,
  selectFocusOpportunity,
} from '../utils/humanLabels.ts';
import { EntryScreen } from './EntryScreen.tsx';
import { AttuneLogo } from './AttuneLogo.tsx';
import { OnboardingFlow } from './OnboardingFlow.tsx';
import { ReviewerToolbar } from './ReviewerToolbar.tsx';
import { DecisionsScreen } from './intelligence/DecisionsScreen.tsx';
import { InsightsScreen } from './intelligence/InsightsScreen.tsx';
import { JourneyStudioScreen } from './intelligence/JourneyStudioScreen.tsx';
import { SupportOpportunitiesScreen } from './intelligence/SupportOpportunitiesScreen.tsx';
import { ActivitiesScreen } from './myspace/ActivitiesScreen.tsx';
import { HomeScreen } from './myspace/HomeScreen.tsx';
import { InboxScreen } from './myspace/InboxScreen.tsx';
import { TalkScreen } from './myspace/TalkScreen.tsx';
import { YouScreen } from './myspace/YouScreen.tsx';

const MY_SPACE_TABS: Array<{ id: MySpaceTab; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'talk', label: 'Talk', Icon: MessageCircle },
  { id: 'activities', label: 'Activities', Icon: Sparkles },
  { id: 'inbox', label: 'Inbox', Icon: Bell },
  { id: 'you', label: 'You', Icon: User },
];

const BEHIND_TABS: Array<{ id: BehindTab; label: string; Icon: typeof Compass }> = [
  { id: 'journey', label: 'Journey Studio', Icon: Compass },
  { id: 'opportunities', label: 'Support Opportunities', Icon: GitBranch },
  { id: 'decisions', label: 'Decisions', Icon: Activity },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
];

export function AttuneShell() {
  const {
    appView,
    setAppView,
    productMode,
    setProductMode,
    mySpaceTab,
    setMySpaceTab,
    behindTab,
    setBehindTab,
    sidePeekOpen,
    setSidePeekOpen,
    reviewerToolbarOpen,
    setReviewerToolbarOpen,
    highlightedActivityId,
    setHighlightedActivityId,
    preferenceNotice,
    externalSendAcknowledged,
    setExternalSendAcknowledged,
    simulation,
    clockIso,
    activeScenarioId,
    playback,
    lastChangeSummary,
    extractionModePref,
    setExtractionModePref,
    requestStatus,
    analytics,
    strategyComparison,
    loadScenario,
    loadLittleMomentsDemo,
    loadMomentPreset,
    completeOnboarding,
    createNewUserInstant,
    resetPlayback,
    stepNextEvent,
    togglePlayback,
    advanceMinutes,
    advanceHours,
    setCustomClockIso,
    submitMessage,
    logActivity,
    releaseThread,
    respondToNotification,
    submitFeedback,
    updateConsent,
    updatePreferences,
    updateTimezone,
    resetAllDemoData,
  } = useAttuneStore();

  if (appView === 'entry') {
    return (
      <EntryScreen
        onStartOnboarding={() => setAppView('onboarding')}
        onEnterMiraSpace={() => {
          loadScenario(SCENARIO_LIBRARY[0].id, true, 'my_space');
          setMySpaceTab('home');
          setAppView('app');
        }}
        onExploreDemoJourney={(scenarioId) => {
          loadScenario(scenarioId ?? SCENARIO_LIBRARY[0].id, true, 'behind_nudge');
          setBehindTab('journey');
          setAppView('app');
        }}
      />
    );
  }

  if (appView === 'onboarding') {
    return (
      <OnboardingFlow
        onComplete={completeOnboarding}
        onCancelToEntry={() => setAppView('entry')}
      />
    );
  }

  const unreadInboxCount = simulation.notificationEvents.filter(
    (n) => n.origin !== 'imported_history' && n.outcome === 'delivered',
  ).length;

  const latestOpp = selectFocusOpportunity(simulation);
  const latestDecision =
    latestOpp?.decisionHistory.at(-1) ??
    simulation.lastCycleSummary?.decisions.at(-1) ??
    null;
  const extraction = simulation.lastCycleSummary?.extractionResult;
  const budget = simulation.lastCycleSummary?.attentionBudget;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] text-[#254A42] pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-[#E4DFD3] bg-[#FCFBF8]/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAppView('entry')}
              className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#254A42] hover:text-[#1B3832]"
              title="Return to ATTUNE welcome screen"
            >
              <AttuneLogo size={28} />
              <span>ATTUNE</span>
            </button>
            <span className="hidden sm:inline-flex items-center rounded-full border border-[#E4DFD3] bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-medium text-[#4D6C65]">
              {simulation.user.displayName} • Synthetic
            </span>
          </div>

          {productMode === 'my_space' ? (
            <nav
              aria-label="My Space navigation"
              className="hidden md:flex items-center gap-1 rounded-2xl bg-[#F3EFE6] p-1"
            >
              {MY_SPACE_TABS.map(({ id, label, Icon }) => {
                const active = mySpaceTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMySpaceTab(id)}
                    className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-[#FCFBF8] text-[#254A42] shadow-xs'
                        : 'text-[#4D6C65] hover:text-[#254A42]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                    {id === 'inbox' && unreadInboxCount > 0 ? (
                      <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#254A42] px-1 text-[10px] font-semibold text-[#F7F5EF]">
                        {unreadInboxCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          ) : (
            <nav
              aria-label="Behind the Nudge navigation"
              className="hidden md:flex items-center gap-1 rounded-2xl bg-[#F3EFE6] p-1"
            >
              {BEHIND_TABS.map(({ id, label, Icon }) => {
                const active = behindTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBehindTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-[#FCFBF8] text-[#254A42] shadow-xs'
                        : 'text-[#4D6C65] hover:text-[#254A42]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2">
            {productMode === 'my_space' ? (
              <button
                type="button"
                onClick={() => setSidePeekOpen((prev) => !prev)}
                className={`hidden lg:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  sidePeekOpen
                    ? 'border-[#9CB9A3] bg-[#EBF2EC] text-[#254A42]'
                    : 'border-[#DFD9CC] bg-[#FCFBF8] text-[#4D6C65] hover:text-[#254A42]'
                }`}
                title="Show live engine decision updates alongside My Space"
              >
                {sidePeekOpen ? (
                  <PanelRightClose className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Live Peek</span>
              </button>
            ) : null}

            <div
              role="group"
              aria-label="Product mode switch"
              className="inline-flex rounded-2xl border border-[#DFD9CC] bg-[#F3EFE6] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setProductMode('my_space')}
                className={`rounded-xl px-2.5 py-1.5 font-semibold transition ${
                  productMode === 'my_space'
                    ? 'bg-[#254A42] text-[#F7F5EF]'
                    : 'text-[#4D6C65] hover:text-[#254A42]'
                }`}
              >
                My Space
              </button>
              <button
                type="button"
                onClick={() => setProductMode('behind_nudge')}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-semibold transition ${
                  productMode === 'behind_nudge'
                    ? 'bg-[#254A42] text-[#F7F5EF]'
                    : 'text-[#4D6C65] hover:text-[#254A42]'
                }`}
              >
                <Layers className="h-3 w-3" aria-hidden="true" />
                <span>Behind the Nudge</span>
              </button>
            </div>
          </div>
        </div>

        {productMode === 'behind_nudge' ? (
          <nav
            aria-label="Behind the Nudge mobile navigation"
            className="md:hidden border-t border-[#E4DFD3] px-3 py-2 flex flex-wrap gap-1.5 bg-[#FCFBF8]"
          >
            {BEHIND_TABS.map(({ id, label, Icon }) => {
              const active = behindTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBehindTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                    active
                      ? 'bg-[#254A42] text-[#F7F5EF]'
                      : 'bg-[#F3EFE6] text-[#4D6C65]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        {productMode === 'my_space' ? (
          <div
            className={
              sidePeekOpen
                ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start'
                : 'mx-auto max-w-2xl'
            }
          >
            <div className={sidePeekOpen ? 'mx-auto w-full max-w-2xl' : 'w-full'}>
              {mySpaceTab === 'home' ? (
                <HomeScreen
                  simulation={simulation}
                  clockIso={clockIso}
                  onNavigateTab={setMySpaceTab}
                  onOpenActivity={(activityKey) => {
                    setHighlightedActivityId(activityKey);
                    setMySpaceTab('activities');
                  }}
                  onReleaseThread={releaseThread}
                />
              ) : null}

              {mySpaceTab === 'talk' ? (
                <TalkScreen
                  simulation={simulation}
                  requestStatus={requestStatus}
                  onSubmitConversation={submitMessage}
                  onLogActivity={logActivity}
                  onOpenActivity={(activityKey) => {
                    setHighlightedActivityId(activityKey);
                    setMySpaceTab('activities');
                  }}
                  externalSendAcknowledged={externalSendAcknowledged}
                  onChangeExternalSendAck={setExternalSendAcknowledged}
                />
              ) : null}

              {mySpaceTab === 'activities' ? (
                <ActivitiesScreen
                  simulation={simulation}
                  highlightedActivityId={highlightedActivityId}
                  onClearHighlight={() => setHighlightedActivityId(null)}
                  onLogActivity={logActivity}
                  onReleaseThread={releaseThread}
                  onSubmitFeedback={submitFeedback}
                />
              ) : null}

              {mySpaceTab === 'inbox' ? (
                <InboxScreen
                  simulation={simulation}
                  onRespondNotification={respondToNotification}
                  onSubmitFeedback={submitFeedback}
                  onReleaseThread={releaseThread}
                />
              ) : null}

              {mySpaceTab === 'you' ? (
                <YouScreen
                  simulation={simulation}
                  preferenceNotice={preferenceNotice}
                  onUpdateConsent={updateConsent}
                  onUpdatePreferences={updatePreferences}
                  onUpdateTimezone={updateTimezone}
                  onResetDemoData={resetAllDemoData}
                />
              ) : null}
            </div>

            {sidePeekOpen ? (
              <aside
                aria-label="Live Intelligence Peek"
                className="hidden lg:block sticky top-20 rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[#254A42]">Live Intelligence Peek</div>
                  <span className="rounded-full bg-[#EBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#254A42]">
                    {humanExtractionModeLabel(extraction?.mode)}
                  </span>
                </div>

                <div className="space-y-1 rounded-2xl bg-[#F7F5EF] p-3">
                  <div className="text-[11px] text-[#4D6C65]">
                    {simulation.user.displayName} • {formatLocalDateTime(clockIso, simulation.user.timezone)}
                  </div>
                  <div className="font-medium text-[#254A42]">{lastChangeSummary}</div>
                  {requestStatus.phase !== 'idle' && requestStatus.message ? (
                    <div className="text-[11px] text-[#4D6C65]">
                      {requestStatus.message}
                      {requestStatus.latencyMs !== null ? ` (${requestStatus.latencyMs} ms)` : ''}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#4D6C65]">
                    Latest runtime outcome
                  </div>
                  {latestOpp ? (
                    <div className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#254A42]">
                          {humanCategoryLabel(latestOpp.category)}
                        </span>
                        <span className="rounded-full bg-[#EBF2EC] px-2 py-0.5 text-[10px] font-medium text-[#254A42]">
                          {humanStatusLabel(latestOpp.status)}
                        </span>
                      </div>
                      {latestOpp.decisionHistory.at(-1)?.reasons[0] ? (
                        <p className="text-[#4D6C65]">
                          {humanReasonLabel(latestOpp.decisionHistory.at(-1)!.reasons[0].code)}
                        </p>
                      ) : latestDecision?.reasons[0] ? (
                        <p className="text-[#4D6C65]">
                          {humanReasonLabel(latestDecision.reasons[0].code)}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] p-3 text-[#4D6C65]">
                      {latestDecision ? humanActionLabel(latestDecision.action) : 'No active opportunity yet.'}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-[#F7F5EF] p-2.5">
                    <div className="text-[10px] text-[#4D6C65]">Delivered</div>
                    <div className="text-sm font-semibold text-[#254A42]">
                      {analytics.deliveredNotifications}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F7F5EF] p-2.5">
                    <div className="text-[10px] text-[#4D6C65]">Budget left today</div>
                    <div className="text-sm font-semibold text-[#254A42]">
                      {budget ? Math.max(0, budget.effectiveDailyLimit - budget.optionalSentToday) : '—'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => advanceHours(1)}
                    className="rounded-xl border border-[#DFD9CC] bg-[#FCFBF8] px-2.5 py-1.5 font-medium text-[#254A42] hover:bg-[#F3EFE6]"
                  >
                    +1h clock
                  </button>
                  <button
                    type="button"
                    onClick={() => advanceHours(6)}
                    className="rounded-xl border border-[#DFD9CC] bg-[#FCFBF8] px-2.5 py-1.5 font-medium text-[#254A42] hover:bg-[#F3EFE6]"
                  >
                    +6h clock
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductMode('behind_nudge');
                      setBehindTab('decisions');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#254A42] px-2.5 py-1.5 font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
                  >
                    <Settings2 className="h-3 w-3" aria-hidden="true" />
                    <span>Inspect decision</span>
                  </button>
                </div>
              </aside>
            ) : null}
          </div>
        ) : (
          <div className="space-y-6">
            {behindTab === 'journey' ? (
              <JourneyStudioScreen
                simulation={simulation}
                clockIso={clockIso}
                activeScenarioId={activeScenarioId}
                playback={playback}
                requestStatus={requestStatus}
                onLoadScenario={loadScenario}
                onLoadLittleMomentsDemo={() => loadLittleMomentsDemo('theo', 'my_space')}
                onLoadMomentPreset={loadMomentPreset}
                onResetPlayback={resetPlayback}
                onStepNext={stepNextEvent}
                onTogglePlayback={togglePlayback}
                onStartOnboarding={() => setAppView('onboarding')}
                onCreateInstantUser={createNewUserInstant}
                onAdvanceMinutes={advanceMinutes}
                onAdvanceHours={advanceHours}
                onSetCustomClock={setCustomClockIso}
                onOpenMySpace={() => {
                  setProductMode('my_space');
                  setMySpaceTab('home');
                }}
              />
            ) : null}

            {behindTab === 'opportunities' ? (
              <SupportOpportunitiesScreen simulation={simulation} />
            ) : null}

            {behindTab === 'decisions' ? (
              <DecisionsScreen
                simulation={simulation}
                clockIso={clockIso}
                lastChangeSummary={lastChangeSummary}
                requestStatus={requestStatus}
                extractionModePref={extractionModePref}
                onChangeExtractionModePref={setExtractionModePref}
              />
            ) : null}

            {behindTab === 'insights' ? (
              <InsightsScreen
                analytics={analytics}
                comparison={strategyComparison}
                clockIso={clockIso}
                onOpenComparisonProfile={(scenarioId) => {
                  loadScenario(scenarioId, true, 'my_space');
                  setMySpaceTab('home');
                }}
                onOpenLittleMomentsProfile={(profileId) => {
                  loadLittleMomentsDemo(profileId, 'my_space');
                }}
                onLoadMomentPreset={(preset) => loadMomentPreset(preset, 'my_space')}
              />
            ) : null}
          </div>
        )}
      </main>

      <ReviewerToolbar
        open={reviewerToolbarOpen}
        onToggleOpen={() => setReviewerToolbarOpen((prev) => !prev)}
        productMode={productMode}
        onSwitchMode={setProductMode}
        simulation={simulation}
        clockIso={clockIso}
        activeScenarioId={activeScenarioId}
        onSelectScenario={(id) => loadScenario(id, true, productMode)}
        onStartNewUserOnboarding={() => setAppView('onboarding')}
        onAdvanceHours={advanceHours}
        onResetJourney={resetPlayback}
        onOpenDecisionTrace={() => {
          setProductMode('behind_nudge');
          setBehindTab('decisions');
        }}
      />

      {productMode === 'my_space' ? (
        <nav
          aria-label="Mobile My Space navigation"
          className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[#E4DFD3] bg-[#FCFBF8]/95 backdrop-blur-xs px-2 py-1.5"
        >
          <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
            {MY_SPACE_TABS.map(({ id, label, Icon }) => {
              const active = mySpaceTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMySpaceTab(id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#EBF2EC] text-[#254A42] font-semibold'
                      : 'text-[#4D6C65]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                  {id === 'inbox' && unreadInboxCount > 0 ? (
                    <span className="absolute top-1 right-3 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#254A42] px-1 text-[9px] font-bold text-[#F7F5EF]">
                      {unreadInboxCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
