import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import * as api from "@/lib/api";
import { makeGames } from "@/test/fixtures/games";

import GamesTab from "@/components/GamesTab";

vi.mock("@/lib/api", () => ({ games: vi.fn() }));

beforeEach(() => {
  vi.mocked(api.games).mockReset();
});

test("shows a loading card, then a tile per game", async () => {
  vi.mocked(api.games).mockResolvedValue(makeGames());
  render(<GamesTab />);
  expect(screen.getByText("Loading games…")).toBeInTheDocument();
  expect(await screen.findAllByRole("article")).toHaveLength(3);
  expect(screen.getByRole("heading", { name: "Games" })).toBeInTheDocument();
});

test("each game's button links to its one-game feed", async () => {
  vi.mocked(api.games).mockResolvedValue(makeGames());
  render(<GamesTab />);
  const tiles = await screen.findAllByRole("article");
  const hrefs = tiles.map((t) => within(t).getByRole("link")).map((a) => a.getAttribute("href"));
  expect(hrefs).toEqual(["/games/word_guess", "/games/word_ladder", "/games/mini_sudoku"]);
});

test("copy and button follow each game's solve history", async () => {
  vi.mocked(api.games).mockResolvedValue(
    makeGames({
      word_guess: { streak: 4, best_streak: 4, solved_today: 1 },
      word_ladder: { best_streak: 2 },
    }),
  );
  render(<GamesTab />);
  const [wg, wl, ms] = await screen.findAllByRole("article");
  expect(within(wg).getByText("4-day streak")).toBeInTheDocument();
  expect(within(wg).getByText("Solved today")).toBeInTheDocument();
  expect(within(wg).getByRole("link", { name: /Play/ })).toBeInTheDocument();
  expect(within(wl).getByText("No streak — solve today to start one")).toBeInTheDocument();
  expect(within(wl).getByRole("link", { name: /Play/ })).toBeInTheDocument();
  expect(within(ms).getByText("Solve one to start a streak")).toBeInTheDocument();
  expect(within(ms).getByRole("link", { name: /Try it/ })).toBeInTheDocument();
  expect(within(ms).queryByText("Solved today")).not.toBeInTheDocument();
});

test("an unreachable server shows an error with Try again", async () => {
  vi.mocked(api.games).mockRejectedValueOnce(new Error("down"));
  vi.mocked(api.games).mockResolvedValueOnce(makeGames());
  render(<GamesTab />);
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findAllByRole("article")).toHaveLength(3);
});
