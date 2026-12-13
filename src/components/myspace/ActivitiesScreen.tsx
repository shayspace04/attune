import { useEffect, useState } from 'react';
import { CheckCircle2, Pause, Play, XCircle } from 'lucide-react';
import type {
  ActivityEventType,
  OpportunityCategory,
  SimulationState,
} from '../../types/models.ts';
import { BreathingOrbIllustration } from '../OrganicIllustrations.tsx';

interface ActivitiesScreenProps {
  simulation: SimulationState;
  highlightedActivityId: string | null;
  onClearHighlight: () => void;
  onLogActivity: (
    type: ActivityEventType,
    activityName: string,
    associatedGoal?: string,
    relatedCategory?: OpportunityCategory,
    durationMinutes?: number,
  ) => void;
}

interface ActivityTemplate {
  key: 'breathing' | 'reflection' | 'pause';
  title: string;
  activityName: string;
  durationSeconds: number;
  durationMinutes: number;
  associatedGoal: string;
  relatedCategory: OpportunityCategory;
  description: string;
  guidance: string;
  accent: string;
}

const ACTIVITIES: readonly ActivityTemplate[] = [
  {
    key: 'breathing',
    title: 'Two-minute breathing',
    activityName: 'box breathing',
    durationSeconds: 120,
    durationMinutes: 2,
    associatedGoal: 'sleep wind-down',
    relatedCategory: 'gentle_exercise',
    description: 'A slow, even breathing rhythm to help settle into the moment.',
    guidance: 'Inhale gently for 4 seconds, pause, and let your shoulders drop as you exhale.',
    accent: 'bg-[#EBF2EC] border-[#C6D8C9]',
  },
  {
    key: 'reflection',
    title: 'Short reflection',
    activityName: 'journaling',
    durationSeconds: 180,
    durationMinutes: 3,
    associatedGoal: 'evening reflection',
    relatedCategory: 'goal_checkin',
    description: 'One quiet question to notice what felt steady today.',
    guidance: 'What is one small thing from today you want to set down before resting?',
    accent: 'bg-[#F9EFE8] border-[#E8C9B5]',
  },
  {
    key: 'pause',
    title: 'Quiet pause',
    activityName: 'quiet pause',
    durationSeconds: 60,
    durationMinutes: 1,
    associatedGoal: 'stay calm',
    relatedCategory: 'reflection_prompt',
    description: 'One silent minute with zero questions and zero prompts.',
    guidance: 'Let your gaze rest away from the screen until the timer finishes, or leave anytime.',
    accent: 'bg-[#F3F1FA] border-[#DCD8EC]',
  },
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function mapHintToActivityKey(hint: string | null | undefined): ActivityTemplate['key'] | null {
  if (!hint) return null;
  const lower = hint.toLowerCase();
  if (lower.includes('journal') || lower.includes('reflect')) return 'reflection';
  if (lower.includes('pause') || lower.includes('ground') || lower.includes('quiet')) return 'pause';
  if (lower.includes('breath') || lower.includes('wind') || lower.includes('stretch')) return 'breathing';
  return 'breathing';
}

export function ActivitiesScreen({
  simulation,
  highlightedActivityId,
  onClearHighlight,
  onLogActivity,
}: ActivitiesScreenProps) {
  const [prevHighlight, setPrevHighlight] = useState<string | null>(highlightedActivityId);
  const initialMapped = mapHintToActivityKey(highlightedActivityId);
  const [activeKey, setActiveKey] = useState<ActivityTemplate['key'] | null>(initialMapped);
  const [isRunning, setIsRunning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const tpl = ACTIVITIES.find((a) => a.key === initialMapped);
    return tpl ? tpl.durationSeconds : 120;
  });
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [completionLockKey, setCompletionLockKey] = useState<string | null>(null);

  if (highlightedActivityId !== prevHighlight) {
    setPrevHighlight(highlightedActivityId);
    const mapped = mapHintToActivityKey(highlightedActivityId);
    if (mapped) {
      const tpl = ACTIVITIES.find((a) => a.key === mapped);
      setActiveKey(mapped);
      if (tpl) setRemainingSeconds(tpl.durationSeconds);
      setIsRunning(false);
      setCompletionLockKey(null);
    }
  }

  useEffect(() => {
    if (highlightedActivityId) {
      onClearHighlight();
    }
  }, [highlightedActivityId, onClearHighlight]);

  const activeTemplate = ACTIVITIES.find((a) => a.key === activeKey) ?? null;

  useEffect(() => {
    if (!isRunning || !activeTemplate) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          onLogActivity(
            'exercise_completed',
            activeTemplate.activityName,
            activeTemplate.associatedGoal,
            activeTemplate.relatedCategory,
            activeTemplate.durationMinutes,
          );
          setFeedbackBanner(`Completed ${activeTemplate.title}.`);
          setActiveKey(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, activeTemplate, onLogActivity, simulation.preferences.selectedGoals]);

  const handleStart = (tpl: ActivityTemplate) => {
    onClearHighlight();
    setCompletionLockKey(null);
    setFeedbackBanner(null);
    setActiveKey(tpl.key);
    setRemainingSeconds(tpl.durationSeconds);
    setIsRunning(true);
    onLogActivity(
      'exercise_started',
      tpl.activityName,
      tpl.associatedGoal,
    );
  };

  const handleComplete = (tpl: ActivityTemplate) => {
    if (completionLockKey === `${tpl.key}:${simulation.activityEvents.length}`) {
      return;
    }
    setCompletionLockKey(`${tpl.key}:${simulation.activityEvents.length}`);
    setIsRunning(false);
    setActiveKey(null);
    const hadScheduled = simulation.opportunities.some((o) => o.status === 'SCHEDULED');
    onLogActivity(
      'exercise_completed',
      tpl.activityName,
      tpl.associatedGoal,
      tpl.relatedCategory,
      tpl.durationMinutes,
    );
    setFeedbackBanner(
      hadScheduled
        ? `Completed ${tpl.title}. Any matching upcoming reminder has been revalidated.`
        : `Completed ${tpl.title}.`,
    );
  };

  const handleLeave = (tpl: ActivityTemplate) => {
    setIsRunning(false);
    setActiveKey(null);
    onLogActivity(
      'exercise_unfinished',
      tpl.activityName,
      tpl.associatedGoal,
      undefined,
      1,
    );
    setFeedbackBanner(`Paused ${tpl.title} for now—no pressure to finish.`);
  };

  const cancelledNotice = simulation.opportunities.some(
    (o) =>
      o.status === 'CANCELLED' &&
      o.decisionHistory.at(-1)?.reasons.some(
        (r) => r.code === 'ACTIVITY_ALREADY_COMPLETED',
      ),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-[#254A42]">Activities</h2>
        <p className="text-xs text-[#4D6C65]">
          Illustrative self-care activities. Completing an activity updates your space and cancels any unnecessary matching reminder.
        </p>
      </div>

      {feedbackBanner && (
        <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC] px-4 py-3 text-xs text-[#254A42] space-y-1">
          <div className="font-semibold">{feedbackBanner}</div>
          {cancelledNotice && (
            <div className="text-[#4D6C65]">
              ATTUNE cancelled the pending reminder since you&apos;ve already completed this activity.
            </div>
          )}
        </div>
      )}

      {/* Active Guided Activity Runner */}
      {activeTemplate && (
        <section className="rounded-3xl border border-[#C6D8C9] bg-[#FCFBF8] p-6 sm:p-8 shadow-xs flex flex-col items-center text-center space-y-5">
          <span className="rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-medium text-[#254A42]">
            {activeTemplate.title}
          </span>

          <BreathingOrbIllustration active={isRunning} />

          <div className="space-y-1.5 max-w-md">
            <div className="font-mono text-2xl font-semibold text-[#254A42]">
              {formatTimer(remainingSeconds)}
            </div>
            <p className="text-sm text-[#4D6C65]">{activeTemplate.guidance}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsRunning((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-4 py-2 text-xs font-medium text-[#254A42] hover:bg-[#F7F5EF]"
            >
              {isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause timer</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Resume timer</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleComplete(activeTemplate)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark Complete</span>
            </button>
            <button
              type="button"
              onClick={() => handleLeave(activeTemplate)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-4 py-2 text-xs font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Leave for now</span>
            </button>
          </div>
        </section>
      )}

      {/* Activity Cards Library */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {ACTIVITIES.map((tpl) => {
          const isSelected = activeKey === tpl.key;
          return (
            <div
              key={tpl.key}
              className={`rounded-3xl border p-5 flex flex-col justify-between space-y-4 ${tpl.accent} ${
                isSelected ? 'ring-2 ring-[#254A42]' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#4D6C65]">
                  <span>Prototype activity</span>
                  <span className="font-medium">{tpl.durationMinutes} min</span>
                </div>
                <h3 className="text-base font-semibold text-[#254A42]">{tpl.title}</h3>
                <p className="text-xs leading-relaxed text-[#4D6C65]">{tpl.description}</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleStart(tpl)}
                  className="rounded-xl bg-[#254A42] px-3.5 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
                >
                  Start {tpl.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleComplete(tpl)}
                  className="rounded-xl border border-[#CFC7B6] bg-white/85 px-3 py-2 text-xs font-medium text-[#254A42] hover:bg-white"
                >
                  Complete now
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
