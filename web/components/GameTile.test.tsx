import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import GameTile from "@/components/GameTile";
import { makeGame } from "@/test/fixtures/games";

const tile = () => screen.getByRole("article");

test("a game never solved says to solve one, and offers Try it", () => {
  render(<GameTile game={makeGame()} />);
  expect(screen.getByText("Solve one to start a streak")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Try it/ })).toHaveAttribute("href", "/games/word_guess");
  expect(screen.queryByRole("link", { name: /^Play/ })).not.toBeInTheDocument();
  expect(tile()).toHaveAttribute("data-streak", "none");
});

test("link names say which game they open", () => {
  const { rerender } = render(<GameTile game={makeGame({ game: "mini_sudoku", name: "Mini sudoku" })} />);
  expect(screen.getByRole("link", { name: "Try it Mini sudoku" })).toBeInTheDocument();
  rerender(<GameTile game={makeGame({ streak: 2, best_streak: 2 })} />);
  expect(screen.getByRole("link", { name: "Play Word guess" })).toBeInTheDocument();
});

test("a lapsed streak says to solve today, and offers Play", () => {
  render(<GameTile game={makeGame({ best_streak: 5 })} />);
  expect(screen.getByText("No streak — solve today to start one")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Play/ })).toHaveAttribute("href", "/games/word_guess");
  expect(tile()).toHaveAttribute("data-streak", "lapsed");
});

test("a live streak shows the day count, and offers Play", () => {
  render(<GameTile game={makeGame({ streak: 4, best_streak: 4 })} />);
  expect(screen.getByText("4-day streak")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Play/ })).toBeInTheDocument();
  expect(tile()).toHaveAttribute("data-streak", "live");
});

test("shows the name, the one-line description, the level and the game's color", () => {
  render(<GameTile game={makeGame({ game: "word_ladder", name: "Word ladder", description: "Change one letter at a time.", level: 3 })} />);
  expect(screen.getByRole("heading", { name: "Word ladder" })).toBeInTheDocument();
  expect(screen.getByText("Change one letter at a time.")).toBeInTheDocument();
  expect(screen.getByText("Level 3")).toBeInTheDocument();
  expect(tile()).toHaveClass("bg-wl");
});

test("Solved today shows only once a card was solved today", () => {
  const { rerender } = render(<GameTile game={makeGame()} />);
  expect(screen.queryByText("Solved today")).not.toBeInTheDocument();
  rerender(<GameTile game={makeGame({ solved_today: 2, streak: 1, best_streak: 1 })} />);
  expect(screen.getByText("Solved today")).toBeInTheDocument();
});
