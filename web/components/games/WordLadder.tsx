"use client";

import { Footprints, FlagTriangleRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import Keypad from "@/components/games/Keypad";
import LadderRow, { wordKinds } from "@/components/games/LadderRow";
import ScrollBox from "@/components/ScrollBox";
import { Tile } from "@/components/tiles";
import { PUZZLE_OVER, useLifeControl } from "@/components/games/useLifeControl";
import { Chip, StatusLine } from "@/components/ui";
import type { GameProps } from "@/lib/types";

type Puzzle = { start: string; target: string; length: number; par: number };

function pathOf(progress: Record<string, unknown>): string[] {
  return (progress.path as string[] | undefined) ?? [];
}

/**
 * Word ladder screen: type a word one letter away from your last one (keyboard or keypad), Enter to send.
 * The server checks every move and says when the target is reached; undo is the card's life button (a life move), also the server's call.
 */
export default function WordLadder({ card, active, ended, onMove, onFirstInput, registerLife }: GameProps) {
  const { start, target, length, par } = card.puzzle as Puzzle;
  const [path, setPath] = useState<string[]>(() => pathOf(card.progress));
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Only an error from sending a word turns the typed letters red; an undo error stays in the status line.
  const [errorFromWord, setErrorFromWord] = useState(false);
  const typedRef = useRef("");
  const busy = useRef(false);
  const inputSeen = useRef(false);
  // The server says when the puzzle is over and whether it was solved; we never work either out here.
  const [done, setDone] = useState(card.result !== null);
  const [solvedByServer, setSolvedByServer] = useState(card.result === "solved");
  const over = ended || done;
  const playing = active && !over;
  const solved = solvedByServer;

  const setTypedBoth = (next: string) => {
    typedRef.current = next;
    setTyped(next);
  };

  const send = async (move: object, life = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const out = await (life ? onMove(move, true) : onMove(move));
      if (out.error) {
        setError(out.error);
        setErrorFromWord("word" in move);
      } else {
        setError(null);
        setPath(pathOf(out.progress));
        setTypedBoth("");
        if (out.solved) setSolvedByServer(true);
        if (out.solved || out.failed) setDone(true);
      }
    } catch {
      setError("Couldn't reach the puzzle server");
      setErrorFromWord(false);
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

  // The card's Undo button: a life move that drops the last word (only the start word: nothing to undo).
  const undo = () => {
    if (over) return;
    seen();
    void send({}, true);
  };
  useLifeControl(registerLife, over ? PUZZLE_OVER : path.length <= 1 ? "Nothing to undo yet" : null, undo);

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

  const kinds = wordKinds(path, solved);
  const middle = path.slice(1);
  const slots = Array.from({ length }, (_, i) => i);

  return (
    <div className="flex h-full flex-col items-center gap-3">
      <div data-part="board" className="flex min-h-0 w-full flex-1 flex-col items-center gap-3">
        {!over && (
          <div className="flex gap-2">
            <Chip icon={FlagTriangleRight}>Par {par}</Chip>
            <Chip icon={Footprints}>Step {path.length - 1}</Chip>
          </div>
        )}
        <div role="list" aria-label="Ladder" className="flex min-h-0 flex-col items-center gap-1.5">
          <div data-part="start" className="shrink-0">
            <LadderRow word={path[0] ?? start} kind="start" />
          </div>
          <ScrollBox testId="ladder-steps" bottomKey={path.length} className="flex min-h-0 shrink flex-col gap-1.5">
            {middle.map((word, i) => (
              <LadderRow key={i} word={word} kind={kinds[i + 1]} target={target} />
            ))}
            {!over && (
              <div role="listitem" aria-label="Your word" className="flex shrink-0 gap-1.5">
                {slots.map((i) =>
                  typed[i] ? (
                    <Tile key={i} look={error && errorFromWord ? "error" : "typed"} letter={typed[i]} />
                  ) : (
                    <Tile key={i} look="empty" />
                  ),
                )}
              </div>
            )}
          </ScrollBox>
          {!solved && (
            <>
              <div aria-hidden className="h-3.5 shrink-0 border-l-2 border-dashed border-empty-line" />
              <div data-part="target" className="shrink-0">
                <LadderRow word={target} kind="hit" />
              </div>
            </>
          )}
        </div>
      </div>
      {!over && (
        <div data-part="controls" className="flex w-full shrink-0 flex-col items-center gap-3">
          <StatusLine error={error}>Type a word, press Enter</StatusLine>
          <Keypad onKey={onKeypad} />
        </div>
      )}
    </div>
  );
}
