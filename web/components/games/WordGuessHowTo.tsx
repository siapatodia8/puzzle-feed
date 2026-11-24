import { Tile } from "@/components/tiles";
import type { Mark } from "@/lib/types";

const LEGEND: { mark: Mark; label: string }[] = [
  { mark: "hit", label: "Right letter, right spot" },
  { mark: "present", label: "In the word, wrong spot" },
  { mark: "miss", label: "Not in the word" },
];

const EXAMPLE: { word: string; marks: Mark[]; caption: string }[] = [
  { word: "sand", marks: ["present", "miss", "miss", "miss"], caption: "S is in it, somewhere else" },
  { word: "mops", marks: ["hit", "hit", "miss", "present"], caption: "M and O are placed, S moves" },
  { word: "most", marks: ["hit", "hit", "hit", "hit"], caption: "Solved in 3" },
];

/** Word guess's How to play body: the color key and the MOST example. */
export default function WordGuessHowTo() {
  return (
    <>
      <ul className="flex flex-col gap-2 px-1">
        {LEGEND.map(({ mark, label }) => (
          <li key={mark} className="flex items-center gap-3 text-[13px] font-semibold">
            <Tile look={mark} size="sm" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 px-1">
        <p className="text-[13px] font-extrabold">Example: the word is MOST</p>
        {EXAMPLE.map(({ word, marks, caption }) => (
          <div key={word} className="flex items-center gap-3">
            <div className="flex gap-1" aria-label={word.toUpperCase()} role="img">
              {[...word].map((ch, i) => (
                <Tile key={i} look={marks[i]} size="sm" letter={ch} />
              ))}
            </div>
            <p className="text-xs text-muted">{caption}</p>
          </div>
        ))}
      </div>
    </>
  );
}
