import type { Mark } from "@/lib/types";

/** Fill, border and letter color for a scored tile (docs/design.md, color tokens). */
export const MARK_CLASS: Record<Mark, string> = {
  hit: "border-2 border-hit bg-hit text-on-hit",
  present: "border-2 border-present bg-present text-on-present",
  miss: "border-2 border-miss-line bg-miss text-on-miss",
};
