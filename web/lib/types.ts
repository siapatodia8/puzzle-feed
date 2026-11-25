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

/** Mirrors StatsGameOut: one row of the Stats tab's per-game table. */
export type StatsGame = {
  game: GameId;
  name: string;
  level: number;
  /** The live streak (0 once a day is missed). */
  streak: number;
  best_streak: number;
  /** Puzzles solved at levels 1-3, 4-7 and 8-10. */
  easy: number;
  medium: number;
  hard: number;
};

/** Mirrors StatsDay: one calendar day with a solve. Only games solved that day are listed. */
export type StatsDay = {
  date: string;
  games: { game: GameId; solved: number; streak: number }[];
};

/** Mirrors StatsOut (GET /stats). */
export type StatsOut = {
  solved: number;
  /** 0..1; 0 when nothing has ended yet. */
  win_rate: number;
  best_streak: number;
  per_game: StatsGame[];
  /** Days with a solve in the last 371 days, oldest first. */
  days: StatsDay[];
};

/** The feed's per-card state on the client. */
export type CardView = Card & { started: boolean };

export type MoveOut = {
  progress: Record<string, unknown>;
  feedback: Record<string, unknown>;
  solved: boolean;
  failed: boolean;
  error: string | null;
  /** Lives left today, after this move (every move carries it). */
  lives_left: number;
};

/** Mirrors LivesOut (GET /lives): today's lives. */
export type LivesOut = { max: number; used: number; left: number };

/** What a game screen tells its card about the card's life button (see components/games/useLifeControl.ts). */
export type LifeControl = {
  /** Why the game can't use a life right now, or null when it can. */
  blocked: string | null;
  /** Spend a life the game's way: one life move through `onMove`. */
  use: () => void;
};

export type EndReason = "completed" | "gave_up";

/** No `started`: the server knows whether the card had a valid (accepted) move. */
export type EndIn = {
  reason: EndReason;
  elapsed_ms: number;
  local_date: string;
};

/** Leaving a card without finishing it: a skip signal; the card stays open. */
export type PassIn = {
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
  /** Send a move; `life` makes it a life move (the server spends one of today's lives on it). */
  onMove: (m: object, life?: boolean) => Promise<MoveOut>;
  onFirstInput: () => void;
  /** The screen reports its life control to the card (null when it goes away). Optional. */
  registerLife?: (control: LifeControl | null) => void;
};
