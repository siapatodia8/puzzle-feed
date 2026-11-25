import { Check, Flame, Gauge, Play, Sparkles } from "lucide-react";
import Link from "next/link";

import { Chip } from "@/components/ui";
import { GAME_THEME } from "@/lib/games";
import type { GameOut } from "@/lib/types";

/** Where a game's streak stands: live, lapsed (solved before, not recently) or none (never solved). */
function streakState(g: GameOut): "live" | "lapsed" | "none" {
  if (g.streak > 0) return "live";
  return g.best_streak > 0 ? "lapsed" : "none";
}

const STREAK_TEXT = {
  live: (g: GameOut) => `${g.streak}-day streak`,
  lapsed: () => "No streak — solve today to start one",
  none: () => "Solve one to start a streak",
};

/** One game on the Games tab: a pastel sticker tile that links to the game's one-game feed. */
export default function GameTile({ game }: { game: GameOut }) {
  const state = streakState(game);
  const ButtonIcon = state === "none" ? Sparkles : Play;
  return (
    <article
      aria-label={game.name}
      data-streak={state}
      className={`sticker flex min-h-[420px] flex-col gap-4 p-6 ${GAME_THEME[game.game].pastel}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-2xl font-extrabold">{game.name}</h2>
        <Chip icon={Gauge}>{`Level ${game.level}`}</Chip>
      </div>
      <p className="text-[15px]">{game.description}</p>
      <div className="mt-auto flex flex-col gap-3">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Flame size={18} strokeWidth={2.5} aria-hidden className={state === "live" ? "fill-flame text-flame" : "text-muted"} />
          <span className={state === "live" ? "" : "text-muted"}>{STREAK_TEXT[state](game)}</span>
        </p>
        {game.solved_today > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold">
            <Check size={14} strokeWidth={3} aria-hidden />
            Solved today
          </span>
        )}
        <div>
          <Link
            href={`/games/${game.game}`}
            aria-label={`${state === "none" ? "Try it" : "Play"} ${game.name}`}
            className="press inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold"
          >
            <ButtonIcon size={16} strokeWidth={2.5} aria-hidden />
            {state === "none" ? "Try it" : "Play"}
          </Link>
        </div>
      </div>
    </article>
  );
}
