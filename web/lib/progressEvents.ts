/** Fired on `window` when a solve has been recorded, so Today's progress reloads. */
export const PROGRESS_CHANGED = "nybblets:progress-changed";

export function announceProgress(): void {
  window.dispatchEvent(new Event(PROGRESS_CHANGED));
}
