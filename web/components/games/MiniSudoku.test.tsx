import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import MiniSudoku, { miniSudokuResult } from "@/components/games/MiniSudoku";
import MiniSudokuHowTo from "@/components/games/MiniSudokuHowTo";
import { GAME_INFO } from "@/lib/gameInfo";
import { SUDOKU_4, SUDOKU_4_SOLUTION, SUDOKU_6, SUDOKU_6_SOLUTION, makeSudokuView } from "@/test/fixtures/cards";
import type { LifeControl, MoveOut } from "@/lib/types";

const onMove = vi.fn<(m: object, life?: boolean) => Promise<MoveOut>>();
const registerLife = vi.fn<(c: LifeControl | null) => void>();
const lifeControl = () => registerLife.mock.calls.filter(([c]) => c).at(-1)![0]!;
const onFirstInput = vi.fn();

const ok = (entries: number[][], conflicts: number[][] = [], over: Partial<MoveOut> = {}): MoveOut => ({
  progress: { entries, mistakes: 0, conflicts },
  feedback: {},
  solved: false,
  failed: false,
  error: null,
  lives_left: 3,
  ...over,
});

beforeEach(() => {
  onMove.mockReset();
  registerLife.mockReset();
  onFirstInput.mockReset();
  onMove.mockResolvedValue(ok(SUDOKU_6.grid));
});

function setup(over: Partial<Parameters<typeof MiniSudoku>[0]> = {}) {
  return render(
    <MiniSudoku card={makeSudokuView()} active ended={false} onMove={onMove} onFirstInput={onFirstInput} {...over} />,
  );
}
const setup4 = (over: Partial<Parameters<typeof MiniSudoku>[0]> = {}, progress?: object) => {
  return setup({ card: makeSudokuView({ puzzle: SUDOKU_4, ...(progress ? { progress: progress as never } : {}) }), ...over });
};

const cell = (r: number, c: number) => document.querySelector<HTMLElement>(`[data-row="${r}"][data-col="${c}"]`)!;
const padKey = (name: string) => screen.getByRole("button", { name });

test("clicking an empty cell then pressing 3 sends the move", async () => {
  setup();
  await userEvent.click(cell(0, 2));
  await userEvent.keyboard("3");
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 2, value: 3 });
});

test("Backspace, Delete and 0 clear the selected cell", async () => {
  setup();
  await userEvent.click(cell(0, 2));
  for (const key of ["{Backspace}", "{Delete}", "0"]) {
    onMove.mockClear();
    await userEvent.keyboard(key);
    expect(onMove).toHaveBeenCalledWith({ row: 0, col: 2, value: 0 });
  }
});

test("clicking a given does nothing: it is not selected and keys send nothing", async () => {
  setup();
  await userEvent.click(cell(0, 0));
  expect(cell(0, 0)).not.toHaveAttribute("data-selected");
  expect(cell(0, 1)).toHaveAttribute("data-selected"); // still the first empty cell
  await userEvent.click(cell(0, 0));
  await userEvent.keyboard("{Backspace}");
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1, value: 0 });
  expect(onMove).not.toHaveBeenCalledWith(expect.objectContaining({ row: 0, col: 0 }));
});

test("the first empty cell is selected when active", () => {
  setup();
  expect(cell(0, 1)).toHaveAttribute("data-selected");
  expect(document.querySelectorAll("[data-selected]")).toHaveLength(1);
});

test("an inactive card selects nothing, then selects the first empty cell when it becomes active", () => {
  const view = makeSudokuView();
  const { rerender } = render(
    <MiniSudoku card={view} active={false} ended={false} onMove={onMove} onFirstInput={onFirstInput} />,
  );
  expect(document.querySelectorAll("[data-selected]")).toHaveLength(0);
  rerender(<MiniSudoku card={view} active ended={false} onMove={onMove} onFirstInput={onFirstInput} />);
  expect(cell(0, 1)).toHaveAttribute("data-selected");
});

test("only digits 1 to size enter: 7 on a 6x6 and 5 on a 4x4 do nothing", async () => {
  setup();
  await userEvent.keyboard("7");
  expect(onMove).not.toHaveBeenCalled();
  await userEvent.keyboard("6");
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1, value: 6 });
});

test("5 on a 4x4 does nothing", async () => {
  onMove.mockResolvedValue(ok(SUDOKU_4.grid));
  setup4();
  await userEvent.keyboard("5");
  expect(onMove).not.toHaveBeenCalled();
  await userEvent.keyboard("4");
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 2, value: 4 });
});

test("ArrowRight moves the selection and the event is default-prevented", () => {
  setup();
  expect(fireEvent.keyDown(window, { key: "ArrowRight" })).toBe(false); // false: default prevented
  expect(cell(0, 2)).toHaveAttribute("data-selected");
  expect(cell(0, 1)).not.toHaveAttribute("data-selected");
});

test("arrows skip givens and stop at the edge", async () => {
  setup();
  // (0,1) -> right (0,2); (0,3) is a given so the next stop is (0,4)
  await userEvent.keyboard("{ArrowRight}{ArrowRight}");
  expect(cell(0, 4)).toHaveAttribute("data-selected");
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(cell(0, 5)).toHaveAttribute("data-selected"); // the edge: no wrap
  expect(fireEvent.keyDown(window, { key: "ArrowUp" })).toBe(false); // at the top edge it still never scrolls the feed
  expect(cell(0, 5)).toHaveAttribute("data-selected");
  await userEvent.keyboard("{ArrowDown}");
  expect(cell(1, 5)).not.toHaveAttribute("data-selected"); // (1,5) is a given: skipped, the next changeable one down
  expect(cell(2, 5)).toHaveAttribute("data-selected");
});

test("the first input calls onFirstInput once", async () => {
  setup();
  await userEvent.keyboard("3");
  await userEvent.keyboard("4");
  expect(onFirstInput).toHaveBeenCalledTimes(1);
});

test("keys do nothing when the card is not active", async () => {
  setup({ active: false });
  expect(fireEvent.keyDown(window, { key: "ArrowRight" })).toBe(true);
  await userEvent.keyboard("3");
  expect(onMove).not.toHaveBeenCalled();
});

test("modifier combos are left alone", () => {
  setup();
  expect(fireEvent.keyDown(window, { key: "3", metaKey: true })).toBe(true);
  expect(onMove).not.toHaveBeenCalled();
});

test("the digit pad sends a move for the selected cell, and Erase clears it", async () => {
  setup();
  await userEvent.click(padKey("2"));
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1, value: 2 });
  await userEvent.click(padKey("Erase"));
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1, value: 0 });
  expect(onFirstInput).toHaveBeenCalledTimes(1);
});

test("pad keys never take focus on mouse down", () => {
  setup();
  expect(fireEvent.mouseDown(padKey("2"))).toBe(false); // default prevented
});

test("the pad has digits 1..size", () => {
  setup4();
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual([
    "1", "2", "3", "4", "Erase",
  ]);
});

test("conflict cells come from progress.conflicts after a move", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 4;
  onMove.mockResolvedValue(ok(entries, [[0, 1], [0, 3]]));
  setup();
  expect(document.querySelectorAll("[data-conflict]")).toHaveLength(0);
  await userEvent.keyboard("4");
  expect(cell(0, 1)).toHaveAttribute("data-conflict");
  expect(cell(0, 3)).toHaveAttribute("data-conflict");
  expect(cell(0, 1)).toHaveTextContent("4");
  expect(cell(0, 1)).toHaveAttribute("data-entry");
  expect(document.querySelectorAll("[data-conflict]")).toHaveLength(2);
});

test("conflicts in the card's saved progress show on mount", () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][4] = 4;
  setup({ card: makeSudokuView({ progress: { entries, mistakes: 1, conflicts: [[0, 3], [0, 4]] } }) });
  expect(cell(0, 4)).toHaveAttribute("data-conflict");
  expect(cell(0, 4)).toHaveAttribute("data-entry");
  expect(cell(0, 0)).toHaveAttribute("data-given");
  expect(cell(0, 0)).not.toHaveAttribute("data-entry");
});

test("a server error is shown verbatim and hidden after a successful move", async () => {
  onMove.mockResolvedValueOnce({ ...ok(SUDOKU_6.grid), error: "That number is fixed" });
  setup();
  expect(screen.queryByText(/fixed/)).not.toBeInTheDocument();
  await userEvent.keyboard("3");
  expect(await screen.findByText("That number is fixed")).toBeInTheDocument();
  await userEvent.keyboard("3");
  expect(screen.queryByText("That number is fixed")).not.toBeInTheDocument();
});

test("a move that can't reach the server shows a message", async () => {
  onMove.mockRejectedValueOnce(new Error("down"));
  setup();
  await userEvent.keyboard("3");
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
});

test("a solving move ends the screen: no controls, no selection, keys ignored", async () => {
  onMove.mockResolvedValue(ok(SUDOKU_6_SOLUTION, [], { solved: true }));
  setup();
  await userEvent.keyboard("2");
  expect(await screen.findByText("2", { selector: "[data-row='0'][data-col='1']" })).toBeInTheDocument();
  expect(document.querySelector("[data-part='controls']")).toBeNull();
  expect(document.querySelectorAll("[data-selected]")).toHaveLength(0);
  onMove.mockClear();
  await userEvent.keyboard("3");
  expect(onMove).not.toHaveBeenCalled();
});

test("the board is the flex-1 part and controls exist only while playing", () => {
  const { unmount } = setup();
  expect(document.querySelector("[data-part='board']")).not.toBeNull();
  expect(document.querySelector("[data-part='controls']")).not.toBeNull();
  unmount();
  setup({ ended: true });
  expect(document.querySelector("[data-part='board']")).not.toBeNull();
  expect(document.querySelector("[data-part='controls']")).toBeNull();
});

test("ended with the reveal: blanks and wrong entries show the answer, correct entries and givens stay", () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2; // correct
  entries[0][2] = 5; // wrong (answer 3)
  setup({
    card: makeSudokuView({ progress: { entries, mistakes: 1, conflicts: [] } }),
    ended: true,
    active: false,
    reveal: { grid: SUDOKU_6_SOLUTION },
  });
  expect(cell(0, 1)).not.toHaveAttribute("data-answer");
  expect(cell(0, 1)).toHaveTextContent("2");
  expect(cell(0, 1)).toHaveAttribute("data-entry");
  expect(cell(0, 2)).toHaveAttribute("data-answer");
  expect(cell(0, 2)).toHaveTextContent("3");
  expect(cell(0, 4)).toHaveAttribute("data-answer");
  expect(cell(0, 4)).toHaveTextContent("5");
  expect(cell(0, 0)).not.toHaveAttribute("data-answer");
  expect(cell(0, 0)).toHaveAttribute("data-given");
  expect(document.querySelectorAll("[data-selected]")).toHaveLength(0);
});

test("ended: clicks and keys do nothing", async () => {
  setup({ ended: true, active: false, reveal: { grid: SUDOKU_6_SOLUTION } });
  await userEvent.click(cell(0, 1));
  await userEvent.keyboard("3");
  expect(onMove).not.toHaveBeenCalled();
  expect(cell(0, 1)).not.toHaveAttribute("data-selected");
});

test("a pad digit fades when it appears size times on the board, and only then", () => {
  setup4({}, { entries: [[1, 2, 3, 4], [3, 4, 1, 2], [2, 1, 4, 3], [0, 3, 0, 1]], mistakes: 0, conflicts: [] });
  expect(padKey("1")).toHaveAttribute("data-faded"); // 1 x4
  expect(padKey("4")).not.toHaveAttribute("data-faded"); // 4 x3
});

test("a faded pad digit still works", async () => {
  onMove.mockResolvedValue(ok(SUDOKU_4.grid));
  const entries = [
    [1, 2, 3, 4],
    [3, 4, 1, 2],
    [2, 1, 4, 3],
    [4, 3, 0, 1],
  ];
  setup4({}, { entries, mistakes: 0, conflicts: [] });
  expect(padKey("1")).toHaveAttribute("data-faded");
  await userEvent.click(padKey("1"));
  expect(onMove).toHaveBeenCalledWith({ row: 3, col: 2, value: 1 });
});

test("a faded digit comes back after a move clears one", async () => {
  const full = [
    [1, 2, 3, 4],
    [3, 4, 1, 2],
    [2, 1, 4, 3],
    [4, 3, 0, 1],
  ];
  const cleared = full.map((r) => [...r]);
  cleared[2][1] = 0;
  onMove.mockResolvedValue(ok(cleared));
  setup4({}, { entries: full, mistakes: 0, conflicts: [] });
  expect(padKey("1")).toHaveAttribute("data-faded"); // 1 x4 on the board
  await userEvent.click(cell(2, 1));
  await userEvent.keyboard("0");
  expect(padKey("1")).not.toHaveAttribute("data-faded");
});

test("Erase fades when the selected cell is empty", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  setup({ card: makeSudokuView({ progress: { entries, mistakes: 0, conflicts: [] } }) });
  // the first empty cell is (0,2) now
  expect(padKey("Erase")).toHaveAttribute("data-faded");
  await userEvent.click(cell(0, 1));
  expect(padKey("Erase")).not.toHaveAttribute("data-faded");
});

// --- result panel copy ---

test("result: tally says mistakes, nothing when there are none", () => {
  const t = (mistakes: number) => miniSudokuResult.tally({ entries: [], mistakes, conflicts: [] });
  expect(t(0)).toBe("");
  expect(t(1)).toBe("1 mistake");
  expect(t(3)).toBe("3 mistakes");
});

test("result: the No mistakes badge only for a clean solve", () => {
  const badge = (mistakes: number) => miniSudokuResult.badge?.({}, { entries: [], mistakes, conflicts: [] });
  expect(badge(0)).toEqual({ text: "No mistakes", tone: "hit" });
  expect(badge(2)).toBeNull();
});

test("result: no answer block (the board shows it) and a failed label is set", () => {
  expect(miniSudokuResult.reveal({ grid: SUDOKU_6_SOLUTION })).toBeNull();
  expect(miniSudokuResult.failedLabel).toBe("Out of tries");
  expect(miniSudokuResult.Section).toBeUndefined();
});

// --- How to play ---

test("How to play has the rules, a key and the example", () => {
  const info = GAME_INFO.mini_sudoku!;
  expect(info.rules).toBe(
    "Fill the grid so every row, column and box has each number once. Click a cell, then type or tap a number.",
  );
  render(<info.Body />);
  expect(screen.getByText("Two 3s in one row")).toBeInTheDocument();
  expect(screen.getByText(/starting number/i)).toBeInTheDocument();
  expect(screen.getByText(/yours/i)).toBeInTheDocument();
  expect(screen.getByText(/clashes/i)).toBeInTheDocument();
  expect(document.querySelectorAll("[data-conflict]")).toHaveLength(2);
});

test("the How to play body renders on its own", () => {
  render(<MiniSudokuHowTo />);
  expect(screen.getByRole("img", { name: /example/i })).toBeInTheDocument();
  void SUDOKU_4_SOLUTION;
});

test("ended with the reveal: no cell is a conflict, even the given a wrong entry clashed with", () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][4] = 4; // wrong (answer 5); clashes with the given 4 at (0,3)
  setup({
    card: makeSudokuView({ progress: { entries, mistakes: 1, conflicts: [[0, 3], [0, 4]] } }),
    ended: true,
    active: false,
    reveal: { grid: SUDOKU_6_SOLUTION },
  });
  expect(document.querySelectorAll("[data-conflict]")).toHaveLength(0);
  expect(cell(0, 3)).not.toHaveClass("text-error");
});

test("a clashing given keeps its bold; a clashing entry stays medium; both turn red", () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][4] = 4;
  setup({ card: makeSudokuView({ progress: { entries, mistakes: 1, conflicts: [[0, 3], [0, 4]] } }) });
  expect(cell(0, 3)).toHaveClass("font-extrabold", "text-error");
  expect(cell(0, 4)).toHaveClass("font-medium", "text-error");
  expect(cell(0, 4)).not.toHaveClass("font-extrabold");
});

test("the How to play example's clashing given is bold", () => {
  render(<MiniSudokuHowTo />);
  const clashes = [...document.querySelectorAll<HTMLElement>("[data-conflict]")];
  expect(clashes.some((c) => c.hasAttribute("data-given") && c.classList.contains("font-extrabold"))).toBe(true);
});

const hintedView = (hinted: number[][], entries = SUDOKU_6.grid.map((r) => [...r])) =>
  makeSudokuView({ progress: { entries, mistakes: 0, conflicts: [], hinted } });

test("a hinted cell looks like a revealed answer and is fixed: indigo, semibold, not selectable", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  setup({ card: hintedView([[0, 1]], entries) });
  const hinted = cell(0, 1);
  expect(hinted).toHaveAttribute("data-hinted");
  expect(hinted).not.toHaveAttribute("data-entry");
  expect(hinted.className).toContain("text-hit");
  expect(hinted.className).toContain("font-semibold");
  expect(hinted).toHaveAccessibleName("Row 1 column 2, 2, hint");
  await userEvent.click(hinted);
  expect(hinted).not.toHaveAttribute("data-selected");
  expect(cell(0, 2)).toHaveAttribute("data-selected"); // the first empty cell that can still change
});

test("keys never send a move on a hinted cell", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  setup({ card: hintedView([[0, 1]], entries) });
  await userEvent.keyboard("{Backspace}");
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 2, value: 0 });
  expect(onMove).not.toHaveBeenCalledWith(expect.objectContaining({ row: 0, col: 1 }));
});

test("the life control is open while a cell is selected", () => {
  setup({ registerLife });
  expect(lifeControl().blocked).toBeNull();
});

test("the life control is blocked once no cell can be selected (grid full)", () => {
  setup({ registerLife, card: makeSudokuView({ progress: { entries: SUDOKU_6_SOLUTION, mistakes: 0, conflicts: [], hinted: [] } }) });
  expect(lifeControl().blocked).toBe("Select a cell first");
});

test("the life control is blocked with no selected cell (card not active)", () => {
  setup({ registerLife, active: false });
  expect(lifeControl().blocked).toBe("Select a cell first");
});

test("using the life asks for a hint on the selected cell as a life move", async () => {
  setup({ registerLife });
  await userEvent.click(cell(0, 2));
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 2 }, true);
});

test("a hint fills the cell as hinted and moves the selection on", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  onMove.mockResolvedValue({ ...ok(entries), progress: { entries, mistakes: 0, conflicts: [], hinted: [[0, 1]] } });
  setup({ registerLife });
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1 }, true);
  expect(cell(0, 1)).toHaveAttribute("data-hinted");
  expect(cell(0, 1)).not.toHaveAttribute("data-selected");
  expect(cell(0, 2)).toHaveAttribute("data-selected");
});

test("a hint error shows in the status line and leaves the grid alone", async () => {
  onMove.mockResolvedValue({ ...ok(SUDOKU_6.grid), error: "No lives left today" });
  setup({ registerLife });
  await act(async () => lifeControl().use());
  expect(await screen.findByText("No lives left today")).toBeInTheDocument();
  expect(cell(0, 1)).not.toHaveAttribute("data-hinted");
});

test("the life control opens on a selected cell that is already filled (right or wrong)", async () => {
  setup({ registerLife, card: makeSudokuView({ progress: { entries: SUDOKU_6_SOLUTION, mistakes: 0, conflicts: [], hinted: [] } }) });
  expect(lifeControl().blocked).toBe("Select a cell first");
  await userEvent.click(cell(0, 1));
  expect(lifeControl().blocked).toBeNull();
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({ row: 0, col: 1 }, true);
});

const RIGHT_NOTE = "Your instincts were right on that one.";

test("a hint on a cell that was already right shows the server's note, muted, not as an error", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  onMove.mockResolvedValue({
    ...ok(entries),
    progress: { entries, mistakes: 0, conflicts: [], hinted: [[0, 1]] },
    feedback: { conflicts: [], note: RIGHT_NOTE },
  });
  setup({ registerLife });
  await act(async () => lifeControl().use());
  const note = await screen.findByText(RIGHT_NOTE);
  expect(note).toHaveClass("text-muted");
  expect(note).not.toHaveClass("text-error");
  expect(cell(0, 1)).toHaveAttribute("data-hinted");
});

test("the note goes away on the next move", async () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  onMove.mockResolvedValueOnce({
    ...ok(entries),
    progress: { entries, mistakes: 0, conflicts: [], hinted: [[0, 1]] },
    feedback: { conflicts: [], note: RIGHT_NOTE },
  });
  onMove.mockResolvedValueOnce({ ...ok(entries), progress: { entries, mistakes: 0, conflicts: [], hinted: [[0, 1]] } });
  setup({ registerLife });
  await act(async () => lifeControl().use());
  expect(await screen.findByText(RIGHT_NOTE)).toBeInTheDocument();
  await userEvent.keyboard("3");
  expect(onMove).toHaveBeenLastCalledWith({ row: 0, col: 2, value: 3 });
  expect(screen.queryByText(RIGHT_NOTE)).not.toBeInTheDocument();
});

test("a hinted cell stays a hint after the card ends (it is already right)", () => {
  const entries = SUDOKU_6.grid.map((r) => [...r]);
  entries[0][1] = 2;
  setup({
    card: { ...hintedView([[0, 1]], entries), ended: true, result: "failed" },
    ended: true,
    reveal: { grid: SUDOKU_6_SOLUTION },
  });
  expect(cell(0, 1)).toHaveAttribute("data-hinted");
  expect(cell(0, 1)).not.toHaveAttribute("data-answer");
});
