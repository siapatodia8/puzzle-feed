import { Tile, type TileLook } from "@/components/tiles";

/** How a ladder row is drawn: the start word, a step (letters already in their target spot marked), or all hit. */
export type RowKind = "start" | "step" | "hit";

/** One word of a ladder as tiles. Used by the Word ladder screen and its result panel. */
export default function LadderRow({
  word,
  kind,
  target,
  size = "lg",
  role = "listitem",
}: {
  word: string;
  kind: RowKind;
  /** The word being climbed to: a step's letter turns pink when it sits in the same spot in this word. */
  target?: string;
  size?: "lg" | "sm";
  role?: "listitem" | "img";
}) {
  const look = (i: number): TileLook =>
    kind === "start" ? "start" : kind === "hit" ? "hit" : word[i] === target?.[i] ? "present" : "miss";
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
