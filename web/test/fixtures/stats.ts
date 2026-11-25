import type { StatsGame, StatsOut } from "@/lib/types";

/** The three per-game rows, all new-player zeros except level 1. Override per game. */
export function makeStatsGames(over: Partial<Record<StatsGame["game"], Partial<StatsGame>>> = {}): StatsGame[] {
  const base = { level: 1, streak: 0, best_streak: 0, easy: 0, medium: 0, hard: 0 };
  return [
    { game: "word_guess", name: "Word guess", ...base, ...over.word_guess },
    { game: "word_ladder", name: "Word ladder", ...base, ...over.word_ladder },
    { game: "mini_sudoku", name: "Mini sudoku", ...base, ...over.mini_sudoku },
  ];
}

/** A StatsOut for tests: a new player unless overridden. */
export function makeStats(over: Partial<StatsOut> = {}): StatsOut {
  return { solved: 0, win_rate: 0, best_streak: 0, per_game: makeStatsGames(), days: [], ...over };
}
