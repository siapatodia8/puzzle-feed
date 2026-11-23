import { render, screen } from "@testing-library/react";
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
