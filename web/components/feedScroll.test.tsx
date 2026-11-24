import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Feed from "@/components/Feed";
import * as api from "@/lib/api";
import { resetLeaves } from "@/lib/activeCard";
import { makeLadderView, makeView } from "@/test/fixtures/cards";
import type { Card, CardView } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
  unlike: vi.fn(),
  undoShowLess: vi.fn(),
  revealAnswer: vi.fn(),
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

const asCard = (view: Partial<CardView>): Card => {
  const c = { ...view };
  delete c.started;
  return c as Card;
};

const WORDS = ["cold", "cord", "card", "ward", "word", "wore", "wire", "wise", "wile", "mile", "male", "mole"];
const longPath = (n: number) => Array.from({ length: n }, (_, i) => WORDS[i % WORDS.length]);

function showCard(index: number) {
  const target = observed.find((el) => el.getAttribute("data-card-index") === String(index))!;
  act(() =>
    ioCallback(
      [{ target, isIntersecting: true, intersectionRatio: 0.9 } as unknown as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
}

const scrolledTo = () => scrollIntoView.mock.contexts.map((el) => (el as Element).getAttribute("data-card-index"));
const ladderCard = () => document.querySelector('[data-card-index="1"]') as HTMLElement;

/** Fake the scroll geometry jsdom lacks. */
function geometry(el: HTMLElement, scrollTop: number, clientHeight = 200, scrollHeight = 800) {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
  el.scrollTop = scrollTop;
}

/** Cards 0 and 2 are plain; the active card, 1, is the ladder. */
async function feedWithLadder(ladder: CardView) {
  vi.mocked(api.nextCards).mockResolvedValueOnce([asCard(makeView({ card_id: 10 })), asCard(ladder), asCard(makeView({ card_id: 12 }))]);
  vi.mocked(api.nextCards).mockResolvedValue([]);
  render(<Feed />);
  await waitFor(() => expect(observed).toHaveLength(3));
  showCard(1);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  scrollIntoView.mockReset();
}

beforeEach(() => {
  resetLeaves();
  observed = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockReset();
  vi.mocked(api.nextCards).mockReset();
  vi.mocked(api.endCard).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const longLadder = () => makeLadderView({ card_id: 11, progress: { path: longPath(40), undo_used: false } });
const steps = () => within(ladderCard()).getByTestId("ladder-steps");
const gesture = () => act(() => vi.advanceTimersByTime(1000));

test("wheel on a step row, mid-scroll, scrolls the box and leaves the feed", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 300);
  fireEvent.wheel(steps().querySelector('[role="listitem"]')!, { deltaY: 100 });
  expect(scrolledTo()).toEqual([]);
  fireEvent.wheel(steps().querySelector('[role="listitem"]')!, { deltaY: -100 });
  expect(scrolledTo()).toEqual([]);
});

test("wheel down at the bottom of the steps moves the feed exactly one card", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 600);
  fireEvent.wheel(steps().querySelector('[role="listitem"]')!, { deltaY: 100 });
  expect(scrolledTo()).toEqual(["2"]);
});

test("wheel up at the top of the steps moves the feed back exactly one card", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 0);
  fireEvent.wheel(steps().querySelector('[role="listitem"]')!, { deltaY: -100 });
  expect(scrolledTo()).toEqual(["0"]);
});

test("wheel on the start or target row moves the feed even while the steps could scroll", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 300);
  const list = within(ladderCard()).getByRole("list", { name: "Ladder" });
  fireEvent.wheel(list.querySelector('[data-part="start"] [role="listitem"]')!, { deltaY: 100 });
  expect(scrolledTo()).toEqual(["2"]);
  gesture();
  fireEvent.wheel(list.querySelector('[data-part="target"] [role="listitem"]')!, { deltaY: -100 });
  expect(scrolledTo()).toEqual(["2", "1"]);
});

test("the result's mini ladder takes the wheel mid-scroll and hands it back at its edges", async () => {
  const fromLast = longPath(8);
  vi.mocked(api.endCard).mockResolvedValue({
    signal: null,
    level_before: 1,
    level_after: 1,
    reveal: { path: ["cold", "cord", "card", "ward", "warm"], shortest_count: 2, from_last: { word: "cord", path: fromLast } },
  });
  await feedWithLadder(makeLadderView({ card_id: 11 }));
  vi.useRealTimers();
  fireEvent.click(within(ladderCard()).getByRole("button", { name: "Give up" }));
  const mini = (await within(ladderCard()).findByRole("list", { name: "Shortest path from CORD" })).parentElement as HTMLElement;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  scrollIntoView.mockReset();
  const row = mini.querySelector('[role="listitem"]')!;

  geometry(mini, 50, 156, 400);
  fireEvent.wheel(row, { deltaY: 100 });
  expect(scrolledTo()).toEqual([]);

  geometry(mini, 244, 156, 400);
  fireEvent.wheel(row, { deltaY: 100 });
  expect(scrolledTo()).toEqual(["2"]);
  gesture();

  geometry(mini, 0, 156, 400);
  fireEvent.wheel(row, { deltaY: -100 });
  expect(scrolledTo()).toEqual(["2", "1"]);
});
