import type { ReactNode } from "react";

import LadderRow, { wordKinds } from "@/components/games/LadderRow";
import ScrollBox from "@/components/ScrollBox";
import type { GameResult } from "@/components/games";

type Reveal = {
  path: string[];
  shortest_count: number;
  from_last?: { word: string; path: string[] | null };
};

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const num = (text: string | number): ReactNode => <span className="font-semibold text-ink">{text}</span>;

function stepsOf(progress: Record<string, unknown>): number {
  return ((progress.path as string[] | undefined) ?? []).length - 1;
}

function MiniLadder({ path, label }: { path: string[]; label: string }) {
  const kinds = wordKinds(path, true);
  return (
    <ScrollBox className="max-h-[156px]">
      <div role="list" aria-label={label} className="flex flex-col items-center gap-1">
        {path.map((word, i) => (
          <LadderRow key={i} word={word} kind={kinds[i]} prev={path[i - 1]} target={path[path.length - 1]} size="sm" />
        ))}
      </div>
    </ScrollBox>
  );
}

/** Under the chips: the shortest path's length and count, and (if not solved) where the player stood. */
export const WordLadderResult: NonNullable<GameResult["Section"]> = ({ reveal, solved }) => {
  const { path, shortest_count, from_last } = reveal as Reveal;
  const n = path.length - 1;
  const ways =
    shortest_count === 1 ? <>and there was {num("1 way")}</> : <>and there were {num(`${shortest_count} ways`)}</>;
  const lastWord = !solved && from_last ? from_last : null;
  const end = solved || lastWord ? "." : ":";

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <p className="text-[13px] text-muted">
        The shortest was {num(plural(n, "step", "steps"))}, {ways}
        {end}
      </p>
      {!solved && !lastWord && <MiniLadder path={path} label="Shortest path" />}
      {lastWord?.path && (
        <>
          <p className="text-[13px] font-semibold">
            From {lastWord.word.toUpperCase()} you were {plural(lastWord.path.length - 1, "step", "steps")} away:
          </p>
          <MiniLadder path={lastWord.path} label={`Shortest path from ${lastWord.word.toUpperCase()}`} />
        </>
      )}
      {lastWord && !lastWord.path && (
        <p className="text-[13px] font-semibold">{lastWord.word.toUpperCase()} was a dead end: no path from there.</p>
      )}
    </div>
  );
};

/** Result-panel copy for Word ladder. */
export const wordLadderResult: GameResult = {
  tally: (progress) => plural(stepsOf(progress), "step", "steps"),
  reveal: () => null,
  failedLabel: "Out of steps",
  badge: (puzzle, progress) => {
    const diff = stepsOf(progress) - (puzzle.par as number);
    if (diff === 0) return { text: "Par!", tone: "hit" };
    if (diff < 0) return { text: `${-diff} under par`, tone: "hit" };
    return { text: `+${diff}`, tone: "plain" };
  },
  Section: WordLadderResult,
};
