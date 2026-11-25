import { useEffect, useRef } from "react";

import type { GameProps } from "@/lib/types";

/** The reason shown on the life button once the card is over (frame and screens). */
export const PUZZLE_OVER = "This puzzle is over";

/**
 * A game screen's side of the card's life button: it reports whether a life can be used now (`blocked` is
 * the reason, or null) and what using one does (`use`, one life move through onMove, applied to the screen
 * like any other move). The card shows the button and calls `use`. `use` may change every render; the card
 * is only told when `blocked` changes.
 */
export function useLifeControl(register: GameProps["registerLife"], blocked: string | null, use: () => void) {
  const latest = useRef(use);
  useEffect(() => {
    latest.current = use;
  });
  useEffect(() => {
    register?.({ blocked, use: () => latest.current() });
  }, [register, blocked]);
  useEffect(() => () => register?.(null), [register]);
}
