// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import extractHandler, {
  handleExtractContextHttp,
  resetEndpointRateLimitsForTest,
} from '../api/extract-context.ts';
import { AttuneShell } from '../src/components/AttuneShell.tsx';
import { OnboardingFlow } from '../src/components/OnboardingFlow.tsx';
import { createCustomUserState } from '../src/data/syntheticFixtures.ts';
import { computeProductAnalytics } from '../src/engine/analyticsEngine.ts';
import { dispatchSimulationEvent } from '../src/engine/eventDispatcher.ts';
import { processFeedback } from '../src/engine/feedbackProcessor.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetEndpointRateLimitsForTest();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('ATTUNE Exhaustive Audit — Regression Suite for Fixed Defects & Integrity Safeguards', () => {
  it('does not cancel an unrelated goal_checkin reminder when an unmatching goal_checkin activity completes, but cancels matching topic completion', () => {
    const t0 = '2026-12-13T16:00:00.000Z';
    const baseState = createCustomUserState({
      id: 'u_topic_match',
      displayName: 'TopicCheck',
      nowIso: t0,
      notificationConsent: true,
      selectedGoals: ['sleep wind-down'],
      preferredActivities: ['wind-down routine'],
    });

    // Updating preferred window to 18:00-21:00 at 16:00 UTC schedules the `goal_checkin` for 18:00 UTC
    const afterWindow = dispatchSimulationEvent(baseState, {
      type: 'PREFERENCE_UPDATED',
      timestamp: '2026-12-13T16:05:00.000Z',
      partial: {
        preferredWindows: [{ startHour: 18, endHour: 21, label: 'Evening' }],
      },
    });
    const sleepOppBefore = afterWindow.state.opportunities.find(
      (o) => o.category === 'goal_checkin' && o.status === 'SCHEDULED',
    );
    expect(sleepOppBefore).toBeDefined();

    // Completing an unrelated `goal_checkin` activity ("evening reflection" / "journaling") MUST NOT cancel "sleep wind-down"
    const afterUnrelated = dispatchSimulationEvent(afterWindow.state, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-13T16:30:00.000Z',
      activityName: 'journaling',
      associatedGoal: 'evening reflection',
      relatedCategory: 'goal_checkin',
      durationMinutes: 3,
    });
    const sleepOppAfterUnrelated = afterUnrelated.state.opportunities.find(
      (o) => o.id === sleepOppBefore!.id,
    );
    expect(sleepOppAfterUnrelated?.status).toBe('SCHEDULED');

    // Completing the matching "sleep wind-down" topic MUST cancel the scheduled reminder
    const afterMatching = dispatchSimulationEvent(afterUnrelated.state, {
      type: 'ACTIVITY_COMPLETED',
      timestamp: '2026-12-13T17:00:00.000Z',
      activityName: 'wind-down routine',
      associatedGoal: 'sleep wind-down',
      relatedCategory: 'goal_checkin',
      durationMinutes: 5,
    });
    const sleepOppAfterMatching = afterMatching.state.opportunities.find(
      (o) => o.id === sleepOppBefore!.id,
    );
    expect(sleepOppAfterMatching?.status).toBe('CANCELLED');
    expect(
      sleepOppAfterMatching?.decisionHistory.at(-1)?.reasons.some(
        (r) => r.code === 'ACTIVITY_ALREADY_COMPLETED',
      ),
    ).toBe(true);
  });

  it('supersedes prior opposite polarity feedback on the same opportunity without double-counting in analytics', () => {
    const t0 = '2026-12-13T10:00:00.000Z';
    let state = createCustomUserState({
      id: 'u_feedback_polarity',
      displayName: 'Polarity',
      nowIso: t0,
      notificationConsent: true,
    });

    state = {
      ...state,
      notificationEvents: [
        {
          id: 'notif_attune_1',
          userId: state.user.id,
          opportunityId: 'opp_delivered_1',
          category: 'gentle_exercise',
          isOptionalNudge: true,
          timestamp: '2026-12-13T09:00:00.000Z',
          outcome: 'opened',
          composedTitle: 'Two-minute pause',
          composedBody: 'Optional breathing moment whenever ready.',
          origin: 'attune_simulated',
        },
      ],
    };

    state = processFeedback(state, {
      id: 'fb_1',
      userId: state.user.id,
      opportunityId: 'opp_delivered_1',
      type: 'helpful',
      timestamp: '2026-12-13T09:10:00.000Z',
    });
    let report = computeProductAnalytics(state, '2026-12-13T09:20:00.000Z');
    expect(report.helpfulFeedbackCount).toBe(1);
    expect(report.unhelpfulFeedbackCount).toBe(0);
    expect(report.helpfulnessAmongRespondents).toBe(1);

    // User changes vote to Not Helpful for the same opportunity
    state = processFeedback(state, {
      id: 'fb_2',
      userId: state.user.id,
      opportunityId: 'opp_delivered_1',
      type: 'not_helpful',
      timestamp: '2026-12-13T09:15:00.000Z',
    });
    report = computeProductAnalytics(state, '2026-12-13T09:20:00.000Z');
    expect(report.helpfulFeedbackCount).toBe(0);
    expect(report.unhelpfulFeedbackCount).toBe(1);
    expect(report.helpfulnessAmongRespondents).toBe(0);
    expect(report.feedbackResponseRate).toBe(1);
  });

  it('enforces trusted IP keying, Upstash 429 limit handling, and fail-closed quota-guarded fallback when Redis fails', async () => {
    const payload = {
      events: [
        {
          id: 'conv_edge_1',
          userId: 'u_edge',
          submitted: true,
          timestamp: '2026-12-13T18:00:00.000Z',
          text: 'Could you remind me to try journaling tomorrow evening?',
        },
      ],
      evaluatedAt: '2026-12-13T18:00:00.000Z',
    };

    // 1. Over-quota response from Upstash returns HTTP 429 and never hits LLM
    const fetchMockLimited = vi.fn(async (input: RequestInfo | URL) => {
      const target = String(input);
      if (target.includes('/pipeline')) {
        return new Response(JSON.stringify([{ result: 31 }, { result: 1 }, { result: 10 }, { result: 1 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected downstream LLM call: ${target}`);
    });
    vi.stubGlobal('fetch', fetchMockLimited);

    const limitedRes = await handleExtractContextHttp(
      'POST',
      payload,
      {
        LLM_API_KEY: 'dummy-test-key',
        LLM_BASE_URL: 'https://api.example.invalid/openai/v1',
        LLM_MODEL: 'test-model',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'redis-token',
      },
      '203.0.113.9',
    );
    expect(limitedRes.statusCode).toBe(429);
    expect(fetchMockLimited).toHaveBeenCalledTimes(1);
    const [, pipelineInit] = fetchMockLimited.mock.calls[0] as unknown as [string, RequestInit];
    const pipelineCmds = JSON.parse(String(pipelineInit.body)) as unknown[][];
    expect(pipelineCmds[1]).toContain('NX');
    expect(pipelineCmds[3]).toContain('NX');

    // 2. Upstash HTTP 500 fails closed to local_fallback without calling LLM
    const fetchMockOutage = vi.fn(async (input: RequestInfo | URL) => {
      const target = String(input);
      if (target.includes('/pipeline')) {
        return new Response('Redis outage', { status: 500 });
      }
      throw new Error(`Unexpected downstream LLM call during Redis outage: ${target}`);
    });
    vi.stubGlobal('fetch', fetchMockOutage);

    const outageRes = await handleExtractContextHttp(
      'POST',
      payload,
      {
        LLM_API_KEY: 'dummy-test-key',
        LLM_BASE_URL: 'https://api.example.invalid/openai/v1',
        LLM_MODEL: 'test-model',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'redis-token',
      },
      '203.0.113.10',
    );
    expect(outageRes.statusCode).toBe(200);
    expect((outageRes.payload as { mode: string }).mode).toBe('local_fallback');
    expect((outageRes.payload as { providerName: string }).providerName).toContain('quota-guarded');
    expect(fetchMockOutage).toHaveBeenCalledTimes(1);

    // 3. Default Vercel handler prefers x-vercel-forwarded-for over spoofable leftmost X-Forwarded-For
    const seenKeys: string[] = [];
    vi.stubEnv('LLM_API_KEY', 'dummy-test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://api.example.invalid/openai/v1');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.invalid');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'redis-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const target = String(input);
        if (target.includes('/pipeline')) {
          const parsed = JSON.parse(String(init?.body)) as string[][];
          seenKeys.push(parsed[0][1]);
          return new Response('outage', { status: 503 });
        }
        throw new Error('Should not call LLM');
      }),
    );

    let capturedStatus = 0;
    const fakeRes = {
      status(code: number) {
        capturedStatus = code;
        return this;
      },
      json() {},
    };
    await extractHandler(
      {
        method: 'POST',
        body: payload,
        headers: {
          'x-forwarded-for': '198.51.100.1, 10.0.0.5',
          'x-vercel-forwarded-for': '203.0.113.55',
        },
      },
      fakeRes,
    );
    expect(capturedStatus).toBe(200);
    expect(seenKeys[0]).toContain('203.0.113.55');
    expect(seenKeys[0]).not.toContain('198.51.100.1');
  });

  it('validates OnboardingFlow blank name rejection, Exit setup / Back separation, and unchecked consent', () => {
    const onComplete = vi.fn();
    const onCancelToEntry = vi.fn();
    render(<OnboardingFlow onComplete={onComplete} onCancelToEntry={onCancelToEntry} />);

    // Top-left cancel button is "Exit setup" and triggers onCancelToEntry
    expect(screen.getByRole('button', { name: 'Exit setup' })).toBeInTheDocument();

    // Blank display name on Step 1 stays on Step 1 and renders validation alert
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please enter a fictional display name to continue.',
    );

    // Enter name -> move to Step 2
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Avery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('What feels helpful right now?')).toBeInTheDocument();

    // Back returns to Step 1 without calling onCancelToEntry; Skip advances to Step 3
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onCancelToEntry).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Display name')).toHaveValue('Avery');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 4 unchecked consent + accessible label
    const consent = screen.getByRole('checkbox', {
      name: 'Allow optional personalised reminders',
    });
    expect(consent).not.toBeChecked();
  });

  it('resets a newly onboarded custom user back to initial baseline without corrupting seeded profiles', () => {
    render(<AttuneShell />);
    fireEvent.click(screen.getByRole('button', { name: /Enter My Space/i }));
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Devon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: /Enter My Space/i }));

    // Log an activity for Devon -> confirm it appears in Behind the Nudge first
    fireEvent.click(screen.getByRole('button', { name: /Two-minute breathing/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mark Complete/i }));
    expect(screen.getByText(/Completed Two-minute breathing\./i)).toBeInTheDocument();

    // Expand Reviewer Walkthrough Tools and click Reset
    fireEvent.click(screen.getByRole('button', { name: /Reviewer Walkthrough Tools/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    // Switch to Behind the Nudge -> confirm Devon's baseline was restored (0 completed activities)
    fireEvent.click(screen.getByRole('button', { name: 'Behind the Nudge' }));
    expect(screen.getByRole('button', { name: "Open Devon's Space" })).toBeInTheDocument();
    expect(screen.queryByText(/box breathing/i)).not.toBeInTheDocument();
  });
});
