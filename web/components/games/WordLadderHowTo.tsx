import { Heart } from "lucide-react";

import LadderRow, { type RowKind } from "@/components/games/LadderRow";
import { Tile } from "@/components/tiles";

const EXAMPLE: { word: string; kind: RowKind; caption: string }[] = [
  { word: "cold", kind: "start", caption: "Start" },
  { word: "cord", kind: "step", caption: "L becomes R" },
  { word: "card", kind: "step", caption: "O becomes A" },
  { word: "ward", kind: "step", caption: "C becomes W" },
  { word: "warm", kind: "hit", caption: "Par!" },
];

/** Word ladder's How to play body: the key and the COLD to WARM example. */
export default function WordLadderHowTo() {
  return (
    <>
      <ul className="flex flex-col gap-2 px-1">
        <li className="flex items-center gap-3 text-[13px] font-semibold">
          <Tile look="present" size="sm" letter="r" aria-hidden />
          A letter you changed that's in the bottom word
        </li>
        <li className="flex items-center gap-3 text-[13px] font-semibold">
          <Tile look="hit" size="sm" letter="w" aria-hidden />
          The word you&apos;re heading for
        </li>
        <li className="flex items-center gap-3 text-[13px] font-semibold">
          <Tile look="start" size="sm" aria-hidden>
            <Heart size={14} strokeWidth={2.25} className="fill-present text-present" aria-hidden />
          </Tile>
          One undo per game
        </li>
      </ul>
      <div className="flex flex-col gap-2 px-1">
        <p className="text-[13px] font-extrabold">Example: COLD to WARM, par 4</p>
        {EXAMPLE.map(({ word, kind, caption }, i) => (
          <div key={word} className="flex items-center gap-3">
            <LadderRow word={word} kind={kind} prev={EXAMPLE[i - 1]?.word} target={EXAMPLE[EXAMPLE.length - 1].word} size="sm" role="img" />
            <p className="text-xs text-muted">{caption}</p>
          </div>
        ))}
      </div>
    </>
  );
}
