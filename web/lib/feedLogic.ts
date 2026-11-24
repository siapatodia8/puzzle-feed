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

/** Wheel distance (px) that counts as one gesture. */
export const WHEEL_STEP = 40;
/** Fallback: this long without wheel events ends a gesture. */
export const WHEEL_QUIET_MS = 450;
/** A gesture is in its momentum tail once events are below this share of its peak. */
const TAIL_SHARE = 0.7;

/**
 * One wheel gesture's state. `locked`: this gesture already moved a card, so its momentum is ignored.
 * `dir` is that move's direction, `peak` its largest |dy|, `prev` the last event's |dy|.
 */
export type WheelState = {
  readonly acc: number;
  readonly locked: boolean;
  readonly dir: number;
  readonly peak: number;
  readonly prev: number;
  readonly lastAt: number | null;
};

export const WHEEL_IDLE: WheelState = { acc: 0, locked: false, dir: 0, peak: 0, prev: 0, lastAt: null };

/** A clear jump above a decaying momentum tail: a new swipe in the same direction. */
function freshSwipe(s: WheelState, size: number): boolean {
  const inTail = s.prev < s.peak * TAIL_SHARE;
  return inTail && size > Math.max(s.prev * 1.6, s.prev + 8) && size >= WHEEL_STEP / 2;
}

/**
 * One wheel event (`dy` in px, `at` in ms) → the new state and the card move (-1, 0 or 1).
 * One gesture moves one card, and its momentum can't move more. A gesture ends when the direction
 * changes (momentum never reverses), when a fresh swipe jumps out of a decaying tail, or after
 * WHEEL_QUIET_MS without events.
 */
export function wheelGesture(s: WheelState, dy: number, at: number): { state: WheelState; move: -1 | 0 | 1 } {
  const size = Math.abs(dy);
  const sign = Math.sign(dy);
  let { acc, locked } = s;
  if (s.lastAt !== null && at - s.lastAt >= WHEEL_QUIET_MS) {
    acc = 0;
    locked = false;
  }
  if (locked && sign !== 0 && (sign !== s.dir || freshSwipe(s, size))) {
    acc = 0;
    locked = false;
  }
  if (locked || sign === 0) {
    return { state: { ...s, acc, locked, peak: Math.max(s.peak, size), prev: size, lastAt: at }, move: 0 };
  }
  if (Math.sign(acc) === -sign) acc = 0;
  acc += dy;
  if (Math.abs(acc) < WHEEL_STEP) {
    return { state: { acc, locked: false, dir: s.dir, peak: 0, prev: size, lastAt: at }, move: 0 };
  }
  const move = sign as -1 | 1;
  return { state: { acc: 0, locked: true, dir: move, peak: size, prev: size, lastAt: at }, move };
}
