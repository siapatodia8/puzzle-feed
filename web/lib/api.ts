/** Browser calls to FastAPI through the /api rewrite. Every call carries the player's local date. */
import { today } from "@/lib/localDate";
import type { Card, EndIn, EndOut, GameId, GameOut, LivesOut, MoveOut, PassIn, StatsOut } from "@/lib/types";

export class ApiError extends Error {
  constructor(public status: number, path: string) {
    super(`${path} failed with ${status}`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init);
  if (!res.ok) throw new ApiError(res.status, path);
  return (await res.json()) as T;
}

function send<T>(method: "POST" | "DELETE", path: string, body: object, extra: RequestInit = {}): Promise<T> {
  return request<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, local_date: today() }),
    ...extra,
  });
}

function post<T>(path: string, body: object, extra: RequestInit = {}): Promise<T> {
  return send<T>("POST", path, body, extra);
}

export function nextCards(count: number): Promise<Card[]> {
  return request<Card[]>(`/feed/next?count=${count}&local_date=${today()}`);
}

/** Every game with its streak, level and solves today. */
export function games(): Promise<GameOut[]> {
  return request<GameOut[]>(`/games?local_date=${today()}`);
}

/** Totals, the per-game table and the calendar's days. */
export function stats(): Promise<StatsOut> {
  return request<StatsOut>(`/stats?local_date=${today()}`);
}

/** One puzzle of `game` at the player's level (source games_tab). */
export function gamePuzzle(game: GameId): Promise<Card> {
  return request<Card>(`/games/${game}/puzzle?local_date=${today()}`);
}

/** One move; `life` marks it as a life move (the body carries `life: true` only then). */
export function move(cardId: number, move: object, life = false): Promise<MoveOut> {
  return post<MoveOut>(`/cards/${cardId}/move`, life ? { move, life: true } : { move });
}

/** Today's lives: max 3, shared by all games. */
export function lives(): Promise<LivesOut> {
  return request<LivesOut>(`/lives?local_date=${today()}`);
}

export function endCard(cardId: number, body: Omit<EndIn, "local_date">): Promise<EndOut> {
  // keepalive lets the request finish when it is sent as the page closes (pagehide).
  return post<EndOut>(`/cards/${cardId}/end`, body, { keepalive: true });
}

/** Leaving a seen card: logs a skip signal once; the card stays playable. */
export function passCard(cardId: number, body: Omit<PassIn, "local_date">): Promise<void> {
  // keepalive lets the request finish when it is sent as the page closes (pagehide).
  return post<void>(`/cards/${cardId}/pass`, body, { keepalive: true });
}

export function like(cardId: number): Promise<void> {
  return post<void>(`/cards/${cardId}/like`, {});
}

export function showLess(cardId: number): Promise<void> {
  return post<void>(`/cards/${cardId}/show-less`, {});
}

export function unlike(cardId: number): Promise<void> {
  return send<void>("DELETE", `/cards/${cardId}/like`, {});
}

export function undoShowLess(cardId: number): Promise<void> {
  return send<void>("DELETE", `/cards/${cardId}/show-less`, {});
}
