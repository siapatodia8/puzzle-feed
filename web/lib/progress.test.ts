import { expect, test } from "vitest";

import { summarizeProgress } from "@/lib/progress";
import { makeGames } from "@/test/fixtures/games";

test("no games gives zeros", () => {
  expect(summarizeProgress([])).toEqual({ counted: 0, keptToday: 0, solvedToday: 0, longestStreak: 0 });
});

test("counts games at the goal, how many of those were solved today, and every solve today", () => {
  const out = summarizeProgress(
    makeGames({
      word_guess: { streak: 3, best_streak: 3, solved_today: 2 },
      word_ladder: { streak: 5, best_streak: 5, solved_today: 0 },
      mini_sudoku: { streak: 2, best_streak: 2, solved_today: 1 },
    }),
  );
  expect(out).toMatchObject({ counted: 2, keptToday: 1, solvedToday: 3 });
});

test("longest streak is the best streak ever across games", () => {
  const out = summarizeProgress(
    makeGames({ word_guess: { streak: 1, best_streak: 9 }, word_ladder: { streak: 4, best_streak: 4 } }),
  );
  expect(out.longestStreak).toBe(9);
});
