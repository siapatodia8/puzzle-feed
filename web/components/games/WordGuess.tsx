"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import Keypad, { keyStates } from "@/components/games/Keypad";
import ScrollBox from "@/components/ScrollBox";
import { Tile } from "@/components/tiles";
import { PUZZLE_OVER, useLifeControl } from "@/components/games/useLifeControl";
import { PillButton, StatusLine } from "@/components/ui";
import { useLives } from "@/lib/lives";
import type { GameProps, Mark } from "@/lib/types";

type Guess = { word: string; marks: Mark[] };
type Puzzle = { length: number; max_guesses: number };

function guessesOf(progress: Record<string, unknown>): Guess[] {
  return (progress.guesses as Guess[] | undefined) ?? [];
}

/**
 * Word guess screen: type a word (keyboard or keypad), Enter to guess. The server scores every guess;
 * the keypad only shows those marks and blocks letters they rule out. A life adds a row (+1 guess); out of
 * guesses with a life left, the server waits and the controls offer "Use a life to keep going" or "End".
 */
export default function WordGuess({ card, active, ended, onMove, onFirstInput, registerLife }: GameProps) {
  const { length, max_guesses } = card.puzzle as Puzzle;
  const [guesses, setGuesses] = useState<Guess[]>(() => guessesOf(card.progress));
  const [extra, setExtra] = useState(() => (card.progress.extra_guesses as number | undefined) ?? 0);
  // The server holds the fail while the player decides (progress.out_of_guesses).
  const [waiting, setWaiting] = useState(() => card.progress.out_of_guesses === true);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Guesses already scored when the card mounted don't animate; only new ones pop in.
  const [firstFresh] = useState(() => guessesOf(card.progress).length);
  const typedRef = useRef("");
  const busy = useRef(false);
  const inputSeen = useRef(false);
  // The server says when the puzzle is over (solved or failed); we never work it out here.
  const [done, setDone] = useState(card.result !== null);
  const over = ended || done;

  const playing = active && !over && !waiting;
  const lives = useLives();
  const states = useMemo(() => keyStates(guesses), [guesses]);
  const [shake, setShake] = useState<{ letter: string; n: number } | null>(null);

  const setTypedBoth = (next: string) => {
    typedRef.current = next;
    setTyped(next);
  };

  /** One move to the server; the screen takes the progress it returns, like for any move. */
  const send = async (move: object, life = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const out = await (life ? onMove(move, true) : onMove(move));
      if (out.error) {
        setError(out.error);
      } else {
        setError(null);
        setGuesses(guessesOf(out.progress));
        setExtra((out.progress.extra_guesses as number | undefined) ?? 0);
        setWaiting(out.progress.out_of_guesses === true);
        if (move && "guess" in move) setTypedBoth("");
        if (out.solved || out.failed) setDone(true);
      }
    } catch {
      setError("Couldn't reach the puzzle server");
    } finally {
      busy.current = false;
    }
  };

  const submit = () => {
    const guess = typedRef.current;
    if (guess) void send({ guess });
  };

  // The card's +1 guess button, and the prompt's "Use a life to keep going": one life move adds a row.
  const spendLife = () => {
    if (over) return;
    if (!inputSeen.current) {
      inputSeen.current = true;
      onFirstInput();
    }
    void send({}, true);
  };
  useLifeControl(registerLife, over ? PUZZLE_OVER : null, spendLife);

  /** One key from either keyboard: a lowercase letter, "Enter" or "Backspace". */
  const press = (key: string) => {
    if (!inputSeen.current) {
      inputSeen.current = true;
      onFirstInput();
    }
    if (busy.current) return;
    if (key === "Enter") {
      submit();
    } else if (key === "Backspace") {
      setTypedBoth(typedRef.current.slice(0, -1));
    } else if (states[key] === "gone") {
      setShake((s) => ({ letter: key, n: (s?.n ?? 0) + 1 }));
    } else if (typedRef.current.length < length) {
      setTypedBoth(typedRef.current + key);
    }
  };
  // The window listener reads the latest press without re-subscribing on every render.
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });

  const onKeypad = useCallback(
    (key: string) => {
      if (playing) pressRef.current(key);
    },
    [playing],
  );

  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const letter = /^[a-zA-Z]$/.test(e.key);
      if (!letter && e.key !== "Backspace" && e.key !== "Enter") return;
      e.preventDefault();
      pressRef.current(letter ? e.key.toLowerCase() : e.key);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [playing]);

  const rows = Array.from({ length: max_guesses + extra }, (_, r) => r);
  const cols = Array.from({ length }, (_, c) => c);

  return (
    <div className="flex h-full flex-col items-center gap-3">
      <div data-part="board" className="flex min-h-0 flex-1 flex-col">
        {/* Wheel-scrolls inside the feed once lives add rows; pinned to the newest row after a guess or a life. */}
        <ScrollBox
          testId="guess-board"
          bottomKey={`${guesses.length}/${rows.length}`}
          className="flex min-h-0 flex-1 items-[safe_center]"
        >
          <div role="grid" aria-label="Guesses" className="flex flex-col gap-1.5">
            {rows.map((r) => {
              const guess = guesses[r];
              const current = !guess && r === guesses.length && !over && !waiting;
              return (
                <div role="row" key={r} className="flex gap-1.5">
                  {cols.map((c) => {
                    if (guess) {
                      const mark = guess.marks[c];
                      const fresh = r >= firstFresh;
                      return (
                        <Tile
                          role="gridcell"
                          key={c}
                          look={mark}
                          letter={guess.word[c]}
                          className={fresh ? "motion-safe:animate-pop" : undefined}
                          style={fresh ? { animationDelay: `${c * 60}ms` } : undefined}
                        />
                      );
                    }
                    const letter = current ? typed[c] : undefined;
                    return letter ? (
                      <Tile role="gridcell" key={c} look="typed" letter={letter} />
                    ) : (
                      <Tile role="gridcell" key={c} look="empty" />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </ScrollBox>
      </div>
      {!over && waiting && (
        <div data-part="controls" className="flex w-full shrink-0 flex-col items-center gap-3">
          <p className="text-base font-extrabold">Out of guesses</p>
          <StatusLine error={error}>
            {lives?.left === 0 ? "No lives left today" : "Spend a life for one more row, or end here"}
          </StatusLine>
          <div className="flex gap-2">
            {lives?.left !== 0 && <PillButton onClick={spendLife}>Use a life to keep going</PillButton>}
            <PillButton onClick={() => void send({ decline: true })}>End</PillButton>
          </div>
        </div>
      )}
      {!over && !waiting && (
        <div data-part="controls" className="flex w-full shrink-0 flex-col items-center gap-3">
          <StatusLine error={error}>Type a word, press Enter</StatusLine>
          <Keypad states={states} onKey={onKeypad} shake={shake} />
        </div>
      )}
    </div>
  );
}

/** Result-panel copy for Word guess. */
export const wordGuessResult = {
  tally(progress: Record<string, unknown>): string {
    const n = guessesOf(progress).length;
    return n === 1 ? "1 guess" : `${n} guesses`;
  },
  reveal(reveal: Record<string, unknown>) {
    return typeof reveal.answer === "string" ? { label: "The word was", value: reveal.answer } : null;
  },
  failedLabel: "Out of guesses",
};
