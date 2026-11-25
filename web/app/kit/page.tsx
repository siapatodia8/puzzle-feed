"use client";

import { ArrowDown, ArrowUp, Check, Clock, Flag, Heart, HeartPulse, Info, List, Target, ThumbsUp, type LucideIcon } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import ActivityCalendar from "@/components/ActivityCalendar";
import GameTile from "@/components/GameTile";
import { GAME_SCREENS } from "@/components/games";
import HowToCard from "@/components/HowToCard";
import Keypad, { type KeyState } from "@/components/games/Keypad";
import MiniSudoku, { miniSudokuResult } from "@/components/games/MiniSudoku";
import WordLadder from "@/components/games/WordLadder";
import { WordLadderResult } from "@/components/games/WordLadderResult";
import LivesHearts from "@/components/LivesHearts";
import ScrollBox from "@/components/ScrollBox";
import { Tile, type TileLook } from "@/components/tiles";
import { GAME_INFO } from "@/lib/gameInfo";
import { CARD_SIZE, GAME_THEME } from "@/lib/games";
import type { CardView, GameId, StatsDay } from "@/lib/types";
import { Chip, MessageCard, PillButton, RoundButton, StatusLine } from "@/components/ui";

const NOOP = () => {};

const COLORS = [
  ["ink", "bg-ink"],
  ["page", "bg-page"],
  ["muted", "bg-muted"],
  ["wg", "bg-wg"],
  ["wl", "bg-wl"],
  ["ms", "bg-ms"],
  ["hit", "bg-hit"],
  ["on-hit", "bg-on-hit"],
  ["present", "bg-present"],
  ["on-present", "bg-on-present"],
  ["miss", "bg-miss"],
  ["miss-line", "bg-miss-line"],
  ["on-miss", "bg-on-miss"],
  ["empty-line", "bg-empty-line"],
  ["error", "bg-error"],
  ["flame", "bg-flame"],
  ["key-gone", "bg-key-gone"],
  ["key-gone-text", "bg-key-gone-text"],
];

const SHAPES = [
  ["shadow-sticker", "shadow-sticker rounded-sticker"],
  ["shadow-bubble", "shadow-bubble rounded-bubble"],
  ["shadow-button", "shadow-button rounded-key"],
  ["shadow-button-hover", "shadow-button-hover rounded-key"],
  ["shadow-mini", "shadow-mini rounded-tile"],
];

const LOOKS: TileLook[] = ["hit", "present", "miss", "typed", "empty", "start", "error"];

const CHIPS: { icon: LucideIcon; text: string; tone?: "hit" }[] = [
  { icon: Check, text: "Solved" },
  { icon: Clock, text: "0:48" },
  { icon: List, text: "4 steps" },
  { icon: Target, text: "Par!", tone: "hit" },
  { icon: Target, text: "+2" },
  { icon: ArrowUp, text: "Level up", tone: "hit" },
  { icon: ArrowDown, text: "Level down" },
  { icon: Flag, text: "Gave up" },
];

const FAKE_MOVE = async () => ({
  progress: { path: ["cold"] },
  feedback: {},
  solved: false,
  failed: false,
  error: "Not in word list",
  lives_left: 3,
});

const FAKE_SUDOKU_MOVE = async () => ({
  progress: SUDOKU_CLASH.progress,
  feedback: {},
  solved: false,
  failed: false,
  error: "That number is fixed",
  lives_left: 3,
});

const LADDER_CARD = {
  card_id: 1,
  game: "word_ladder",
  level: 1,
  streak: 0,
  puzzle: { start: "cold", target: "warm", length: 4, par: 4 },
  progress: { path: ["cold"] },
  result: null,
  ended: false,
} as const;

const SUDOKU_6 = {
  size: 6,
  box_rows: 2,
  box_cols: 3,
  grid: [
    [1, 0, 0, 4, 0, 0],
    [0, 5, 0, 0, 0, 3],
    [0, 0, 1, 0, 6, 0],
    [5, 0, 0, 2, 0, 0],
    [0, 1, 0, 0, 0, 5],
    [0, 0, 5, 0, 1, 0],
  ],
};
const SUDOKU_6_SOLUTION = [
  [1, 2, 3, 4, 5, 6],
  [4, 5, 6, 1, 2, 3],
  [2, 3, 1, 5, 6, 4],
  [5, 6, 4, 2, 3, 1],
  [3, 1, 2, 6, 4, 5],
  [6, 4, 5, 3, 1, 2],
];
const SUDOKU_4 = {
  size: 4,
  box_rows: 2,
  box_cols: 2,
  grid: [
    [1, 2, 0, 4],
    [0, 4, 1, 0],
    [0, 1, 4, 0],
    [4, 3, 0, 1],
  ],
};

/** A Mini sudoku card: the 6x6 puzzle with the given entries (row, col, digit) and clashing cells. */
function sudokuCard(puzzle: typeof SUDOKU_6, entries: [number, number, number][], conflicts: number[][], mistakes = 0, hinted: [number, number][] = []): CardView {
  const grid = puzzle.grid.map((row) => [...row]);
  entries.forEach(([r, c, d]) => (grid[r][c] = d));
  return {
    card_id: 3,
    game: "mini_sudoku",
    level: 6,
    streak: 0,
    puzzle,
    progress: { entries: grid, mistakes, conflicts, hinted },
    result: null,
    ended: false,
    started: false,
  };
}

const SUDOKU_CLASH = sudokuCard(SUDOKU_6, [[0, 1, 2], [0, 2, 3], [1, 0, 4], [2, 0, 2], [0, 4, 4]], [[0, 3], [0, 4]], 1);
const SUDOKU_HINTED = sudokuCard(SUDOKU_6, [[0, 1, 2], [1, 0, 4]], [], 0, [[0, 1]]);
const SUDOKU_SOLVED = sudokuCard(
  SUDOKU_6,
  SUDOKU_6_SOLUTION.flatMap((row, r) => row.map((d, c) => [r, c, d] as [number, number, number])).filter(([r, c]) => SUDOKU_6.grid[r][c] === 0),
  [],
);

const CARD_VIEWS: Record<GameId, CardView> = {
  word_guess: {
    card_id: 2,
    game: "word_guess",
    level: 1,
    streak: 0,
    puzzle: { length: 5, max_guesses: 6 },
    progress: { guesses: [] },
    result: null,
    ended: false,
    started: false,
  },
  word_ladder: { ...LADDER_CARD, started: false, progress: { path: ["cold", "cord", "card"] } },
  mini_sudoku: SUDOKU_CLASH,
};;

const FULL_PATH = ["cold", "cord", "card", "ward", "warm"];

const SAMPLE_KEYS: Record<string, KeyState> = { s: "present", o: "hit", m: "hit", a: "gone", n: "gone", d: "gone" };

/** Fake activity for the calendar: a solve most days, a few gaps, a second game now and then. */
const KIT_DAYS: StatsDay[] = Array.from({ length: 300 }, (_, i) => {
  const ms = Date.UTC(2026, 10, 25) - i * 86_400_000;
  if (i % 7 === 3 || i % 11 === 5) return null;
  const games: StatsDay["games"] = [{ game: "word_guess", solved: 1 + (i % 3 === 0 ? 1 : 0), streak: 1 }];
  if (i % 2 === 0) games.push({ game: "word_ladder", solved: 1, streak: 1 });
  if (i % 5 === 0) games.push({ game: "mini_sudoku", solved: 1, streak: 1 });
  return { date: new Date(ms).toISOString().slice(0, 10), games };
})
  .filter((d) => d !== null)
  .reverse();

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-extrabold">{title}</h2>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </section>
  );
}

/** Dev-only gallery of the shared pieces in every state. Add new shared pieces here. */
export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="flex h-full flex-col gap-8 overflow-y-auto p-8">
      <h1 className="text-xl font-extrabold">Kit</h1>

      <Section title="Tokens">
        {COLORS.map(([name, cls]) => (
          <div key={name} className="flex w-28 flex-col gap-1 text-xs">
            <div className={`${cls} h-10 rounded-key border-2 border-ink`} />
            <span className="font-semibold">{name}</span>
            <span className="text-muted">{cls}</span>
          </div>
        ))}
        {SHAPES.map(([name, cls]) => (
          <div key={name} className="flex w-28 flex-col gap-1 text-xs">
            <div className={`${cls} h-10 border-2 border-ink bg-page`} />
            <span className="font-semibold">{name}</span>
          </div>
        ))}
      </Section>

      <Section title="Tiles">
        {LOOKS.map((look) => (
          <div key={look} className="flex flex-col items-center gap-2 text-xs">
            <Tile look={look} letter={look === "empty" ? undefined : "a"} />
            <Tile look={look} size="sm" letter={look === "empty" ? undefined : "a"} />
            <span>{look}</span>
          </div>
        ))}
      </Section>

      <Section title="Chips">
        {CHIPS.map(({ icon, text, tone }) => (
          <Chip key={text} icon={icon} tone={tone}>
            {text}
          </Chip>
        ))}
      </Section>

      <Section title="Buttons">
        <RoundButton icon={ThumbsUp} label="Like" onClick={NOOP} />
        <RoundButton icon={ThumbsUp} label="Pressed" onClick={NOOP} pressed />
        <RoundButton icon={ArrowDown} label="Ink pressed" onClick={NOOP} pressed tone="ink" />
        <RoundButton icon={Flag} label="Disabled" onClick={NOOP} disabled />
        <PillButton onClick={NOOP}>Try again</PillButton>
        <button type="button" aria-label="How to play" className="info-button">
          <Info size={14} strokeWidth={2.5} aria-hidden />
        </button>
        <RoundButton icon={HeartPulse} label="Undo" onClick={NOOP} />
        <RoundButton icon={HeartPulse} label="Hint" onClick={NOOP} disabled hint="Select a cell first" />
        <RoundButton icon={HeartPulse} label="+1 guess" onClick={NOOP} disabled hint="No lives left today" />
        <button type="button" className="rounded-full bg-ink px-6 py-2 text-sm font-semibold text-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          Got it
        </button>
      </Section>

      <Section title="Sidebar lives">
        {[3, 1, 0].map((left) => (
          <div key={left} className="w-60">
            <LivesHearts left={left} max={3} />
          </div>
        ))}
      </Section>

      <Section title="StatusLine">
        <StatusLine error={null}>Type a word, press Enter</StatusLine>
        <StatusLine error="Not a word">Type a word, press Enter</StatusLine>
      </Section>

      <Section title="Keypad">
        <div className="sticker w-[380px] bg-wg p-4">
          <Keypad onKey={NOOP} />
        </div>
        <div className="sticker w-[380px] bg-wg p-4">
          <Keypad states={SAMPLE_KEYS} onKey={NOOP} />
        </div>
      </Section>

      <Section title="Word ladder">
        <div className="sticker w-[380px] bg-wl p-4">
          <WordLadder card={LADDER_CARD} active ended={false} onMove={FAKE_MOVE} onFirstInput={NOOP} />
        </div>
        {(
          [
            ["Solved", { path: FULL_PATH, shortest_count: 2 }, true],
            [
              "From last word",
              { path: FULL_PATH, shortest_count: 2, from_last: { word: "cord", path: FULL_PATH.slice(1) } },
              false,
            ],
            ["Dead end", { path: FULL_PATH, shortest_count: 2, from_last: { word: "zzzz", path: null } }, false],
          ] as const
        ).map(([name, reveal, solved]) => (
          <div key={name} className="sticker flex w-[380px] flex-col gap-2 bg-wl p-4">
            <p className="text-xs text-muted">{name}</p>
            <WordLadderResult reveal={reveal} progress={{}} solved={solved} />
          </div>
        ))}
      </Section>

      <Section title="Mini sudoku">
        {(
          [
            ["6x6 playing, one clash, a selected cell", SUDOKU_CLASH, false, null],
            ["4x4 playing", sudokuCard(SUDOKU_4, [], []), false, null],
            ["A hinted cell (indigo, fixed) next to an entry", SUDOKU_HINTED, false, null],
            ["Ended: gave up, with the answer", SUDOKU_CLASH, true, { grid: SUDOKU_6_SOLUTION }],
            ["Ended: solved", SUDOKU_SOLVED, true, { grid: SUDOKU_6_SOLUTION }],
          ] as const
        ).map(([state, view, over, reveal]) => (
          <div key={state} className="flex flex-col gap-2">
            <p className="text-xs text-muted">{state}</p>
            <div className={`${CARD_SIZE} sticker bg-ms flex flex-col gap-4 p-4`}>
              <h3 className="px-1 text-lg font-extrabold">Mini sudoku</h3>
              <div className="flex min-h-0 flex-1 flex-col">
                <MiniSudoku card={view} active={!over} ended={over} reveal={reveal} onMove={FAKE_SUDOKU_MOVE} onFirstInput={NOOP} />
              </div>
              {over && (
                <div className="flex justify-center gap-2 border-t-2 border-ink pt-4">
                  <Chip icon={view === SUDOKU_SOLVED ? Check : Flag}>{view === SUDOKU_SOLVED ? "Solved" : "Gave up"}</Chip>
                  <Chip icon={Clock}>2:41</Chip>
                  {/* The same copy the result panel uses: tally when gave up (or solved), badge when solved clean. */}
                  {miniSudokuResult.tally(view.progress) && <Chip icon={List}>{miniSudokuResult.tally(view.progress)}</Chip>}
                  {view === SUDOKU_SOLVED && miniSudokuResult.badge?.(view.puzzle, view.progress) && (
                    <Chip icon={Target} tone="hit">
                      {miniSudokuResult.badge(view.puzzle, view.progress)?.text}
                    </Chip>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </Section>

      <Section title="Fixed-size cards">
        {(["word_guess", "word_ladder", "mini_sudoku"] as const).flatMap((game) => {
          const { name, pastel } = GAME_THEME[game];
          const Screen = GAME_SCREENS[game];
          const view = CARD_VIEWS[game];
          const frame = (state: string, over: boolean) => (
            <div key={`${game}-${state}`} className={`${CARD_SIZE} sticker ${pastel} flex flex-col gap-4 p-4`}>
              <h3 className="px-1 text-lg font-extrabold">
                {name} <span className="text-xs font-normal text-muted">{state}</span>
              </h3>
              <div className="flex min-h-0 flex-1 flex-col">
                <Screen card={view} active={!over} ended={over} onMove={FAKE_MOVE} onFirstInput={NOOP} />
              </div>
            </div>
          );
          const info = GAME_INFO[game];
          return [
            frame("playing", false),
            frame("ended", true),
            ...(info
              ? [
                  // Turned half way round so the card's own back-face flip shows it the right way up.
                  <div key={`${game}-howto`} className={`${CARD_SIZE} relative rotate-y-180 transform-3d`}>
                    <HowToCard info={info} pastel={pastel} open onClose={NOOP} closeRef={null} />
                  </div>,
                ]
              : []),
          ];
        })}
      </Section>

      <Section title="ScrollBox">
        <div className="sticker w-[380px] bg-wl p-4">
          <ScrollBox className="flex max-h-24 flex-col gap-1 text-[13px]">
            {Array.from({ length: 12 }, (_, i) => (
              <p key={i}>Row {i + 1}: wheel here scrolls the box, at its edge the feed moves</p>
            ))}
          </ScrollBox>
        </div>
      </Section>

      <Section title="Games tab tiles">
        <GameTile game={{ game: "word_guess", name: "Word guess", description: "Find the hidden word. Each guess shows which letters are in place, in the word, or not in it.", streak: 4, best_streak: 6, level: 3, solved_today: 1 }} />
        <GameTile game={{ game: "word_ladder", name: "Word ladder", description: "Change one letter at a time to turn the start word into the target.", streak: 0, best_streak: 2, level: 2, solved_today: 0 }} />
        <GameTile game={{ game: "mini_sudoku", name: "Mini sudoku", description: "Fill the grid so every row, column and box has each number once.", streak: 0, best_streak: 0, level: 1, solved_today: 0 }} />
      </Section>

      <Section title="Activity calendar">
        <div className="bubble p-5">
          <ActivityCalendar days={KIT_DAYS} today="2026-11-25" />
        </div>
      </Section>

      <Section title="Cards">
        {(
          [
            ["Word guess", "bg-wg"],
            ["Word ladder", "bg-wl"],
            ["Mini sudoku", "bg-ms"],
          ] as const
        ).map(([name, fill]) => (
          <div key={name} className={`sticker w-[380px] ${fill} p-4`}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{name}</h3>
              <Heart size={18} strokeWidth={2.25} aria-hidden />
            </div>
          </div>
        ))}
        <MessageCard title="Loading puzzles…" />
      </Section>
    </div>
  );
}
