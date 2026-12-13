import { useCallback, useState } from 'react';
import { createCustomUserState, SYNTHETIC_FIXTURES } from '../data/syntheticFixtures.ts';
import { RemoteApiSemanticExtractor } from '../engine/remoteSemanticExtractor.ts';
import {
  applyUserFeedback,
  recordActivityEvent,
  runDeliveryRevalidation,
  runEvaluationCycle,
  runEvaluationCycleAsync,
  submitConversationEvent,
  updateUserConsent,
  updateUserPreferences,
  updateUserTimezone,
} from '../engine/simulationEngine.ts';
import type {
  ActivityEventType,
  ConsentSettings,
  ConversationEvent,
  FeedbackType,
  OpportunityCategory,
  SimulationState,
  UserPreferences,
} from '../types/models.ts';
import { addHoursIso } from '../utils/time.ts';

const INITIAL_CLOCK = '2026-12-13T18:30:00.000Z';
const remoteExtractor = new RemoteApiSemanticExtractor();

export function useSimulationStore() {
  const [simulatedClock, setSimulatedClock] = useState<string>(INITIAL_CLOCK);
  const [useServerLlm, setUseServerLlm] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [state, setState] = useState<SimulationState>(() =>
    runEvaluationCycle(SYNTHETIC_FIXTURES[0], INITIAL_CLOCK),
  );

  const evaluateState = useCallback(
    async (nextState: SimulationState, clockIso: string, deliverImmediate = true) => {
      if (!useServerLlm) {
        setState(runEvaluationCycle(nextState, clockIso, { deliverImmediate }));
        return;
      }
      setIsEvaluating(true);
      try {
        const result = await runEvaluationCycleAsync(nextState, clockIso, remoteExtractor, {
          deliverImmediate,
        });
        setState(result);
      } finally {
        setIsEvaluating(false);
      }
    },
    [useServerLlm],
  );

  const loadPreset = useCallback(
    (fixtureIndex: number) => {
      const fixture = SYNTHETIC_FIXTURES[fixtureIndex] ?? SYNTHETIC_FIXTURES[0];
      void evaluateState(fixture, simulatedClock);
    },
    [evaluateState, simulatedClock],
  );

  const createNewUser = useCallback(
    (displayName: string, goal: string, activity: string, timezone = 'UTC') => {
      const id = `usr_${Date.now().toString(36)}`;
      const fresh = createCustomUserState({
        id,
        displayName: displayName.trim() || 'Custom User',
        nowIso: simulatedClock,
        selectedGoals: goal.trim() ? [goal.trim()] : [],
        preferredActivities: activity.trim() ? [activity.trim()] : [],
      });
      fresh.user.timezone = timezone;
      void evaluateState(fresh, simulatedClock);
    },
    [evaluateState, simulatedClock],
  );

  const evaluateNow = useCallback(
    (deliverImmediate = true) => {
      void evaluateState(state, simulatedClock, deliverImmediate);
    },
    [evaluateState, simulatedClock, state],
  );

  const revalidateNow = useCallback(() => {
    setState((prev) => runDeliveryRevalidation(prev, simulatedClock));
  }, [simulatedClock]);

  const advanceClockHours = useCallback((hours: number) => {
    setSimulatedClock((prevClock) => {
      const nextClock = addHoursIso(prevClock, hours);
      setState((prevState) => runDeliveryRevalidation(prevState, nextClock));
      return nextClock;
    });
  }, []);

  const setClockIso = useCallback((iso: string) => {
    if (Number.isNaN(Date.parse(iso))) {
      return;
    }
    setSimulatedClock(iso);
  }, []);

  const submitMessage = useCallback(
    (
      text: string,
      options?: Pick<
        ConversationEvent,
        'selectedActionChip' | 'selectedFeelingTag' | 'requestedReminderCategory' | 'requestedReminderDelayHours'
      >,
    ) => {
      const event: ConversationEvent = {
        id: `conv_${Date.now().toString(36)}_${state.conversationEvents.length}`,
        userId: state.user.id,
        submitted: true,
        timestamp: simulatedClock,
        text,
        ...options,
      };
      const withEvent = submitConversationEvent(state, event);
      void evaluateState(withEvent, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  const logActivity = useCallback(
    (
      type: ActivityEventType,
      activityName: string,
      associatedGoal?: string,
      relatedCategory?: OpportunityCategory,
    ) => {
      const withAct = recordActivityEvent(state, {
        id: `act_${Date.now().toString(36)}_${state.activityEvents.length}`,
        userId: state.user.id,
        type,
        timestamp: simulatedClock,
        activityName,
        associatedGoal,
        relatedCategory,
      });
      void evaluateState(withAct, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  const sendFeedback = useCallback(
    (
      type: FeedbackType,
      opportunityId?: string,
      category?: OpportunityCategory,
    ) => {
      const updated = applyUserFeedback(state, {
        id: `fb_${Date.now().toString(36)}_${state.feedbackEvents.length}`,
        userId: state.user.id,
        timestamp: simulatedClock,
        type,
        opportunityId,
        category,
      });
      void evaluateState(updated, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  const patchConsent = useCallback(
    (partial: Partial<ConsentSettings>) => {
      const updated = updateUserConsent(state, partial, simulatedClock);
      void evaluateState(updated, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  const patchPreferences = useCallback(
    (partial: Partial<UserPreferences>) => {
      const updated = updateUserPreferences(state, partial);
      void evaluateState(updated, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  const setUserTimezone = useCallback(
    (timezone: string) => {
      const updated = updateUserTimezone(state, timezone);
      void evaluateState(updated, simulatedClock);
    },
    [evaluateState, simulatedClock, state],
  );

  return {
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
    setClockIso,
    submitMessage,
    logActivity,
    sendFeedback,
    patchConsent,
    patchPreferences,
    setUserTimezone,
  };
}
