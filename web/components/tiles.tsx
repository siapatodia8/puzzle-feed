import type { ComponentPropsWithoutRef } from "react";

import type { Mark } from "@/lib/types";

/** Fill, border and letter color for a scored tile (docs/design.md, color tokens). */
export const MARK_CLASS: Record<Mark, string> = {
  hit: "border-2 border-hit bg-hit text-on-hit",
  present: "border-2 border-present bg-present text-on-present",
  miss: "border-2 border-miss-line bg-miss text-on-miss",
};

/** A tile's look: a scored mark, or a state (typed, empty slot, ladder start word, error). */
export type TileLook = Mark | "typed" | "empty" | "start" | "error";

const SIZE = {
  lg: "flex size-11 items-center justify-center rounded-tile text-xl font-semibold",
  sm: "flex size-7 items-center justify-center rounded-key text-sm font-semibold",
};

const STATE_CLASS = {
  typed: "border-[2.5px] border-ink bg-page",
  empty: "border-2 border-dashed border-empty-line",
  // Placed words keep a thin border; only the row being typed gets the bold ink border.
  start: "border-2 border-miss-line bg-miss text-on-miss",
  error: "border-[2.5px] border-error bg-page text-error",
};

type Props = {
  letter?: string;
  look: TileLook;
  size?: "lg" | "sm";
} & ComponentPropsWithoutRef<"div">;

/** A letter tile. Scored looks carry `data-mark`; the others carry `data-state` (docs/design.md). */
export function Tile({ letter, look, size = "lg", className, children, ...rest }: Props) {
  const scored = look === "hit" || look === "present" || look === "miss";
  const classes = [SIZE[size], scored ? MARK_CLASS[look] : STATE_CLASS[look], className].filter(Boolean).join(" ");
  return (
    <div {...rest} data-mark={scored ? look : undefined} data-state={scored ? undefined : look} className={classes}>
      {letter?.toUpperCase() ?? children}
    </div>
  );
}
