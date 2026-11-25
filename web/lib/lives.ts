/** Today's lives, shared by the sidebar hearts and the card life buttons (one store; max 3, all games). */
import { useSyncExternalStore } from "react";

import { lives } from "@/lib/api";

export type LivesState = { max: number; left: number };

const DEFAULT_MAX = 3;
let state: LivesState | null = null;
const listeners = new Set<() => void>();

function set(next: LivesState | null) {
  state = next;
  listeners.forEach((l) => l());
}

/** A move came back with `lives_left`: update every reader without another GET. */
export function setLivesLeft(left: number): void {
  set({ max: state?.max ?? DEFAULT_MAX, left });
}

/** Load GET /lives. A failure keeps what is shown. */
export async function reloadLives(): Promise<void> {
  try {
    const out = await lives();
    set({ max: out.max, left: out.left });
  } catch {
    // keep what is shown
  }
}

/** Forget everything (tests). */
export function resetLives(): void {
  set(null);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Lives left today, or null until the first load. */
export function useLives(): LivesState | null {
  return useSyncExternalStore(subscribe, () => state, () => null);
}
