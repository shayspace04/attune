// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AttuneShell } from '../src/components/AttuneShell.tsx';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('ATTUNE Product Redesign — Onboarding, Mode Sync & Privacy Regression', () => {
  it('opens on ATTUNE Entry screen, enforces unchecked consent on Onboarding Step 4, and syncs My Space with Behind the Nudge', () => {
    render(<AttuneShell />);

    expect(screen.getByRole('heading', { name: 'ATTUNE' })).toBeInTheDocument();
    expect(screen.getByText('Support that listens before it acts.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter My Space/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explore a Demo Journey/i })).toBeInTheDocument();

    // Start onboarding
    fireEvent.click(screen.getByRole('button', { name: /Enter My Space/i }));
    const nameInput = screen.getByLabelText(/Display name/i);
    fireEvent.change(nameInput, { target: { value: 'Kiran' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 2: skip optional interests cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));

    // Step 3: continue default windows
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 4: Consent MUST NOT be preselected
    const consentCheckbox = screen.getByRole('checkbox');
    expect(consentCheckbox).not.toBeChecked();
    fireEvent.click(consentCheckbox);
    expect(consentCheckbox).toBeChecked();

    // Enter custom user's My Space
    fireEvent.click(screen.getByRole('button', { name: /Enter My Space/i }));
    expect(screen.getByRole('heading', { name: /Kiran/i })).toBeInTheDocument();

    // Verify zero pre-invented recommendations in neutral empty state
    expect(screen.getByText(/Nothing scheduled right now/i)).toBeInTheDocument();

    // Complete an activity in My Space -> check Behind the Nudge updates immediately
    fireEvent.click(screen.getByRole('button', { name: /Two-minute breathing/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mark Complete/i }));

    fireEvent.click(screen.getByRole('button', { name: /Behind the Nudge/i }));
    expect(screen.getByRole('button', { name: "Open Kiran's Space" })).toBeInTheDocument();
    expect(screen.getByText(/box breathing/i)).toBeInTheDocument();
  });

  it('keeps Unspoken Moment draft strictly transient in TalkScreen with zero pop-up or leakage on Clear Draft', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const logSpy = vi.spyOn(console, 'log');
    const infoSpy = vi.spyOn(console, 'info');

    render(<AttuneShell />);
    // Jump into Mira's space -> Talk
    fireEvent.click(screen.getByRole('button', { name: /jump straight into Mira/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Talk' })[0]);

    const secretDraft = 'TRANSIENT_REDESIGN_SECRET_44901';
    const composer = screen.getByLabelText('Conversation message input');
    fireEvent.change(composer, { target: { value: secretDraft } });

    expect(fetchSpy).not.toHaveBeenCalled();

    // Clear draft -> must reset silently with ZERO pop-up/toast notification
    fireEvent.click(screen.getByRole('button', { name: 'Clear Draft' }));
    expect((composer as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByText(/Draft cleared/i)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    const stored = JSON.stringify(window.localStorage);
    expect(stored).not.toContain(secretDraft);

    const logged = [...logSpy.mock.calls, ...infoSpy.mock.calls]
      .flat()
      .map(String)
      .join(' ');
    expect(logged).not.toContain(secretDraft);

    // Low-pressure choice works without typing anything
    fireEvent.click(screen.getByRole('button', { name: "I don't know what to say" }));
    expect(screen.getByText(/You never have to find the right words/i)).toBeInTheDocument();
  });
});
