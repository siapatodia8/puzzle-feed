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

/** The feed's per-card state on the client. */
export type CardView = Card & { shown_at: number | null; started: boolean };

export type MoveOut = {
  progress: Record<string, unknown>;
  feedback: Record<string, unknown>;
  solved: boolean;
  failed: boolean;
  error: string | null;
};

export type EndReason = "completed" | "gave_up" | "moved_on";

export type EndIn = {
  reason: EndReason;
  started: boolean;
  elapsed_ms: number;
  local_date: string;
};

export type EndOut = {
  signal: string | null;
  level_before: number | null;
  level_after: number | null;
  reveal: Record<string, unknown>;
};

/** What CardFrame hands every game screen (see components/games/index.ts). */
export type GameProps = {
  card: Card;
  active: boolean;
  ended: boolean;
  onMove: (m: object) => Promise<MoveOut>;
  onFirstInput: () => void;
};
