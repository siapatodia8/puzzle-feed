import { describe, expect, test } from "vitest";

import { cardsToFetch, leaveBody, readWatch, runWatch, STOPPED, WHEEL_IDLE, wheelGesture } from "@/lib/feedLogic";
import {
  TRACKPAD_LONG_SWIPES,
  TRACKPAD_LONG_SWIPES_MOVES,
  TRACKPAD_SESSION,
  TRACKPAD_SESSION_MOVES,
} from "@/test/fixtures/wheelTrace";
import { makeView } from "@/test/fixtures/cards";

describe("cardsToFetch", () => {
  test("keeps two cards ahead of the active one", () => {
    expect(cardsToFetch(0, 3)).toBe(0);
    expect(cardsToFetch(1, 3)).toBe(1);
    expect(cardsToFetch(2, 3)).toBe(2);
  });

  test("never asks for a negative count", () => {
    expect(cardsToFetch(0, 10)).toBe(0);
  });
});

describe("leaveBody", () => {
  test("is null for an ended card", () => {
    expect(leaveBody(makeView({ ended: true }), 5000)).toBeNull();
  });

  test("is a moved_on body with the time played", () => {
    expect(leaveBody(makeView({ started: true }), 3500)).toEqual({
      reason: "moved_on",
      started: true,
      elapsed_ms: 3500,
    });
  });
});

describe("stopwatch", () => {
  test("starts at zero and stopped", () => {
    expect(readWatch(STOPPED, 9000)).toBe(0);
  });

  test("counts only while running, across several runs", () => {
    let w = runWatch(STOPPED, true, 1000);
    expect(readWatch(w, 1500)).toBe(500);
    w = runWatch(w, false, 2000);
    expect(readWatch(w, 9000)).toBe(1000);
    w = runWatch(w, true, 10_000);
    w = runWatch(w, false, 10_250);
    expect(readWatch(w, 20_000)).toBe(1250);
  });

  test("starting a running watch or stopping a stopped one changes nothing", () => {
    const running = runWatch(STOPPED, true, 1000);
    expect(runWatch(running, true, 5000)).toBe(running);
    expect(runWatch(STOPPED, false, 5000)).toBe(STOPPED);
  });
});

describe("wheelGesture", () => {
  type Ev = { dy: number; at: number };

  /** A trackpad swipe: an event every 16ms, |dy| from `from` decaying by `decay` until it is under 1px. */
  function swipe(at: number, dir: 1 | -1, from = 60, decay = 0.93): Ev[] {
    const out: Ev[] = [];
    for (let dy = from; dy >= 1; dy *= decay, at += 16) out.push({ dy: dir * dy, at });
    return out;
  }

  /** Several swipes; a new touch cuts the previous swipe's momentum, as on a real trackpad. */
  function timeline(...swipes: Ev[][]): Ev[] {
    return swipes.flatMap((s, i) => (i + 1 < swipes.length ? s.filter((e) => e.at < swipes[i + 1][0].at) : s));
  }

  function replay(events: Ev[]): number[] {
    let state = WHEEL_IDLE;
    const moves: number[] = [];
    for (const { dy, at } of events) {
      const out = wheelGesture(state, dy, at);
      state = out.state;
      if (out.move !== 0) moves.push(out.move);
    }
    return moves;
  }

  test("one swipe moves exactly one card", () => {
    expect(replay(swipe(0, 1))).toEqual([1]);
  });

  test("down, then up 2s later", () => {
    expect(replay(timeline(swipe(0, 1), swipe(2000, -1)))).toEqual([1, -1]);
  });

  test("down, then up 600ms later while momentum is still arriving", () => {
    expect(replay(timeline(swipe(0, 1), swipe(600, -1)))).toEqual([1, -1]);
  });

  test("down, up, down, up 600ms apart", () => {
    expect(replay(timeline(swipe(0, 1), swipe(600, -1), swipe(1200, 1), swipe(1800, -1)))).toEqual([1, -1, 1, -1]);
  });

  test("a second down swipe 600ms later moves again", () => {
    expect(replay(timeline(swipe(0, 1), swipe(600, 1)))).toEqual([1, 1]);
  });

  test("a long, slowly decaying momentum tail (about 2s) is still one move", () => {
    const tail = swipe(0, 1, 60, 0.968);
    expect(tail[tail.length - 1].at).toBeGreaterThan(1900);
    expect(replay(tail)).toEqual([1]);
  });

  test("a swipe that ramps up before it decays is one move", () => {
    const ramp = [2, 5, 12, 10, 30, 60].map((dy, i) => ({ dy, at: i * 16 }));
    expect(replay(timeline([...ramp, ...swipe(96, 1, 55)]))).toEqual([1]);
  });

  test("small mouse-wheel deltas add up to one move, and a burst stays one move", () => {
    const notches = Array.from({ length: 8 }, (_, i) => ({ dy: 16, at: i * 50 }));
    expect(replay(notches)).toEqual([1]);
  });

  /** Index of the first event whose |dy| is at or under `size`. */
  const firstAtOrUnder = (events: Ev[], size: number) => events.findIndex((e) => Math.abs(e.dy) <= size);

  test.each([31, 22, 15])("a coalesced momentum frame (two frames in one) after |dy|≈%i is not a new swipe", (prev) => {
    const events = swipe(0, 1);
    const k = firstAtOrUnder(events, prev) + 1;
    const merged = { dy: events[k].dy + events[k + 1].dy, at: events[k + 1].at };
    expect(merged.dy / events[k - 1].dy).toBeGreaterThan(1.6);
    expect(replay([...events.slice(0, k), merged, ...events.slice(k + 2)])).toEqual([1]);
  });

  test.each([29, 14, 6.8])("a single -1 jitter in a tail at |dy|≈%s is not a reversal", (size) => {
    const events = swipe(0, 1);
    const k = firstAtOrUnder(events, size);
    const jitter = { dy: -1, at: events[k].at + 8 };
    expect(replay([...events.slice(0, k + 1), jitter, ...events.slice(k + 1)])).toEqual([1]);
  });

  test("a real reversal during the tail still moves up", () => {
    expect(replay(timeline(swipe(0, 1), swipe(600, -1, 30)))).toEqual([1, -1]);
  });

  test("a second down swipe that ramps up gently out of the tail moves again", () => {
    const tail = swipe(0, 1).filter((e) => e.at < 600);
    const ramp = [1, 2, 4, 6, 8, 9, 8, 8, 9, 49, 10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((dy, i) => ({ dy, at: 600 + i * 16 }));
    expect(replay([...tail, ...ramp])).toEqual([1, 1]);
  });

  test.each([
    [[20, 30, 45, 60, 40, 22, 18, 12, 12, 19, 21, 21, 20, 15, 10, 6, 3, 1]],
    [[20, 30, 45, 60, 40, 22, 18, 12, 12, 19, 21, 22, 23, 15, 10, 6, 3, 1]],
    [[1, 3, 10, 22, 28, 33, 75, 41, 48, 49, 50, 49, 46, 30, 20, 12, 6, 2, 1]],
    [[1, 1, 4, 35, 18, 57, 19, 21, 22, 23, 20, 12, 6, 3, 1]],
    [[2, 8, 15, 20, 45, 22, 25, 28, 31, 33, 30, 24, 16, 9, 4, 2, 1]],
    [[3, 8, 15, 26, 29, 30, 104, 40, 38, 37, 36, 35, 32, 53, 61, 63, 183, 61, 55, 47, 40, 31, 22, 14, 8, 4, 2, 1]],
  ])("a finger that slows and speeds up again inside one swipe is still one move: %j", (sizes) => {
    expect(replay(sizes.map((dy, i) => ({ dy, at: i * 16 })))).toEqual([1]);
  });

  test("a recorded trackpad session moves exactly one card per swipe", () => {
    const events = TRACKPAD_SESSION.map((dy, i) => ({ dy, at: i * 16 }));
    expect(replay(events)).toEqual(TRACKPAD_SESSION_MOVES);
  });

  test("recorded long swipes (speeding up, slowing, speeding up again) move exactly one card each", () => {
    const events = TRACKPAD_LONG_SWIPES.map(([dy, at]) => ({ dy, at }));
    expect(replay(events)).toEqual(TRACKPAD_LONG_SWIPES_MOVES);
  });

  test("a long swipe that re-accelerates after a coalesced frame is still one move", () => {
    const events = [3, 8, 15, 26, 29, 30, 104, 40, 38, 39, 38, 32, 53, 61, 63, 183, 61, 55, 47, 40, 31, 22, 14, 8, 4, 2, 1];
    expect(replay(events.map((dy, i) => ({ dy, at: i * 16 })))).toEqual([1]);
  });

  test("after 450ms of quiet the next notch is a new gesture", () => {
    expect(replay([{ dy: 100, at: 0 }, { dy: 100, at: 200 }, { dy: 100, at: 700 }])).toEqual([1, 1]);
  });
});
