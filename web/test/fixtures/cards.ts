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
