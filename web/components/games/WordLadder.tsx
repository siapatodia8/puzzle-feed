"use client";

import { Footprints, FlagTriangleRight } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import Keypad from "@/components/games/Keypad";
import LadderRow, { wordKinds } from "@/components/games/LadderRow";
import { Tile } from "@/components/tiles";
import { Chip, LifePill, StatusLine } from "@/components/ui";
import type { GameProps } from "@/lib/types";

type Puzzle = { start: string; target: string; length: number; par: number };

function pathOf(progress: Record<string, unknown>): string[] {
  return (progress.path as string[] | undefined) ?? [];
}

/**
 * Word ladder screen: type a word one letter away from your last one (keyboard or keypad), Enter to send.
 * The server checks every move and says when the target is reached; undo is one pill, also the server's call.
 */
export default function WordLadder({ card, active, ended, onMove, onFirstInput }: GameProps) {
  const { start, target, length, par } = card.puzzle as Puzzle;
  const [path, setPath] = useState<string[]>(() => pathOf(card.progress));
  const [undoUsed, setUndoUsed] = useState(() => card.progress.undo_used === true);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Only an error from sending a word turns the typed letters red; an undo error stays in the status line.
  const [errorFromWord, setErrorFromWord] = useState(false);
  const typedRef = useRef("");
  const busy = useRef(false);
  const inputSeen = useRef(false);
  const steps = useRef<HTMLDivElement>(null);
  // The server says when the target is reached; we never work it out here.
  const [done, setDone] = useState(card.result !== null);
  const over = ended || done;
  const playing = active && !over;
  const solved = path.length > 1 && path[path.length - 1] === target;

  const setTypedBoth = (next: string) => {
    typedRef.current = next;
    setTyped(next);
  };

  const send = async (move: object) => {
    if (busy.current) return;
    busy.current = true;
    setErrorFromWord("word" in move);
    try {
      const out = await onMove(move);
      if (out.error) {
        setError(out.error);
      } else {
        setError(null);
        setPath(pathOf(out.progress));
        setUndoUsed(out.progress.undo_used === true);
        setTypedBoth("");
        if (out.solved || out.failed) setDone(true);
      }
    } catch {
      setError("Couldn't reach the puzzle server");
    } finally {
      busy.current = false;
    }
  };

  const seen = () => {
    if (!inputSeen.current) {
      inputSeen.current = true;
      onFirstInput();
    }
  };

  /** One key from either keyboard: a lowercase letter, "Enter" or "Backspace". */
  const press = (key: string) => {
    seen();
    if (busy.current) return;
    if (key === "Enter") {
      if (typedRef.current) void send({ word: typedRef.current });
      return;
    }
    // Any other key ends the error display (the letters turn back to typed).
    setError(null);
    setErrorFromWord(false);
    if (key === "Backspace") setTypedBoth(typedRef.current.slice(0, -1));
    else if (typedRef.current.length < length) setTypedBoth(typedRef.current + key);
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

  const undo = () => {
    if (!playing) return;
    seen();
    void send({ undo: true });
  };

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

  // Keep the newest row in view when the ladder is tall.
  useLayoutEffect(() => {
    const el = steps.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [path.length]);

  const kinds = wordKinds(path, solved);
  const middle = path.slice(1);
  const slots = Array.from({ length }, (_, i) => i);

  return (
    <div className="flex flex-col items-center gap-3">
      {!over && (
        <div className="flex gap-2">
          <Chip icon={FlagTriangleRight}>Par {par}</Chip>
          <Chip icon={Footprints}>Step {path.length - 1}</Chip>
        </div>
      )}
      <div role="list" aria-label="Ladder" className="flex flex-col items-center gap-1.5">
        <LadderRow word={path[0] ?? start} kind="start" />
        <div
          ref={steps}
          data-testid="ladder-steps"
          className="flex max-h-[194px] flex-col gap-1.5 overflow-y-auto"
        >
          {middle.map((word, i) => (
            <LadderRow key={i} word={word} kind={kinds[i + 1]} prev={path[i]} />
          ))}
          {!over && (
            <div role="listitem" aria-label="Your word" className="flex gap-1.5">
              {slots.map((i) =>
                typed[i] ? (
                  <Tile key={i} look={error && errorFromWord ? "error" : "typed"} letter={typed[i]} />
                ) : (
                  <Tile key={i} look="empty" />
                ),
              )}
            </div>
          )}
        </div>
        {!solved && (
          <>
            <div aria-hidden className="h-3.5 border-l-2 border-dashed border-empty-line" />
            <LadderRow word={target} kind="hit" />
          </>
        )}
      </div>
      {!over && (
        <>
          <div className="flex items-center gap-3">
            <StatusLine error={error}>Type a word, press Enter</StatusLine>
            <LifePill left={undoUsed ? 0 : 1} disabled={path.length === 1} onUse={undo} />
          </div>
          <Keypad onKey={onKeypad} />
        </>
      )}
    </div>
  );
}
