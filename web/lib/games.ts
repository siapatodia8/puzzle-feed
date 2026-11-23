import type { GameId } from "@/lib/types";

/** Display name and card fill per game. A new game adds one entry here. */
export const GAME_THEME: Record<GameId, { name: string; pastel: string }> = {
  word_guess: { name: "Word guess", pastel: "bg-wg" },
  word_ladder: { name: "Word ladder", pastel: "bg-wl" },
  mini_sudoku: { name: "Mini sudoku", pastel: "bg-ms" },
};

export const MAX_LEVEL = 10;
