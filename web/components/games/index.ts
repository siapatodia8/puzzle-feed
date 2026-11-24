import type { ComponentType } from "react";

import ComingSoon from "@/components/games/ComingSoon";
import WordGuess, { wordGuessResult } from "@/components/games/WordGuess";
import WordLadder from "@/components/games/WordLadder";
import { wordLadderResult } from "@/components/games/WordLadderResult";
import type { GameId, GameProps } from "@/lib/types";

/** The screen for each game. A new game adds its screen here (Tasks 7 and 10 replace ComingSoon). */
export const GAME_SCREENS: Record<GameId, ComponentType<GameProps>> = {
  word_guess: WordGuess,
  word_ladder: WordLadder,
  mini_sudoku: ComingSoon,
};

/** What the result panel says for each game. */
export type GameResult = {
  /** "3 guesses", "5 steps"… from the final progress. */
  tally: (progress: Record<string, unknown>) => string;
  /** The answer to show when the puzzle wasn't solved, or null if there is nothing to show. */
  reveal: (reveal: Record<string, unknown>) => { label: string; value: string } | null;
  /** Chip text when the player ran out of tries. */
  failedLabel: string;
  /** An extra chip after the tally when solved (icon Target), e.g. "Par!". */
  badge?: (
    puzzle: Record<string, unknown>,
    progress: Record<string, unknown>,
  ) => { text: string; tone: "plain" | "hit" } | null;
  /**
   * The game's own block under the chips, shown whenever reveal data is available (solved, failed, gave up,
   * or after Reveal answer). A game with a Section returns null from `reveal`, so no "The word was" block.
   */
  Section?: ComponentType<{
    reveal: Record<string, unknown>;
    progress: Record<string, unknown>;
    solved: boolean;
  }>;
};

const genericResult: GameResult = {
  tally: () => "",
  reveal: () => null,
  failedLabel: "Out of tries",
};

export const GAME_RESULTS: Record<GameId, GameResult> = {
  word_guess: wordGuessResult,
  word_ladder: wordLadderResult,
  mini_sudoku: genericResult,
};
