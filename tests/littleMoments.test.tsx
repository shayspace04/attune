// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AttuneShell } from '../src/components/AttuneShell.tsx';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import { buildLittleMomentsComparison } from '../src/engine/dailyQuietComparison.ts';
import { dispatchSimulationEvent } from '../src/engine/eventDispatcher.ts';
import {
  checkTicTacToeWinner,
  chooseDeterministicBotMove,
  createInitialMemoryMatchState,
  createInitialTicTacToeState,
  flipMemoryCard,
  playTicTacToeRoundTurn,
  resolveMemoryMismatch,
} from '../src/engine/littleMomentsGames.ts';
import { composeNotification, validateNotificationCopy } from '../src/engine/nudgeComposer.ts';
import { LocalBaselineSemanticExtractor } from '../src/engine/semanticExtractor.ts';
import { runEvaluationCycle } from '../src/engine/simulationEngine.ts';
import type { SupportOpportunity } from '../src/types/models.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('ATTUNE Little Moments — Games, Context Intelligence, Policy & Telemetry', () => {
  it('runs deterministic Tic-Tac-Toe opponent win/block/draw rules without predetermined outcomes', () => {
    // Bot takes winning line immediately
    const botWinBoard = ['O', 'O', null, 'X', 'X', null, null, null, null] as const;
    expect(chooseDeterministicBotMove([...botWinBoard])).toBe(2);

    // Bot blocks player immediate win when bot cannot win
    const blockBoard = ['X', 'X', null, 'O', null, null, null, null, null] as const;
    expect(chooseDeterministicBotMove([...blockBoard])).toBe(2);

    // Winner & draw detection
    expect(checkTicTacToeWinner(['X', 'X', 'X', 'O', 'O', null, null, null, null]).winner).toBe('X');
    expect(checkTicTacToeWinner(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']).winner).toBe('draw');

    // Interactive turns ignore occupied cells & progress cleanly
    let state = createInitialTicTacToeState();
    state = playTicTacToeRoundTurn(state, 0); // X at 0 -> deterministic O takes center 4
    expect(state.board[0]).toBe('X');
    expect(state.board[4]).toBe('O');
    const unchanged = playTicTacToeRoundTurn(state, 0);
    expect(unchanged).toEqual(state);
  });

  it('shuffles Memory Match 6-pair deck cleanly, resolves mismatches, and finishes on 6 matches', () => {
    let seed = 1;
    const detRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let state = createInitialMemoryMatchState(detRand);
    expect(state.cards).toHaveLength(12);
    expect(new Set(state.cards.map((c) => c.symbolId)).size).toBe(6);

    // Find a mismatch pair and a matching pair deterministically
    const idx0 = 0;
    const sym0 = state.cards[0].symbolId;
    const matchIdx = state.cards.findIndex((c, i) => i !== 0 && c.symbolId === sym0);
    expect(matchIdx).toBeGreaterThan(0);
    const mismatchIdx = state.cards.findIndex((c) => c.symbolId !== sym0);

    // Flipping mismatch keeps mismatchPending true until resolved or next click
    state = flipMemoryCard(state, idx0);
    state = flipMemoryCard(state, mismatchIdx);
    expect(state.mismatchPending).toBe(true);
    expect(state.matchedIndices).toHaveLength(0);
    state = resolveMemoryMismatch(state);
    expect(state.flippedIndices).toHaveLength(0);

    // Complete all 6 pairs cleanly
    const bySymbol = new Map<string, number[]>();
    state.cards.forEach((c, i) => {
      const arr = bySymbol.get(c.symbolId) ?? [];
      arr.push(i);
      bySymbol.set(c.symbolId, arr);
    });
    for (const [a, b] of bySymbol.values()) {
      state = flipMemoryCard(state, a);
      state = flipMemoryCard(state, b);
    }
    expect(state.completed).toBe(true);
    expect(state.matchedIndices).toHaveLength(12);
  });

  it('extracts playful break intents accurately while refusing loneliness/boredom distress or unconsented nudges', () => {
    const extractor = new LocalBaselineSemanticExtractor();
    const now = '2026-12-13T15:00:00.000Z';

    const playPref = extractor.extract(
      [
        {
          id: 'ev_play_1',
          userId: 'u_lm',
          submitted: true,
          timestamp: now,
          text: "I don't feel like talking—I prefer a playful break with tic-tac-toe.",
        },
      ],
      now,
    );
    expect(playPref.structuredSignals.some((s) => s.signalType === 'preferred_activity')).toBe(true);
    expect(playPref.items.some((i) => i.suggestedOpportunityCategory === 'little_moments')).toBe(true);

    const passiveInterest = extractor.extract(
      [
        {
          id: 'ev_play_passive',
          userId: 'u_lm',
          submitted: true,
          timestamp: now,
          text: 'I enjoy memory match.',
        },
      ],
      now,
    );
    expect(passiveInterest.structuredSignals[0]?.signalType).toBe('activity_interest');
    expect(passiveInterest.structuredSignals[0]?.requiresUserConfirmation).toBe(true);

    // Boredom or silence alone NEVER emits safety_sensitive_context or little_moments opportunities
    const boredom = extractor.extract(
      [
        {
          id: 'ev_bored',
          userId: 'u_lm',
          submitted: true,
          timestamp: now,
          text: 'Just feeling a bit bored right now.',
        },
      ],
      now,
    );
    expect(boredom.structuredSignals.some((s) => s.signalType === 'safety_sensitive_context')).toBe(false);

    // Unconsented user who asks for playful break gets NO notification delivered/scheduled
    const noConsentBase = createCustomUserState({
      id: 'u_lm_noconsent',
      displayName: 'NoConsent',
      nowIso: now,
      notificationConsent: false,
      preferredActivities: ['tic-tac-toe'],
    });
    const cycleNoConsent = runEvaluationCycle(noConsentBase, now);
    expect(cycleNoConsent.notificationEvents).toHaveLength(0);
    expect(cycleNoConsent.opportunities.every((o) => o.status !== 'SCHEDULED' && o.status !== 'DELIVERED')).toBe(true);
  });

  it('enforces copy safety rules, pre-delivery cancellation on game finish, and never auto-schedules another game', () => {
    const t0 = '2026-12-13T16:00:00.000Z';

    // Copy safety bans loneliness & missed-you phrases
    expect(validateNotificationCopy('Missing you', 'You seem lonely today').valid).toBe(false);
    expect(validateNotificationCopy('Check in', "You haven't spoken to me in days.").valid).toBe(false);

    const sampleOpp: SupportOpportunity = {
      id: 'opp_play_copy',
      userId: 'u1',
      category: 'little_moments',
      isOptionalNudge: true,
      supportingEventIds: ['c1'],
      supportingSignalIds: ['s1'],
      associatedGoal: 'light-hearted break',
      activityHint: 'tic-tac-toe',
      createdAt: t0,
      earliestEligibleAt: t0,
      expiresAt: '2026-12-14T16:00:00.000Z',
      relevanceInputs: {
        goalAlignment: 0.9,
        explicitPreferenceAlignment: 0.9,
        evidenceRecency: 0.9,
        priorHelpfulness: 0.5,
        timingSuitability: 0.9,
        notificationFatigue: 0,
        contextUncertainty: 0.1,
      },
      relevanceScore: 0.85,
      status: 'VALIDATED',
      scheduledFor: null,
      decisionHistory: [],
    };
    expect(composeNotification(sampleOpp).body).toContain('tic-tac-toe');
    expect(composeNotification({ ...sampleOpp, activityHint: 'memory match' }).body).toContain('memory game');

    // Scheduled game invite is cancelled cleanly if user finishes that game early, without auto-scheduling another
    let state = createCustomUserState({
      id: 'u_cancel_play',
      displayName: 'Riley',
      nowIso: t0,
      notificationConsent: true,
      preferredActivities: ['tic-tac-toe'],
    });
    state.preferences.preferredWindows = [{ startHour: 18, endHour: 21, label: 'Evening' }];

    const scheduled = dispatchSimulationEvent(state, {
      type: 'CONVERSATION_SUBMITTED',
      timestamp: '2026-12-13T16:05:00.000Z',
      text: "I don't feel like talking—I prefer a playful break with tic-tac-toe.",
    });
    const pendingOpp = scheduled.state.opportunities.find(
      (o) => o.category === 'little_moments' && o.status === 'SCHEDULED',
    );
    expect(pendingOpp).toBeDefined();

    // Completing Short reflection (unrelated) does NOT cancel Tic-Tac-Toe invite
    const afterUnrelated = dispatchSimulationEvent(scheduled.state, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-13T16:15:00.000Z',
      activityName: 'journaling',
      associatedGoal: 'evening reflection',
      relatedCategory: 'goal_checkin',
      durationMinutes: 3,
    });
    expect(afterUnrelated.state.opportunities.find((o) => o.id === pendingOpp!.id)?.status).toBe('SCHEDULED');

    // Completing Tic-Tac-Toe cancels pending invite AND creates 0 follow-up game invitations
    const afterGameDone = dispatchSimulationEvent(afterUnrelated.state, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-13T16:30:00.000Z',
      activityName: 'tic-tac-toe',
      associatedGoal: 'light-hearted break',
      relatedCategory: 'little_moments',
      durationMinutes: 1,
    });
    expect(afterGameDone.state.opportunities.find((o) => o.id === pendingOpp!.id)?.status).toBe('CANCELLED');

    const activeLittleMomentsAfter = afterGameDone.state.opportunities.filter(
      (o) => o.category === 'little_moments' && (o.status === 'SCHEDULED' || o.status === 'DELIVERED'),
    );
    expect(activeLittleMomentsAfter).toHaveLength(0);
    expect(computeProductAnalytics(afterGameDone.state, '2026-12-13T16:35:00.000Z').littleMoments.gamesCompleted).toBe(1);
  });

  it('diverges cleanly between two same-cadence users (Theo vs Sam) and supports full UI deep-link & feedback flow', () => {
    const anchor = '2026-12-13T15:00:00.000Z';
    const [theo, sam] = buildLittleMomentsComparison(anchor);
    expect(theo.engagementSummary).toBe(sam.engagementSummary);
    expect(theo.runtimeState.notificationEvents.some((n) => n.category === 'little_moments')).toBe(true);
    expect(sam.runtimeState.notificationEvents.some((n) => n.category === 'little_moments')).toBe(false);
    expect(sam.finalDecision).not.toBe('Sent notification');

    // Full React walkthrough: open Behind the Nudge -> Insights -> Open Theo's Space -> Inbox -> Let's play -> Tic-Tac-Toe -> Play move + Finish -> Feedback -> You opt-out
    render(<AttuneShell />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore a Demo Journey' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);
    fireEvent.click(screen.getByRole('button', { name: "Open Theo's Space" }));

    // Theo Inbox should have Little Moments invitation with "Let's play"
    fireEvent.click(screen.getAllByRole('button', { name: /Inbox/i })[0]);
    expect(screen.getByRole('button', { name: "Let's play" })).toBeInTheDocument();

    // Deep-link into Tic-Tac-Toe and play a real move
    fireEvent.click(screen.getByRole('button', { name: "Let's play" }));
    expect(screen.getByLabelText('Tic-Tac-Toe interactive game')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Row 1 Column 1, empty' }));
    expect(screen.getByRole('button', { name: 'Row 1 Column 1: X' })).toBeInTheDocument();

    // Complete Tic-Tac-Toe round & send optional feedback
    fireEvent.click(screen.getByRole('button', { name: 'Mark Complete' }));
    fireEvent.click(screen.getByRole('button', { name: 'I enjoyed this' }));

    // Disable Little Moments category in You preferences
    fireEvent.click(screen.getAllByRole('button', { name: 'You' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Little Moments: On/i }));
    expect(screen.getByRole('button', { name: /Little Moments: Off/i })).toBeInTheDocument();

    // Verify Insights Telemetry reflects Theo's play events & category opt-out cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Behind the Nudge' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);
    expect(screen.getByText('Little Moments Telemetry')).toBeInTheDocument();
    expect(screen.getByText(/category opted out/i)).toBeInTheDocument();
  });
});
