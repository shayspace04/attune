// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AttuneShell } from '../src/components/AttuneShell.tsx';
import { SmallWinsPanel } from '../src/components/myspace/SmallWinsPanel.tsx';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import {
  buildOpenThreadComparison,
  buildSmallWinsDemoState,
} from '../src/engine/dailyQuietComparison.ts';
import { dispatchSimulationEvent } from '../src/engine/eventDispatcher.ts';
import { composeNotification, validateNotificationCopy } from '../src/engine/nudgeComposer.ts';
import { extractOpenThreads, getRestartExplanation } from '../src/engine/openThread.ts';
import { LocalBaselineSemanticExtractor } from '../src/engine/semanticExtractor.ts';
import { runEvaluationCycle } from '../src/engine/simulationEngine.ts';
import type { SupportOpportunity } from '../src/types/models.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('ATTUNE Five Moments of Support — Unified Pipeline & Experience', () => {
  it('supports The Open Thread progress preservation, honest restart explanation, completion cancellation, and Let this go release', () => {
    const anchorIso = '2026-12-13T18:30:00.000Z';
    const createdIso = '2026-12-08T10:00:00.000Z';

    let state = createCustomUserState({
      id: 'u_open_thread_unit',
      displayName: 'Iris',
      nowIso: createdIso,
      selectedGoals: ['evening reflection'],
      preferredActivities: ['short reflection'],
      notificationConsent: true,
    });

    // Leave short reflection unfinished with saved remaining seconds
    state = dispatchSimulationEvent(state, {
      type: 'ACTIVITY_ABANDONED',
      timestamp: '2026-12-09T18:10:00.000Z',
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
      durationMinutes: 1,
      pausedRemainingSeconds: 115,
    }).state;

    // Without running evaluation after completion, extractOpenThreads exposes partial countdown
    const threads = extractOpenThreads(state, '2026-12-10T10:00:00.000Z');
    expect(threads).toHaveLength(1);
    expect(threads[0].canResumePartial).toBe(true);
    expect(threads[0].pausedRemainingSeconds).toBe(115);

    // Activities without saved step progress explain restarting honestly
    const gameRestart = getRestartExplanation('memory match', undefined);
    expect(gameRestart.canResumePartial).toBe(false);
    expect(gameRestart.restartExplanation).toContain('shuffled card deck');

    // Scheduled Open Thread opportunity waits at least 2h after pause and cancels when user clicks "Let this go"
    const beforeRelease = dispatchSimulationEvent(state, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-09T18:15:00.000Z',
      text: 'I want to continue that reflection later tonight.',
    }).state;
    const scheduledThreadOpp = beforeRelease.opportunities.find(
      (o) => o.category === 'open_thread' && o.status === 'SCHEDULED',
    );
    expect(scheduledThreadOpp).toBeDefined();

    // Release the thread cleanly before scheduled delivery -> cancels open_thread + removes open thread
    const released = dispatchSimulationEvent(beforeRelease, {
      type: 'ACTIVITY_THREAD_RELEASED',
      timestamp: '2026-12-09T18:25:00.000Z',
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
    }).state;
    expect(extractOpenThreads(released)).toHaveLength(0);
    const updatedThreadOpp = released.opportunities.find(
      (o) => o.id === scheduledThreadOpp!.id,
    );
    expect(updatedThreadOpp?.status).toBe('CANCELLED');

    // Equal 4-day inactivity comparison diverges dynamically between Iris and Dana
    const comparison = buildOpenThreadComparison(anchorIso);
    const iris = comparison.find((p) => p.profileId === 'iris')!;
    const dana = comparison.find((p) => p.profileId === 'dana')!;
    expect(iris.inactivityDays).toBe(dana.inactivityDays);
    expect(iris.runtimeState.opportunities.some((o) => o.category === 'open_thread' && o.status === 'DELIVERED')).toBe(true);
    expect(dana.runtimeState.notificationEvents.filter((n) => n.origin !== 'imported_history')).toHaveLength(0);
    expect(dana.decisionLabel).toMatch(/Withhold|Hold quietly|Cancel|Chose not to send|Did not send/i);
  });

  it('never fires Open Thread invitations from inactivity alone without continuity backing', () => {
    const base = createCustomUserState({
      id: 'u_inactivity_only',
      displayName: 'Samira',
      nowIso: '2026-12-01T10:00:00.000Z',
      selectedGoals: [],
      preferredActivities: [],
      notificationConsent: true,
    });

    // Unfinished activity with ZERO matching goal, ZERO prior helpful feedback, ZERO continue_thread_intent
    const abandoned = dispatchSimulationEvent(base, {
      type: 'ACTIVITY_ABANDONED',
      timestamp: '2026-12-02T10:00:00.000Z',
      activityName: 'short reflection',
      associatedGoal: 'unrelated topic',
      pausedRemainingSeconds: 90,
    }).state;

    // Even 8 days later during preferred window, Open Thread opportunity is NOT pushed without continuity evidence
    const evaluated = runEvaluationCycle(abandoned, '2026-12-10T18:30:00.000Z');
    expect(
      evaluated.opportunities.some(
        (o) =>
          o.category === 'open_thread' &&
          (o.status === 'DELIVERED' || o.status === 'SCHEDULED'),
      ),
    ).toBe(false);
  });

  it('extracts Small Wins progress only with clear evidence, rejects negation/mixed distress/routine tasks, and protects lock-screen privacy', () => {
    const extractor = new LocalBaselineSemanticExtractor();
    const now = '2026-12-13T18:00:00.000Z';

    const grounded = extractor.extract(
      [
        {
          id: 'ev_sw_1',
          userId: 'u_sw',
          submitted: true,
          timestamp: now,
          text: 'Small win today: I set a healthy boundary during a busy call and stayed steady.',
        },
      ],
      now,
    );
    const accomplishment = grounded.structuredSignals.find(
      (s) => s.signalType === 'reported_accomplishment',
    );
    expect(accomplishment).toBeDefined();
    expect(accomplishment?.requiresUserConfirmation).toBe(false);

    // Negated accomplishment should not generate affirmative small win
    const negated = extractor.extract(
      [
        {
          id: 'ev_sw_neg',
          userId: 'u_sw',
          submitted: true,
          timestamp: now,
          text: 'Nothing went well today, I am not proud of anything.',
        },
      ],
      now,
    );
    expect(
      negated.structuredSignals.some(
        (s) =>
          s.signalType === 'reported_accomplishment' &&
          s.negationOrContradictionStatus !== 'negated' &&
          !s.requiresUserConfirmation,
      ),
    ).toBe(false);

    // Mixed/distressed accomplishment requires confirmation rather than pushing immediately
    const mixed = extractor.extract(
      [
        {
          id: 'ev_sw_mix',
          userId: 'u_sw',
          submitted: true,
          timestamp: now,
          text: 'I finished the presentation but I feel exhausted and overwhelmed.',
        },
      ],
      now,
    );
    const mixedSig = mixed.structuredSignals.find((s) => s.signalType === 'reported_accomplishment');
    if (mixedSig) {
      expect(mixedSig.requiresUserConfirmation).toBe(true);
    }

    // Lock-screen composition for small_wins must NOT leak the accomplishment text
    const opp: SupportOpportunity = {
      id: 'opp_sw_priv',
      userId: 'u_sw',
      category: 'small_wins',
      supportingEventIds: ['ev_sw_1'],
      supportingSignalIds: ['sig_sw_1'],
      associatedGoal: 'I set a healthy boundary during a busy call',
      activityHint: 'set a healthy boundary',
      isOptionalNudge: true,
      createdAt: now,
      earliestEligibleAt: now,
      expiresAt: '2026-12-14T18:00:00.000Z',
      relevanceInputs: {
        goalAlignment: 0.75,
        explicitPreferenceAlignment: 0.85,
        evidenceRecency: 1,
        priorHelpfulness: 0.6,
        timingSuitability: 1,
        notificationFatigue: 0,
        contextUncertainty: 0.15,
      },
      relevanceScore: 0.78,
      status: 'DELIVERED',
      scheduledFor: now,
      decisionHistory: [],
    };
    const composed = composeNotification(opp);
    expect(composed.body.toLowerCase()).not.toContain('boundary');
    expect(composed.body.toLowerCase()).not.toContain('busy call');
    expect(
      validateNotificationCopy(composed.title, composed.body, [
        'Small win today: I set a healthy boundary during a busy call and stayed steady.',
      ]).valid,
    ).toBe(true);

    // Open Thread disallowed copy validation rejects guilt/pressure strings
    expect(
      validateNotificationCopy('We miss you', "You're falling behind — you haven't checked in for 5 days").valid,
    ).toBe(false);
  });

  it('arbitrates cross-moment competition through a single 1/day Attention Budget and computes Five Moments telemetry', () => {
    const anchorIso = '2026-12-13T18:30:00.000Z';
    const createdIso = '2026-12-10T10:00:00.000Z';

    let state = createCustomUserState({
      id: 'u_compete_moments',
      displayName: 'Devon',
      nowIso: createdIso,
      selectedGoals: ['evening reflection', 'light-hearted break'],
      preferredActivities: ['short reflection', 'tic-tac-toe'],
      notificationConsent: true,
    });

    // Same-day unfinished open thread + playful break + small win share 1/day budget
    state = dispatchSimulationEvent(state, {
      type: 'ACTIVITY_ABANDONED',
      timestamp: '2026-12-13T18:05:00.000Z',
      activityName: 'short reflection',
      associatedGoal: 'evening reflection',
      pausedRemainingSeconds: 95,
    }).state;
    state = dispatchSimulationEvent(state, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-13T18:15:00.000Z',
      text: 'Small win today: I handled a tense moment calmly, and maybe a quick game of tic-tac-toe too.',
    }).state;
    state = dispatchSimulationEvent(state, {
      type: 'TIME_ADVANCED',
      timestamp: anchorIso,
    }).state;

    const deliveredCount = state.notificationEvents.filter(
      (n) => n.origin !== 'imported_history' && n.outcome !== 'cancelled_before_delivery',
    ).length;
    expect(deliveredCount).toBeLessThanOrEqual(1);

    const analytics = computeProductAnalytics(state, anchorIso);
    expect(analytics.intentionalSilence.withheldTotal).toBeGreaterThanOrEqual(1);
    expect(analytics.unspokenMoment).toBeDefined();
    expect(analytics.openThread).toBeDefined();
    expect(analytics.smallWins).toBeDefined();

    // Verify Hannah Small Wins runtime state delivers cleanly
    const hannah = buildSmallWinsDemoState(anchorIso).runtimeState;
    expect(
      hannah.notificationEvents.some(
        (n) => n.category === 'small_wins' && n.origin !== 'imported_history',
      ),
    ).toBe(true);
  });

  it('keeps SmallWinsPanel notes local and supports You/Inbox/Activities UI integration across Five Moments', () => {
    let completed = false;
    let feedbackCalled = false;
    render(
      <SmallWinsPanel
        onCompleteSmallWin={() => {
          completed = true;
        }}
        onExitSmallWin={() => {}}
        onSubmitFeedback={() => {
          feedbackCalled = true;
        }}
      />,
    );

    const input = screen.getByLabelText(/optional private appreciation note/i);
    fireEvent.change(input, { target: { value: 'Secret local appreciation note' } });
    expect((input as HTMLTextAreaElement).value).toBe('Secret local appreciation note');

    fireEvent.click(screen.getByRole('button', { name: /Finish without writing/i }));
    expect(completed).toBe(true);
    expect(screen.getByRole('button', { name: /^Helpful$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Helpful$/i }));
    expect(feedbackCalled).toBe(true);

    // Full shell check: Open Thread + You category toggles + no Intentional Silence toggle
    cleanup();
    render(<AttuneShell />);
    fireEvent.click(screen.getByRole('button', { name: /Explore a Demo Journey/i }));
    fireEvent.click(screen.getByRole('button', { name: /3\. The Open Thread \(Iris\)/i }));

    // Home shows Open Thread card -> Inbox offers Continue & Let this go
    expect(screen.getByText(/Pick up where you left off/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Inbox/i })[0]);
    expect(screen.getByRole('button', { name: /^Continue$/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Let this go/i }).length).toBeGreaterThanOrEqual(1);

    // You preferences expose Open Thread & Small Wins categories, never Intentional Silence toggle
    fireEvent.click(screen.getAllByRole('button', { name: /^You$/i })[0]);
    expect(screen.getByRole('button', { name: /The Open Thread:/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Small Wins:/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Intentional Silence:/i })).not.toBeInTheDocument();
  });
});
