import { useCallback, useState } from 'react';
import { createCustomUserState, SYNTHETIC_FIXTURES } from '../data/syntheticFixtures.ts';
import {
  applyUserFeedback,
  recordActivityEvent,
  runDeliveryRevalidation,
  runEvaluationCycle,
  submitConversationEvent,
  updateUserConsent,
  updateUserPreferences,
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

export function useSimulationStore() {
  const [simulatedClock, setSimulatedClock] = useState<string>(INITIAL_CLOCK);
  const [state, setState] = useState<SimulationState>(() =>
    runEvaluationCycle(SYNTHETIC_FIXTURES[0], INITIAL_CLOCK),
  );

  const loadPreset = useCallback((fixtureIndex: number) => {
    const fixture = SYNTHETIC_FIXTURES[fixtureIndex] ?? SYNTHETIC_FIXTURES[0];
    setState(runEvaluationCycle(fixture, simulatedClock));
  }, [simulatedClock]);

  const createNewUser = useCallback((displayName: string, goal: string, activity: string) => {
    const id = `usr_${Date.now().toString(36)}`;
    const fresh = createCustomUserState({
      id,
      displayName: displayName.trim() || 'Custom User',
      nowIso: simulatedClock,
      selectedGoals: goal.trim() ? [goal.trim()] : [],
      preferredActivities: activity.trim() ? [activity.trim()] : [],
    });
    setState(runEvaluationCycle(fresh, simulatedClock));
  }, [simulatedClock]);

  const evaluateNow = useCallback((deliverImmediate = true) => {
    setState((prev) =>
      runEvaluationCycle(prev, simulatedClock, { deliverImmediate }),
    );
  }, [simulatedClock]);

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
      setState((prev) => {
        const event: ConversationEvent = {
          id: `conv_${Date.now().toString(36)}_${prev.conversationEvents.length}`,
          userId: prev.user.id,
          submitted: true,
          timestamp: simulatedClock,
          text,
          ...options,
        };
        const withEvent = submitConversationEvent(prev, event);
        return runEvaluationCycle(withEvent, simulatedClock);
      });
    },
    [simulatedClock],
  );

  const logActivity = useCallback(
    (
      type: ActivityEventType,
      activityName: string,
      associatedGoal?: string,
      relatedCategory?: OpportunityCategory,
    ) => {
      setState((prev) => {
        const withAct = recordActivityEvent(prev, {
          id: `act_${Date.now().toString(36)}_${prev.activityEvents.length}`,
          userId: prev.user.id,
          type,
          timestamp: simulatedClock,
          activityName,
          associatedGoal,
          relatedCategory,
        });
        return runEvaluationCycle(withAct, simulatedClock);
      });
    },
    [simulatedClock],
  );

  const sendFeedback = useCallback(
    (
      type: FeedbackType,
      opportunityId?: string,
      category?: OpportunityCategory,
    ) => {
      setState((prev) => {
        const updated = applyUserFeedback(prev, {
          id: `fb_${Date.now().toString(36)}_${prev.feedbackEvents.length}`,
          userId: prev.user.id,
          timestamp: simulatedClock,
          type,
          opportunityId,
          category,
        });
        return runEvaluationCycle(updated, simulatedClock);
      });
    },
    [simulatedClock],
  );

  const patchConsent = useCallback(
    (partial: Partial<ConsentSettings>) => {
      setState((prev) => {
        const updated = updateUserConsent(prev, partial, simulatedClock);
        return runEvaluationCycle(updated, simulatedClock);
      });
    },
    [simulatedClock],
  );

  const patchPreferences = useCallback(
    (partial: Partial<UserPreferences>) => {
      setState((prev) => {
        const updated = updateUserPreferences(prev, partial);
        return runEvaluationCycle(updated, simulatedClock);
      });
    },
    [simulatedClock],
  );

  return {
    state,
    simulatedClock,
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
  };
}
