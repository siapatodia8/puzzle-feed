import { describe, expect, test } from "vitest";

import { cardsToFetch, leaveBody } from "@/lib/feedLogic";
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

  test("is a moved_on body with the time since the card was shown", () => {
    expect(leaveBody(makeView({ shown_at: 1000, started: true }), 4500)).toEqual({
      reason: "moved_on",
      started: true,
      elapsed_ms: 3500,
    });
  });

  test("counts zero time for a card that was never shown", () => {
    expect(leaveBody(makeView({ shown_at: null }), 4500)).toEqual({
      reason: "moved_on",
      started: false,
      elapsed_ms: 0,
    });
  });
});
