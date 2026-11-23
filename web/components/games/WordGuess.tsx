"use client";

import { useEffect, useRef, useState } from "react";

import type { GameProps } from "@/lib/types";

type Mark = "hit" | "present" | "miss";
type Guess = { word: string; marks: Mark[] };
type Puzzle = { length: number; max_guesses: number };

const TILE = "flex size-11 items-center justify-center rounded-tile text-xl font-semibold";
const MARK_CLASS: Record<Mark, string> = {
  hit: "border-2 border-hit bg-hit text-on-hit",
  present: "border-2 border-present bg-present text-on-present",
  miss: "border-2 border-miss-line bg-miss text-on-miss",
};

function guessesOf(progress: Record<string, unknown>): Guess[] {
  return (progress.guesses as Guess[] | undefined) ?? [];
}

/** Word guess screen: type a word, Enter to guess. The server scores every guess. */
export default function WordGuess({ card, active, ended, onMove, onFirstInput }: GameProps) {
  const { length, max_guesses } = card.puzzle as Puzzle;
  const [guesses, setGuesses] = useState<Guess[]>(() => guessesOf(card.progress));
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

  useEffect(() => {
    if (!active || over) return;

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

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const letter = /^[a-zA-Z]$/.test(e.key);
      if (!letter && e.key !== "Backspace" && e.key !== "Enter") return;
      e.preventDefault();
      if (!inputSeen.current) {
        inputSeen.current = true;
        onFirstInput();
      }
      if (busy.current) return;
      if (letter && typedRef.current.length < length) setTypedBoth(typedRef.current + e.key.toLowerCase());
      if (e.key === "Backspace") setTypedBoth(typedRef.current.slice(0, -1));
      if (e.key === "Enter") void submit();
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, over, length, onMove, onFirstInput]);

  const rows = Array.from({ length: max_guesses }, (_, r) => r);
  const cols = Array.from({ length }, (_, c) => c);

  return (
    <div className="flex flex-col items-center gap-3">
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
                    <div
                      role="gridcell"
                      key={c}
                      data-mark={mark}
                      className={`${TILE} ${MARK_CLASS[mark]} ${fresh ? "motion-safe:animate-pop" : ""}`}
                      style={fresh ? { animationDelay: `${c * 60}ms` } : undefined}
                    >
                      {guess.word[c].toUpperCase()}
                    </div>
                  );
                }
                const letter = current ? typed[c] : undefined;
                return letter ? (
                  <div role="gridcell" key={c} data-state="typed" className={`${TILE} border-[2.5px] border-ink bg-page`}>
                    {letter.toUpperCase()}
                  </div>
                ) : (
                  <div role="gridcell" key={c} data-state="empty" className={`${TILE} border-2 border-dashed border-empty-line`} />
                );
              })}
            </div>
          );
        })}
      </div>
      {!over && (
        <p aria-live="polite" className={`text-[13px] ${error ? "font-semibold text-error" : "text-muted"}`}>
          {error ?? "Type a word, press Enter"}
        </p>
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
