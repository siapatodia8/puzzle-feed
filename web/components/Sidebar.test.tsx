import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import Sidebar from "@/components/Sidebar";
import * as api from "@/lib/api";
import { resetLives, setLivesLeft } from "@/lib/lives";
import { announceProgress } from "@/lib/progressEvents";
import { makeGames } from "@/test/fixtures/games";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/api", () => ({ games: vi.fn(), lives: vi.fn() }));

beforeEach(() => {
  vi.mocked(api.games).mockReset().mockResolvedValue(makeGames());
  vi.mocked(api.lives).mockReset().mockResolvedValue({ max: 3, used: 1, left: 2 });
  resetLives();
});

test("links to the three tabs", () => {
  render(<Sidebar />);
  expect(screen.getByRole("link", { name: /For you/ })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: /Games/ })).toHaveAttribute("href", "/games");
  expect(screen.getByRole("link", { name: /Stats/ })).toHaveAttribute("href", "/stats");
});

test("marks the current tab", () => {
  render(<Sidebar />);
  expect(screen.getByRole("link", { name: /For you/ })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: /Games/ })).not.toHaveAttribute("aria-current");
});

test("shows the Nybblets wordmark", () => {
  render(<Sidebar />);
  expect(screen.getByText("Nybblets")).toBeInTheDocument();
});

test("Today's progress counts streaks at the goal and how many were kept today", async () => {
  vi.mocked(api.games).mockResolvedValue(
    makeGames({
      word_guess: { streak: 3, best_streak: 3, solved_today: 1 },
      word_ladder: { streak: 6, best_streak: 8, solved_today: 0 },
    }),
  );
  render(<Sidebar />);
  expect(await screen.findByText("1 of 2")).toBeInTheDocument();
  expect(screen.getByText("Longest streak 8")).toBeInTheDocument();
});

test("with no streak at the goal it shows today's solves", async () => {
  vi.mocked(api.games).mockResolvedValue(makeGames({ mini_sudoku: { streak: 1, best_streak: 1, solved_today: 2 } }));
  render(<Sidebar />);
  expect(await screen.findByText("Solved today: 2")).toBeInTheDocument();
});

test("updates after a puzzle is solved", async () => {
  vi.mocked(api.games).mockResolvedValueOnce(makeGames({ word_guess: { streak: 3, best_streak: 3 } }));
  render(<Sidebar />);
  expect(await screen.findByText("0 of 1")).toBeInTheDocument();
  vi.mocked(api.games).mockResolvedValue(makeGames({ word_guess: { streak: 4, best_streak: 4, solved_today: 1 } }));
  act(() => announceProgress());
  expect(await screen.findByText("All streaks kept")).toBeInTheDocument();
});

test("keeps the last numbers when a reload can't reach the server", async () => {
  vi.mocked(api.games).mockResolvedValueOnce(makeGames({ mini_sudoku: { streak: 1, best_streak: 1, solved_today: 2 } }));
  render(<Sidebar />);
  expect(await screen.findByText("Solved today: 2")).toBeInTheDocument();
  vi.mocked(api.games).mockRejectedValue(new Error("down"));
  act(() => announceProgress());
  await waitFor(() => expect(api.games).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Solved today: 2")).toBeInTheDocument();
});

test("reloads when the page is shown again (a laptop asleep over midnight)", async () => {
  render(<Sidebar />);
  await act(async () => {});
  expect(api.games).toHaveBeenCalledTimes(1);
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(api.games).toHaveBeenCalledTimes(2);
});

test("reloads at local midnight so a new day starts fresh", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
  vi.setSystemTime(new Date(2026, 10, 23, 23, 59, 30));
  render(<Sidebar />);
  await act(async () => {});
  expect(api.games).toHaveBeenCalledTimes(1);
  await act(async () => {
    vi.advanceTimersByTime(31_000);
  });
  expect(api.games).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});

const livesImg = (left: number) => screen.findByRole("img", { name: `${left} of 3 lives left · resets at midnight` });

test("shows today's lives as hearts, loaded from GET /lives", async () => {
  render(<Sidebar />);
  expect(await livesImg(2)).toBeInTheDocument();
  expect(document.querySelectorAll('[data-heart="used"]')).toHaveLength(1);
  expect(screen.getByText("2 lives left")).toBeInTheDocument();
});

test("the hearts follow a move's lives_left without another GET", async () => {
  render(<Sidebar />);
  await livesImg(2);
  act(() => setLivesLeft(0));
  expect(await livesImg(0)).toBeInTheDocument();
  expect(api.lives).toHaveBeenCalledTimes(1);
});

test("the hearts reload when the page is shown again", async () => {
  render(<Sidebar />);
  await livesImg(2);
  vi.mocked(api.lives).mockResolvedValue({ max: 3, used: 0, left: 3 });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(await livesImg(3)).toBeInTheDocument();
});

test("the hearts reload at local midnight", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
  vi.setSystemTime(new Date(2026, 10, 23, 23, 59, 30));
  render(<Sidebar />);
  await act(async () => {});
  expect(api.lives).toHaveBeenCalledTimes(1);
  vi.mocked(api.lives).mockResolvedValue({ max: 3, used: 0, left: 3 });
  await act(async () => {
    vi.advanceTimersByTime(31_000);
  });
  expect(api.lives).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("img", { name: "3 of 3 lives left · resets at midnight" })).toBeInTheDocument();
  vi.useRealTimers();
});
