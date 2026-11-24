import type { GameId, Mark } from "@/lib/types";

/** What the How to play card shows for one game. */
export type GameInfo = {
  /** One sentence. */
  rules: string;
  /** The color key: one tile per mark. */
  legend: { mark: Mark; label: string }[];
  example: { title: string; rows: { word: string; marks: Mark[]; caption: string }[] };
};

/** How to play, per game. A new game adds one entry; a game without one shows no i button. */
export const GAME_INFO: Partial<Record<GameId, GameInfo>> = {
  word_guess: {
    rules: "Guess the hidden word, and after each guess the colors show how close you are.",
    legend: [
      { mark: "hit", label: "Right letter, right spot" },
      { mark: "present", label: "In the word, wrong spot" },
      { mark: "miss", label: "Not in the word" },
    ],
    example: {
      title: "Example: the word is MOST",
      rows: [
        { word: "sand", marks: ["present", "miss", "miss", "miss"], caption: "S is in it, somewhere else" },
        { word: "mops", marks: ["hit", "hit", "miss", "present"], caption: "M and O are placed, S moves" },
        { word: "most", marks: ["hit", "hit", "hit", "hit"], caption: "Solved in 3" },
      ],
    },
  },
};
