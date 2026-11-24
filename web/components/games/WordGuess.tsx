"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import Keypad, { keyStates } from "@/components/games/Keypad";
import { Tile } from "@/components/tiles";
import { StatusLine } from "@/components/ui";
import type { GameProps, Mark } from "@/lib/types";

type Guess = { word: string; marks: Mark[] };
type Puzzle = { length: number; max_guesses: number };

function guessesOf(progress: Record<string, unknown>): Guess[] {
  return (progress.guesses as Guess[] | undefined) ?? [];
}

/**
 * Word guess screen: type a word (keyboard or keypad), Enter to guess. The server scores every guess;
 * the keypad only shows those marks and blocks letters they rule out.
 */
export default function WordGuess({
  card,
  active,
  ended,
  onMove,
  onFirstInput,
}: GameProps) {
  const { length, max_guesses } = card.puzzle as Puzzle;
  const [guesses, setGuesses] = useState<Guess[]>(() =>
    guessesOf(card.progress),
  );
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

  const playing = active && !over;
  const states = useMemo(() => keyStates(guesses), [guesses]);
  const [shake, setShake] = useState<{ letter: string; n: number } | null>(
    null,
  );

  const setTypedBoth = (next: string) => {
    typedRef.current = next;
    setTyped(next);
  };

  const submit = async () => {
    const guess = typedRef.current;
    if (!guess || busy.current) return;
    busy.current = true;
    try {
      const out = await onMove({ guess });
      if (out.error) {
        setError(out.error);
      } else {
        setError(null);
        setGuesses(guessesOf(out.progress));
        setTypedBoth("");
        if (out.solved || out.failed) setDone(true);
      }
    } catch {
      setError("Couldn't reach the puzzle server");
    } finally {
      busy.current = false;
    }
  };

  /** One key from either keyboard: a lowercase letter, "Enter" or "Backspace". */
  const press = (key: string) => {
    if (!inputSeen.current) {
      inputSeen.current = true;
      onFirstInput();
    }
    if (busy.current) return;
    if (key === "Enter") {
      void submit();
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

  const rows = Array.from({ length: max_guesses }, (_, r) => r);
  const cols = Array.from({ length }, (_, c) => c);

  return (
    <div className="flex h-full flex-col items-center gap-3">
      <div data-part="board" className="flex min-h-0 flex-1 items-center">
        <div role="grid" aria-label="Guesses" className="flex flex-col gap-1.5">
          {rows.map((r) => {
            const guess = guesses[r];
            const current = !guess && r === guesses.length && !over;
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
                        className={
                          fresh ? "motion-safe:animate-pop" : undefined
                        }
                        style={
                          fresh ? { animationDelay: `${c * 60}ms` } : undefined
                        }
                      />
                    );
                  }
                  const letter = current ? typed[c] : undefined;
                  return letter ? (
                    <Tile
                      role="gridcell"
                      key={c}
                      look="typed"
                      letter={letter}
                    />
                  ) : (
                    <Tile role="gridcell" key={c} look="empty" />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {!over && (
        <div
          data-part="controls"
          className="flex w-full shrink-0 flex-col items-center gap-3"
        >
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
    return typeof reveal.answer === "string"
      ? { label: "The word was", value: reveal.answer }
      : null;
  },
  failedLabel: "Out of guesses",
};
