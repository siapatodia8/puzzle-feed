import type { ComponentType } from "react";

import MiniSudokuHowTo from "@/components/games/MiniSudokuHowTo";
import WordGuessHowTo from "@/components/games/WordGuessHowTo";
import WordLadderHowTo from "@/components/games/WordLadderHowTo";
import type { GameId } from "@/lib/types";

/** What the How to play card shows for one game, inside HowToCard's fixed frame. */
export type GameInfo = {
  /** The rules, shown under the "How to play" header. */
  rules: string;
  /** The game's own color key and example. */
  Body: ComponentType;
};

/** How to play, per game. A new game adds one entry and its Body component; no entry, no i button. */
export const GAME_INFO: Partial<Record<GameId, GameInfo>> = {
  word_guess: {
    rules:
      "Guess the hidden word. Each guess must be a real word of the right length, and the colors tell you how close you got.",
    Body: WordGuessHowTo,
  },
  word_ladder: {
    rules:
      "Change one letter at a time to turn the top word into the bottom one. Every step must be a real word. Try to match par, the fewest steps.",
    Body: WordLadderHowTo,
  },
  mini_sudoku: {
    rules:
      "Fill the grid so every row, column and box has each number once. Click a cell, then type or tap a number.",
    Body: MiniSudokuHowTo,
  },
};
