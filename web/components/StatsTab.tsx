"use client";

import { Flame, Target, Trophy } from "lucide-react";

import ActivityCalendar from "@/components/ActivityCalendar";
import { MessageCard, PillButton } from "@/components/ui";
import { stats as fetchStats } from "@/lib/api";
import { GAME_THEME } from "@/lib/games";
import { today } from "@/lib/localDate";
import { useLoad } from "@/lib/useLoad";

/** The stats with the local date they were computed for: the calendar's "today". */
async function load() {
  const date = today();
  return { stats: await fetchStats(), date };
}

/** Easy / Medium / Hard solves as one stacked bar (light to dark `hit`), the counts under it. */
function DifficultyBar({ easy, medium, hard }: { easy: number; medium: number; hard: number }) {
  const total = easy + medium + hard;
  const text = `Easy ${easy} · Medium ${medium} · Hard ${hard}`;
  const segments = [
    ["bg-hit/35", easy],
    ["bg-hit/65", medium],
    ["bg-hit", hard],
  ] as const;
  return (
    <div role="img" aria-label={text} className="flex min-w-[140px] flex-col gap-1">
      <div className="flex h-3 overflow-hidden rounded-full border-2 border-ink bg-key-gone">
        {segments.map(([color, n]) =>
          n > 0 ? <span key={color} className={color} style={{ width: `${(n / total) * 100}%` }} /> : null,
        )}
      </div>
      <span aria-hidden className="text-xs font-bold text-muted">
        {text}
      </span>
    </div>
  );
}

const th = "px-4 py-3";
const td = "px-4 py-3";

/** The Stats tab: summary strip, per-game table, activity calendar. */
export default function StatsTab() {
  const { data, failed, retry } = useLoad(load);
  const stats = data?.stats;

  return (
    <div className="h-full overflow-y-auto px-10 py-12">
      {stats ? (
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-8 pb-16">
          <h1 className="text-3xl font-extrabold tracking-tight">Stats</h1>
          <p data-testid="summary" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold">
            <Target size={16} strokeWidth={2.5} aria-hidden /> {stats.solved} {stats.solved === 1 ? "puzzle" : "puzzles"} solved
            <span className="text-muted">·</span> {Math.round(stats.win_rate * 100)}% win rate
            <span className="text-muted">·</span> <Trophy size={16} strokeWidth={2.5} aria-hidden /> best streak{" "}
            {stats.best_streak}
            <Flame size={16} strokeWidth={2.5} className="text-flame" aria-hidden />
          </p>
          <div className="bubble overflow-x-auto">
            <table className="w-full min-w-[480px] text-left">
              <thead>
                <tr className="text-sm font-bold text-muted">
                  <th className={th}>Game</th>
                  <th className={th}>Level</th>
                  <th className={th}>Difficulty</th>
                  <th className={th}>Streak</th>
                </tr>
              </thead>
              <tbody>
                {stats.per_game.map((g) => (
                  <tr key={g.game} className="border-t-2 border-ink/10 font-bold">
                    <td className={td}>
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className={`inline-block size-4 rounded-full border-2 border-ink ${GAME_THEME[g.game].pastel}`} />
                        {g.name}
                      </span>
                    </td>
                    <td className={td}>{g.level}</td>
                    <td className={td}>
                      <DifficultyBar easy={g.easy} medium={g.medium} hard={g.hard} />
                    </td>
                    <td className={td}>
                      <span className="inline-flex items-center gap-1">
                        <Flame size={18} strokeWidth={2.5} className={g.streak > 0 ? "text-flame" : "text-muted"} aria-hidden />
                        {g.streak}
                        {g.best_streak > 0 && <span className="font-medium text-muted"> · best {g.best_streak}</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bubble p-5">
            <h2 className="mb-3 text-lg font-extrabold">Activity</h2>
            <ActivityCalendar days={stats.days} today={data!.date} />
          </div>
        </div>
      ) : failed ? (
        <MessageCard title="Couldn't reach the puzzle server">
          <PillButton onClick={retry}>Try again</PillButton>
        </MessageCard>
      ) : (
        <MessageCard title="Loading stats…" />
      )}
    </div>
  );
}
