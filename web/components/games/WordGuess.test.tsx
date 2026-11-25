import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import WordGuess from "@/components/games/WordGuess";
import { resetLives, setLivesLeft } from "@/lib/lives";
import { makeView } from "@/test/fixtures/cards";
import type { LifeControl, MoveOut } from "@/lib/types";

const onMove = vi.fn<(m: object, life?: boolean) => Promise<MoveOut>>();
const registerLife = vi.fn<(c: LifeControl | null) => void>();
const lifeControl = () => registerLife.mock.calls.filter(([c]) => c).at(-1)![0]!;
const onFirstInput = vi.fn();

const ok = (guesses: object[]): MoveOut => ({
  progress: { guesses },
  feedback: {},
  solved: false,
  failed: false,
  error: null,
  lives_left: 3,
});

beforeEach(() => {
  onMove.mockReset();
  registerLife.mockReset();
  resetLives();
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
  const board = container.querySelector('[data-part="board"]') as HTMLElement;
  const scroll = screen.getByTestId("guess-board");
  expect(board).toContainElement(scroll);
  expect(scroll).toHaveClass("items-[safe_center]", "overflow-y-auto");
  expect(scroll).toContainElement(screen.getByRole("grid"));
});

/** Fake an overflowing board: 300px of rows in a 100px box. */
function overflow(scroll: HTMLElement, height = 300) {
  Object.defineProperty(scroll, "scrollHeight", { configurable: true, value: height });
  Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 100 });
}

test("the wheel scrolls a tall board instead of moving the feed", () => {
  const feed = vi.fn();
  render(
    <div ref={(el) => el?.addEventListener("wheel", feed)}>
      <WordGuess card={makeView()} active ended={false} onMove={onMove} onFirstInput={onFirstInput} />
    </div>,
  );
  const scroll = screen.getByTestId("guess-board");
  overflow(scroll);
  scroll.scrollTop = 0;
  scroll.dispatchEvent(new WheelEvent("wheel", { deltaY: 40, bubbles: true, cancelable: true }));
  expect(feed).not.toHaveBeenCalled();
});

test("a new guess keeps the board pinned to its newest row", async () => {
  setup();
  const scroll = screen.getByTestId("guess-board");
  overflow(scroll);
  scroll.scrollTop = 0;
  await userEvent.keyboard("crane{Enter}");
  await vi.waitFor(() => expect(scroll.scrollTop).toBe(300));
});

test("a life's extra row scrolls into view", async () => {
  onMove.mockResolvedValue({ ...ok([]), progress: { guesses: [], extra_guesses: 1, out_of_guesses: false } });
  setup({ registerLife });
  const scroll = screen.getByTestId("guess-board");
  overflow(scroll, 400);
  scroll.scrollTop = 0;
  await act(async () => lifeControl().use());
  expect(rowCount()).toBe(7);
  expect(scroll.scrollTop).toBe(400);
});

const full = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ word: "mmmm" + "abcdefg"[i], marks: ["miss", "miss", "miss", "miss", "miss"] }));
const waiting = (extra = 0) =>
  makeView({ progress: { guesses: full(6 + extra), extra_guesses: extra, out_of_guesses: true } });
const rowCount = () => screen.getAllByRole("row").length;

test("an extra row appears per extra guess", () => {
  setup({ card: makeView({ progress: { guesses: [], extra_guesses: 2, out_of_guesses: false } }) });
  expect(rowCount()).toBe(8);
});

test("a card without extra_guesses has max_guesses rows", () => {
  setup();
  expect(rowCount()).toBe(6);
});

test("the life control is open while playing and sends an empty life move", async () => {
  onMove.mockResolvedValue({ ...ok([]), progress: { guesses: [], extra_guesses: 1, out_of_guesses: false } });
  setup({ registerLife });
  expect(lifeControl().blocked).toBeNull();
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({}, true);
  expect(rowCount()).toBe(7);
});

test("the life control is blocked once the card is over", () => {
  setup({ registerLife, card: makeView({ result: "solved", ended: true }), ended: true });
  expect(lifeControl().blocked).toBe("This puzzle is over");
});

test("out of guesses with a life left offers to keep going or end", () => {
  setup({ card: waiting() });
  expect(screen.getByText("Out of guesses")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Use a life to keep going" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "End" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Enter" })).not.toBeInTheDocument();
});

test("typing does nothing while the prompt is showing", async () => {
  setup({ card: waiting() });
  await userEvent.keyboard("crane{Enter}");
  expect(onMove).not.toHaveBeenCalled();
});

test("Use a life to keep going sends a life move and brings back the keypad with a new row", async () => {
  onMove.mockResolvedValue({ ...ok(full(6)), progress: { guesses: full(6), extra_guesses: 1, out_of_guesses: false } });
  setup({ card: waiting() });
  await userEvent.click(screen.getByRole("button", { name: "Use a life to keep going" }));
  expect(onMove).toHaveBeenCalledWith({}, true);
  expect(rowCount()).toBe(7);
  expect(screen.queryByText("Out of guesses")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Enter" })).toBeInTheDocument();
});

test("the card's life button works from the prompt too", async () => {
  onMove.mockResolvedValue({ ...ok(full(6)), progress: { guesses: full(6), extra_guesses: 1, out_of_guesses: false } });
  setup({ card: waiting(), registerLife });
  expect(lifeControl().blocked).toBeNull();
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({}, true);
});

test("End declines: sends the decline move and the card is done", async () => {
  onMove.mockResolvedValue({ ...ok(full(6)), progress: { guesses: full(6), out_of_guesses: false }, failed: true });
  setup({ card: waiting() });
  await userEvent.click(screen.getByRole("button", { name: "End" }));
  expect(onMove).toHaveBeenCalledWith({ decline: true });
  expect(screen.queryByText("Out of guesses")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "End" })).not.toBeInTheDocument();
});

test("a last wrong guess that waits for a life shows the prompt, not the result", async () => {
  onMove.mockResolvedValue({ ...ok(full(6)), progress: { guesses: full(6), extra_guesses: 0, out_of_guesses: true } });
  setup({ card: makeView({ progress: { guesses: full(5) } }) });
  await userEvent.keyboard("crane{Enter}");
  expect(await screen.findByRole("button", { name: "Use a life to keep going" })).toBeInTheDocument();
});

test("when lives ran out elsewhere the prompt offers only End", () => {
  setup({ card: waiting() });
  act(() => setLivesLeft(0));
  expect(screen.queryByRole("button", { name: "Use a life to keep going" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "End" })).toBeInTheDocument();
});

test("a life error shows in the prompt's status line", async () => {
  onMove.mockResolvedValue({ ...ok([]), error: "No lives left today" });
  setup({ card: waiting() });
  await userEvent.click(screen.getByRole("button", { name: "Use a life to keep going" }));
  expect(await screen.findByText("No lives left today")).toBeInTheDocument();
  expect(screen.getByText("Out of guesses")).toBeInTheDocument();
});
