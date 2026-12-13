// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnspokenMomentPanel } from '../src/components/UnspokenMomentPanel.tsx';
import { PlaygroundPage } from '../src/pages/PlaygroundPage.tsx';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('ATTUNE Phase 2 — Browser-Level Privacy Boundary (The Unspoken Moment)', () => {
  it('typing without submitting or clearing unsent text creates no conversation event, opportunity, network call, localStorage entry, or console log', () => {
    const onSubmitConversation = vi.fn();
    const onLogActivity = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const logSpy = vi.spyOn(console, 'log');
    const infoSpy = vi.spyOn(console, 'info');
    const warnSpy = vi.spyOn(console, 'warn');

    render(
      <UnspokenMomentPanel
        onSubmitConversation={onSubmitConversation}
        onLogActivity={onLogActivity}
      />,
    );

    const textarea = screen.getByLabelText('Conversation message input') as HTMLTextAreaElement;
    const secretDraft = 'PRIVATE_UNSENT_DRAFT_NEVER_PERSIST_9482';

    fireEvent.change(textarea, { target: { value: secretDraft } });

    expect(onSubmitConversation).not.toHaveBeenCalled();
    expect(onLogActivity).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(window.localStorage)).not.toContain(secretDraft);
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(secretDraft);
    expect(infoSpy.mock.calls.flat().join(' ')).not.toContain(secretDraft);
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain(secretDraft);

    // Clear Draft
    fireEvent.click(screen.getByRole('button', { name: 'Clear Draft' }));
    expect(textarea.value).toBe('');
    expect(onSubmitConversation).not.toHaveBeenCalled();
    expect(onLogActivity).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Draft cleared locally/i)).toBeInTheDocument();
  });

  it('requires explicit Submit Message before extraction and reloading does not restore cleared drafts', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const firstMount = render(<PlaygroundPage />);

    const textarea1 = screen.getByLabelText('Conversation message input') as HTMLTextAreaElement;
    const draft = 'Please remind me to journal tomorrow evening';
    fireEvent.change(textarea1, { target: { value: draft } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear Draft' }));

    // Simulate reload: unmount and mount fresh PlaygroundPage
    firstMount.unmount();
    render(<PlaygroundPage />);

    const textarea2 = screen.getByLabelText('Conversation message input') as HTMLTextAreaElement;
    expect(textarea2.value).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.queryByText(/Please remind me to journal tomorrow evening/i)).not.toBeInTheDocument();

    // Now explicitly submit a message and verify extraction runs
    fireEvent.change(textarea2, {
      target: { value: 'Could you remind me to journal tomorrow evening?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Message' }));
    expect(screen.getAllByText(/requested_reminder/i).length).toBeGreaterThanOrEqual(1);
  });

  it('low-pressure alternatives work independently without typing in chat input', () => {
    const onSubmitConversation = vi.fn();
    const onLogActivity = vi.fn();

    render(
      <UnspokenMomentPanel
        onSubmitConversation={onSubmitConversation}
        onLogActivity={onLogActivity}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Take a moment' }));
    expect(onLogActivity).toHaveBeenCalledWith('took_a_moment', 'take a moment');

    fireEvent.click(screen.getByRole('button', { name: 'Continue later' }));
    expect(onLogActivity).toHaveBeenCalledWith('continued_later', 'continue later');

    fireEvent.click(screen.getByRole('button', { name: 'Try a quiet activity' }));
    expect(onLogActivity).toHaveBeenCalledWith(
      'quiet_activity_used',
      'quiet breathing',
      undefined,
      'gentle_exercise',
    );

    fireEvent.click(screen.getByRole('button', { name: "Choose how I'm feeling" }));
    fireEvent.click(screen.getByRole('button', { name: 'Calm' }));
    expect(onSubmitConversation).toHaveBeenCalledWith(
      'Selected feeling check-in: Calm',
      expect.objectContaining({
        selectedActionChip: 'choose_feeling',
        selectedFeelingTag: 'calm',
      }),
    );
  });
});
