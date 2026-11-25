import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Feed from "@/components/Feed";
import * as api from "@/lib/api";
import { resetLeaves } from "@/lib/activeCard";
import { makeView } from "@/test/fixtures/cards";
import { settle } from "@/test/settle";
import type { Card, CardView } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
  unlike: vi.fn(),
  undoShowLess: vi.fn(),
  passCard: vi.fn(),
}));

let observed: Element[] = [];
let ioCallback: IntersectionObserverCallback = () => {};
const scrollIntoView = vi.fn();

class FakeObserver {
  constructor(cb: IntersectionObserverCallback) {
    ioCallback = cb;
  }
  observe(el: Element) {
    observed.push(el);
  }
  unobserve() {}
  disconnect() {
    observed = [];
  }
}

function card(id: number): Card {
  const view: Partial<CardView> = makeView({ card_id: id });
  delete view.started;
  return view as Card;
}

/** Wait until the cards are on screen and observed (effects can run after the DOM commits). */
async function cardsReady(count: number) {
  await settle(() => observed.length === count);
  expect(observed).toHaveLength(count);
}

/** Wait (in React turns, not milliseconds) until `count` Word guess cards show. */
async function cardsShown(count: number) {
  await settle(() => screen.queryAllByText("Word guess").length === count);
  expect(screen.getAllByText("Word guess")).toHaveLength(count);
}

async function textShown(text: string) {
  await settle(() => screen.queryByText(text) !== null);
  expect(screen.getByText(text)).toBeInTheDocument();
}

function showCard(index: number) {
  const target = observed.find((el) => el.getAttribute("data-card-index") === String(index))!;
  act(() =>
    ioCallback(
      [{ target, isIntersecting: true, intersectionRatio: 0.9 } as unknown as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
}

let now = 0;
/** Fake only Date, then move it forward to stand for time spent on a card. */
const clock = () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  now = 100_000;
  vi.setSystemTime(now);
};
const advance = (ms: number) => {
  now += ms;
  vi.setSystemTime(now);
};

beforeEach(() => {
  resetLeaves();
  observed = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockReset();
  vi.mocked(api.nextCards).mockReset();
  vi.mocked(api.passCard).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.endCard).mockReset().mockResolvedValue({
    signal: null,
    level_before: 1,
    level_after: 1,
    reveal: { answer: "crane" },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const scroller = () => document.querySelector("[data-feed-scroller]")!;
const scrolledTo = () => scrollIntoView.mock.contexts.map((el) => (el as Element).getAttribute("data-card-index"));

async function feedWithCards() {
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4), card(5)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  // Wheel gestures are timed from event timestamps (Date.now() in jsdom), so fake Date as well.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
}

test("shows a loading card, then the first three cards", async () => {
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed />);
  expect(screen.getByText("Loading puzzles…")).toBeInTheDocument();
  await cardsShown(3);
  expect(api.nextCards).toHaveBeenCalledWith(3);
});

test("shows an error with Try again when the server can't be reached", async () => {
  vi.mocked(api.nextCards).mockRejectedValueOnce(new Error("down"));
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  render(<Feed />);
  await textShown("Couldn't reach the puzzle server");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await cardsShown(3);
});

test("moving to the next card tops up the feed and ends nothing yet", async () => {
  clock();
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  advance(2000);
  showCard(1);
  showCard(1);
  await settle(() => vi.mocked(api.nextCards).mock.calls.length === 2);
  expect(api.nextCards).toHaveBeenCalledTimes(2);
  expect(api.nextCards).toHaveBeenLastCalledWith(1);
  expect(api.endCard).not.toHaveBeenCalled();
});

test("a seen card is passed once, not ended, when the feed is two cards past it", async () => {
  clock();
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4), card(5)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  advance(2000);
  showCard(1);
  advance(500);
  showCard(2);
  await settle(() => vi.mocked(api.passCard).mock.calls.length === 1);
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.passCard).toHaveBeenCalledWith(1, { elapsed_ms: 2000 });
  expect(api.endCard).not.toHaveBeenCalled();
});

test("flying past cards in under 1.5s each sends nothing", async () => {
  clock();
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4), card(5)]);
  render(<Feed />);
  await cardsReady(3);
  for (const i of [0, 1, 2]) {
    showCard(i);
    advance(400);
  }
  await settle(() => observed.length > 3);
  expect(observed.length).toBeGreaterThan(3);
  showCard(3);
  act(() => window.dispatchEvent(new Event("pagehide")));
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("ArrowDown scrolls to exactly the next card", async () => {
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  await userEvent.keyboard("{ArrowDown}");
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  const target = scrollIntoView.mock.contexts[0] as Element;
  expect(target.getAttribute("data-card-index")).toBe("1");
});

test("ArrowDown that a game already handled is ignored", async () => {
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed />);
  await cardsReady(3);
  const stop = (e: KeyboardEvent) => e.preventDefault();
  window.addEventListener("keydown", stop, true);
  await userEvent.keyboard("{ArrowDown}");
  window.removeEventListener("keydown", stop, true);
  expect(scrollIntoView).not.toHaveBeenCalled();
});

test("one wheel notch moves exactly one card", async () => {
  await feedWithCards();
  fireEvent.wheel(scroller(), { deltaY: 100 });
  expect(scrolledTo()).toEqual(["1"]);
});

test("a burst of wheel events within the lock moves one card", async () => {
  await feedWithCards();
  for (let i = 0; i < 10; i++) {
    fireEvent.wheel(scroller(), { deltaY: 60 });
    act(() => vi.advanceTimersByTime(30));
  }
  expect(scrolledTo()).toEqual(["1"]);
});

test("after the lock, another wheel gesture moves again", async () => {
  await feedWithCards();
  fireEvent.wheel(scroller(), { deltaY: 100 });
  showCard(1);
  act(() => vi.advanceTimersByTime(600));
  fireEvent.wheel(scroller(), { deltaY: 100 });
  expect(scrolledTo()).toEqual(["1", "2"]);
});

test("a small wheel delta waits until it adds up", async () => {
  await feedWithCards();
  fireEvent.wheel(scroller(), { deltaY: 15 });
  expect(scrolledTo()).toEqual([]);
  fireEvent.wheel(scroller(), { deltaY: 30 });
  expect(scrolledTo()).toEqual(["1"]);
});

test("a negative wheel delta moves up", async () => {
  await feedWithCards();
  showCard(1);
  fireEvent.wheel(scroller(), { deltaY: -100 });
  expect(scrolledTo()).toEqual(["0"]);
});

test("two quick wheel gestures move two cards before the observer catches up", async () => {
  await feedWithCards();
  fireEvent.wheel(scroller(), { deltaY: 100 });
  act(() => vi.advanceTimersByTime(600));
  fireEvent.wheel(scroller(), { deltaY: 100 });
  expect(scrolledTo()).toEqual(["1", "2"]);
});

test("reversing straight away goes back to the card you came from", async () => {
  await feedWithCards();
  fireEvent.wheel(scroller(), { deltaY: 100 });
  act(() => vi.advanceTimersByTime(16));
  fireEvent.wheel(scroller(), { deltaY: -100 });
  expect(scrolledTo()).toEqual(["1", "0"]);
});

test("two quick ArrowDowns move two cards", async () => {
  await feedWithCards();
  fireEvent.keyDown(window, { key: "ArrowDown" });
  fireEvent.keyDown(window, { key: "ArrowDown" });
  expect(scrolledTo()).toEqual(["1", "2"]);
});

test("focus left in a card that is no longer active moves off it", async () => {
  await feedWithCards();
  const card0 = document.querySelector('[data-card-index="0"]')!;
  const like = card0.querySelector<HTMLButtonElement>('button[aria-label="Like"]')!;
  like.focus();
  expect(card0.contains(document.activeElement)).toBe(true);
  showCard(1);
  expect(card0.contains(document.activeElement)).toBe(false);
});

test("focus outside the cards is left alone when the active card changes", async () => {
  await feedWithCards();
  const next = screen.getByRole("button", { name: "Next card" });
  next.focus();
  showCard(1);
  expect(document.activeElement).toBe(next);
});

test("the wheel's default scroll is cancelled", async () => {
  await feedWithCards();
  const notCancelled = fireEvent.wheel(scroller(), { deltaY: 100 });
  expect(notCancelled).toBe(false);
});

test("pagehide passes the active card and a pending one, once each", async () => {
  clock();
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  advance(2000);
  showCard(1);
  advance(3000);
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pagehide"));
  });
  expect(api.passCard).toHaveBeenCalledTimes(2);
  expect(api.passCard).toHaveBeenCalledWith(1, expect.objectContaining({ elapsed_ms: 2000 }));
  expect(api.passCard).toHaveBeenCalledWith(2, expect.objectContaining({ elapsed_ms: 3000 }));
  expect(api.endCard).not.toHaveBeenCalled();
});

test("when a top-up brings no new cards, the feed says so and can try again", async () => {
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  showCard(1);
  await textShown("No more puzzles right now");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settle(() => screen.queryByText("No more puzzles right now") === null);
  expect(screen.queryByText("No more puzzles right now")).not.toBeInTheDocument();
  await cardsShown(4);
});

test("an empty first load says there are no puzzles, with Try again", async () => {
  vi.mocked(api.nextCards).mockResolvedValueOnce([]);
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed />);
  await textShown("No more puzzles right now");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await cardsShown(3);
});

// Task 11b: the card loader and the How to play switch are props.
test("loads cards with a loader prop instead of nextCards", async () => {
  const load = vi.fn().mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed load={load} />);
  await cardsShown(3);
  expect(load).toHaveBeenCalledWith(3);
  expect(api.nextCards).not.toHaveBeenCalled();
});

test("the For you feed still shows the i button; showHowTo={false} hides it on every card", async () => {
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  const { unmount } = render(<Feed />);
  await cardsReady(3);
  expect(screen.getAllByRole("button", { name: "How to play" })).toHaveLength(3);
  unmount();
  observed = [];
  render(<Feed load={() => Promise.resolve([card(4), card(5), card(6)])} showHowTo={false} />);
  await cardsReady(3);
  expect(screen.queryByRole("button", { name: "How to play" })).not.toBeInTheDocument();
});
