import type { CardView, EndIn } from "@/lib/types";

/** Cards to keep loaded past the active one. */
export const CARDS_AHEAD = 2;

/** A card counts as seen once it has been the active, visible card this long in total. */
export const SEEN_MS = 1500;

/** A left card's moved_on /end goes out once the active card is this many cards away. */
export const LEAVE_DISTANCE = 2;

/** How many cards to fetch so that CARDS_AHEAD cards stay ahead of `activeIndex`. */
export function cardsToFetch(activeIndex: number, total: number): number {
  const ahead = total - 1 - activeIndex;
  return Math.max(0, CARDS_AHEAD - ahead);
}

/** The /end body for leaving a card, or null if it already ended. */
export function leaveBody(
  card: Pick<CardView, "ended" | "started">,
  elapsedMs: number,
): Omit<EndIn, "local_date"> | null {
  if (card.ended) return null;
  return { reason: "moved_on", started: card.started, elapsed_ms: elapsedMs };
}

/** Time that adds up only while running. `since` is when the current run started. */
export type Stopwatch = { readonly total: number; readonly since: number | null };

export const STOPPED: Stopwatch = { total: 0, since: null };

/** Start or stop the watch at `now`. Returns the same watch when nothing changes. */
export function runWatch(w: Stopwatch, running: boolean, now: number): Stopwatch {
  if (running && w.since === null) return { total: w.total, since: now };
  if (!running && w.since !== null) return { total: w.total + Math.max(0, now - w.since), since: null };
  return w;
}

/** Total running time up to `now`. */
export function readWatch(w: Stopwatch, now: number): number {
  return w.total + (w.since === null ? 0 : Math.max(0, now - w.since));
}
