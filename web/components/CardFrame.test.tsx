import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import CardFrame from "@/components/CardFrame";
import { GAME_RESULTS } from "@/components/games";
import * as api from "@/lib/api";
import { flushLeave, resetLeaves } from "@/lib/activeCard";
import { PROGRESS_CHANGED } from "@/lib/progressEvents";
import { makeLadderView, makeSudokuView, makeView, SUDOKU_6_SOLUTION } from "@/test/fixtures/cards";
import type { CardView, EndOut } from "@/lib/types";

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

const endOut = (over: Partial<EndOut> = {}): EndOut => ({
  signal: null,
  level_before: 3,
  level_after: 3,
  reveal: { answer: "crane" },
  ...over,
});

let now = 0;
/** Move the clock forward (only Date is faked; timers stay real so userEvent works). */
const advance = (ms: number) => {
  now += ms;
  vi.setSystemTime(now);
};

let visibility: DocumentVisibilityState = "visible";
function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  resetLeaves();
  vi.useFakeTimers({ toFake: ["Date"] });
  now = 100_000;
  vi.setSystemTime(now);
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  vi.mocked(api.endCard).mockReset().mockResolvedValue(endOut());
  vi.mocked(api.like).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.showLess).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.unlike).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.undoShowLess).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.passCard).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.move).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

type Place = { active: boolean; far?: boolean };
/** Render a card and get a function that moves it around the feed. */
function renderCard(view: CardView = makeView(), place: Place = { active: true }) {
  const utils = render(<CardFrame view={view} active={place.active} far={place.far} />);
  const moveTo = async (p: Place) => {
    await act(async () => utils.rerender(<CardFrame view={view} active={p.active} far={p.far} />));
  };
  return { ...utils, moveTo };
}

test("Give up ends the card with reason gave_up", async () => {
  renderCard();
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up" }));
  // The server decides whether the card had a valid move; the client never says.
  expect(vi.mocked(api.endCard).mock.calls[0][1]).not.toHaveProperty("started");
});

test("the revealed answer shows after giving up", async () => {
  renderCard();
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(await screen.findByText("The word was")).toBeInTheDocument();
  expect(screen.getByText("CRANE")).toBeInTheDocument();
  expect(screen.getByText("Gave up")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
});

test("has no Reveal answer and no Skipped or Moved on chips", async () => {
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false, far: true });
  await moveTo({ active: true });
  expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
  expect(screen.queryByText("Skipped")).not.toBeInTheDocument();
  expect(screen.queryByText("Moved on")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(await screen.findByText("Gave up")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
});

test("solving ends the card as completed and shows Level up", async () => {
  vi.mocked(api.move).mockResolvedValue({
    progress: { guesses: [{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }] },
    feedback: {},
    solved: true,
    failed: false,
    error: null,
    lives_left: 3,
  });
  vi.mocked(api.endCard).mockResolvedValue(endOut({ level_before: 3, level_after: 4 }));
  renderCard();
  await userEvent.keyboard("crane{Enter}");
  expect(await screen.findByText("Level up")).toBeInTheDocument();
  expect(screen.getByText("Solved")).toBeInTheDocument();
  expect(screen.getByText("1 guess")).toBeInTheDocument();
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "completed" }));
  expect(vi.mocked(api.endCard).mock.calls[0][1]).not.toHaveProperty("started");
  expect(screen.queryByText("The word was")).not.toBeInTheDocument();
});

test("Level down shows when level_after < level_before", async () => {
  vi.mocked(api.endCard).mockResolvedValue(endOut({ level_before: 3, level_after: 2 }));
  renderCard();
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(await screen.findByText("Level down")).toBeInTheDocument();
  expect(screen.queryByText("Level up")).not.toBeInTheDocument();
});

test("Level opens a popover with the level, and Escape closes it", async () => {
  renderCard(makeView({ level: 3 }));
  await userEvent.click(screen.getByRole("button", { name: "Level" }));
  expect(screen.getByText("Level 3 of 10")).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByText("Level 3 of 10")).not.toBeInTheDocument();
});

test("a click outside closes the level popover", async () => {
  renderCard(makeView({ level: 3 }));
  await userEvent.click(screen.getByRole("button", { name: "Level" }));
  fireEvent.mouseDown(document.body);
  expect(screen.queryByText("Level 3 of 10")).not.toBeInTheDocument();
});

test("the Level button controls its popover", async () => {
  renderCard(makeView({ level: 3 }));
  const button = screen.getByRole("button", { name: "Level" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  const popover = document.getElementById(button.getAttribute("aria-controls")!);
  expect(popover).toHaveTextContent("Level 3 of 10");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the header shows the streak only when it is above zero", () => {
  const { rerender } = render(<CardFrame view={makeView({ streak: 0 })} active />);
  expect(screen.queryByLabelText(/day streak/)).not.toBeInTheDocument();
  rerender(<CardFrame view={makeView({ streak: 4 })} active />);
  expect(screen.getByLabelText("4 day streak")).toBeInTheDocument();
});

test("Give up on an ended card does nothing", async () => {
  renderCard();
  const button = screen.getByRole("button", { name: "Give up" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(api.endCard).toHaveBeenCalledTimes(1);
});

test("an end waits for a move in flight, so a solve that lands is recorded as completed", async () => {
  let resolveMove: (out: Awaited<ReturnType<typeof api.move>>) => void = () => {};
  vi.mocked(api.move).mockImplementation(() => new Promise((resolve) => (resolveMove = resolve)));
  renderCard();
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
      lives_left: 3,
    }),
  );
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "completed" }));
  expect(await screen.findByText("Solved")).toBeInTheDocument();
});

test("an end after a move that didn't finish the puzzle keeps its own reason", async () => {
  let resolveMove: (out: Awaited<ReturnType<typeof api.move>>) => void = () => {};
  vi.mocked(api.move).mockImplementation(() => new Promise((resolve) => (resolveMove = resolve)));
  renderCard();
  await userEvent.keyboard("crane{Enter}");
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await act(async () =>
    resolveMove({
      progress: { guesses: [{ word: "crane", marks: ["miss", "miss", "miss", "miss", "miss"] }] },
      feedback: {},
      solved: false,
      failed: false,
      error: null,
      lives_left: 3,
    }),
  );
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up" }));
});

// How to play

const howToHeading = () => screen.queryByRole("heading", { name: "How to play" });

test("How to play opens only from the i button", async () => {
  renderCard();
  expect(howToHeading()).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  expect(howToHeading()).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Close how to play" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "How to play" })).not.toBeInTheDocument();
});

test("How to play shows the rules, the color key and the MOST example", async () => {
  renderCard();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  for (const text of [
    "Guess the hidden word. Each guess must be a real word of the right length, and the colors tell you how close you got.",
    "Right letter, right spot",
    "In the word, wrong spot",
    "Not in the word",
    "Example: the word is MOST",
    "S is in it, somewhere else",
    "M and O are placed, S moves",
    "Solved in 3",
  ]) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
});

test.each([
  ["Got it", async () => userEvent.click(screen.getByRole("button", { name: "Got it" }))],
  ["the close button", async () => userEvent.click(screen.getByRole("button", { name: "Close how to play" }))],
  ["Escape", async () => userEvent.keyboard("{Escape}")],
])("%s closes How to play", async (_name, close) => {
  renderCard();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  await close();
  expect(howToHeading()).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "How to play" })).toBeInTheDocument();
});

test("Escape does not close How to play on a card that isn't active", async () => {
  const { moveTo } = renderCard();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  await moveTo({ active: false });
  await userEvent.keyboard("{Escape}");
  expect(howToHeading()).toBeInTheDocument();
});

test("game keys and the keypad do nothing while How to play is open", async () => {
  const { container } = renderCard();
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  // Focus is on the close button now, so Enter would (rightly) close the card: type letters only.
  await userEvent.keyboard("crane");
  fireEvent.click(screen.getByRole("button", { name: "Q", hidden: true }));
  fireEvent.click(screen.getByRole("button", { name: "Enter", hidden: true }));
  expect(api.move).not.toHaveBeenCalled();
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(0);
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  await userEvent.keyboard("ab");
  expect(container.querySelectorAll('[data-state="typed"]')).toHaveLength(2);
});

test("solve time is paused while How to play is open", async () => {
  renderCard();
  advance(2000);
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  advance(10_000);
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  advance(1000);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ elapsed_ms: 3000 }));
});

// Leave rules

test("a card passed in under 1.5s never sends an end", async () => {
  const { moveTo } = renderCard();
  advance(1000);
  await moveTo({ active: false });
  await moveTo({ active: false, far: true });
  act(() => flushLeave());
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("leaving a seen card is pending: coming back resumes play with no end", async () => {
  vi.mocked(api.move).mockResolvedValue({ progress: { guesses: [] }, feedback: {}, solved: false, failed: false, error: null, lives_left: 3 });
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false });
  advance(5000);
  await moveTo({ active: true });
  await userEvent.keyboard("crane{Enter}");
  expect(api.move).toHaveBeenCalledWith(1, { guess: "crane" });
  expect(api.endCard).not.toHaveBeenCalled();
});

test("passes a seen card when far, and keeps it playable", async () => {
  vi.mocked(api.move).mockResolvedValue({ progress: { guesses: [] }, feedback: {}, solved: false, failed: false, error: null, lives_left: 3 });
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false });
  advance(4000);
  await moveTo({ active: false, far: true });
  await moveTo({ active: false, far: false });
  await moveTo({ active: false, far: true });
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.passCard).toHaveBeenCalledWith(1, { elapsed_ms: 2000 });
  expect(api.endCard).not.toHaveBeenCalled();
  expect(screen.queryByRole("region", { name: "Result" })).not.toBeInTheDocument();
  await moveTo({ active: true });
  await userEvent.keyboard("crane{Enter}");
  expect(api.move).toHaveBeenCalledWith(1, { guess: "crane" });
});

test("sends one pass even when far and the feed is left", async () => {
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false, far: true });
  act(() => flushLeave());
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.endCard).not.toHaveBeenCalled();
});

test("time counts only while the page is visible", async () => {
  renderCard();
  advance(1000);
  setVisibility("hidden");
  advance(5000);
  setVisibility("visible");
  advance(1000);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ elapsed_ms: 2000 }));
});

test("a card is only seen after 1.5s of visible active time", async () => {
  const { moveTo } = renderCard();
  setVisibility("hidden");
  advance(5000);
  setVisibility("visible");
  advance(1000);
  await moveTo({ active: false });
  await moveTo({ active: false, far: true });
  expect(api.endCard).not.toHaveBeenCalled();
  expect(api.passCard).not.toHaveBeenCalled();
});

test("time adds up across a pass: the later end carries the total", async () => {
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false, far: true });
  expect(api.passCard).toHaveBeenCalledWith(1, { elapsed_ms: 2000 });
  await moveTo({ active: true });
  advance(1000);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  expect(api.endCard).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "gave_up", elapsed_ms: 3000 }));
});

test("leaving the feed passes a pending card once", async () => {
  const { moveTo } = renderCard();
  advance(2000);
  await moveTo({ active: false });
  act(() => flushLeave());
  act(() => flushLeave());
  expect(api.passCard).toHaveBeenCalledTimes(1);
  expect(api.passCard).toHaveBeenCalledWith(1, { elapsed_ms: 2000 });
  expect(api.endCard).not.toHaveBeenCalled();
});

test("leaving after giving up sends no second end", async () => {
  const { moveTo } = renderCard();
  advance(2000);
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await moveTo({ active: false });
  await moveTo({ active: false, far: true });
  act(() => flushLeave());
  expect(api.endCard).toHaveBeenCalledTimes(1);
  expect(api.passCard).not.toHaveBeenCalled();
});

// Like and Less

test("Like turns on, then off again", async () => {
  renderCard();
  const button = screen.getByRole("button", { name: "Like" });
  expect(button).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(api.like).toHaveBeenCalledWith(1);
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "false");
  expect(api.unlike).toHaveBeenCalledWith(1);
  expect(api.like).toHaveBeenCalledTimes(1);
});

test("Less turns on, then off again", async () => {
  renderCard();
  const button = screen.getByRole("button", { name: "Less" });
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(api.showLess).toHaveBeenCalledWith(1);
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "false");
  expect(api.undoShowLess).toHaveBeenCalledWith(1);
});

test("Like and Less are mutually exclusive", async () => {
  renderCard();
  const likeButton = screen.getByRole("button", { name: "Like" });
  const lessButton = screen.getByRole("button", { name: "Less" });
  await userEvent.click(likeButton);
  await userEvent.click(lessButton);
  expect(likeButton).toHaveAttribute("aria-pressed", "false");
  expect(lessButton).toHaveAttribute("aria-pressed", "true");
  expect(api.showLess).toHaveBeenCalledTimes(1);
  await userEvent.click(likeButton);
  expect(likeButton).toHaveAttribute("aria-pressed", "true");
  expect(lessButton).toHaveAttribute("aria-pressed", "false");
  // The server turns the other one off itself, so no DELETE is sent for it.
  expect(api.unlike).not.toHaveBeenCalled();
  expect(api.undoShowLess).not.toHaveBeenCalled();
});

test("Like/Less requests go out one at a time, in click order", async () => {
  let resolveLike: () => void = () => {};
  vi.mocked(api.like).mockImplementation(() => new Promise<void>((resolve) => (resolveLike = resolve)));
  renderCard();
  const button = screen.getByRole("button", { name: "Like" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "false");
  expect(api.like).toHaveBeenCalledTimes(1);
  expect(api.unlike).not.toHaveBeenCalled();
  await act(async () => resolveLike());
  expect(api.unlike).toHaveBeenCalledTimes(1);
  expect(vi.mocked(api.like).mock.invocationCallOrder[0]).toBeLessThan(
    vi.mocked(api.unlike).mock.invocationCallOrder[0],
  );
  expect(button).toHaveAttribute("aria-pressed", "false");
});

test("a failure re-syncs to the last state the server confirmed", async () => {
  renderCard();
  const button = screen.getByRole("button", { name: "Like" });
  await userEvent.click(button);
  await act(async () => {});
  let failUnlike: () => void = () => {};
  vi.mocked(api.unlike).mockImplementation(() => new Promise<void>((_, reject) => (failUnlike = () => reject(new Error("down")))));
  await userEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "false");
  await act(async () => failUnlike());
  expect(button).toHaveAttribute("aria-pressed", "true");
});

test("a failed Like rolls back, and so does Less's switch", async () => {
  renderCard();
  const likeButton = screen.getByRole("button", { name: "Like" });
  const lessButton = screen.getByRole("button", { name: "Less" });
  await userEvent.click(lessButton);
  vi.mocked(api.like).mockRejectedValue(new Error("down"));
  await userEvent.click(likeButton);
  await act(async () => {});
  expect(likeButton).toHaveAttribute("aria-pressed", "false");
  expect(lessButton).toHaveAttribute("aria-pressed", "true");
});

// A game's own result badge and section (GameResult.badge / Section), via a stub on Word guess

describe("a game with a result badge and section", () => {
  const original = GAME_RESULTS.word_guess;
  beforeEach(() => {
    GAME_RESULTS.word_guess = {
      ...original,
      badge: (_puzzle, progress) => (progress.guesses ? { text: "Nice", tone: "hit" } : null),
      Section: ({ reveal, progress, solved }) => (
        <p>{`section ${String(reveal.answer)} ${Array.isArray(progress.guesses)} ${solved ? "solved" : "not solved"}`}</p>
      ),
    };
  });
  afterEach(() => {
    GAME_RESULTS.word_guess = original;
  });

  test("giving up shows the section with reveal, progress and solved, and no badge", async () => {
    renderCard();
    await userEvent.click(screen.getByRole("button", { name: "Give up" }));
    expect(await screen.findByText("section crane true not solved")).toBeInTheDocument();
    expect(screen.queryByText("Nice")).not.toBeInTheDocument();
  });

  test("a solved card shows the badge chip after the tally, and the section", async () => {
    vi.mocked(api.move).mockResolvedValue({
      progress: { guesses: [{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }] },
      feedback: {},
      solved: true,
      failed: false,
      error: null,
      lives_left: 3,
    });
    renderCard();
    await userEvent.keyboard("crane{Enter}");
    const badge = await screen.findByText("Nice");
    expect(badge.closest(".chip")).toHaveClass("bg-hit");
    expect(screen.getByText("1 guess").compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("section crane true solved")).toBeInTheDocument();
  });
});

test("a solved Word ladder card shows its tally, Par! and the shortest-path line", async () => {
  vi.mocked(api.move).mockResolvedValue({
    progress: { path: ["cold", "cord", "card", "ward", "warm"] },
    feedback: {},
    solved: true,
    failed: false,
    error: null,
    lives_left: 3,
  });
  vi.mocked(api.endCard).mockResolvedValue(
    endOut({ reveal: { path: ["cold", "cord", "card", "ward", "warm"], shortest_count: 1 } }),
  );
  renderCard(makeLadderView());
  await userEvent.keyboard("warm{Enter}");
  const result = await screen.findByRole("region", { name: "Result" });
  expect(within(result).getByText("Par!").closest(".chip")).toHaveClass("bg-hit");
  expect(within(result).getAllByText("4 steps").some((el) => el.closest(".chip"))).toBe(true);
  expect(result).toHaveTextContent("The shortest was 4 steps, and there was 1 way.");
  expect(screen.queryByText("The word was")).not.toBeInTheDocument();
});

test("Word ladder has How to play with its rules, key and COLD to WARM example", async () => {
  renderCard(makeLadderView());
  await userEvent.click(screen.getByRole("button", { name: "How to play" }));
  for (const text of [
    "Change one letter at a time to turn the top word into the bottom one. Every step must be a real word. Try to match par, the fewest steps.",
    "A letter already in its spot in the bottom word",
    "The word you're heading for",
    "One undo per game",
    "Example: COLD to WARM, par 4",
    "Start",
    "L becomes R",
    "O becomes A",
    "C becomes W",
    "Par!",
  ]) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
  // The example colours letters by the same rule as the game: pink once a letter sits in its spot in WARM.
  const looksOf = (word: string) =>
    [...screen.getByRole("img", { name: word }).querySelectorAll("[data-mark], [data-state]")].map(
      (t) => (t as HTMLElement).dataset.mark ?? (t as HTMLElement).dataset.state,
    );
  expect(looksOf("CORD")).toEqual(["miss", "miss", "present", "miss"]);
  expect(looksOf("CARD")).toEqual(["miss", "present", "present", "miss"]);
  expect(looksOf("WARD")).toEqual(["present", "present", "present", "miss"]);
  expect(looksOf("WARM")).toEqual(["hit", "hit", "hit", "hit"]);
});

test("keeps the card 600px tall while playing and after it ends", async () => {
  renderCard();
  const wrapper = () => screen.getByRole("article", { name: "Word guess" }).parentElement!.parentElement!;
  const check = () => {
    expect(wrapper()).toHaveClass("w-[380px]", "h-[600px]");
    const article = screen.getByRole("article", { name: "Word guess" });
    expect(article).toHaveClass("h-full", "flex-col");
    expect(article.querySelector('[data-part="screen"]')).toHaveClass("min-h-0", "flex-1");
  };
  check();
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await screen.findByText("Gave up");
  check();
});

describe("gave up: the tally chip", () => {
  test("a gave-up word game has no tally chip", async () => {
    renderCard(makeView({ progress: { guesses: [{ word: "slate", marks: ["miss", "miss", "miss", "miss", "hit"] }] } }));
    await userEvent.click(screen.getByRole("button", { name: "Give up" }));
    await screen.findByText("Gave up");
    expect(screen.queryByText("1 guess")).not.toBeInTheDocument();
  });

  const sudoku = (mistakes: number) => makeSudokuView({ progress: { ...makeSudokuView().progress, mistakes } });

  test("a gave-up Mini sudoku shows its mistakes", async () => {
    vi.mocked(api.endCard).mockResolvedValue(endOut({ reveal: { grid: SUDOKU_6_SOLUTION } }));
    renderCard(sudoku(2));
    await userEvent.click(screen.getByRole("button", { name: "Give up" }));
    expect(await screen.findByText("2 mistakes")).toBeInTheDocument();
  });

  test("a gave-up Mini sudoku with no mistakes shows no chip for it", async () => {
    vi.mocked(api.endCard).mockResolvedValue(endOut({ reveal: { grid: SUDOKU_6_SOLUTION } }));
    renderCard(sudoku(0));
    await userEvent.click(screen.getByRole("button", { name: "Give up" }));
    await screen.findByText("Gave up");
    expect(screen.queryByText(/mistake/)).not.toBeInTheDocument();
  });
});

// Task 11b
test("showHowTo={false} hides the i button and the How to play back", () => {
  render(<CardFrame view={makeView()} active showHowTo={false} />);
  expect(screen.queryByRole("button", { name: "How to play" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "How to play", hidden: true })).not.toBeInTheDocument();
});

test("a solve tells the rest of the page once its /end has landed; a give up does not", async () => {
  const heard = vi.fn();
  window.addEventListener(PROGRESS_CHANGED, heard);
  vi.mocked(api.move).mockResolvedValue({
    progress: { guesses: [{ word: "crane", marks: ["hit", "hit", "hit", "hit", "hit"] }] },
    feedback: {},
    solved: true,
    failed: false,
    error: null,
    lives_left: 3,
  });
  const { unmount } = renderCard();
  await userEvent.keyboard("crane{Enter}");
  await screen.findByText("Solved");
  expect(heard).toHaveBeenCalledTimes(1);
  unmount();
  heard.mockClear();
  renderCard(makeView({ card_id: 2 }));
  await userEvent.click(screen.getByRole("button", { name: "Give up" }));
  await screen.findByText("Gave up");
  expect(heard).not.toHaveBeenCalled();
  window.removeEventListener(PROGRESS_CHANGED, heard);
});
