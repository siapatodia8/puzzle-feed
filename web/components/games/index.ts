import type { ComponentType } from "react";

import MiniSudoku, { miniSudokuResult } from "@/components/games/MiniSudoku";
import WordGuess, { wordGuessResult } from "@/components/games/WordGuess";
import WordLadder from "@/components/games/WordLadder";
import { wordLadderResult } from "@/components/games/WordLadderResult";
import type { GameId, GameProps } from "@/lib/types";

/** The screen for each game. A new game adds its screen here. */
export const GAME_SCREENS: Record<GameId, ComponentType<GameProps>> = {
  word_guess: WordGuess,
  word_ladder: WordLadder,
  mini_sudoku: MiniSudoku,
};

/** What the result panel says for each game. */
export type GameResult = {
  /** "3 guesses", "5 steps"… from the final progress. */
  tally: (progress: Record<string, unknown>) => string;
  /** The answer to show when the puzzle wasn't solved, or null if there is nothing to show. */
  reveal: (reveal: Record<string, unknown>) => { label: string; value: string } | null;
  /** Chip text when the player ran out of tries. */
  failedLabel: string;
  /** Show the tally chip when the player gave up too, not only when solved (Mini sudoku's mistakes). */
  tallyWhenGaveUp?: boolean;
  /** An extra chip after the tally when solved (icon Target), e.g. "Par!". */
  badge?: (
    puzzle: Record<string, unknown>,
    progress: Record<string, unknown>,
  ) => { text: string; tone: "plain" | "hit" } | null;
  /**
   * The game's own block under the chips, shown whenever reveal data is available (solved, failed,
   * or gave up). A game with a Section returns null from `reveal`, so no "The word was" block.
   */
  Section?: ComponentType<{
    reveal: Record<string, unknown>;
    progress: Record<string, unknown>;
    solved: boolean;
  }>;
};

export const GAME_RESULTS: Record<GameId, GameResult> = {
  word_guess: wordGuessResult,
  word_ladder: wordLadderResult,
  mini_sudoku: miniSudokuResult,
};

/** What a life buys, per game: the card's heart button shows `label` (decision: Undo / Hint / +1 guess). */
export type GameLife = { label: string };

/** Optional: a game without an entry has no life button. */
export const GAME_LIFE: Partial<Record<GameId, GameLife>> = {
  word_guess: { label: "+1 guess" },
  word_ladder: { label: "Undo" },
  mini_sudoku: { label: "Hint" },
};
