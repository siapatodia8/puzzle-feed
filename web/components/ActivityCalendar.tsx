"use client";

import { useMemo, useState } from "react";

import { GAME_THEME } from "@/lib/games";
import type { GameId, StatsDay } from "@/lib/types";

const GAME_IDS = Object.keys(GAME_THEME) as GameId[];
const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];
const SHADES = ["bg-key-gone", "bg-hit/35", "bg-hit/65", "bg-hit"];

type Filter = "all" | GameId;
type Range = "6m" | "1y";
const RANGES: Record<Range, { label: string; weeks: number; cell: number; gap: number }> = {
  "6m": { label: "6 months", weeks: 26, cell: 22, gap: 4 },
  "1y": { label: "Full year", weeks: 53, cell: 10, gap: 3 },
};

const toMs = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "Nov 24, 2026": the year is always there, since the full year shows two of every date near today. */
function shortDate(ms: number) {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** 0 = unmarked, 1-3 = shade. All: games solved that day; one game: puzzles of it solved. */
function shadeOf(day: StatsDay | undefined, filter: Filter): number {
  if (!day) return 0;
  if (filter === "all") return Math.min(3, day.games.length);
  return Math.min(3, day.games.find((g) => g.game === filter)?.solved ?? 0);
}

function hoverText(ms: number, day: StatsDay | undefined) {
  const parts = (day?.games ?? []).map(
    (g) => `${GAME_THEME[g.game].name}: ${g.solved} solved (streak ${g.streak})`,
  );
  return `${shortDate(ms)} · ${parts.length ? parts.join(" · ") : "nothing solved"}`;
}

const pill = "px-3.5 py-1 text-sm font-bold";

/** The activity calendar: a square per day, Monday to Sunday rows, a column per week. */
export default function ActivityCalendar({ days, today }: { days: StatsDay[]; today: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [range, setRange] = useState<Range>("6m");
  const { weeks, cell, gap } = RANGES[range];
  const step = cell + gap;

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);

  // Live streak over every day we have, not just the visible range: from today, or from yesterday
  // while today is still unsolved.
  const streak = useMemo(() => {
    let ms = toMs(today);
    if (shadeOf(byDate.get(today), filter) === 0) ms -= DAY_MS;
    let n = 0;
    while (shadeOf(byDate.get(toDate(ms)), filter) > 0) {
      n++;
      ms -= DAY_MS;
    }
    return n;
  }, [byDate, today, filter]);

  const { columns, active } = useMemo(() => {
    const todayMs = toMs(today);
    const monday = todayMs - ((new Date(todayMs).getUTCDay() + 6) % 7) * DAY_MS;
    const first = monday - (weeks - 1) * 7 * DAY_MS;
    const columns = Array.from({ length: weeks }, (_, w) =>
      Array.from({ length: 7 }, (_, r) => {
        const ms = first + (w * 7 + r) * DAY_MS;
        return ms > todayMs ? null : { ms, date: toDate(ms), day: byDate.get(toDate(ms)) };
      }),
    );
    const active = columns.flat().filter((c) => c !== null && shadeOf(c.day, filter) > 0).length;
    return { columns, active };
  }, [byDate, today, weeks, filter]);

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    ...GAME_IDS.map((g) => ({ id: g as Filter, label: GAME_THEME[g].name })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="inline-flex overflow-hidden rounded-full border-[2.5px] border-ink" role="group" aria-label="Range">
          {(Object.keys(RANGES) as Range[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={range === id}
              onClick={() => setRange(id)}
              className={`${pill} ${range === id ? "bg-ink text-page" : "bg-page"}`}
            >
              {RANGES[id].label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter calendar">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`press rounded-full ${pill}`}
              data-tone={f.id === "all" ? "ink" : undefined}
              // Inline, so the game's pastel outranks the press rule for a pressed button.
              style={f.id !== "all" && filter === f.id ? { background: `var(--color-${GAME_THEME[f.id].pastel.slice(3)})` } : undefined}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm font-bold text-muted">
        {active} active {active === 1 ? "day" : "days"} · current streak {streak}
      </p>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1">
          <div className="relative ml-8 h-4 text-xs font-bold text-muted" style={{ width: weeks * step }}>
            {columns.map((col, w) => {
              const month = new Date(col[0]!.ms).getUTCMonth();
              const prev = w > 0 ? new Date(columns[w - 1][0]!.ms).getUTCMonth() : -1;
              // The last column is too close to the edge for a label of its own.
              // The first label would run into the next one when column 1 starts a month too (GitHub does the same).
              const crowded = w === 0 && new Date(columns[1][0]!.ms).getUTCMonth() !== month;
              return month !== prev && w < weeks - 1 && !crowded ? (
                <span key={w} className="absolute" style={{ left: w * step }}>
                  {MONTHS[month]}
                </span>
              ) : null;
            })}
          </div>
          <div className="flex gap-2" role="group" aria-label="Activity calendar">
            <div
              data-testid="weekday-labels"
              className="grid w-6 text-xs font-bold text-muted"
              style={{ gridTemplateRows: `repeat(7, ${cell}px)`, gap }}
            >
              {WEEKDAYS.map((label, i) => (
                <span key={i} style={{ lineHeight: `${cell}px` }}>
                  {label}
                </span>
              ))}
            </div>
            <div className="flex" style={{ gap }}>
              {columns.map((col, w) => (
                <div key={w} className="flex flex-col" style={{ gap }}>
                  {col.map((c, r) =>
                    c ? (
                      <div
                        key={r}
                        role="img"
                        aria-label={hoverText(c.ms, c.day)}
                        title={hoverText(c.ms, c.day)}
                        data-shade={shadeOf(c.day, filter)}
                        className={`rounded-[3px] ${SHADES[shadeOf(c.day, filter)]} ${c.date === today ? "outline-2 outline-ink" : ""}`}
                        style={{ width: cell, height: cell }}
                      />
                    ) : (
                      <div key={r} style={{ width: cell, height: cell }} />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted">
        <span>Less</span>
        {SHADES.map((s) => (
          <span key={s} aria-hidden className={`inline-block rounded-[3px] ${s}`} style={{ width: cell, height: cell }} />
        ))}
        <span>More</span>
        <span className="ml-3 font-medium">
          {filter === "all" ? "Shade = games solved that day (1, 2, 3)" : "Shade = puzzles solved that day (1, 2, 3+)"}
        </span>
      </div>
    </div>
  );
}
