/**
 * The active card's "I'm being left" callback. Leaving the feed (a sidebar link, or the page closing)
 * calls flushLeave(), so the card on screen still gets its moved_on /end. CardFrame registers it while
 * its card is active and unfinished; its own once-only guard makes a repeat harmless.
 */
/** `immediate`: send now, without waiting for a move in flight (the page is closing). */
type Leave = (immediate: boolean) => void;

let pending: Leave | null = null;

/** Register `leave` for the active card. Returns an unregister function. */
export function setPendingLeave(leave: Leave): () => void {
  pending = leave;
  return () => {
    if (pending === leave) pending = null;
  };
}

/** End the active card as moved_on, if there is one. */
export function flushLeave({ immediate = false }: { immediate?: boolean } = {}): void {
  const leave = pending;
  pending = null;
  leave?.(immediate);
}
