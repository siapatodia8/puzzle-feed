import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import CardFrame from "@/components/CardFrame";
import { GAME_LIFE } from "@/components/games";
import * as api from "@/lib/api";
import { flushLeave, resetLeaves } from "@/lib/activeCard";
import { resetLives, setLivesLeft, useLives } from "@/lib/lives";
import { makeLadderView, makeSudokuView, makeView } from "@/test/fixtures/cards";
import type { CardView, MoveOut } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  nextCards: vi.fn(),
  move: vi.fn(),
  endCard: vi.fn(),
  like: vi.fn(),
  showLess: vi.fn(),
  unlike: vi.fn(),
  undoShowLess: vi.fn(),
  passCard: vi.fn(),
}));

const out = (progress: Record<string, unknown>, over: Partial<MoveOut> = {}): MoveOut => ({
  progress,
  feedback: {},
  solved: false,
  failed: false,
  error: null,
  lives_left: 2,
  ...over,
});

beforeEach(() => {
  resetLeaves();
  resetLives();
  vi.mocked(api.move).mockReset();
  vi.mocked(api.endCard).mockReset().mockResolvedValue({ signal: null, level_before: 3, level_after: 3, reveal: { path: ["cold", "cord", "card", "ward", "warm"], shortest_count: 1 } });
});

const renderCard = (view: CardView, active = true) => render(<CardFrame view={view} active={active} />);
const ladder = () => makeLadderView({ progress: { path: ["cold", "cord"] } });
const button = (name: string) => screen.getByRole("button", { name });

test("the life button is named for the game", () => {
  const a = renderCard(makeView());
  expect(button("+1 guess")).toBeInTheDocument();
  a.unmount();
  const b = renderCard(ladder());
  expect(button("Undo")).toBeInTheDocument();
  b.unmount();
  renderCard(makeSudokuView());
  expect(button("Hint")).toBeInTheDocument();
});

test("the button column order is Like, life, Give up, Level, Less", () => {
  renderCard(ladder());
  const names = screen
    .getAllByRole("button")
    .map((b) => b.getAttribute("aria-label"))
    .filter((n) => ["Like", "Undo", "Give up", "Level", "Less"].includes(n ?? ""));
  expect(names).toEqual(["Like", "Undo", "Give up", "Level", "Less"]);
});

test("one click sends one life move, updates the screen and the hearts", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ path: ["cold"], lives_used: 1 }));
  const Probe = () => <p data-testid="left">{useLives()?.left ?? "?"}</p>;
  render(
    <>
      <CardFrame view={ladder()} active />
      <Probe />
    </>,
  );
  expect(screen.getByRole("listitem", { name: "CORD" })).toBeInTheDocument();
  await userEvent.click(button("Undo"));
  expect(api.move).toHaveBeenCalledTimes(1);
  expect(api.move).toHaveBeenCalledWith(1, {}, true);
  await vi.waitFor(() => expect(screen.queryByRole("listitem", { name: "CORD" })).not.toBeInTheDocument());
  expect(screen.getByTestId("left")).toHaveTextContent("2");
});

test("the heart button counts as the card's first input", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ path: ["cold"] }));
  renderCard(ladder());
  vi.mocked(api.passCard).mockReset().mockResolvedValue(undefined);
  await userEvent.click(button("Undo"));
  // A started card counts as seen at once: leaving the feed passes it, long before SEEN_MS.
  act(() => flushLeave());
  expect(api.passCard).toHaveBeenCalledTimes(1);
});

test("with no lives left it is disabled, says why and sends nothing", async () => {
  renderCard(ladder());
  act(() => setLivesLeft(0));
  const b = button("Undo");
  expect(b).toHaveAttribute("aria-disabled", "true");
  expect(b).toHaveAttribute("title", "No lives left today");
  await userEvent.click(b);
  expect(api.move).not.toHaveBeenCalled();
});

test("Word ladder at the start word: disabled, with the reason", async () => {
  renderCard(makeLadderView());
  const b = button("Undo");
  expect(b).toHaveAttribute("aria-disabled", "true");
  expect(b).toHaveAttribute("title", "Nothing to undo yet");
  await userEvent.click(b);
  expect(api.move).not.toHaveBeenCalled();
});

test("Mini sudoku: a hint needs a selected cell, and sends its row and column", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ entries: makeSudokuView().progress.entries, hinted: [[0, 1]], conflicts: [], mistakes: 0 }));
  renderCard(makeSudokuView());
  const b = button("Hint");
  expect(b).not.toHaveAttribute("aria-disabled");
  await userEvent.click(b);
  expect(api.move).toHaveBeenCalledWith(1, { row: 0, col: 1 }, true);
});

test("Mini sudoku: no selected cell disables the hint with a reason", () => {
  renderCard(makeSudokuView(), false);
  const b = button("Hint");
  expect(b).toHaveAttribute("aria-disabled", "true");
  expect(b).toHaveAttribute("title", "Select a cell first");
});

test("Word guess +1 guess is available while playing and sends a life move", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ guesses: [], extra_guesses: 1, out_of_guesses: false }));
  renderCard(makeView());
  const b = button("+1 guess");
  expect(b).not.toHaveAttribute("aria-disabled");
  await userEvent.click(b);
  expect(api.move).toHaveBeenCalledWith(1, {}, true);
  expect(await screen.findAllByRole("row")).toHaveLength(7);
});

test("a finished card disables it", async () => {
  renderCard(ladder());
  await userEvent.click(button("Give up"));
  const b = button("Undo");
  expect(b).toHaveAttribute("aria-disabled", "true");
  expect(b).toHaveAttribute("title", "This puzzle is over");
  await userEvent.click(b);
  expect(api.move).not.toHaveBeenCalled();
});

test("a server error shows in the game's status line and no hearts change", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ path: ["cold", "cord"] }, { error: "Nothing to undo", lives_left: 3 }));
  const Probe = () => <p data-testid="left">{useLives()?.left ?? "?"}</p>;
  render(
    <>
      <CardFrame view={ladder()} active />
      <Probe />
    </>,
  );
  await userEvent.click(button("Undo"));
  expect(await screen.findByText("Nothing to undo")).toBeInTheDocument();
  expect(screen.getByRole("listitem", { name: "CORD" })).toBeInTheDocument();
  expect(screen.getByTestId("left")).toHaveTextContent("3");
});

test("the life button is outside the card's own buttons (action column)", () => {
  renderCard(ladder());
  const article = screen.getByRole("article");
  expect(within(article).queryByRole("button", { name: "Undo" })).toBeNull();
});

test("a mouse down on the life button never takes focus", () => {
  renderCard(ladder());
  expect(fireEvent.mouseDown(button("Undo"))).toBe(false); // default prevented
});

test("a double-click spends exactly one life", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ path: ["cold"] }));
  renderCard(ladder());
  await userEvent.dblClick(button("Undo"));
  expect(api.move).toHaveBeenCalledTimes(1);
});

test("a second click while the life move is in flight sends nothing", async () => {
  let release!: (o: MoveOut) => void;
  vi.mocked(api.move).mockReturnValue(new Promise((r) => (release = r)));
  renderCard(makeView());
  await userEvent.click(button("+1 guess"));
  await userEvent.click(button("+1 guess"));
  expect(api.move).toHaveBeenCalledTimes(1);
  await act(async () => release(out({ guesses: [], extra_guesses: 1, out_of_guesses: false })));
});

test("Enter and Space after a click don't press the life button again", async () => {
  vi.mocked(api.move).mockResolvedValue(out({ entries: makeSudokuView().progress.entries, hinted: [[0, 1]], conflicts: [], mistakes: 0 }));
  renderCard(makeSudokuView());
  await userEvent.click(button("Hint"));
  await vi.waitFor(() => expect(api.move).toHaveBeenCalledTimes(1));
  await userEvent.keyboard("{Enter} ");
  expect(api.move).toHaveBeenCalledTimes(1);
  expect(button("Hint")).not.toHaveFocus();
});

test("Give up on a waiting Word guess card ends it as failed", async () => {
  const guesses = Array.from({ length: 6 }, () => ({ word: "mmmmm", marks: ["miss", "miss", "miss", "miss", "miss"] }));
  vi.mocked(api.endCard).mockResolvedValue({ signal: "fail", level_before: 3, level_after: 2, reveal: { answer: "crane" } });
  renderCard(makeView({ progress: { guesses, extra_guesses: 0, out_of_guesses: true } }));
  expect(screen.getByText("Out of guesses", { selector: "p.font-extrabold" })).toBeInTheDocument();
  await userEvent.click(button("Give up"));
  const result = await screen.findByRole("region", { name: "Result" });
  expect(await within(result).findByText("Level down")).toBeInTheDocument();
  expect(within(result).getByText("Gave up")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Use a life to keep going" })).not.toBeInTheDocument();
});

test("a game without a GAME_LIFE entry has no life button", () => {
  const saved = GAME_LIFE.word_ladder;
  delete GAME_LIFE.word_ladder;
  try {
    renderCard(ladder());
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Give up" })).toBeInTheDocument();
  } finally {
    GAME_LIFE.word_ladder = saved;
  }
});
