import { Tile, type TileLook } from "@/components/tiles";

/** How a ladder row is drawn: the start word, a step (changed letter marked), or a word that is all hit. */
export type RowKind = "start" | "step" | "hit";

/** The one letter that differs from the previous word, or -1 when there is no previous word. */
function changedIndex(prev: string | undefined, word: string): number {
  if (prev === undefined) return -1;
  return [...word].findIndex((ch, i) => ch !== prev[i]);
}

/** One word of a ladder as tiles. Used by the Word ladder screen and its result panel. */
export default function LadderRow({
  word,
  kind,
  prev,
  size = "lg",
  role = "listitem",
}: {
  word: string;
  kind: RowKind;
  /** The word before this one, to mark the changed letter on a step. */
  prev?: string;
  size?: "lg" | "sm";
  role?: "listitem" | "img";
}) {
  const changed = kind === "step" ? changedIndex(prev, word) : -1;
  const look = (i: number): TileLook =>
    kind === "start" ? "start" : kind === "hit" ? "hit" : i === changed ? "present" : "miss";
  return (
    <div role={role} aria-label={word.toUpperCase()} className={`flex ${size === "sm" ? "gap-1" : "gap-1.5"}`}>
      {[...word].map((ch, i) => (
        <Tile key={i} look={look(i)} size={size} letter={ch} />
      ))}
    </div>
  );
}

/** A ladder of words as rows: first is the start, the last is `hit` when `endHit`, the rest steps. */
export function wordKinds(path: string[], endHit: boolean): RowKind[] {
  return path.map((_, i) => (i === 0 ? "start" : endHit && i === path.length - 1 ? "hit" : "step"));
}
