import { act, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Feed from "@/components/Feed";
import * as api from "@/lib/api";
import { resetLeaves } from "@/lib/activeCard";
import { makeLadderView, makeView } from "@/test/fixtures/cards";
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
const ladderCard = () => document.querySelector('[data-card-index="2"]') as HTMLElement;

/** Fake the scroll geometry jsdom lacks. */
function geometry(el: HTMLElement, scrollTop: number, clientHeight = 200, scrollHeight = 800) {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
  el.scrollTop = scrollTop;
}

/** Five cards; the active card, 2, is the ladder, so a double move would land on 4 (or 0), not stop at the edge. */
async function feedWithLadder(ladder: CardView) {
  const plain = (id: number) => asCard(makeView({ card_id: id }));
  vi.mocked(api.nextCards).mockResolvedValueOnce([plain(10), plain(11), asCard(ladder), plain(13), plain(14)]);
  vi.mocked(api.nextCards).mockResolvedValue([]);
  render(<Feed />);
  await settle(() => observed.length === 5);
  expect(observed).toHaveLength(5);
  showCard(2);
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

const longLadder = () => makeLadderView({ card_id: 12, progress: { path: longPath(40) } });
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

/** Several wheel events inside one gesture (no time passes), like trackpad momentum. */
const momentum = (el: Element, deltaY: number, n = 4) => {
  for (let i = 0; i < n; i++) fireEvent.wheel(el, { deltaY });
};

test("wheel down at the bottom of the steps moves the feed exactly one card, however many events", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 600);
  momentum(steps().querySelector('[role="listitem"]')!, 100);
  expect(scrolledTo()).toEqual(["3"]);
});

test("wheel up at the top of the steps moves the feed back exactly one card, however many events", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 0);
  momentum(steps().querySelector('[role="listitem"]')!, -100);
  expect(scrolledTo()).toEqual(["1"]);
});

test("wheel on the start or target row moves the feed even while the steps could scroll", async () => {
  await feedWithLadder(longLadder());
  geometry(steps(), 300);
  const list = within(ladderCard()).getByRole("list", { name: "Ladder" });
  momentum(list.querySelector('[data-part="start"] [role="listitem"]')!, 100);
  expect(scrolledTo()).toEqual(["3"]);
  gesture();
  momentum(list.querySelector('[data-part="target"] [role="listitem"]')!, -100);
  expect(scrolledTo()).toEqual(["3", "2"]);
});

test("the result's mini ladder takes the wheel mid-scroll and hands it back at its edges", async () => {
  const fromLast = longPath(8);
  vi.mocked(api.endCard).mockResolvedValue({
    signal: null,
    level_before: 1,
    level_after: 1,
    reveal: { path: ["cold", "cord", "card", "ward", "warm"], shortest_count: 2, from_last: { word: "cord", path: fromLast } },
  });
  await feedWithLadder(makeLadderView({ card_id: 12 }));
  vi.useRealTimers();
  fireEvent.click(within(ladderCard()).getByRole("button", { name: "Give up" }));
  const miniList = () => within(ladderCard()).queryByRole("list", { name: "Shortest path from CORD" });
  await settle(() => miniList() !== null);
  expect(miniList()).not.toBeNull();
  const mini = miniList()!.parentElement as HTMLElement;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  scrollIntoView.mockReset();
  const row = mini.querySelector('[role="listitem"]')!;

  geometry(mini, 50, 156, 400);
  fireEvent.wheel(row, { deltaY: 100 });
  expect(scrolledTo()).toEqual([]);

  fireEvent.wheel(row, { deltaY: -100 });
  expect(scrolledTo()).toEqual([]);

  geometry(mini, 244, 156, 400);
  momentum(row, 100);
  expect(scrolledTo()).toEqual(["3"]);
  gesture();

  geometry(mini, 0, 156, 400);
  momentum(row, -100);
  expect(scrolledTo()).toEqual(["3", "2"]);
});
