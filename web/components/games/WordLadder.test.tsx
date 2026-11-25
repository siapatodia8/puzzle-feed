import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import WordLadder from "@/components/games/WordLadder";
import { makeLadderView } from "@/test/fixtures/cards";
import type { LifeControl, MoveOut } from "@/lib/types";

const onMove = vi.fn<(m: object, life?: boolean) => Promise<MoveOut>>();
const onFirstInput = vi.fn();

const ok = (path: string[], over: Partial<MoveOut> = {}): MoveOut => ({
  progress: { path },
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
  onMove.mockResolvedValue(ok(["cold", "cord"]));
});

function setup(over: Partial<Parameters<typeof WordLadder>[0]> = {}) {
  return render(
    <WordLadder card={makeLadderView()} active ended={false} onMove={onMove} onFirstInput={onFirstInput} {...over} />,
  );
}

const ladder = () => screen.getByRole("list", { name: "Ladder" });
const rows = () => within(ladder()).getAllByRole("listitem");
const looks = (row: HTMLElement) => [...row.querySelectorAll("[data-mark], [data-state]")].map(
  (t) => (t as HTMLElement).dataset.mark ?? (t as HTMLElement).dataset.state,
);

test("typing a word and pressing Enter sends it as a move", async () => {
  setup();
  await userEvent.keyboard("cord{Enter}");
  expect(onMove).toHaveBeenCalledWith({ word: "cord" });
});

test("the first key press calls onFirstInput once", async () => {
  setup();
  await userEvent.keyboard("co");
  expect(onFirstInput).toHaveBeenCalledTimes(1);
});

test("Enter with fewer letters still sends it, so the server can say how many", async () => {
  setup();
  await userEvent.keyboard("co{Enter}");
  expect(onMove).toHaveBeenCalledWith({ word: "co" });
});

test("typing is capped at the word length", async () => {
  setup();
  await userEvent.keyboard("cordxx{Enter}");
  expect(onMove).toHaveBeenCalledWith({ word: "cord" });
});

test("shows Par and the step count while playing", () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  expect(screen.getByText("Par 4")).toBeInTheDocument();
  expect(screen.getByText("Step 1")).toBeInTheDocument();
});

test("the ladder shows start, the path, the typing row and the target", () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  const r = rows();
  expect(r.map((x) => x.getAttribute("aria-label"))).toEqual(["COLD", "CORD", "Your word", "WARM"]);
  expect(looks(r[0])).toEqual(["start", "start", "start", "start"]);
  expect(looks(r[3])).toEqual(["hit", "hit", "hit", "hit"]);
});

test("a step's letter is present when it sits in the same spot in the target (R in WARM), the rest miss", () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  expect(looks(rows()[1])).toEqual(["miss", "miss", "present", "miss"]);
});

test("every letter already in its spot is pink, whichever step changed it", () => {
  const card = makeLadderView({
    puzzle: { start: "tin", target: "pet", length: 3, par: 3 },
    progress: { path: ["tin", "ten", "pen"] },
  });
  setup({ card });
  const r = rows();
  // TEN toward PET: E is in its spot; T is in PET but not first, so it stays plain.
  expect(looks(r[1])).toEqual(["miss", "present", "miss"]);
  // PEN toward PET: P (just changed) and E (changed a step earlier) are both pink, N is not.
  expect(looks(r[2])).toEqual(["present", "present", "miss"]);
});

test("typed letters show as typed and the rest as empty slots", async () => {
  setup();
  await userEvent.keyboard("co");
  expect(looks(rows()[1])).toEqual(["typed", "typed", "empty", "empty"]);
});

test("an error shows inline, the path doesn't grow, and the letters show as error until the next key", async () => {
  onMove.mockResolvedValue({ ...ok(["cold"]), error: "Not in word list" });
  setup();
  await userEvent.keyboard("cxrd{Enter}");
  expect(await screen.findByText("Not in word list")).toBeInTheDocument();
  expect(rows()).toHaveLength(3);
  expect(looks(rows()[1])).toEqual(["error", "error", "error", "error"]);
  await userEvent.keyboard("{Backspace}");
  expect(screen.queryByText("Not in word list")).not.toBeInTheDocument();
  expect(looks(rows()[1])).toEqual(["typed", "typed", "typed", "empty"]);
});

test("a move that lands adds the word and clears the typing row", async () => {
  setup();
  await userEvent.keyboard("cord{Enter}");
  expect(await screen.findByRole("listitem", { name: "CORD" })).toBeInTheDocument();
  expect(screen.getByText("Step 1")).toBeInTheDocument();
  expect(looks(rows()[2])).toEqual(["empty", "empty", "empty", "empty"]);
});

test("a network failure says so", async () => {
  onMove.mockRejectedValue(new Error("down"));
  setup();
  await userEvent.keyboard("cord{Enter}");
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
});

test("the on-screen keypad types, and Enter sends", async () => {
  setup();
  for (const k of ["C", "O", "R", "D"]) await userEvent.click(screen.getByRole("button", { name: k }));
  await userEvent.click(screen.getByRole("button", { name: "Enter" }));
  expect(onMove).toHaveBeenCalledWith({ word: "cord" });
});

const registerLife = vi.fn<(c: LifeControl | null) => void>();
const lifeControl = () => registerLife.mock.calls.filter(([c]) => c).at(-1)![0]!;

test("no undo pill in the controls any more", () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  expect(screen.queryByRole("button", { name: /undo/i })).not.toBeInTheDocument();
  expect(screen.queryByText(/undos? left/)).not.toBeInTheDocument();
});

test("the life control is blocked at the start word", () => {
  setup({ registerLife });
  expect(lifeControl().blocked).toBe("Nothing to undo yet");
});

test("the life control is open once there is a word to undo", () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }), registerLife });
  expect(lifeControl().blocked).toBeNull();
});

test("using the life sends an empty move as a life move", async () => {
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }), registerLife });
  await act(async () => lifeControl().use());
  expect(onMove).toHaveBeenCalledWith({}, true);
});

test("a life move drops the last word", async () => {
  onMove.mockResolvedValue(ok(["cold"]));
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }), registerLife });
  expect(screen.getByRole("listitem", { name: "CORD" })).toBeInTheDocument();
  await act(async () => lifeControl().use());
  expect(screen.queryByRole("listitem", { name: "CORD" })).not.toBeInTheDocument();
  expect(lifeControl().blocked).toBe("Nothing to undo yet");
});

test("the life control goes away with the screen", () => {
  const { unmount } = setup({ registerLife });
  unmount();
  expect(registerLife).toHaveBeenLastCalledWith(null);
});

test("keys do nothing on an inactive card", async () => {
  setup({ active: false });
  await userEvent.keyboard("cord{Enter}");
  expect(onMove).not.toHaveBeenCalled();
  expect(onFirstInput).not.toHaveBeenCalled();
});

test("keys do nothing on an ended card, which is read-only", async () => {
  setup({ ended: true });
  await userEvent.keyboard("cord{Enter}");
  expect(onMove).not.toHaveBeenCalled();
  expect(screen.queryByText("Par 4")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Enter" })).not.toBeInTheDocument();
  expect(screen.queryByText("Type a word, press Enter")).not.toBeInTheDocument();
  expect(rows()).toHaveLength(2);
});

test("Space is not used, so the feed can scroll", () => {
  setup();
  expect(fireEvent.keyDown(window, { key: " " })).toBe(true);
  expect(fireEvent.keyDown(window, { key: "a" })).toBe(false);
});

test("keys with ctrl, meta or alt are left alone", async () => {
  setup();
  await userEvent.keyboard("{Control>}c{/Control}");
  expect(onFirstInput).not.toHaveBeenCalled();
});

test("solved: the last row is all hit, there is no separate target, and the screen is read-only", async () => {
  onMove.mockResolvedValue(ok(["cold", "cord", "card", "ward", "warm"], { solved: true }));
  setup();
  await userEvent.keyboard("warm{Enter}");
  await screen.findByRole("listitem", { name: "WARM" });
  const r = rows();
  expect(r).toHaveLength(5);
  expect(looks(r[4])).toEqual(["hit", "hit", "hit", "hit"]);
  expect(screen.queryByText("Par 4")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Enter" })).not.toBeInTheDocument();
  await userEvent.keyboard("cord{Enter}");
  expect(onMove).toHaveBeenCalledTimes(1);
});

test("a card that arrives solved is read-only with the last row hit", () => {
  setup({
    card: makeLadderView({ result: "solved", ended: true, progress: { path: ["cold", "cord", "card", "ward", "warm"] } }),
    ended: true,
  });
  expect(looks(rows()[4])).toEqual(["hit", "hit", "hit", "hit"]);
});

test("a tall ladder scrolls its middle", () => {
  const path = ["cold", "cord", "card", "ward", "word", "wore", "wire", "wise"];
  setup({ card: makeLadderView({ progress: { path } }) });
  expect(screen.getByTestId("ladder-steps")).toHaveClass("overflow-y-auto");
});

test("a failed undo shows its error in the status line only, not on the typed letters", async () => {
  onMove.mockResolvedValue({ ...ok(["cold", "cord"]), error: "Nothing to undo" });
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }), registerLife });
  await userEvent.keyboard("wa");
  await act(async () => lifeControl().use());
  expect(await screen.findByText("Nothing to undo")).toBeInTheDocument();
  expect(looks(screen.getByRole("listitem", { name: "Your word" }))).toEqual(["typed", "typed", "empty", "empty"]);
});

test("the typing row is labelled Your word", () => {
  setup();
  expect(screen.getByRole("listitem", { name: "Your word" })).toBeInTheDocument();
});

test("a network failure shows in the status line but doesn't turn the typed letters red", async () => {
  onMove.mockRejectedValue(new Error("down"));
  setup();
  await userEvent.keyboard("cord{Enter}");
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
  expect(looks(screen.getByRole("listitem", { name: "Your word" }))).toEqual(["typed", "typed", "typed", "typed"]);
});

test("packs the ladder at the top of the board; the steps shrink and scroll only when it is full", () => {
  const { container } = setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  const board = container.querySelector('[data-part="board"]') as HTMLElement;
  const controls = container.querySelector('[data-part="controls"]') as HTMLElement;
  const steps = screen.getByTestId("ladder-steps");
  expect(steps).toHaveClass("min-h-0");
  expect(steps).not.toHaveClass("flex-1");
  expect(steps).not.toHaveClass("grow");
  expect(ladder()).not.toHaveClass("flex-1");
  expect(container.querySelector('[data-part="target"]')).toHaveClass("shrink-0");
  expect(board).toContainElement(ladder());
  expect(board).toContainElement(screen.getByText("Par 4"));
  expect(controls).toContainElement(screen.getByText("Type a word, press Enter"));
  expect(controls).toContainElement(screen.getByRole("button", { name: "Enter" }));
});

test("no controls once solved", () => {
  const { container } = setup({
    card: makeLadderView({ result: "solved", ended: true, progress: { path: ["cold", "cord", "card", "ward", "warm"] } }),
    ended: true,
  });
  expect(container.querySelector('[data-part="board"]')).not.toBeNull();
  expect(container.querySelector('[data-part="controls"]')).toBeNull();
});

test("clears the error look when a later send fails on the network", async () => {
  onMove.mockResolvedValueOnce({ ...ok(["cold"]), error: "Not in word list" });
  onMove.mockRejectedValueOnce(new Error("down"));
  setup();
  await userEvent.keyboard("cxrd{Enter}");
  expect(await screen.findByText("Not in word list")).toBeInTheDocument();
  expect(looks(screen.getByRole("listitem", { name: "Your word" }))).toEqual(["error", "error", "error", "error"]);
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByText("Couldn't reach the puzzle server")).toBeInTheDocument();
  expect(looks(screen.getByRole("listitem", { name: "Your word" }))).toEqual(["typed", "typed", "typed", "typed"]);
});

const WORDS = ["cold", "cord", "card", "ward", "word", "wore", "wire", "wise", "wile", "mile", "male", "mole"];
const longPath = (n: number) => Array.from({ length: n }, (_, i) => WORDS[i % WORDS.length]);

test("a 40-word ladder keeps every step in the steps box, with start, target and controls outside it", () => {
  const { container } = setup({ card: makeLadderView({ progress: { path: longPath(40) } }) });
  const steps = screen.getByTestId("ladder-steps");
  const items = within(steps).getAllByRole("listitem");
  // 39 steps plus the typing row.
  expect(items).toHaveLength(40);
  expect(items[39]).toHaveAttribute("aria-label", "Your word");
  const start = container.querySelector('[data-part="start"]') as HTMLElement;
  const target = container.querySelector('[data-part="target"]') as HTMLElement;
  expect(steps).not.toContainElement(start);
  expect(steps).not.toContainElement(target);
  expect(steps).not.toContainElement(container.querySelector('[data-part="controls"]'));
  expect(within(target).getByRole("listitem", { name: "WARM" })).toBeInTheDocument();
  expect(screen.getByText("Step 39")).toBeInTheDocument();
  expect(container.querySelector('[data-part="controls"]')).toContainElement(screen.getByRole("button", { name: "Enter" }));
});

test("after a move lands, the steps box is pinned to its newest step", async () => {
  onMove.mockResolvedValue(ok(["cold", "cord", "card"]));
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  const steps = screen.getByTestId("ladder-steps");
  Object.defineProperty(steps, "scrollHeight", { configurable: true, value: 800 });
  Object.defineProperty(steps, "clientHeight", { configurable: true, value: 200 });
  steps.scrollTop = 0;
  await userEvent.keyboard("card{Enter}");
  await screen.findByText("Step 2");
  expect(steps.scrollTop).toBe(800);
});

test("a box that does not overflow is fine after a move", async () => {
  onMove.mockResolvedValue(ok(["cold", "cord", "card"]));
  setup({ card: makeLadderView({ progress: { path: ["cold", "cord"] } }) });
  const steps = screen.getByTestId("ladder-steps");
  Object.defineProperty(steps, "scrollHeight", { configurable: true, value: 200 });
  Object.defineProperty(steps, "clientHeight", { configurable: true, value: 200 });
  await userEvent.keyboard("card{Enter}");
  await screen.findByText("Step 2");
  expect(screen.getByRole("listitem", { name: "Your word" })).toBeInTheDocument();
});
