/** Shapes shared with the API (api/app/schemas.py). Field names stay snake_case. */

export type GameId = "word_guess" | "word_ladder" | "mini_sudoku";

/** Mirrors CardOut. `puzzle` and `progress` are game-specific; each game screen reads its own shape. */
export type Card = {
  card_id: number;
  game: GameId;
  level: number;
  streak: number;
  puzzle: Record<string, unknown>;
  progress: Record<string, unknown>;
  result: "solved" | "failed" | null;
  ended: boolean;
};

/** Mirrors GameOut (GET /games): one game's state for the Games tab and today's progress. */
export type GameOut = {
  game: GameId;
  name: string;
  description: string;
  /** The live streak: 0 once a day is missed. */
  streak: number;
  /** 0 = never solved. */
  best_streak: number;
  level: number;
  /** Cards of this game solved on the request's local date. */
  solved_today: number;
};

/** The feed's per-card state on the client. */
export type CardView = Card & { started: boolean };

export type MoveOut = {
  progress: Record<string, unknown>;
  feedback: Record<string, unknown>;
  solved: boolean;
  failed: boolean;
  error: string | null;
};

export type EndReason = "completed" | "gave_up";

export type EndIn = {
  reason: EndReason;
  started: boolean;
  elapsed_ms: number;
  local_date: string;
};

/** Leaving a card without finishing it: a skip signal; the card stays open. */
export type PassIn = {
  started: boolean;
  elapsed_ms: number;
  local_date: string;
};

export type EndOut = {
  signal: string | null;
  level_before: number | null;
  level_after: number | null;
  /** The answer: an ended card is always over. */
  reveal: Record<string, unknown>;
};

/** How a Word guess letter scored. */
export type Mark = "hit" | "present" | "miss";

/** What CardFrame hands every game screen (see components/games/index.ts). */
export type GameProps = {
  card: Card;
  active: boolean;
  ended: boolean;
  /** The answer, once the card has ended (EndOut.reveal). Games that show it on their own board read it; others ignore it. */
  reveal?: Record<string, unknown> | null;
  onMove: (m: object) => Promise<MoveOut>;
  onFirstInput: () => void;
};
