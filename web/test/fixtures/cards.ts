import type { CardView } from "@/lib/types";

/** A Word guess card view for tests. Override any field. */
export function makeView(over: Partial<CardView> = {}): CardView {
  return {
    card_id: 1,
    game: "word_guess",
    level: 3,
    streak: 0,
    puzzle: { length: 5, max_guesses: 6 },
    progress: { guesses: [] },
    result: null,
    ended: false,
    started: false,
    ...over,
  };
}

/** A Word ladder card view for tests (cold to warm, par 4). Override any field. */
export function makeLadderView(over: Partial<CardView> = {}): CardView {
  return makeView({
    game: "word_ladder",
    puzzle: { start: "cold", target: "warm", length: 4, par: 4 },
    progress: { path: ["cold"], undo_used: false },
    ...over,
  });
}

/** The 6x6 Mini sudoku puzzle used in tests: 0 is an empty cell. */
export const SUDOKU_6 = {
  size: 6,
  box_rows: 2,
  box_cols: 3,
  grid: [
    [1, 0, 0, 4, 0, 0],
    [0, 5, 0, 0, 0, 3],
    [0, 0, 1, 0, 6, 0],
    [5, 0, 0, 2, 0, 0],
    [0, 1, 0, 0, 0, 5],
    [0, 0, 5, 0, 1, 0],
  ],
};
export const SUDOKU_6_SOLUTION = [
  [1, 2, 3, 4, 5, 6],
  [4, 5, 6, 1, 2, 3],
  [2, 3, 1, 5, 6, 4],
  [5, 6, 4, 2, 3, 1],
  [3, 1, 2, 6, 4, 5],
  [6, 4, 5, 3, 1, 2],
];

/** The 4x4 puzzle used in tests. */
export const SUDOKU_4 = {
  size: 4,
  box_rows: 2,
  box_cols: 2,
  grid: [
    [1, 2, 0, 4],
    [0, 4, 1, 0],
    [0, 1, 4, 0],
    [4, 3, 0, 1],
  ],
};
export const SUDOKU_4_SOLUTION = [
  [1, 2, 3, 4],
  [3, 4, 1, 2],
  [2, 1, 4, 3],
  [4, 3, 2, 1],
];

/** A Mini sudoku card view for tests (6x6 by default). Override any field. */
export function makeSudokuView(over: Partial<CardView> = {}): CardView {
  const puzzle = (over.puzzle ?? SUDOKU_6) as typeof SUDOKU_6;
  return makeView({
    game: "mini_sudoku",
    puzzle,
    progress: { entries: puzzle.grid.map((r) => [...r]), mistakes: 0, conflicts: [] },
    ...over,
  });
}
