"use client";

import { Delete } from "lucide-react";

import type { Mark } from "@/lib/types";

/** A key's look: the best mark its letter got, "gone" when it is ruled out, or untried. */
export type KeyState = "untried" | "hit" | "present" | "gone";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const RANK: Record<Mark, number> = { miss: 0, present: 1, hit: 2 };

/**
 * Best mark per letter across guesses (hit > present > miss). A letter whose best is miss is ruled out,
 * the same rule the server enforces: missed somewhere and never hit or present.
 */
export function keyStates(guesses: { word: string; marks: Mark[] }[]): Record<string, KeyState> {
  const best: Record<string, Mark> = {};
  for (const { word, marks } of guesses) {
    [...word].forEach((ch, i) => {
      const mark = marks[i];
      if (mark && (best[ch] === undefined || RANK[mark] > RANK[best[ch]])) best[ch] = mark;
    });
  }
  return Object.fromEntries(Object.entries(best).map(([ch, m]) => [ch, m === "miss" ? "gone" : m]));
}

const KEY = "flex h-[38px] items-center justify-center rounded-key text-[13px] font-extrabold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink";
/** Spoken after the letter, so a screen reader hears what the colors show. */
const STATE_NAME: Record<KeyState, string> = { untried: "", hit: ", right spot", present: ", in the word", gone: ", ruled out" };

const STATE_CLASS: Record<KeyState, string> = {
  untried: "bg-page text-ink",
  hit: "bg-hit text-on-hit",
  present: "bg-present text-on-present",
  gone: "bg-key-gone text-key-gone-text cursor-default",
};

type Props = {
  /** Per-letter looks; omit for a game with no letter marks. */
  states?: Record<string, KeyState>;
  /** "a"–"z", "Enter" or "Backspace": the same keys the physical keyboard sends. */
  onKey: (key: string) => void;
  /** The last ruled-out letter attempted (by click or typing); `n` counts attempts so each one shakes. */
  shake?: { letter: string; n: number } | null;
};

/** On-screen QWERTY keypad under the Word guess grid. Flat keys; see docs/design.md. */
export default function Keypad({ states = {}, onKey, shake = null }: Props) {
  // Keys never take focus (no tab stops, no focus on click): typing on the keyboard is the keyboard path,
  // and Space and Enter keep going to the game instead of the last key clicked.
  const noFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div role="group" aria-label="Keyboard" className="flex w-full flex-col gap-[5px]">
      {ROWS.map((row, r) => (
        <div key={row} className={`flex gap-[5px] ${r === 1 ? "px-[5%]" : ""}`}>
          {r === 2 && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={noFocus}
              onClick={() => onKey("Enter")}
              className={`${KEY} flex-[1.6] bg-ink text-page`}
            >
              Enter
            </button>
          )}
          {[...row].map((ch) => {
            const state = states[ch] ?? "untried";
            const shaking = shake?.letter === ch;
            // A new key per attempt remounts the button, which replays the shake (keys never hold focus).
            return (
              <button
                key={shaking ? `${ch}-${shake.n}` : ch}
                type="button"
                tabIndex={-1}
                aria-label={ch.toUpperCase() + STATE_NAME[state]}
                data-key={state}
                aria-disabled={state === "gone" || undefined}
                onMouseDown={noFocus}
                onClick={() => onKey(ch)}
                className={`${KEY} flex-1 ${STATE_CLASS[state]} ${shaking ? "motion-safe:animate-shake" : ""}`}
              >
                {ch.toUpperCase()}
              </button>
            );
          })}
          {r === 2 && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Backspace"
              onMouseDown={noFocus}
              onClick={() => onKey("Backspace")}
              className={`${KEY} flex-[1.6] bg-page text-ink`}
            >
              <Delete size={18} strokeWidth={2.25} aria-hidden />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
