import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";

import ActivityCalendar from "@/components/ActivityCalendar";
import type { StatsDay } from "@/lib/types";

// Wed 25 Nov 2026.
const TODAY = "2026-11-25";

const DAYS: StatsDay[] = [
  { date: "2026-11-23", games: [{ game: "word_guess", solved: 1, streak: 1 }] },
  {
    date: "2026-11-24",
    games: [
      { game: "word_guess", solved: 2, streak: 2 },
      { game: "mini_sudoku", solved: 1, streak: 1 },
    ],
  },
  { date: "2026-11-25", games: [{ game: "word_guess", solved: 1, streak: 3 }] },
  { date: "2026-05-01", games: [{ game: "word_ladder", solved: 1, streak: 1 }] },
];

function shade(title: RegExp) {
  return screen.getByTitle(title).getAttribute("data-shade");
}

test("marks a day when any game was solved, shaded by how many games", () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  expect(shade(/^Nov 23 /)).toBe("1");
  expect(shade(/^Nov 24 /)).toBe("2");
  expect(shade(/^Nov 22 /)).toBe("0");
});

test("hover text is the date plus each game's solves and streak", () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  expect(screen.getByTitle("Nov 24 · Word guess: 2 solved (streak 2) · Mini sudoku: 1 solved (streak 1)")).toBeInTheDocument();
  expect(screen.getByTitle("Nov 22 · nothing solved")).toBeInTheDocument();
});

test("today is outlined and days after today are not drawn", () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  expect(screen.getByTitle(/^Nov 25 /).className).toContain("outline");
  expect(screen.queryByTitle(/^Nov 26 /)).not.toBeInTheDocument();
  expect(screen.queryByTitle(/^Nov 22 /)?.className).not.toContain("outline");
});

test("the summary line counts active days and the current streak", () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  expect(screen.getByText("3 active days · current streak 3")).toBeInTheDocument();
});

test("a streak still counts when today has no solve yet", () => {
  render(<ActivityCalendar days={DAYS.slice(0, 2)} today={TODAY} />);
  expect(screen.getByText("2 active days · current streak 2")).toBeInTheDocument();
});

test("a game chip marks only days that game was solved, shaded by puzzles solved", async () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  await userEvent.click(screen.getByRole("button", { name: "Word guess" }));
  expect(screen.getByRole("button", { name: "Word guess" })).toHaveAttribute("aria-pressed", "true");
  expect(shade(/^Nov 24 /)).toBe("2");
  expect(shade(/^Nov 23 /)).toBe("1");
  expect(screen.getByText("3 active days · current streak 3")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Mini sudoku" }));
  expect(shade(/^Nov 23 /)).toBe("0");
  expect(screen.getByText("1 active day · current streak 1")).toBeInTheDocument();
});

test("6 months shows 26 weeks, Full year 53; older days appear only in the year", async () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  expect(screen.getByRole("button", { name: "6 months" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByTitle(/^May 1 /)).not.toBeInTheDocument();
  expect(screen.getByText("3 active days · current streak 3")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Full year" }));
  expect(screen.getByRole("button", { name: "Full year" })).toHaveAttribute("aria-pressed", "true");
  expect(shade(/^May 1 /)).toBe("1");
  expect(screen.getByText("4 active days · current streak 3")).toBeInTheDocument();
});

test("rows run Monday to Sunday with month labels and a legend", () => {
  render(<ActivityCalendar days={DAYS} today={TODAY} />);
  const labels = screen.getByTestId("weekday-labels");
  expect(within(labels).getByText("Mon")).toBeInTheDocument();
  expect(within(labels).getByText("Sun")).toBeInTheDocument();
  expect(screen.getByText("Nov")).toBeInTheDocument();
  expect(screen.getByText("Less")).toBeInTheDocument();
  expect(screen.getByText("More")).toBeInTheDocument();
});
