import { useCallback, useEffect, useRef, useState } from 'react';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import {
  createCustomUserState,
  createLittleMomentsDemoInput,
  createOpenThreadComparisonInputs,
} from '../data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../engine/analyticsEngine.ts';
import {
  buildLittleMomentsComparison,
  buildOpenThreadComparison,
  buildSmallWinsDemoState,
} from '../engine/dailyQuietComparison.ts';
import {
  dispatchSimulationEvent,
  replayEventTimeline,
  type SimulationActionEvent,
} from '../engine/eventDispatcher.ts';
import { RemoteApiSemanticExtractor } from '../engine/remoteSemanticExtractor.ts';
import { compareOrchestrationStrategies } from '../engine/strategyComparison.ts';
import type {
  ActivityEventType,
  ConsentSettings,
  ConversationEvent,
  FeedbackType,
  NotificationWindow,
  OpportunityCategory,
  QuietHoursConfig,
  SemanticExtractionResult,
  SimulationState,
  UserPreferences,
} from '../types/models.ts';
import { containsProtectedInformation, sanitizeSimulationState } from '../utils/privacyGuard.ts';
import { addHoursIso, addMinutesIso } from '../utils/time.ts';

const STORAGE_KEY = 'attune_redesign_state_v2';
const remoteExtractor = new RemoteApiSemanticExtractor();

export type AppView = 'entry' | 'onboarding' | 'app';
export type ProductMode = 'my_space' | 'behind_nudge';
export type MySpaceTab = 'home' | 'talk' | 'activities' | 'inbox' | 'you';
export type BehindTab = 'journey' | 'opportunities' | 'decisions' | 'insights';
export type MomentPresetId =
  | 'unspoken'
  | 'little_moments'
  | 'open_thread'
  | 'open_thread_released'
  | 'small_wins'
  | 'intentional_silence';

export interface PlaybackState {
  scenarioId: string | null;
  baseState: SimulationState | null;
  events: SimulationActionEvent[];
  cursorIndex: number;
  isPlaying: boolean;
}

export interface RequestStatus {
  phase: 'idle' | 'loading' | 'success' | 'error';
  message: string | null;
  latencyMs: number | null;
}

export interface OnboardingSubmission {
  displayName: string;
  timezone: string;
  selectedGoals: string[];
  preferredActivities: string[];
  preferredWindows: NotificationWindow[];
  quietHours: QuietHoursConfig;
  notificationConsent: boolean;
}

interface PersistedSnapshot {
  appView: AppView;
  productMode: ProductMode;
  mySpaceTab: MySpaceTab;
  behindTab: BehindTab;
  simulation: SimulationState;
  clockIso: string;
  activeScenarioId: string | null;
  playback: PlaybackState;
  lastChangeSummary: string;
}

function getRelativeAnchorIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 30, 0, 0),
  ).toISOString();
}

function buildScenarioSnapshot(
  scenarioId?: string,
  replayAll = true,
  targetMode: ProductMode = 'my_space',
): PersistedSnapshot {
  const anchorIso = getRelativeAnchorIso();
  const scen =
    SCENARIO_LIBRARY.find((s) => s.id === scenarioId) ?? SCENARIO_LIBRARY[0];
  const { initialState, events } = scen.build(anchorIso);
  const replayed = replayAll
    ? replayEventTimeline(initialState, events)
    : { state: initialState, clockIso: initialState.user.createdAt };

  return {
    appView: 'app',
    productMode: targetMode,
    mySpaceTab: 'home',
    behindTab: 'journey',
    simulation: replayed.state,
    clockIso: replayed.clockIso,
    activeScenarioId: scen.id,
    playback: {
      scenarioId: scen.id,
      baseState: initialState,
      events,
      cursorIndex: replayAll ? events.length : 0,
      isPlaying: false,
    },
    lastChangeSummary: replayAll
      ? `Loaded ${scen.title} (${events.length} historical events replayed)`
      : `Prepared step-by-step replay for ${scen.title}`,
  };
}

function loadPersistedOrDefault(): PersistedSnapshot {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedSnapshot;
        if (
          parsed?.simulation &&
          typeof parsed.clockIso === 'string' &&
          containsProtectedInformation(parsed.simulation).length === 0
        ) {
          return {
            ...parsed,
            appView: parsed.appView ?? 'entry',
            productMode: parsed.productMode ?? 'my_space',
            mySpaceTab: parsed.mySpaceTab ?? 'home',
            behindTab: parsed.behindTab ?? 'journey',
            simulation: sanitizeSimulationState(parsed.simulation),
            playback: {
              ...(parsed.playback ?? {
                scenarioId: parsed.activeScenarioId ?? null,
                baseState: null,
                events: [],
                cursorIndex: 0,
              }),
              isPlaying: false,
            },
            lastChangeSummary: parsed.lastChangeSummary ?? 'Restored session state',
          };
        }
      }
    } catch {
      // Ignore malformed storage and start cleanly on entry screen
    }
  }

  const base = buildScenarioSnapshot(SCENARIO_LIBRARY[0].id, true, 'my_space');
  return {
    ...base,
    appView: 'entry',
  };
}

function persistSnapshot(snapshot: PersistedSnapshot): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  if (containsProtectedInformation(snapshot.simulation).length > 0) {
    throw new Error('Privacy boundary violation: attempted to persist protected draft fields.');
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

function describeEventChange(event: SimulationActionEvent): string {
  switch (event.type) {
    case 'CONVERSATION_SUBMITTED':
      return 'You shared a new message in Talk';
    case 'REMINDER_REQUESTED':
      return 'You asked for a reminder';
    case 'ACTIVITY_STARTED':
      return `Started ${event.activityName}`;
    case 'ACTIVITY_COMPLETED':
      return `Completed ${event.activityName}`;
    case 'ACTIVITY_ABANDONED':
      return `Stepped away from ${event.activityName}`;
    case 'ACTIVITY_THREAD_RELEASED':
      return `Let go of ${event.activityName}`;
    case 'CONSENT_UPDATED':
      return 'Updated your consent and permission settings';
    case 'PREFERENCE_UPDATED':
      return 'Updated your notification preferences';
    case 'TIMEZONE_UPDATED':
      return `Updated timezone to ${event.timezone}`;
    case 'NOTIFICATION_OPENED':
      return 'Opened a delivered notification';
    case 'NOTIFICATION_DISMISSED':
      return 'Dismissed a notification';
    case 'FEEDBACK_SUBMITTED':
      return `Shared feedback (${event.feedbackType.replaceAll('_', ' ')})`;
    case 'TIME_ADVANCED':
    case 'NOTIFICATION_DELIVERED':
      return 'Advanced simulated clock and checked scheduled reminders';
  }
}

export function useAttuneStore() {
  const [initial] = useState<PersistedSnapshot>(() => loadPersistedOrDefault());
  const [appView, setAppView] = useState<AppView>(initial.appView);
  const [productMode, setProductMode] = useState<ProductMode>(initial.productMode);
  const [mySpaceTab, setMySpaceTab] = useState<MySpaceTab>(initial.mySpaceTab);
  const [behindTab, setBehindTab] = useState<BehindTab>(initial.behindTab);
  const [simulation, setSimulation] = useState<SimulationState>(initial.simulation);
  const [clockIso, setClockIso] = useState<string>(initial.clockIso);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(initial.activeScenarioId);
  const [playback, setPlayback] = useState<PlaybackState>(initial.playback);
  const [lastChangeSummary, setLastChangeSummary] = useState<string>(initial.lastChangeSummary);

  const [sidePeekOpen, setSidePeekOpen] = useState<boolean>(false);
  const [reviewerToolbarOpen, setReviewerToolbarOpen] = useState<boolean>(false);
  const [highlightedActivityId, setHighlightedActivityId] = useState<string | null>(null);
  const [preferenceNotice, setPreferenceNotice] = useState<string | null>(null);
  const [externalSendAcknowledged, setExternalSendAcknowledged] = useState<boolean>(false);

  const [extractionModePref, setExtractionModePref] = useState<'auto_server' | 'local_only'>(
    'auto_server',
  );
  const [requestStatus, setRequestStatus] = useState<RequestStatus>({
    phase: 'idle',
    message: null,
    latencyMs: null,
  });

  const stateRef = useRef(simulation);
  const clockRef = useRef(clockIso);
  const requestSeqRef = useRef(0);
  const latestAppliedSeqRef = useRef(0);
  // Preserves latest remote/LLM extraction result across subsequent non-conversation events
  const cachedRemoteExtractionRef = useRef<{
    convSignature: string;
    result: SemanticExtractionResult;
  } | null>(null);

  const getConvSignature = (events: readonly ConversationEvent[]): string =>
    events.map((e) => `${e.id}:${e.text.length}`).join('|');

  useEffect(() => {
    stateRef.current = simulation;
    clockRef.current = clockIso;
    try {
      persistSnapshot({
        appView,
        productMode,
        mySpaceTab,
        behindTab,
        simulation,
        clockIso,
        activeScenarioId,
        playback: { ...playback, isPlaying: false },
        lastChangeSummary,
      });
    } catch {
      // Guarded against protected fields
    }
  }, [
    appView,
    productMode,
    mySpaceTab,
    behindTab,
    simulation,
    clockIso,
    activeScenarioId,
    playback,
    lastChangeSummary,
  ]);

  const dispatchEvent = useCallback(
    async (event: SimulationActionEvent) => {
      const changeDesc = describeEventChange(event);
      setLastChangeSummary(changeDesc);

      const isSemanticTextEvent =
        (event.type === 'CONVERSATION_SUBMITTED' && event.text.trim().length > 0 && !event.selectedActionChip) ||
        event.type === 'REMINDER_REQUESTED';

      if (!isSemanticTextEvent || extractionModePref === 'local_only') {
        const currentSig = getConvSignature(stateRef.current.conversationEvents);
        const cached =
          cachedRemoteExtractionRef.current?.convSignature === currentSig
            ? cachedRemoteExtractionRef.current.result
            : undefined;

        const res = dispatchSimulationEvent(stateRef.current, event, {
          precomputedExtraction: cached,
        });
        stateRef.current = res.state;
        clockRef.current = res.clockIso;
        setSimulation(res.state);
        setClockIso(res.clockIso);
        return;
      }

      const seq = ++requestSeqRef.current;
      const startedAt = performance.now();
      setRequestStatus({
        phase: 'loading',
        message: 'Understanding your message...',
        latencyMs: null,
      });

      const convId =
        event.id ?? `conv_${Date.now().toString(36)}_${stateRef.current.conversationEvents.length}`;
      const newConv: ConversationEvent = {
        id: convId,
        userId: stateRef.current.user.id,
        submitted: true,
        timestamp: event.timestamp,
        text: event.text,
        selectedActionChip:
          event.type === 'CONVERSATION_SUBMITTED' ? event.selectedActionChip : undefined,
        selectedFeelingTag:
          event.type === 'CONVERSATION_SUBMITTED' ? event.selectedFeelingTag : undefined,
        requestedReminderCategory:
          event.type === 'REMINDER_REQUESTED' ? (event.category ?? 'requested_reminder') : undefined,
        requestedReminderDelayHours:
          event.type === 'REMINDER_REQUESTED' ? event.delayHours : undefined,
      };

      const withSubmitted: SimulationState = {
        ...stateRef.current,
        conversationEvents: [...stateRef.current.conversationEvents, newConv],
      };
      stateRef.current = withSubmitted;
      clockRef.current = event.timestamp;
      setSimulation(withSubmitted);
      setClockIso(event.timestamp);

      try {
        const extraction = stateRef.current.consent.contextObservationConsent
          ? await remoteExtractor.extractAsync(
              stateRef.current.conversationEvents,
              clockRef.current,
            )
          : undefined;

        const latencyMs = Math.round(performance.now() - startedAt);

        if (seq < requestSeqRef.current || seq < latestAppliedSeqRef.current) {
          return;
        }
        latestAppliedSeqRef.current = seq;

        if (extraction) {
          cachedRemoteExtractionRef.current = {
            convSignature: getConvSignature(stateRef.current.conversationEvents),
            result: extraction,
          };
        }

        const reconciledRes = dispatchSimulationEvent(
          stateRef.current,
          { type: 'PREFERENCE_UPDATED', timestamp: clockRef.current, partial: {} },
          { precomputedExtraction: extraction, extractor: remoteExtractor },
        );

        stateRef.current = reconciledRes.state;
        setSimulation(reconciledRes.state);

        const extResult = reconciledRes.state.lastCycleSummary?.extractionResult;
        setRequestStatus({
          phase: extResult?.mode === 'abstained' ? 'error' : 'success',
          message: extResult
            ? `${extResult.mode} (${extResult.providerName})`
            : 'Updated.',
          latencyMs,
        });
      } catch (err) {
        const latencyMs = Math.round(performance.now() - startedAt);
        setRequestStatus({
          phase: 'error',
          message: err instanceof Error ? err.message : 'Semantic extraction error',
          latencyMs,
        });
      }
    },
    [extractionModePref],
  );

  const loadScenario = useCallback(
    (scenarioId: string, replayAll = true, nextMode?: ProductMode) => {
      cachedRemoteExtractionRef.current = null;
      const snap = buildScenarioSnapshot(
        scenarioId,
        replayAll,
        nextMode ?? productMode,
      );
      stateRef.current = snap.simulation;
      clockRef.current = snap.clockIso;
      setSimulation(snap.simulation);
      setClockIso(snap.clockIso);
      setActiveScenarioId(snap.activeScenarioId);
      setPlayback(snap.playback);
      setLastChangeSummary(snap.lastChangeSummary);
      setAppView('app');
      if (nextMode) {
        setProductMode(nextMode);
      }
      setPreferenceNotice(null);
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    },
    [productMode],
  );

  const completeOnboarding = useCallback((submission: OnboardingSubmission) => {
    cachedRemoteExtractionRef.current = null;
    const nowIso = getRelativeAnchorIso();
    const fresh = createCustomUserState({
      id: `usr_${Date.now().toString(36)}`,
      displayName: submission.displayName.trim() || 'Guest',
      nowIso,
      selectedGoals: submission.selectedGoals,
      preferredActivities: submission.preferredActivities,
      notificationConsent: submission.notificationConsent,
      notificationsEnabled: submission.notificationConsent,
      contextObservationConsent: true,
    });
    fresh.user.timezone = submission.timezone;
    fresh.preferences.preferredWindows = submission.preferredWindows;
    fresh.preferences.quietHours = submission.quietHours;

    // Begin in a calm initial state without pushing an immediate signup notification.
    // Selected goals, preferences, and consent feed dynamically into the first real interaction or clock advance.
    stateRef.current = fresh;
    clockRef.current = nowIso;
    setSimulation(fresh);
    setClockIso(nowIso);
    setActiveScenarioId(null);
    setPlayback({
      scenarioId: null,
      baseState: fresh,
      events: [],
      cursorIndex: 0,
      isPlaying: false,
    });
    setLastChangeSummary(`Created personal space for ${fresh.user.displayName}`);
    setAppView('app');
    setProductMode('my_space');
    setMySpaceTab('home');
    setPreferenceNotice(null);
    setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
  }, []);

  const createNewUserInstant = useCallback(
    (displayName: string, goal: string, activity: string, timezone = 'UTC') => {
      cachedRemoteExtractionRef.current = null;
      const nowIso = getRelativeAnchorIso();
      const fresh = createCustomUserState({
        id: `usr_${Date.now().toString(36)}`,
        displayName: displayName.trim() || 'Alex',
        nowIso,
        selectedGoals: goal.trim() ? [goal.trim()] : [],
        preferredActivities: activity.trim() ? [activity.trim()] : [],
      });
      fresh.user.timezone = timezone;
      const evaluated = dispatchSimulationEvent(fresh, {
        type: 'PREFERENCE_UPDATED',
        timestamp: nowIso,
        partial: {},
      });
      stateRef.current = evaluated.state;
      clockRef.current = evaluated.clockIso;
      setSimulation(evaluated.state);
      setClockIso(evaluated.clockIso);
      setActiveScenarioId(null);
      setPlayback({
        scenarioId: null,
        baseState: evaluated.state,
        events: [],
        cursorIndex: 0,
        isPlaying: false,
      });
      setLastChangeSummary(`Created fictional user ${evaluated.state.user.displayName}`);
      setAppView('app');
      setPreferenceNotice(null);
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    },
    [],
  );

  const loadLittleMomentsDemo = useCallback(
    (profileId: 'theo' | 'sam' = 'theo', nextMode: ProductMode = 'my_space') => {
      cachedRemoteExtractionRef.current = null;
      const anchorIso = getRelativeAnchorIso();
      const comparisonProfiles = buildLittleMomentsComparison(anchorIso);
      const selected =
        comparisonProfiles.find((p) => p.profileId === profileId) ?? comparisonProfiles[0];
      const { theoInitial, samInitial } = createLittleMomentsDemoInput(anchorIso);
      const baseState = profileId === 'sam' ? samInitial : theoInitial;

      stateRef.current = selected.runtimeState;
      clockRef.current = anchorIso;
      setSimulation(selected.runtimeState);
      setClockIso(anchorIso);
      setActiveScenarioId(null);
      setPlayback({
        scenarioId: null,
        baseState,
        events: [],
        cursorIndex: 0,
        isPlaying: false,
      });
      setLastChangeSummary(`Loaded Little Moments demo for ${selected.displayName}`);
      setAppView('app');
      setProductMode(nextMode);
      if (nextMode === 'my_space') {
        setMySpaceTab('home');
      }
      setPreferenceNotice(null);
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    },
    [],
  );

  const loadMomentPreset = useCallback(
    (
      preset:
        | 'unspoken'
        | 'little_moments'
        | 'open_thread'
        | 'open_thread_released'
        | 'small_wins'
        | 'intentional_silence',
      nextMode: ProductMode = 'my_space',
    ) => {
      cachedRemoteExtractionRef.current = null;
      const anchorIso = getRelativeAnchorIso();

      if (preset === 'little_moments') {
        loadLittleMomentsDemo('theo', nextMode);
        return;
      }

      if (preset === 'intentional_silence') {
        loadScenario('scenario_g_taking_a_break', true, nextMode);
        return;
      }

      if (preset === 'open_thread' || preset === 'open_thread_released') {
        const targetId = preset === 'open_thread' ? 'iris' : 'dana';
        const profiles = buildOpenThreadComparison(anchorIso);
        const chosen = profiles.find((p) => p.profileId === targetId) ?? profiles[0];
        const inputs = createOpenThreadComparisonInputs(anchorIso);
        const base = targetId === 'iris' ? inputs.irisInitial : inputs.danaInitial;

        stateRef.current = chosen.runtimeState;
        clockRef.current = anchorIso;
        setSimulation(chosen.runtimeState);
        setClockIso(anchorIso);
        setActiveScenarioId(null);
        setPlayback({
          scenarioId: null,
          baseState: base,
          events: [],
          cursorIndex: 0,
          isPlaying: false,
        });
        setLastChangeSummary(`Loaded Open Thread demo for ${chosen.displayName}`);
        setAppView('app');
        setProductMode(nextMode);
        if (nextMode === 'my_space') setMySpaceTab('home');
        setPreferenceNotice(null);
        setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
        return;
      }

      if (preset === 'small_wins') {
        const demo = buildSmallWinsDemoState(anchorIso);
        stateRef.current = demo.runtimeState;
        clockRef.current = anchorIso;
        setSimulation(demo.runtimeState);
        setClockIso(anchorIso);
        setActiveScenarioId(null);
        setPlayback({
          scenarioId: null,
          baseState: demo.initialState,
          events: [],
          cursorIndex: 0,
          isPlaying: false,
        });
        setLastChangeSummary('Loaded Small Wins demo for Hannah');
        setAppView('app');
        setProductMode(nextMode);
        if (nextMode === 'my_space') setMySpaceTab('home');
        setPreferenceNotice(null);
        setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
        return;
      }

      // Unspoken Moment preset: Nadia with feeling + quiet pause without push pressure
      const created = addHoursIso(anchorIso, -48);
      const base = createCustomUserState({
        id: 'syn_um_nadia',
        displayName: 'Nadia',
        nowIso: created,
        selectedGoals: ['stay calm'],
        preferredActivities: [],
        notificationConsent: true,
      });
      base.user.isSyntheticFixture = true;
      const replayed = replayEventTimeline(base, [
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: addHoursIso(anchorIso, -1),
          text: 'Selected feeling check-in: Calm',
          selectedActionChip: 'choose_feeling',
          selectedFeelingTag: 'calm',
        },
        {
          type: 'CONVERSATION_SUBMITTED',
          timestamp: addHoursIso(anchorIso, -0.5),
          text: 'Selected quiet pause',
          selectedActionChip: 'take_a_moment',
        },
      ]);
      stateRef.current = replayed.state;
      clockRef.current = anchorIso;
      setSimulation(replayed.state);
      setClockIso(anchorIso);
      setActiveScenarioId(null);
      setPlayback({
        scenarioId: null,
        baseState: base,
        events: [],
        cursorIndex: 0,
        isPlaying: false,
      });
      setLastChangeSummary('Loaded Unspoken Moment demo for Nadia');
      setAppView('app');
      setProductMode(nextMode);
      if (nextMode === 'my_space') setMySpaceTab('talk');
      setPreferenceNotice(null);
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    },
    [loadLittleMomentsDemo, loadScenario],
  );

  const resetPlayback = useCallback(() => {
    if (playback.scenarioId) {
      loadScenario(playback.scenarioId, false);
      return;
    }
    if (playback.baseState) {
      cachedRemoteExtractionRef.current = null;
      const base = sanitizeSimulationState(playback.baseState);
      stateRef.current = base;
      clockRef.current = base.user.createdAt;
      setSimulation(base);
      setClockIso(base.user.createdAt);
      setPlayback((prev) => ({ ...prev, cursorIndex: 0, isPlaying: false }));
      setLastChangeSummary(`Reset ${base.user.displayName}'s session to initial state`);
      setPreferenceNotice(null);
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    }
  }, [loadScenario, playback.baseState, playback.scenarioId]);

  const stepNextEvent = useCallback(() => {
    setPlayback((prev) => {
      if (prev.cursorIndex >= prev.events.length) {
        return { ...prev, isPlaying: false };
      }
      const nextEv = prev.events[prev.cursorIndex];
      const out = dispatchSimulationEvent(stateRef.current, nextEv);
      stateRef.current = out.state;
      clockRef.current = out.clockIso;
      setSimulation(out.state);
      setClockIso(out.clockIso);
      setLastChangeSummary(describeEventChange(nextEv));

      const nextCursor = prev.cursorIndex + 1;
      return {
        ...prev,
        cursorIndex: nextCursor,
        isPlaying: nextCursor < prev.events.length ? prev.isPlaying : false,
      };
    });
  }, []);

  const togglePlayback = useCallback(() => {
    setPlayback((prev) => {
      if (prev.cursorIndex >= prev.events.length) {
        return prev;
      }
      return { ...prev, isPlaying: !prev.isPlaying };
    });
  }, []);

  useEffect(() => {
    if (!playback.isPlaying) return;
    const timer = window.setInterval(() => {
      stepNextEvent();
    }, 900);
    return () => window.clearInterval(timer);
  }, [playback.isPlaying, stepNextEvent]);

  const advanceMinutes = useCallback(
    (minutes: number) => {
      const nextIso = addMinutesIso(clockRef.current, minutes);
      void dispatchEvent({ type: 'TIME_ADVANCED', timestamp: nextIso });
    },
    [dispatchEvent],
  );

  const advanceHours = useCallback(
    (hours: number) => {
      const nextIso = addHoursIso(clockRef.current, hours);
      void dispatchEvent({ type: 'TIME_ADVANCED', timestamp: nextIso });
    },
    [dispatchEvent],
  );

  const setCustomClockIso = useCallback(
    (iso: string) => {
      if (Number.isNaN(Date.parse(iso))) return;
      void dispatchEvent({ type: 'TIME_ADVANCED', timestamp: new Date(iso).toISOString() });
    },
    [dispatchEvent],
  );

  const nextActionTimestamp = useCallback((): string => {
    const nextMs = Date.parse(clockRef.current) + 10;
    const iso = new Date(nextMs).toISOString();
    clockRef.current = iso;
    return iso;
  }, []);

  const submitMessage = useCallback(
    (
      text: string,
      options?: Pick<
        ConversationEvent,
        'selectedActionChip' | 'selectedFeelingTag' | 'requestedReminderCategory' | 'requestedReminderDelayHours'
      >,
    ) => {
      const ts = nextActionTimestamp();
      if (options?.requestedReminderCategory) {
        void dispatchEvent({
          type: 'REMINDER_REQUESTED',
          timestamp: ts,
          text,
          category: options.requestedReminderCategory,
          delayHours: options.requestedReminderDelayHours,
        });
      } else {
        void dispatchEvent({
          type: 'CONVERSATION_SUBMITTED',
          timestamp: ts,
          text,
          selectedActionChip: options?.selectedActionChip,
          selectedFeelingTag: options?.selectedFeelingTag,
        });
      }
    },
    [dispatchEvent, nextActionTimestamp],
  );

  const logActivity = useCallback(
    (
      type: ActivityEventType,
      activityName: string,
      associatedGoal?: string,
      relatedCategory?: OpportunityCategory,
      durationMinutes?: number,
      pausedRemainingSeconds?: number,
    ) => {
      const ts = nextActionTimestamp();
      if (type === 'exercise_completed' || type === 'quiet_activity_used') {
        void dispatchEvent({
          type: 'ACTIVITY_COMPLETED',
          timestamp: ts,
          activityName,
          associatedGoal,
          relatedCategory,
          durationMinutes,
        });
      } else if (type === 'exercise_unfinished') {
        void dispatchEvent({
          type: 'ACTIVITY_ABANDONED',
          timestamp: ts,
          activityName,
          associatedGoal,
          durationMinutes,
          pausedRemainingSeconds,
        });
      } else if (type === 'thread_released') {
        void dispatchEvent({
          type: 'ACTIVITY_THREAD_RELEASED',
          timestamp: ts,
          activityName,
          associatedGoal,
        });
      } else if (type === 'exercise_started') {
        void dispatchEvent({
          type: 'ACTIVITY_STARTED',
          timestamp: ts,
          activityName,
          associatedGoal,
        });
      } else {
        void dispatchEvent({
          type: 'CONVERSATION_SUBMITTED',
          timestamp: ts,
          text: `Selected ${activityName}`,
          selectedActionChip: type === 'took_a_moment' ? 'take_a_moment' : 'continue_later',
        });
      }
    },
    [dispatchEvent, nextActionTimestamp],
  );

  const releaseThread = useCallback(
    (activityName: string, associatedGoal?: string) => {
      const ts = nextActionTimestamp();
      void dispatchEvent({
        type: 'ACTIVITY_THREAD_RELEASED',
        timestamp: ts,
        activityName,
        associatedGoal,
      });
      setPreferenceNotice(`Let go of ${activityName}—no follow-up continuation reminders will arrive.`);
    },
    [dispatchEvent, nextActionTimestamp],
  );

  const respondToNotification = useCallback(
    (
      action: 'open' | 'dismiss',
      notificationId: string,
      opportunityId: string,
      suggestedActivity?: string | null,
    ) => {
      void dispatchEvent({
        type: action === 'open' ? 'NOTIFICATION_OPENED' : 'NOTIFICATION_DISMISSED',
        timestamp: clockRef.current,
        notificationId,
        opportunityId,
      });
      if (action === 'open') {
        if (suggestedActivity) {
          setHighlightedActivityId(suggestedActivity);
        }
        setProductMode('my_space');
        setMySpaceTab('activities');
      }
    },
    [dispatchEvent],
  );

  const submitFeedback = useCallback(
    (
      feedbackType: FeedbackType,
      opportunityId?: string,
      category?: OpportunityCategory,
      note?: string,
    ) => {
      void dispatchEvent({
        type: 'FEEDBACK_SUBMITTED',
        timestamp: clockRef.current,
        feedbackType,
        opportunityId,
        category,
        note,
      });
      setPreferenceNotice('Feedback saved and applied to future reminders.');
    },
    [dispatchEvent],
  );

  const updateConsent = useCallback(
    (partial: Partial<ConsentSettings>, noticeText?: string) => {
      void dispatchEvent({
        type: 'CONSENT_UPDATED',
        timestamp: clockRef.current,
        partial,
      });
      if (noticeText) setPreferenceNotice(noticeText);
    },
    [dispatchEvent],
  );

  const updatePreferences = useCallback(
    (partial: Partial<UserPreferences>, noticeText?: string) => {
      void dispatchEvent({
        type: 'PREFERENCE_UPDATED',
        timestamp: clockRef.current,
        partial,
      });
      if (noticeText) setPreferenceNotice(noticeText);
    },
    [dispatchEvent],
  );

  const updateTimezone = useCallback(
    (timezone: string) => {
      void dispatchEvent({
        type: 'TIMEZONE_UPDATED',
        timestamp: clockRef.current,
        timezone,
      });
      setPreferenceNotice(`Timezone updated to ${timezone}.`);
    },
    [dispatchEvent],
  );

  const resetAllDemoData = useCallback(() => {
    cachedRemoteExtractionRef.current = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    const fresh = buildScenarioSnapshot(SCENARIO_LIBRARY[0].id, true, 'my_space');
    stateRef.current = fresh.simulation;
    clockRef.current = fresh.clockIso;
    setSimulation(fresh.simulation);
    setClockIso(fresh.clockIso);
    setActiveScenarioId(fresh.activeScenarioId);
    setPlayback(fresh.playback);
    setLastChangeSummary(fresh.lastChangeSummary);
    setAppView('entry');
    setPreferenceNotice(null);
    setExternalSendAcknowledged(false);
  }, []);

  const analytics = computeProductAnalytics(simulation, clockIso);
  const strategyComparison = compareOrchestrationStrategies(simulation, clockIso);

  return {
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
    setPreferenceNotice,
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
  };
}
