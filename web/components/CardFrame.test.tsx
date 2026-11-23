import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import CardFrame from "@/components/CardFrame";
import * as api from "@/lib/api";
import { makeView } from "@/test/fixtures/cards";
import type { EndOut } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
}));

const endOut = (over: Partial<EndOut> = {}): EndOut => ({
  signal: null,
  level_before: 3,
  level_after: 3,
  reveal: { answer: "crane" },
  ...over,
});

beforeEach(() => {
  vi.mocked(api.endCard).mockReset().mockResolvedValue(endOut());
  vi.mocked(api.like).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.showLess).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.move).mockReset();
});

test("Give up ends the card with reason gave_up", async () => {
  render(<CardFrame view={makeView()} active />);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up", started: false }));
});

test("the revealed answer shows after giving up", async () => {
  render(<CardFrame view={makeView()} active />);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(await screen.findByText("The word was")).toBeInTheDocument();
  expect(screen.getByText("CRANE")).toBeInTheDocument();
  expect(screen.getByText("Gave up")).toBeInTheDocument();
});

test("solving ends the card as completed and shows Level up", async () => {
  vi.mocked(api.move).mockResolvedValue({
    progress: { guesses: [{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }] },
    feedback: {},
    solved: true,
    failed: false,
    error: null,
  });
  vi.mocked(api.endCard).mockResolvedValue(endOut({ level_before: 3, level_after: 4 }));
  render(<CardFrame view={makeView()} active />);
  await userEvent.keyboard("crane{Enter}");
  expect(await screen.findByText("Level up")).toBeInTheDocument();
  expect(screen.getByText("Solved")).toBeInTheDocument();
  expect(screen.getByText("1 guess")).toBeInTheDocument();
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "completed", started: true }));
  expect(screen.queryByText("The word was")).not.toBeInTheDocument();
});

test("Level down shows when level_after < level_before", async () => {
  vi.mocked(api.endCard).mockResolvedValue(endOut({ level_before: 3, level_after: 2 }));
  render(<CardFrame view={makeView()} active />);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(await screen.findByText("Level down")).toBeInTheDocument();
  expect(screen.queryByText("Level up")).not.toBeInTheDocument();
});

test("Like calls the API once even when clicked twice", async () => {
  render(<CardFrame view={makeView()} active />);
  const button = screen.getByRole("button", { name: "Like" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(api.like).toHaveBeenCalledTimes(1);
  expect(button).toHaveAttribute("aria-pressed", "true");
});

test("Less calls the API once even when clicked twice", async () => {
  render(<CardFrame view={makeView()} active />);
  const button = screen.getByRole("button", { name: "Less" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(api.showLess).toHaveBeenCalledTimes(1);
});

test("Level opens a popover with the level, and Escape closes it", async () => {
  render(<CardFrame view={makeView({ level: 3 })} active />);
  await userEvent.click(screen.getByRole("button", { name: "Level" }));
  expect(screen.getByText("Level 3 of 10")).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByText("Level 3 of 10")).not.toBeInTheDocument();
});

test("a click outside closes the level popover", async () => {
  render(<CardFrame view={makeView({ level: 3 })} active />);
  await userEvent.click(screen.getByRole("button", { name: "Level" }));
  fireEvent.mouseDown(document.body);
  expect(screen.queryByText("Level 3 of 10")).not.toBeInTheDocument();
});

test("the header shows the streak only when it is above zero", () => {
  const { rerender } = render(<CardFrame view={makeView({ streak: 0 })} active />);
  expect(screen.queryByLabelText(/day streak/)).not.toBeInTheDocument();
  rerender(<CardFrame view={makeView({ streak: 4 })} active />);
  expect(screen.getByLabelText("4 day streak")).toBeInTheDocument();
});

test("leaving the card sends one moved_on end", async () => {
  const { rerender } = render(<CardFrame view={makeView()} active />);
  await act(async () => rerender(<CardFrame view={makeView()} active={false} />));
  await act(async () => rerender(<CardFrame view={makeView()} active />));
  await act(async () => rerender(<CardFrame view={makeView()} active={false} />));
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "moved_on" }));
});

test("leaving after giving up sends no second end", async () => {
  const { rerender } = render(<CardFrame view={makeView()} active />);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await act(async () => rerender(<CardFrame view={makeView()} active={false} />));
  expect(api.endCard).toHaveBeenCalledTimes(1);
});

test("Give up on an ended card does nothing", async () => {
  render(<CardFrame view={makeView()} active />);
  const button = screen.getByRole("button", { name: "Give up" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(api.endCard).toHaveBeenCalledTimes(1);
});

test("a card you moved on from shows its result when you come back, and stays read-only", async () => {
  const { rerender } = render(<CardFrame view={makeView()} active />);
  await act(async () => rerender(<CardFrame view={makeView()} active={false} />));
  await act(async () => rerender(<CardFrame view={makeView()} active />));
  expect(await screen.findByText("Moved on")).toBeInTheDocument();
  expect(screen.getByText("The word was")).toBeInTheDocument();
  expect(screen.getByText("CRANE")).toBeInTheDocument();
  await userEvent.keyboard("crane{Enter}");
  expect(api.move).not.toHaveBeenCalled();
});

test("an end waits for a move in flight, so a solve that lands is recorded as completed", async () => {
  let resolveMove: (out: Awaited<ReturnType<typeof api.move>>) => void = () => {};
  vi.mocked(api.move).mockImplementation(() => new Promise((resolve) => (resolveMove = resolve)));
  render(<CardFrame view={makeView()} active />);
  await userEvent.keyboard("crane{Enter}");
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).not.toHaveBeenCalled();
  await act(async () =>
    resolveMove({
      progress: { guesses: [{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }] },
      feedback: {},
      solved: true,
      failed: false,
      error: null,
    }),
  );
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "completed", started: true }));
  expect(await screen.findByText("Solved")).toBeInTheDocument();
});

test("an end after a move that didn't finish the puzzle keeps its own reason", async () => {
  let resolveMove: (out: Awaited<ReturnType<typeof api.move>>) => void = () => {};
  vi.mocked(api.move).mockImplementation(() => new Promise((resolve) => (resolveMove = resolve)));
  render(<CardFrame view={makeView()} active />);
  await userEvent.keyboard("crane{Enter}");
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await act(async () =>
    resolveMove({
      progress: { guesses: [{ word: "crane", marks: ["miss", "miss", "miss", "miss", "miss"] }] },
      feedback: {},
      solved: false,
      failed: false,
      error: null,
    }),
  );
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up" }));
});

test("the Level button controls its popover", async () => {
  render(<CardFrame view={makeView({ level: 3 })} active />);
  const button = screen.getByRole("button", { name: "Level" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  const popover = document.getElementById(button.getAttribute("aria-controls")!);
  expect(popover).toHaveTextContent("Level 3 of 10");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
