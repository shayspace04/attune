import { ArrowRight, Bell, MessageCircle, Wind } from 'lucide-react';
import type { MySpaceTab } from '../../store/useAttuneStore.ts';
import type { SimulationState } from '../../types/models.ts';
import {
  formatLocalDateTime,
  getLocalGreeting,
  humanCategoryLabel,
} from '../../utils/humanLabels.ts';
import { CalmHorizonIllustration } from '../OrganicIllustrations.tsx';

interface HomeScreenProps {
  simulation: SimulationState;
  clockIso: string;
  onNavigateTab: (tab: MySpaceTab) => void;
  onOpenActivity: (activityKey: string) => void;
}

const FEATURED_ACTIVITIES = [
  {
    key: 'breathing',
    title: 'Two-minute breathing',
    subtitle: 'Slow inhale & exhale pace',
    duration: '2 min',
    tint: 'bg-[#EBF2EC] border-[#C9DEC9]',
  },
  {
    key: 'reflection',
    title: 'Short reflection',
    subtitle: 'One gentle prompt, no pressure',
    duration: '3 min',
    tint: 'bg-[#F9EFE8] border-[#E8C9B5]',
  },
  {
    key: 'pause',
    title: 'Quiet pause',
    subtitle: 'Just step away from screens',
    duration: '1 min',
    tint: 'bg-[#F3F1FA] border-[#DCD8EC]',
  },
] as const;

export function HomeScreen({
  simulation,
  clockIso,
  onNavigateTab,
  onOpenActivity,
}: HomeScreenProps) {
  const tz = simulation.user.timezone;
  const greeting = getLocalGreeting(clockIso, tz, simulation.user.displayName);

  const upcomingScheduled = simulation.opportunities.filter(
    (o) => o.status === 'SCHEDULED',
  );
  const deliveredNotifs = simulation.notificationEvents.filter(
    (n) => n.origin !== 'imported_history' && n.outcome !== 'cancelled_before_delivery',
  );
  const unreadCount = deliveredNotifs.filter((n) => n.outcome === 'delivered').length;

  const latestCompleted = [...simulation.activityEvents]
    .filter((a) => a.type === 'exercise_completed' || a.type === 'quiet_activity_used')
    .at(-1);

  return (
    <div className="space-y-6">
      {/* Warm Greeting + Primary Talk CTA */}
      <section className="rounded-3xl border border-[#E4DFD3] bg-[#FCFBF8] p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-lg">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#254A42]">
              {greeting}
            </h2>
            <p className="text-sm text-[#4D6C65] leading-relaxed">
              Take things at your own pace today. Share a thought whenever you feel like it, or try a brief quiet activity.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('talk')}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#254A42] px-5 py-2.5 text-sm font-semibold text-[#F7F5EF] transition hover:bg-[#1B3832]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Start a conversation</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('inbox')}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#D4CEC0] bg-white px-4 py-2.5 text-sm font-medium text-[#254A42] transition hover:bg-[#EBF2EC]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>
                  Inbox {unreadCount > 0 ? `(${unreadCount} new)` : ''}
                </span>
              </button>
            </div>
          </div>

          <div className="hidden sm:block shrink-0">
            <CalmHorizonIllustration />
          </div>
        </div>
      </section>

      {/* Gentle Self-Care Activities */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#254A42]">
            Short moments for yourself
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenActivity('tic-tac-toe')}
              className="rounded-full border border-[#DCD8EC] bg-[#F3F1FA] px-2.5 py-1 text-[11px] font-medium text-[#254A42] hover:bg-[#EAE6F6]"
            >
              Little Moments (quick play)
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('activities')}
              className="inline-flex items-center gap-1 py-1 text-xs font-medium text-[#4D6C65] hover:text-[#254A42]"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {FEATURED_ACTIVITIES.map((act) => (
            <button
              key={act.key}
              type="button"
              onClick={() => onOpenActivity(act.key)}
              className={`rounded-2xl border p-4 text-left transition hover:shadow-xs ${act.tint}`}
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#4D6C65]">
                <Wind className="h-3.5 w-3.5 text-[#254A42]" aria-hidden="true" />
                <span>{act.duration}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#254A42]">
                {act.title}
              </div>
              <div className="mt-0.5 text-xs text-[#4D6C65]">{act.subtitle}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Upcoming Reminders & Recent Activity (Calm, zero scores/jargon) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#254A42]">Upcoming reminders</h3>
            {upcomingScheduled.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('inbox')}
                className="text-xs font-medium text-[#4D6C65] hover:text-[#254A42]"
              >
                Manage
              </button>
            )}
          </div>

          {upcomingScheduled.length > 0 ? (
            <div className="space-y-2">
              {upcomingScheduled.slice(0, 2).map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => onNavigateTab('inbox')}
                  className="w-full text-left rounded-xl border border-[#E4DFD3] bg-white p-3 text-xs space-y-0.5 transition hover:border-[#9CB9A3] hover:bg-[#F7F5EF]"
                >
                  <div className="font-semibold text-[#254A42]">
                    {humanCategoryLabel(opp.category)}
                    {opp.associatedGoal || opp.activityHint
                      ? ` — ${opp.activityHint ?? opp.associatedGoal}`
                      : ''}
                  </div>
                  <div className="text-[#4D6C65]">
                    {opp.scheduledFor
                      ? `Planned for ${formatLocalDateTime(opp.scheduledFor, tz)}`
                      : 'Waiting for a comfortable window'}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#4D6C65]">
              Nothing scheduled right now. Your space stays quiet unless a reminder genuinely fits your day.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[#E4DFD3] bg-[#FCFBF8] p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-[#254A42]">Recent activity</h3>
          {latestCompleted ? (
            <div className="rounded-xl border border-[#E4DFD3] bg-white p-3 text-xs space-y-0.5">
              <div className="font-semibold text-[#254A42]">
                Completed {latestCompleted.activityName}
              </div>
              <div className="text-[#4D6C65]">
                {formatLocalDateTime(latestCompleted.timestamp, tz)}
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#4D6C65]">
              No recent sessions logged yet. Whenever you choose a short activity, it will appear gently here.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
