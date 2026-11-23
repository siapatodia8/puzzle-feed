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
    shown_at: 1000,
    started: false,
    ...over,
  };
}
