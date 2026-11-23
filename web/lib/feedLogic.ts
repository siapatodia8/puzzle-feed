import type { CardView, EndIn } from "@/lib/types";

/** Cards to keep loaded past the active one. */
export const CARDS_AHEAD = 2;

/** How many cards to fetch so that CARDS_AHEAD cards stay ahead of `activeIndex`. */
export function cardsToFetch(activeIndex: number, total: number): number {
  const ahead = total - 1 - activeIndex;
  return Math.max(0, CARDS_AHEAD - ahead);
}

/** Milliseconds since the card was first shown (0 if it never was). */
export function elapsedSince(card: CardView, now: number): number {
  return card.shown_at === null ? 0 : Math.max(0, now - card.shown_at);
}

/** The /end body for leaving a card, or null if it already ended. */
export function leaveBody(card: CardView, now: number): Omit<EndIn, "local_date"> | null {
  if (card.ended) return null;
  return { reason: "moved_on", started: card.started, elapsed_ms: elapsedSince(card, now) };
}
