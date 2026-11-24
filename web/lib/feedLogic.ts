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
/** An opposite-sign event smaller than this (px) is jitter, unless the next one is opposite too. */
const REVERSE_MIN = 4;
/**
 * A gentle fresh swipe: this many events in a row, each faster than the one before and at least
 * RISE_MARGIN px above the tail's slowest event. Momentum only slows down (bar one-off coalesced frames).
 */
const RISE_RUN = 3;
const RISE_MARGIN = 3;
/** A gentle fresh swipe only counts from a near-stop: the tail's slowest event at most this (px). */
const RISE_FLOOR_MAX = 8;
/**
 * A finger still on the trackpad speeds up and slows down; momentum slows steadily. Neither fresh-swipe rule
 * applies until the gesture has slowed (no event faster than the one before) this many events in a row.
 */
const CALM_EVENTS = 5;

/**
 * One wheel gesture's state. `locked`: this gesture already moved a card, so its momentum is ignored.
 * `dir` is that move's direction, `peak` its largest |dy|, `prev` the last counted event's |dy|.
 * `jumpFrom`: the tail level before a possible fresh swipe, waiting for a second event to confirm it.
 * `flipped`: the last event was a tiny opposite-sign one (ignored once).
 * `floor`: the slowest |dy| seen in the momentum tail; `rise`: how many events in a row have sped up above it.
 * `calm`: events in a row that did not speed up since the move (once CALM_EVENTS, it stays: the tail has begun).
 */
export type WheelState = {
  readonly acc: number;
  readonly locked: boolean;
  readonly dir: number;
  readonly peak: number;
  readonly prev: number;
  readonly lastAt: number | null;
  readonly jumpFrom: number | null;
  readonly flipped: boolean;
  readonly floor: number | null;
  readonly rise: number;
  readonly calm: number;
};

export const WHEEL_IDLE: WheelState = {
  acc: 0,
  locked: false,
  dir: 0,
  peak: 0,
  prev: 0,
  lastAt: null,
  jumpFrom: null,
  flipped: false,
  floor: null,
  rise: 0,
  calm: 0,
};

/** `size` clearly above a tail at `level`. */
function jumpsFrom(level: number, size: number): boolean {
  return size > Math.max(level * 1.6, level + 8) && size >= WHEEL_STEP / 2;
}

/**
 * One wheel event (`dy` in px, `at` in ms) → the new state and the card move (-1, 0 or 1).
 * One gesture moves one card, and its momentum can't move more. A gesture ends:
 * - on a change of direction (momentum never reverses), unless it is a single tiny opposite event;
 * - on a fresh swipe: two events in a row jump clearly above the decaying tail (one jump alone is a
 *   coalesced momentum frame), or, for a gentle swipe, RISE_RUN events in a row each speed up from a
 *   near-stop (momentum never speeds up three times running). Both apply only once the gesture has slowed
 *   steadily for CALM_EVENTS events, so a finger still speeding up and slowing down doesn't count as a second swipe;
 * - after WHEEL_QUIET_MS without events.
 */
export function wheelGesture(s: WheelState, dy: number, at: number): { state: WheelState; move: -1 | 0 | 1 } {
  const size = Math.abs(dy);
  const sign = Math.sign(dy);
  let st = s.lastAt !== null && at - s.lastAt >= WHEEL_QUIET_MS ? WHEEL_IDLE : s;

  if (st.locked && sign !== 0) {
    let release = false;
    const tailBegun = st.calm >= CALM_EVENTS;
    const calm = tailBegun || size <= st.prev ? st.calm + 1 : 0;
    if (sign !== st.dir) {
      if (size < REVERSE_MIN && !st.flipped) {
        // Jitter: ignore it, and keep the tail level so it can't look like a jump either.
        return { state: { ...st, flipped: true, lastAt: at }, move: 0 };
      }
      release = true;
    } else if (!tailBegun) {
      // The finger may still be on the trackpad: its speed-ups are not a new swipe.
    } else if (st.jumpFrom !== null && jumpsFrom(st.jumpFrom, size)) {
      release = true;
    } else if (st.prev < st.peak * TAIL_SHARE) {
      const floor = Math.min(st.floor ?? st.prev, st.prev);
      const speedingUp = floor <= RISE_FLOOR_MAX && size > st.prev && size >= floor + RISE_MARGIN;
      const rise = speedingUp ? st.rise + 1 : 0;
      if (rise >= RISE_RUN) {
        release = true;
      } else if (st.jumpFrom === null && jumpsFrom(st.prev, size)) {
        const state = { ...st, jumpFrom: st.prev, prev: size, flipped: false, floor, rise, calm, lastAt: at };
        return { state, move: 0 };
      } else {
        st = { ...st, floor, rise };
      }
    } else if (st.rise !== 0) {
      st = { ...st, rise: 0 };
    }
    st = release ? WHEEL_IDLE : { ...st, calm };
  }

  if (st.locked || sign === 0) {
    // The peak grows only by a speed held for two events, so one coalesced frame can't fake a momentum tail.
    const peak = st.locked ? Math.max(st.peak, Math.min(size, st.prev)) : st.peak;
    return { state: { ...st, peak, prev: sign === 0 ? st.prev : size, jumpFrom: null, flipped: false, lastAt: at }, move: 0 };
  }
  let acc = Math.sign(st.acc) === -sign ? 0 : st.acc;
  acc += dy;
  if (Math.abs(acc) < WHEEL_STEP) {
    return { state: { ...WHEEL_IDLE, acc, dir: st.dir, prev: size, lastAt: at }, move: 0 };
  }
  const move = sign as -1 | 1;
  return { state: { ...WHEEL_IDLE, locked: true, dir: move, peak: size, prev: size, lastAt: at }, move };
}
