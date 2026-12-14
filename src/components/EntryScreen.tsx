import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import { SCENARIO_LIBRARY } from '../data/scenarioLibrary.ts';
import { AttuneLogo } from './AttuneLogo.tsx';
import { EntryBotanicalIllustration } from './OrganicIllustrations.tsx';

interface EntryScreenProps {
  onStartOnboarding: () => void;
  onEnterMiraSpace: () => void;
  onExploreDemoJourney: (scenarioId?: string) => void;
}

export function EntryScreen({
  onStartOnboarding,
  onEnterMiraSpace,
  onExploreDemoJourney,
}: EntryScreenProps) {
  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#254A42] flex flex-col justify-between px-4 py-8 sm:px-8">
      <header className="mx-auto w-full max-w-4xl flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-sm font-bold tracking-wide text-[#254A42]">
          <AttuneLogo size={28} />
          <span>ATTUNE</span>
        </span>
        <span className="rounded-full border border-[#E4DFD3] bg-[#FCFBF8] px-3 py-1 text-[11px] font-medium text-[#4D6C65]">
          Independent prototype • Synthetic data
        </span>
      </header>

      <main className="mx-auto my-auto w-full max-w-3xl py-10">
        <div className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-8 sm:p-12 shadow-xs">
          <div className="flex flex-col-reverse items-center gap-8 md:flex-row md:justify-between">
            <div className="space-y-5 text-center md:text-left max-w-md">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-medium text-[#254A42]">
                <Sparkles className="h-3.5 w-3.5 text-[#527359]" aria-hidden="true" />
                <span>Gentle, consent-first support</span>
              </div>

              <div className="space-y-2">
                <h1 className="inline-flex items-center justify-center md:justify-start gap-2.5 text-3xl sm:text-4xl font-bold tracking-tight text-[#254A42]">
                  <AttuneLogo size={32} />
                  <span>ATTUNE</span>
                </h1>
                <p className="text-lg font-medium text-[#3C6259]">
                  Support that listens before it acts.
                </p>
              </div>

              <p className="text-sm leading-relaxed text-[#4D6C65]">
                A calm space to check in at your own pace—where reminders arrive only when they truly fit your moment.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center pt-1">
                <button
                  type="button"
                  onClick={onStartOnboarding}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#254A42] px-5 py-3 text-sm font-semibold text-[#F7F5EF] transition hover:bg-[#1B3832]"
                >
                  <span>Enter My Space</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onExploreDemoJourney(SCENARIO_LIBRARY[0].id)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D4CEC0] bg-[#F7F5EF] px-5 py-3 text-sm font-semibold text-[#254A42] transition hover:bg-[#EBF2EC]"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>Explore a Demo Journey</span>
                </button>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onEnterMiraSpace}
                  className="inline-flex items-center rounded-xl px-2 py-2 text-xs font-medium text-[#4D6C65] underline decoration-[#9CB9A3] underline-offset-4 hover:bg-[#EBF2EC] hover:text-[#254A42]"
                >
                  Or jump straight into Mira&apos;s existing space
                </button>
              </div>
            </div>

            <div className="shrink-0">
              <EntryBotanicalIllustration />
            </div>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-4xl text-center text-[11px] text-[#4D6C65]">
        Exploratory wellbeing prototype. Not a therapy tool, diagnosis service, or clinical replacement.
      </footer>
    </div>
  );
}
