import { describe, expect, test } from "vitest";

import { cardsToFetch, leaveBody, readWatch, runWatch, STOPPED } from "@/lib/feedLogic";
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
