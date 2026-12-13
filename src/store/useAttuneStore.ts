import { useCallback, useEffect, useRef, useState } from 'react';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import { createCustomUserState } from '../data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../engine/analyticsEngine.ts';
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
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../types/models.ts';
import { containsProtectedInformation, sanitizeSimulationState } from '../utils/privacyGuard.ts';
import { addHoursIso, addMinutesIso } from '../utils/time.ts';

const STORAGE_KEY = 'attune_phase3_state_v1';
const remoteExtractor = new RemoteApiSemanticExtractor();

export type WorkspaceTab =
  | 'journey'
  | 'experience'
  | 'intelligence'
  | 'decisions'
  | 'insights';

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

interface PersistedSnapshot {
  simulation: SimulationState;
  clockIso: string;
  activeScenarioId: string | null;
  playback: PlaybackState;
}

function getRelativeAnchorIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 30, 0, 0),
  ).toISOString();
}

function buildInitialScenarioSnapshot(): PersistedSnapshot {
  const anchorIso = getRelativeAnchorIso();
  const scen = SCENARIO_LIBRARY[0];
  const { initialState, events } = scen.build(anchorIso);
  const replayed = replayEventTimeline(initialState, events);
  return {
    simulation: replayed.state,
    clockIso: replayed.clockIso,
    activeScenarioId: scen.id,
    playback: {
      scenarioId: scen.id,
      baseState: initialState,
      events,
      cursorIndex: events.length,
      isPlaying: false,
    },
  };
}

function loadPersistedOrInitial(): PersistedSnapshot {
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
          };
        }
      }
    } catch {
      // Ignore malformed storage and fall back cleanly
    }
  }
  return buildInitialScenarioSnapshot();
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

export function useAttuneStore() {
  const [initial] = useState<PersistedSnapshot>(() => loadPersistedOrInitial());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('journey');
  const [simulation, setSimulation] = useState<SimulationState>(initial.simulation);
  const [clockIso, setClockIso] = useState<string>(initial.clockIso);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(initial.activeScenarioId);
  const [playback, setPlayback] = useState<PlaybackState>(initial.playback);
  const [extractionModePref, setExtractionModePref] = useState<'auto_server' | 'local_only'>(
    'auto_server',
  );
  const [requestStatus, setRequestStatus] = useState<RequestStatus>({
    phase: 'idle',
    message: null,
    latencyMs: null,
  });

  // Authoritative refs for concurrency safety across overlapping async semantic requests
  const stateRef = useRef(simulation);
  const clockRef = useRef(clockIso);
  const requestSeqRef = useRef(0);
  const latestAppliedSeqRef = useRef(0);

  useEffect(() => {
    stateRef.current = simulation;
    clockRef.current = clockIso;
    try {
      persistSnapshot({
        simulation,
        clockIso,
        activeScenarioId,
        playback: { ...playback, isPlaying: false },
      });
    } catch {
      // Guarded against protected fields
    }
  }, [simulation, clockIso, activeScenarioId, playback]);

  const dispatchEvent = useCallback(
    async (event: SimulationActionEvent) => {
      const isSemanticEvent =
        event.type === 'CONVERSATION_SUBMITTED' || event.type === 'REMINDER_REQUESTED';

      if (!isSemanticEvent || extractionModePref === 'local_only') {
        const res = dispatchSimulationEvent(stateRef.current, event);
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
        message: 'Running server semantic extraction...',
        latencyMs: null,
      });

      // Append submitted message immediately to authoritative state without running stale local detection first
      const convId = event.id ?? `conv_${Date.now().toString(36)}_${stateRef.current.conversationEvents.length}`;
      const newConv: ConversationEvent = {
        id: convId,
        userId: stateRef.current.user.id,
        submitted: true,
        timestamp: event.timestamp,
        text: event.text,
        selectedActionChip: event.type === 'CONVERSATION_SUBMITTED' ? event.selectedActionChip : undefined,
        selectedFeelingTag: event.type === 'CONVERSATION_SUBMITTED' ? event.selectedFeelingTag : undefined,
        requestedReminderCategory: event.type === 'REMINDER_REQUESTED' ? (event.category ?? 'requested_reminder') : undefined,
        requestedReminderDelayHours: event.type === 'REMINDER_REQUESTED' ? event.delayHours : undefined,
      };
      const withSubmitted = {
        ...stateRef.current,
        conversationEvents: [...stateRef.current.conversationEvents, newConv],
      };
      stateRef.current = withSubmitted;
      clockRef.current = event.timestamp;
      setSimulation(withSubmitted);
      setClockIso(event.timestamp);

      try {
        // Call server extraction endpoint once against current submitted conversations
        const extraction = stateRef.current.consent.contextObservationConsent
          ? await remoteExtractor.extractAsync(
              stateRef.current.conversationEvents,
              clockRef.current,
            )
          : undefined;

        const latencyMs = Math.round(performance.now() - startedAt);

        // Ignore stale semantic response if a newer semantic request was issued
        if (seq < requestSeqRef.current || seq < latestAppliedSeqRef.current) {
          return;
        }
        latestAppliedSeqRef.current = seq;

        // Evaluate against the LATEST authoritative stateRef.current
        // so preferences/consent toggled while in-flight are never overwritten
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
            ? `Mode: ${extResult.mode} (${extResult.providerName})`
            : 'Evaluation updated.',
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

  const loadScenario = useCallback((scenarioId: string, replayAll = true) => {
    const scen = SCENARIO_LIBRARY.find((s) => s.id === scenarioId) ?? SCENARIO_LIBRARY[0];
    const anchorIso = getRelativeAnchorIso();
    const { initialState, events } = scen.build(anchorIso);

    if (replayAll) {
      const replayed = replayEventTimeline(initialState, events);
      stateRef.current = replayed.state;
      clockRef.current = replayed.clockIso;
      setSimulation(replayed.state);
      setClockIso(replayed.clockIso);
      setActiveScenarioId(scen.id);
      setPlayback({
        scenarioId: scen.id,
        baseState: initialState,
        events,
        cursorIndex: events.length,
        isPlaying: false,
      });
    } else {
      stateRef.current = initialState;
      clockRef.current = initialState.user.createdAt;
      setSimulation(initialState);
      setClockIso(initialState.user.createdAt);
      setActiveScenarioId(scen.id);
      setPlayback({
        scenarioId: scen.id,
        baseState: initialState,
        events,
        cursorIndex: 0,
        isPlaying: false,
      });
    }
    setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
  }, []);

  const resetPlayback = useCallback(() => {
    if (!playback.scenarioId) return;
    loadScenario(playback.scenarioId, false);
  }, [loadScenario, playback.scenarioId]);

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

  const createNewUser = useCallback(
    (displayName: string, goal: string, activity: string, timezone = 'UTC') => {
      const nowIso = getRelativeAnchorIso();
      const fresh = createCustomUserState({
        id: `usr_${Date.now().toString(36)}`,
        displayName: displayName.trim() || 'Custom Synthetic User',
        nowIso,
        selectedGoals: goal.trim() ? [goal.trim()] : [],
        preferredActivities: activity.trim() ? [activity.trim()] : [],
      });
      fresh.user.timezone = timezone;
      const evaluated = dispatchSimulationEvent(fresh, {
        type: 'TIME_ADVANCED',
        timestamp: nowIso,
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
      setRequestStatus({ phase: 'idle', message: null, latencyMs: null });
    },
    [],
  );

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

  const submitMessage = useCallback(
    (
      text: string,
      options?: Pick<
        ConversationEvent,
        'selectedActionChip' | 'selectedFeelingTag' | 'requestedReminderCategory' | 'requestedReminderDelayHours'
      >,
    ) => {
      if (options?.requestedReminderCategory) {
        void dispatchEvent({
          type: 'REMINDER_REQUESTED',
          timestamp: clockRef.current,
          text,
          category: options.requestedReminderCategory,
          delayHours: options.requestedReminderDelayHours,
        });
      } else {
        void dispatchEvent({
          type: 'CONVERSATION_SUBMITTED',
          timestamp: clockRef.current,
          text,
          selectedActionChip: options?.selectedActionChip,
          selectedFeelingTag: options?.selectedFeelingTag,
        });
      }
    },
    [dispatchEvent],
  );

  const logActivity = useCallback(
    (
      type: ActivityEventType,
      activityName: string,
      associatedGoal?: string,
      relatedCategory?: OpportunityCategory,
    ) => {
      const mappedType =
        type === 'exercise_completed' || type === 'quiet_activity_used'
          ? 'ACTIVITY_COMPLETED'
          : type === 'exercise_unfinished'
            ? 'ACTIVITY_ABANDONED'
            : type === 'exercise_started'
              ? 'ACTIVITY_STARTED'
              : null;

      if (mappedType === 'ACTIVITY_COMPLETED') {
        void dispatchEvent({
          type: 'ACTIVITY_COMPLETED',
          timestamp: clockRef.current,
          activityName,
          associatedGoal,
          relatedCategory,
        });
      } else if (mappedType === 'ACTIVITY_ABANDONED') {
        void dispatchEvent({
          type: 'ACTIVITY_ABANDONED',
          timestamp: clockRef.current,
          activityName,
          associatedGoal,
        });
      } else if (mappedType === 'ACTIVITY_STARTED') {
        void dispatchEvent({
          type: 'ACTIVITY_STARTED',
          timestamp: clockRef.current,
          activityName,
          associatedGoal,
        });
      } else {
        // Low-pressure chip events (`took_a_moment`, `continued_later`)
        void dispatchEvent({
          type: 'CONVERSATION_SUBMITTED',
          timestamp: clockRef.current,
          text: `Selected ${activityName}`,
          selectedActionChip: type === 'took_a_moment' ? 'take_a_moment' : 'continue_later',
        });
      }
    },
    [dispatchEvent],
  );

  const respondToNotification = useCallback(
    (
      action: 'open' | 'dismiss',
      notificationId: string,
      opportunityId: string,
    ) => {
      void dispatchEvent({
        type: action === 'open' ? 'NOTIFICATION_OPENED' : 'NOTIFICATION_DISMISSED',
        timestamp: clockRef.current,
        notificationId,
        opportunityId,
      });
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
    },
    [dispatchEvent],
  );

  const updateConsent = useCallback(
    (partial: Partial<ConsentSettings>) => {
      void dispatchEvent({
        type: 'CONSENT_UPDATED',
        timestamp: clockRef.current,
        partial,
      });
    },
    [dispatchEvent],
  );

  const updatePreferences = useCallback(
    (partial: Partial<UserPreferences>) => {
      void dispatchEvent({
        type: 'PREFERENCE_UPDATED',
        timestamp: clockRef.current,
        partial,
      });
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
    },
    [dispatchEvent],
  );

  const analytics = computeProductAnalytics(simulation, clockIso);
  const strategyComparison = compareOrchestrationStrategies(simulation, clockIso);

  return {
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
  };
}
