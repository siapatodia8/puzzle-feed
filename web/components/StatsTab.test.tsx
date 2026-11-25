import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import StatsTab from "@/components/StatsTab";
import * as api from "@/lib/api";
import { makeStats, makeStatsGames } from "@/test/fixtures/stats";

vi.mock("@/lib/api", () => ({ stats: vi.fn() }));

beforeEach(() => {
  vi.mocked(api.stats).mockReset();
});

const PLAYED = makeStats({
  solved: 137,
  win_rate: 0.75,
  best_streak: 12,
  per_game: makeStatsGames({
    word_guess: { level: 5, streak: 4, best_streak: 12, easy: 20, medium: 31, hard: 4 },
    word_ladder: { level: 3, easy: 25, medium: 9, best_streak: 6 },
  }),
});

test("shows a loading card, then the heading and summary strip", async () => {
  vi.mocked(api.stats).mockResolvedValue(PLAYED);
  render(<StatsTab />);
  expect(screen.getByText("Loading stats…")).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Stats" })).toBeInTheDocument();
  const strip = screen.getByTestId("summary");
  expect(strip).toHaveTextContent("137 puzzles solved");
  expect(strip).toHaveTextContent("75% win rate");
  expect(strip).toHaveTextContent("best streak 12");
});

test("win rate is a whole percent", async () => {
  vi.mocked(api.stats).mockResolvedValue(makeStats({ solved: 3, win_rate: 0.6667 }));
  render(<StatsTab />);
  expect(await screen.findByText(/67% win rate/)).toBeInTheDocument();
});

test("one table row per game with level, Easy / Medium / Hard counts and streak", async () => {
  vi.mocked(api.stats).mockResolvedValue(PLAYED);
  render(<StatsTab />);
  await screen.findByRole("heading", { name: "Stats" });
  const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
  expect(headers).toEqual(["Game", "Level", "Difficulty", "Streak"]);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows).toHaveLength(3);
  const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((c) => c.textContent);
  expect(cells(rows[0])).toEqual(["Word guess", "5", "Easy 20 · Medium 31 · Hard 4", "4 · best 12"]);
  expect(cells(rows[1])).toEqual(["Word ladder", "3", "Easy 25 · Medium 9 · Hard 0", "0 · best 6"]);
  expect(cells(rows[2])).toEqual(["Mini sudoku", "1", "Easy 0 · Medium 0 · Hard 0", "0"]);
});

test("a new player sees zeros, an empty calendar and no error", async () => {
  vi.mocked(api.stats).mockResolvedValue(makeStats());
  render(<StatsTab />);
  expect(await screen.findByTestId("summary")).toHaveTextContent("0 puzzles solved");
  expect(screen.getByTestId("summary")).toHaveTextContent("0% win rate");
  expect(screen.getByText("0 active days · current streak 0")).toBeInTheDocument();
});

test("the calendar is on the page", async () => {
  vi.mocked(api.stats).mockResolvedValue(PLAYED);
  render(<StatsTab />);
  await screen.findByRole("heading", { name: "Stats" });
  expect(screen.getByRole("heading", { name: "Activity" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Full year" })).toBeInTheDocument();
});

test("a failed load offers Try again", async () => {
  vi.mocked(api.stats).mockRejectedValueOnce(new Error("down")).mockResolvedValue(PLAYED);
  render(<StatsTab />);
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByTestId("summary")).toBeInTheDocument();
});

test("one solve reads \"1 puzzle solved\"", async () => {
  vi.mocked(api.stats).mockResolvedValue(makeStats({ solved: 1, win_rate: 1 }));
  render(<StatsTab />);
  expect(await screen.findByText(/1 puzzle solved/)).toBeInTheDocument();
  expect(screen.queryByText(/1 puzzles/)).not.toBeInTheDocument();
});

test("the difficulty bar is labelled and sized by the counts; no solves leaves it empty", async () => {
  vi.mocked(api.stats).mockResolvedValue(PLAYED);
  render(<StatsTab />);
  const bar = await screen.findByRole("img", { name: "Easy 20 · Medium 31 · Hard 4" });
  const widths = [...bar.querySelectorAll("span[style]")].map((e) => (e as HTMLElement).style.width);
  [20, 31, 4].forEach((n, i) => expect(parseFloat(widths[i])).toBeCloseTo((n / 55) * 100, 2));
  const empty = screen.getByRole("img", { name: "Easy 0 · Medium 0 · Hard 0" });
  expect(empty.querySelectorAll("span[style]")).toHaveLength(0);
});
