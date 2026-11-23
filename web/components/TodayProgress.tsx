import { Flame } from "lucide-react";

import { STREAK_GOAL_MIN } from "@/lib/progress";

type Props = {
  /** Games with a streak of at least STREAK_GOAL_MIN days: today's goal. */
  counted: number;
  /** How many of those were solved today. */
  keptToday: number;
  solvedToday: number;
  longestStreak: number;
};

const R = 22;
const CIRCUMFERENCE = 2 * Math.PI * R;

function Ring({ fraction }: { fraction: number }) {
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <svg data-testid="streak-ring" viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" aria-hidden>
      <circle cx="28" cy="28" r={R} fill="none" strokeWidth="7" className="stroke-wg" />
      <circle
        cx="28"
        cy="28"
        r={R}
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - f)}
        className="stroke-hit"
      />
    </svg>
  );
}

/** Sidebar footer: how today's streaks are going. */
export default function TodayProgress({ counted, keptToday, solvedToday, longestStreak }: Props) {
  return (
    <section aria-label="Today's progress" className="flex flex-col gap-3">
      <h2 className="text-[13px] font-semibold text-muted">Today&apos;s progress</h2>
      {counted > 0 ? (
        <div className="flex items-center gap-3">
          <Ring fraction={keptToday / counted} />
          {keptToday >= counted ? (
            <p className="text-base font-extrabold leading-tight">All streaks kept</p>
          ) : (
            <div>
              <p className="text-xl font-extrabold leading-tight">
                {keptToday} of {counted}
              </p>
              <p className="text-[13px] text-muted">streaks kept</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-base font-extrabold">Solved today: {solvedToday}</p>
          <p className="text-[13px] leading-snug text-muted">
            Play a game {STREAK_GOAL_MIN} days in a row to add it here
          </p>
        </div>
      )}
      {longestStreak > 0 && (
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Flame size={16} strokeWidth={2.5} className="text-flame" aria-hidden />
          Longest streak {longestStreak}
        </p>
      )}
    </section>
  );
}
