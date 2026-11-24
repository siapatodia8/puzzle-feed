/**
 * Cards that leaving the feed must pass: the active card and any card left but still pending (see
 * web/CLAUDE.md, "Leaving a card"). Leaving the feed (a sidebar link, back/forward away from "/", or the
 * page closing) calls flushLeave(), which calls each card's callback once; a callback passes its card
 * (a skip signal; the card is not ended) only if the card was seen, and CardFrame's once-only guard makes a
 * repeat harmless.
 *
 * Entries outlive their CardFrame on purpose: Next swaps the page before the layout sees the new path,
 * so on back/forward the cards have already unmounted when the flush runs.
 */
/** `immediate`: send now, without waiting for a move in flight (the page is closing). */
type Leave = (immediate: boolean) => void;

const pending = new Map<number, Leave>();

/** Register (or replace) the leave callback for a card. */
export function setPendingLeave(cardId: number, leave: Leave): void {
  pending.set(cardId, leave);
}

/** Forget a card: it ended, or was never seen. */
export function clearPendingLeave(cardId: number): void {
  pending.delete(cardId);
}

/** Leaving the feed: pass every pending card. */
export function flushLeave({ immediate = false }: { immediate?: boolean } = {}): void {
  const leaves = [...pending.values()];
  pending.clear();
  leaves.forEach((leave) => leave(immediate));
}

/** Tests only: forget every card without ending it. */
export function resetLeaves(): void {
  pending.clear();
}
