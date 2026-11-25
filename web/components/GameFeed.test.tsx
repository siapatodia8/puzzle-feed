import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import GameFeed from "@/components/GameFeed";
import * as api from "@/lib/api";
import { resetLeaves } from "@/lib/activeCard";
import { makeLadderView } from "@/test/fixtures/cards";
import type { Card, CardView } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  gamePuzzle: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
  unlike: vi.fn(),
  undoShowLess: vi.fn(),
  passCard: vi.fn(),
}));

let n = 0;
function ladder(): Card {
  const view: Partial<CardView> = makeLadderView({ card_id: ++n });
  delete view.started;
  return view as Card;
}

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  n = 0;
  resetLeaves();
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(api.gamePuzzle).mockReset().mockImplementation(async () => ladder());
  vi.mocked(api.nextCards).mockReset();
});

test("loads its cards from the game's puzzle endpoint, never the For you feed", async () => {
  render(<GameFeed game="word_ladder" />);
  expect(await screen.findAllByRole("article", { name: "Word ladder" })).toHaveLength(3);
  expect(api.gamePuzzle).toHaveBeenCalledWith("word_ladder");
  expect(api.nextCards).not.toHaveBeenCalled();
});

test("the header has an All games link back to /games and the game's name", async () => {
  render(<GameFeed game="word_ladder" />);
  await screen.findAllByRole("article");
  const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
  expect(within(header).getByRole("link", { name: /All games/ })).toHaveAttribute("href", "/games");
  expect(within(header).getByRole("heading", { level: 1, name: "Word ladder" })).toBeInTheDocument();
});

test("cards in this view have no i button; the header's How to play is the only one", async () => {
  render(<GameFeed game="word_ladder" />);
  await screen.findAllByRole("article");
  expect(screen.getAllByRole("button", { name: "How to play" })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1 }).closest("header")).toContainElement(screen.getByRole("button", { name: "How to play" }));
});

test("How to play opens the game's rules panel beside the cards, and its close button closes it", async () => {
  render(<GameFeed game="word_ladder" />);
  await screen.findAllByRole("article");
  expect(screen.queryByRole("region", { name: "How to play" })).not.toBeInTheDocument();
  const open = screen.getByRole("button", { name: "How to play" });
  await userEvent.click(open);
  const panel = screen.getByRole("region", { name: "How to play" });
  expect(within(panel).getByText(/Change one letter at a time/)).toBeInTheDocument();
  expect(open).toHaveAttribute("aria-expanded", "true");
  await userEvent.click(within(panel).getByRole("button", { name: "Close how to play" }));
  expect(screen.queryByRole("region", { name: "How to play" })).not.toBeInTheDocument();
  expect(open).toHaveFocus();
});

test("Escape closes the panel and Got it does too", async () => {
  render(<GameFeed game="word_ladder" />);
  await screen.findAllByRole("article");
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("region", { name: "How to play" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "How to play" })).not.toBeInTheDocument());
});

test("if a later card fails to load, the cards that arrived are kept", async () => {
  vi.mocked(api.gamePuzzle)
    .mockReset()
    .mockImplementationOnce(async () => ladder())
    .mockRejectedValue(new Error("down"));
  render(<GameFeed game="word_ladder" />);
  expect(await screen.findAllByRole("article", { name: "Word ladder" })).toHaveLength(1);
});

test("while the panel is open the card nav is hidden and the arrow keys don't move the feed", async () => {
  render(<GameFeed game="word_ladder" />);
  await screen.findAllByRole("article");
  expect(screen.getByRole("navigation", { name: "Cards" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  expect(screen.queryByRole("navigation", { name: "Cards" })).not.toBeInTheDocument();
  vi.mocked(Element.prototype.scrollIntoView).mockClear();
  await userEvent.keyboard("{ArrowDown}");
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("navigation", { name: "Cards" })).toBeInTheDocument();
});
