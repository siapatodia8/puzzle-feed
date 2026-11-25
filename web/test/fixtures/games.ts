import type { GameOut } from "@/lib/types";

/** A GameOut for tests (Word guess, never solved). Override any field. */
export function makeGame(over: Partial<GameOut> = {}): GameOut {
  return {
    game: "word_guess",
    name: "Word guess",
    description: "Find the hidden word.",
    streak: 0,
    best_streak: 0,
    level: 1,
    solved_today: 0,
    ...over,
  };
}

/** The three games, in registry order. Override per game. */
export function makeGames(over: Partial<Record<GameOut["game"], Partial<GameOut>>> = {}): GameOut[] {
  return [
    makeGame({ game: "word_guess", name: "Word guess", ...over.word_guess }),
    makeGame({ game: "word_ladder", name: "Word ladder", description: "Change one letter at a time.", ...over.word_ladder }),
    makeGame({ game: "mini_sudoku", name: "Mini sudoku", description: "Fill the grid.", ...over.mini_sudoku }),
  ];
}
