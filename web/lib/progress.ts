import type { GameOut } from "@/lib/types";

/** A game counts toward today's goal once its streak reaches this many days. */
export const STREAK_GOAL_MIN = 3;

/** What the sidebar's Today's progress shows (docs/design.md). */
export type ProgressSummary = {
  /** Games with a live streak of at least STREAK_GOAL_MIN days. */
  counted: number;
  /** How many of those were solved today. */
  keptToday: number;
  /** Puzzles solved today, all games. */
  solvedToday: number;
  /** The best streak any game has ever reached. */
  longestStreak: number;
};

export function summarizeProgress(games: GameOut[]): ProgressSummary {
  const counted = games.filter((g) => g.streak >= STREAK_GOAL_MIN);
  return {
    counted: counted.length,
    keptToday: counted.filter((g) => g.solved_today > 0).length,
    solvedToday: games.reduce((sum, g) => sum + g.solved_today, 0),
    longestStreak: games.reduce((max, g) => Math.max(max, g.best_streak), 0),
  };
}
