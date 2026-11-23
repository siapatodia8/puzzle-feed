/** The player's local date as YYYY-MM-DD; the server buckets streaks and stats by it. */
export function today(): string {
  return new Date().toLocaleDateString("en-CA");
}
