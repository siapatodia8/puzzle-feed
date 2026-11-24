import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import WordGuess from "@/components/games/WordGuess";
import { makeView } from "@/test/fixtures/cards";
import type { MoveOut } from "@/lib/types";

const onMove = vi.fn<(m: object) => Promise<MoveOut>>();
const onFirstInput = vi.fn();

const ok = (guesses: object[]): MoveOut => ({
  progress: { guesses },
  feedback: {},
  solved: false,
  failed: false,
  error: null,
});

beforeEach(() => {
  onMove.mockReset();
  onFirstInput.mockReset();
  onMove.mockResolvedValue(ok([{ word: "crane", marks: ["miss", "miss", "miss", "miss", "miss"] }]));
});

function setup(over: Partial<Parameters<typeof WordGuess>[0]> = {}) {
  return render(
    <WordGuess
      card={makeView()}
      active
      ended={false}
      onMove={onMove}
      onFirstInput={onFirstInput}
      {...over}
    />,
  );
}

test("typing a word and pressing Enter sends it as a guess", async () => {
  setup();
  await userEvent.keyboard("crane{Enter}");
  expect(onMove).toHaveBeenCalledWith({ guess: "crane" });
});

test("the first key press calls onFirstInput once", async () => {
  setup();
  await userEvent.keyboard("cra");
  expect(onFirstInput).toHaveBeenCalledTimes(1);
});

test("keys do nothing on an ended card", async () => {
  const { container } = setup({ ended: true });
  await userEvent.keyboard("crane{Enter}");
  expect(onMove).not.toHaveBeenCalled();
  expect(onFirstInput).not.toHaveBeenCalled();
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(0);
});

test("keys do nothing on an inactive card", async () => {
  setup({ active: false });
  await userEvent.keyboard("crane{Enter}");
  expect(onMove).not.toHaveBeenCalled();
});

test("an error from the server shows inline", async () => {
  onMove.mockResolvedValue({ ...ok([]), error: "Not in word list" });
  setup();
  await userEvent.keyboard("crane{Enter}");
  expect(await screen.findByText("Not in word list")).toBeInTheDocument();
});

test("a past guess's tiles carry their marks", () => {
  const marks = ["hit", "present", "miss", "miss", "hit"];
  const { container } = setup({
    card: makeView({ progress: { guesses: [{ word: "crane", marks }] } }),
  });
  const tiles = [...container.querySelectorAll("[data-mark]")];
  expect(tiles.map((t) => t.getAttribute("data-mark"))).toEqual(marks);
  expect(tiles.map((t) => t.textContent).join("")).toBe("CRANE");
});

test("typed letters show uppercase in the current row", async () => {
  const { container } = setup();
  await userEvent.keyboard("ab");
  const typed = [...container.querySelectorAll('[data-state="typed"]')];
  expect(typed.map((t) => t.textContent)).toEqual(["A", "B"]);
});

test("Backspace removes the last typed letter", async () => {
  const { container } = setup();
  await userEvent.keyboard("abc{Backspace}");
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(2);
});

test("the grid has max_guesses rows of length tiles", () => {
  const { container } = setup({ card: makeView({ puzzle: { length: 4, max_guesses: 7 } }) });
  expect(container.querySelectorAll('[data-state="empty"]')).toHaveLength(28);
});

// Keypad

const key = (name: string) => screen.getByRole("button", { name });
// lolly against hello: one L is a miss but another is a hit, so L stays allowed; Y is ruled out.
const lolly = { word: "lolly", marks: ["miss", "present", "hit", "hit", "miss"] };

test("the keypad has three QWERTY rows with Enter on the left and Backspace on the right", () => {
  setup();
  const rows = [...screen.getByRole("group", { name: "Keyboard" }).children];
  const names = rows.map((row) =>
    [...row.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent),
  );
  expect(names).toEqual([
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["Enter", "Z", "X", "C", "V", "B", "N", "M", "Backspace"],
  ]);
});

test("each key shows the best mark its letter got (hit > present > miss)", () => {
  setup({
    card: makeView({
      progress: { guesses: [{ word: "toast", marks: ["miss", "present", "miss", "miss", "miss"] }, lolly] },
    }),
  });
  const state = (k: string) => key(k).getAttribute("data-key");
  expect(state("L, right spot")).toBe("hit");
  expect(state("O, in the word")).toBe("present");
  expect(state("Y, ruled out")).toBe("gone");
  expect(state("T, ruled out")).toBe("gone");
  expect(state("Q")).toBe("untried");
});

test("keys are not tab stops; typing works without them", () => {
  setup();
  const keys = screen.getByRole("group", { name: "Keyboard" }).querySelectorAll("button");
  expect([...keys].every((k) => k.tabIndex === -1)).toBe(true);
});

test("clicking letters, Backspace and Enter drives the guess", async () => {
  const { container } = setup();
  for (const k of ["C", "R", "A", "X"]) await userEvent.click(key(k));
  await userEvent.click(key("Backspace"));
  for (const k of ["N", "E"]) await userEvent.click(key(k));
  expect([...container.querySelectorAll('[data-state="typed"]')].map((t) => t.textContent).join("")).toBe("CRANE");
  await userEvent.click(key("Enter"));
  expect(onMove).toHaveBeenCalledWith({ guess: "crane" });
  expect(onFirstInput).toHaveBeenCalledTimes(1);
});

test("a ruled-out key does nothing, clicked or typed", async () => {
  const { container } = setup({ card: makeView({ progress: { guesses: [lolly] } }) });
  const y = key("Y, ruled out");
  expect(y).toHaveAttribute("aria-disabled", "true");
  await userEvent.click(y);
  await userEvent.keyboard("y");
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(0);
  await userEvent.keyboard("l");
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(1);
});

test("keypad clicks do nothing on an inactive card", async () => {
  const { container } = setup({ active: false });
  await userEvent.click(key("C"));
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(0);
});

test("the keypad is gone once the card has ended", () => {
  setup({ ended: true });
  expect(screen.queryByRole("group", { name: "Keyboard" })).not.toBeInTheDocument();
});

test("the keypad goes away as soon as the puzzle is solved", async () => {
  onMove.mockResolvedValue({ ...ok([{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }]), solved: true });
  setup();
  await userEvent.keyboard("crane{Enter}");
  expect(screen.queryByRole("group", { name: "Keyboard" })).not.toBeInTheDocument();
});

test("splits into a board and controls", () => {
  const { container, unmount } = setup();
  const board = container.querySelector('[data-part="board"]') as HTMLElement;
  const controls = container.querySelector('[data-part="controls"]') as HTMLElement;
  expect(within(board).getByRole("grid")).toBeInTheDocument();
  expect(within(controls).getByRole("group", { name: "Keyboard" })).toBeInTheDocument();
  expect(within(controls).getByText("Type a word, press Enter")).toBeInTheDocument();
  unmount();
  const solved = setup({ card: makeView({ result: "solved" }) });
  expect(solved.container.querySelector('[data-part="controls"]')).toBeNull();
  expect(solved.container.querySelector('[data-part="board"]')).not.toBeNull();
});

test("the board centres safely and scrolls as a last resort", () => {
  const { container } = render(
    <WordGuess card={makeView()} active ended={false} onMove={vi.fn()} onFirstInput={vi.fn()} />,
  );
  expect(container.querySelector('[data-part="board"]')).toHaveClass("items-[safe_center]", "overflow-y-auto");
});
