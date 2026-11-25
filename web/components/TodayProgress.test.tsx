import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import TodayProgress from "@/components/TodayProgress";

test("shows how many streaks were kept out of the goal", () => {
  render(<TodayProgress counted={2} keptToday={1} solvedToday={1} longestStreak={0} />);
  expect(screen.getByText("1 of 2")).toBeInTheDocument();
  expect(screen.getByText("streaks kept")).toBeInTheDocument();
  expect(screen.getByTestId("streak-ring")).toBeInTheDocument();
});

test("says all streaks kept when the goal is met", () => {
  render(<TodayProgress counted={2} keptToday={2} solvedToday={3} longestStreak={0} />);
  expect(screen.getByText("All streaks kept")).toBeInTheDocument();
  expect(screen.getByTestId("streak-ring")).toBeInTheDocument();
});

test("with no counted streaks shows solves today and a hint, and no ring", () => {
  render(<TodayProgress counted={0} keptToday={0} solvedToday={2} longestStreak={0} />);
  expect(screen.getByText("Solved today: 2")).toBeInTheDocument();
  expect(screen.getByText("Play a game 3 days in a row to add it here")).toBeInTheDocument();
  expect(screen.queryByTestId("streak-ring")).not.toBeInTheDocument();
});

test("shows the longest streak only when above zero", () => {
  const { rerender } = render(<TodayProgress counted={0} keptToday={0} solvedToday={0} longestStreak={0} />);
  expect(screen.queryByText(/Longest streak/)).not.toBeInTheDocument();
  rerender(<TodayProgress counted={0} keptToday={0} solvedToday={0} longestStreak={5} />);
  expect(screen.getByText("Longest streak 5")).toBeInTheDocument();
});

test("has no section label, only its accessible name", () => {
  render(<TodayProgress counted={2} keptToday={1} solvedToday={1} longestStreak={0} />);
  expect(screen.queryByText("Today's progress")).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Today's progress" })).toBeInTheDocument();
});
