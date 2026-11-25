"use client";

import { Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { GameResult } from "@/components/games";
import SudokuGrid, { type SudokuCell } from "@/components/games/SudokuGrid";
import { PUZZLE_OVER, useLifeControl } from "@/components/games/useLifeControl";
import { StatusLine } from "@/components/ui";
import type { GameProps } from "@/lib/types";

type Puzzle = { size: number; box_rows: number; box_cols: number; grid: number[][] };
type Pos = [number, number];

const entriesOf = (progress: Record<string, unknown>, puzzle: Puzzle): number[][] =>
  (progress.entries as number[][] | undefined) ?? puzzle.grid;
const hintedOf = (progress: Record<string, unknown>): Pos[] => (progress.hinted as Pos[] | undefined) ?? [];
const conflictsOf = (progress: Record<string, unknown>): Pos[] => (progress.conflicts as Pos[] | undefined) ?? [];

const ARROWS: Record<string, Pos> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/**
 * Mini sudoku screen: click a changeable cell, then type or tap a number. The server checks every move and
 * says what clashes and when the grid is solved; the only thing counted here is how often a digit shows up,
 * to fade it on the pad.
 */
export default function MiniSudoku({ card, active, ended, reveal, onMove, onFirstInput, registerLife }: GameProps) {
  const puzzle = card.puzzle as Puzzle;
  const { size, box_rows, box_cols, grid } = puzzle;
  const [entries, setEntries] = useState(() => entriesOf(card.progress, puzzle));
  const [conflicts, setConflicts] = useState(() => conflictsOf(card.progress));
  const [hinted, setHinted] = useState(() => hintedOf(card.progress));
  const [picked, setPicked] = useState<Pos | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A light word from the server about the last move (e.g. a hint on a cell that was already right).
  const [note, setNote] = useState<string | null>(null);
  const busy = useRef(false);
  const inputSeen = useRef(false);
  // The server says when the puzzle is over; we never work it out here.
  const [done, setDone] = useState(card.result !== null);
  const over = ended || done;
  const playing = active && !over;

  const isHinted = (r: number, c: number) => hinted.some(([hr, hc]) => hr === r && hc === c);
  // A given and a hinted cell are fixed.
  const changeable = (r: number, c: number) => grid[r][c] === 0 && !isHinted(r, c);
  const firstEmpty = (): Pos | null => {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (entries[r][c] === 0 && changeable(r, c)) return [r, c];
    return null;
  };

  // Until the player picks a cell, the first empty one is selected (while the card is active).
  const keepPicked = picked && changeable(picked[0], picked[1]) ? picked : null;
  const selected: Pos | null = playing ? (keepPicked ?? firstEmpty()) : null;

  const seen = () => {
    if (!inputSeen.current) {
      inputSeen.current = true;
      onFirstInput();
    }
  };

  const send = async (move: { row: number; col: number; value?: number }, life = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const out = await (life ? onMove(move, true) : onMove(move));
      setNote(null);
      if (out.error) {
        setError(out.error);
      } else {
        setError(null);
        if (typeof out.feedback.note === "string") setNote(out.feedback.note);
        setEntries(entriesOf(out.progress, puzzle));
        setConflicts(conflictsOf(out.progress));
        setHinted(hintedOf(out.progress));
        if (out.solved || out.failed) setDone(true);
      }
    } catch {
      setNote(null);
      setError("Couldn't reach the puzzle server");
    } finally {
      busy.current = false;
    }
  };

  const enter = (value: number) => {
    seen();
    if (!selected) return;
    setPicked(selected); // keep it here even though the first empty cell moves on
    void send({ row: selected[0], col: selected[1], value });
  };

  // The card's Hint button: a life move that fills the selected cell with its right digit.
  const hint = () => {
    seen();
    if (selected) void send({ row: selected[0], col: selected[1] }, true);
  };
  useLifeControl(registerLife, over ? PUZZLE_OVER : selected ? null : "Select a cell first", hint);

  const select = (r: number, c: number) => {
    if (!playing || !changeable(r, c)) return;
    seen();
    setPicked([r, c]);
  };

  const move = (dr: number, dc: number) => {
    seen();
    if (!selected) return;
    let [r, c] = selected;
    for (;;) {
      r += dr;
      c += dc;
      if (r < 0 || c < 0 || r >= size || c >= size) return; // the edge: stay
      if (changeable(r, c)) {
        setPicked([r, c]);
        return;
      }
    }
  };

  // The window listener reads the latest handlers without re-subscribing on every render.
  const handlers = useRef({ enter, move });
  useEffect(() => {
    handlers.current = { enter, move };
  });

  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const arrow = ARROWS[e.key];
      if (arrow) {
        e.preventDefault();
        handlers.current.move(arrow[0], arrow[1]);
      } else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") {
        e.preventDefault();
        handlers.current.enter(0);
      } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= size) {
        e.preventDefault();
        handlers.current.enter(Number(e.key));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [playing, size]);

  const answer = (reveal?.grid as number[][] | undefined) ?? null;
  const showAnswer = over && answer !== null;
  const cells: SudokuCell[][] = entries.map((row, r) =>
    row.map((digit, c) => {
      const given = grid[r][c] !== 0;
      const isHint = isHinted(r, c);
      const wrongOrBlank = showAnswer && !given && !isHint && digit !== answer[r][c];
      return {
        digit: wrongOrBlank ? answer[r][c] : digit,
        given,
        entry: !given && !isHint && digit !== 0 && !wrongOrBlank,
        hinted: isHint,
        conflict: !showAnswer && conflicts.some(([cr, cc]) => cr === r && cc === c),
        selected: selected?.[0] === r && selected?.[1] === c,
        answer: wrongOrBlank,
      };
    }),
  );

  const counts = (d: number) => entries.reduce((n, row) => n + row.filter((v) => v === d).length, 0);
  const selectedEmpty = !selected || entries[selected[0]][selected[1]] === 0;

  const small = size > 4;
  return (
    <div className="flex h-full flex-col items-center gap-3">
      <div data-part="board" className="flex min-h-0 w-full flex-1 items-center justify-center">
        <SudokuGrid
          cells={cells}
          boxRows={box_rows}
          boxCols={box_cols}
          cell={small ? 52 : 72}
          font={small ? "text-[22px]" : "text-[30px]"}
          onSelect={select}
        />
      </div>
      {!over && (
        <div data-part="controls" className="flex w-full shrink-0 flex-col items-center gap-3">
          {(error || note) && <StatusLine error={error}>{note}</StatusLine>}
          <div role="group" aria-label="Digits" className="flex w-full max-w-[320px] items-center justify-between px-2">
            {Array.from({ length: size }, (_, i) => i + 1).map((d) => (
              <PadKey key={d} faded={counts(d) >= size} onPress={() => playing && enter(d)}>
                {d}
              </PadKey>
            ))}
            <PadKey label="Erase" faded={selectedEmpty} onPress={() => playing && enter(0)}>
              <Eraser size={16} strokeWidth={2} aria-hidden />
            </PadKey>
          </div>
        </div>
      )}
    </div>
  );
}

/** A plain digit on the pad. Fading is only a hint: it still works, and it never takes focus from the game. */
function PadKey({
  children,
  label,
  faded,
  onPress,
}: {
  children: React.ReactNode;
  label?: string;
  faded: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      data-faded={faded || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPress}
      className={`px-2 py-1 ${label ? "text-muted" : "text-lg font-semibold text-ink"} ${faded ? "opacity-35" : ""} rounded-key focus-visible:outline-2 focus-visible:outline-ink`}
    >
      {children}
    </button>
  );
}

const mistakesOf = (progress: Record<string, unknown>) => (progress.mistakes as number | undefined) ?? 0;

/** The result panel's copy: chips only, since the board itself shows the answer. */
export const miniSudokuResult: GameResult = {
  tally: (progress) => {
    const n = mistakesOf(progress);
    return n === 0 ? "" : n === 1 ? "1 mistake" : `${n} mistakes`;
  },
  reveal: () => null,
  failedLabel: "Out of tries",
  tallyWhenGaveUp: true,
  badge: (_puzzle, progress) => (mistakesOf(progress) === 0 ? { text: "No mistakes", tone: "hit" } : null),
};
