import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Feed from "@/components/Feed";
import * as api from "@/lib/api";
import { makeView } from "@/lib/testCards";
import type { Card, CardView } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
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
  delete view.shown_at;
  delete view.started;
  return view as Card;
}

/** Wait until the cards are on screen and observed (effects can run after the DOM commits). */
async function cardsReady(count: number) {
  await waitFor(() => expect(observed).toHaveLength(count));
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

beforeEach(() => {
  observed = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockReset();
  vi.mocked(api.nextCards).mockReset();
  vi.mocked(api.endCard).mockReset().mockResolvedValue({
    signal: null,
    level_before: 1,
    level_after: 1,
    reveal: { answer: "crane" },
  });
});

afterEach(() => vi.unstubAllGlobals());

test("shows a loading card, then the first three cards", async () => {
  vi.mocked(api.nextCards).mockResolvedValue([card(1), card(2), card(3)]);
  render(<Feed />);
  expect(screen.getByText("Loading puzzles…")).toBeInTheDocument();
  expect(await screen.findAllByText("Word guess")).toHaveLength(3);
  expect(api.nextCards).toHaveBeenCalledWith(3);
});

test("shows an error with Try again when the server can't be reached", async () => {
  vi.mocked(api.nextCards).mockRejectedValueOnce(new Error("down"));
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  render(<Feed />);
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findAllByText("Word guess")).toHaveLength(3);
});

test("moving to the next card ends the previous one once and tops up the feed", async () => {
  vi.mocked(api.nextCards).mockResolvedValueOnce([card(1), card(2), card(3)]);
  vi.mocked(api.nextCards).mockResolvedValue([card(4)]);
  render(<Feed />);
  await cardsReady(3);
  showCard(0);
  showCard(1);
  showCard(1);
  await waitFor(() => expect(api.nextCards).toHaveBeenCalledTimes(2));
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "moved_on" }));
  expect(api.nextCards).toHaveBeenLastCalledWith(1);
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
