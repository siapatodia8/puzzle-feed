# Pass, not end: skipping never ends a card (design)

Date: 2026-11-24 · Status: proposed (Sia picked approach A and the abandoned-card rule; the written design awaits her approval)

## Why
Today (Task 5b) a card counts as seen after 1.5s on screen; once the feed is 2 cards past it, or you leave the
feed, it is ended as `moved_on`. It then shows "Skipped" (never typed) or "Moved on", accepts no more moves, and
needs a Reveal answer pill to show the answer. Sia: a skip exists only to teach the recommendation engine which
games you like; it must never change the game. You can always scroll back and play a card you passed. If you
never come back, the engine counts it as a skip and shows that game a little less.

## Goals
- A card ends only when it is solved, failed (out of guesses), or given up.
- Passing a seen card records a skip signal for the engine, once, without ending the card.
- Coming back to a passed card resumes it as you left it; time keeps adding up across visits.
- If a passed card is later solved, failed or given up, that outcome replaces the skip in the engine's view.

## Non-goals
- No "resume old cards after a page reload" feature: after a reload the feed serves new cards; passed cards
  from before simply stay passed (they count as skips).
- No change to Like/Less, levels on solve/fail/give up, or Word guess rules.

## Anti-goals
- A card the player wants to finish that the app has closed on them.
- An answer leaking before the card is over (the rule "answers never leave the server until a puzzle is over"
  still holds; with no moved_on end, the answer only appears on solve, fail or Give up).
- The engine counting one card twice (a skip and a solve).

## Approaches considered
- **A. Pass, not end (picked by Sia).** Leaving sends a "pass" that the server logs for the engine; the card
  stays open. The engine uses each card's latest outcome.
- B. Skip on settle: send nothing while scrolling; mark seen-unfinished cards as skips when the feed is left or
  the page closes. Slower learning within a session.
- C. End but reopen: keep moved_on ends and reopen on return. Double counting and revealed answers make it messy.

## Design

### Server
- New column `Card.passed: bool = False` (Alembic migration; the drift test must pass on SQLite and Postgres).
- New endpoint `POST /cards/{id}/pass` with body `{started, elapsed_ms, local_date}` (same validation as `EndIn`).
  - Unknown card → 404. An ended card, or one whose `result` is already set (solved/failed by a move) → 200,
    writes nothing (its result settles it; my call from the builder check).
  - First pass: set `passed = True`, log one `Event(type="pass", elapsed_ms, local_date)`. A repeat pass on the
    same card → 200, writes nothing (atomic flip, like Like/Less).
  - Returns nothing (204/None like the reaction routes).
- `/end` reasons become `completed | gave_up` only (`moved_on` removed from `EndIn` and the client).
  `EndOut.reveal` is always the answer (an ended card is always over).
- `GET /cards/{id}/reveal` is no longer needed; remove it with its schema and tests (dead code otherwise).
- Moves on a passed, unended card are accepted as normal.

### Client
- CardFrame's leave path (`far`, sidebar click, back/forward off "/", `pagehide` via `flushLeave`) sends the
  pass (with `keepalive`) instead of a moved_on `/end`, only for seen cards (same `SEEN_MS` rule), at most once
  per card per mount (the server makes repeats harmless anyway).
- The card does not become ended: no result panel, no "Skipped"/"Moved on" chip, no Reveal answer pill.
  Coming back shows the card exactly as left, keys work again.
- `elapsed_ms` keeps accumulating across visits; the eventual `/end` carries the total.
- Remove the client's moved_on handling, `revealAnswer`, and the "Skipped"/"Moved on"/Reveal answer UI and copy
  (docs/design.md screen state 3 and web/CLAUDE.md "Leaving a card" updated).

### Engine (Task 8 guidance)
- A card's outcome for learning, in order: its `/end` outcome if ended (solve, fail, gave up); else its move
  result if the server already recorded one (`card.result` solved/failed but no `/end` arrived, e.g. the page
  closed with the solving move in flight); else a skip if passed; else nothing. *(Builder-check answer, my call:
  a recorded result always beats a pass.)*
- Pass kinds (Sia decided): not started → **skip** (−1); started (any time spent) → **weak skip** (−0.5).
  A pass never counts as gave_up and never changes a level: levels drop only on a real Give up or a fail.
  This replaces Task 8's rule that a started moved_on card held ≥ CUTOFF_MS counts as gave_up; `classify_end`
  loses its moved_on branch, and a separate pass classifier (or a branch for `passed`) returns skip/weak skip.
- If the engine applies points as events arrive: on a pass, apply the skip points; on a later `/end` of a
  passed card, apply the end's points and reverse the skip's (net: only the latest outcome counts).
  Levels only move on ends, so a pass never changes a level.
- Stats (Task 12) count passed-and-never-ended cards as skipped.

## Constraints
- Shared files: CardFrame, Feed leave logic, services, schemas, models, migrations: coordinate via STATUS.md
  (the main chat owns these areas; Task 8 isn't built yet).
- JSON snake_case; TDD; answers never leave before the end.

## Left to the builder
- Exact names (`passed`, `pass`), and whether the pass is a separate route or a flag on another call.
- Test list: pass is once-only and doesn't end the card; moves work after a pass; an ended card ignores pass;
  `/end` rejects moved_on (422); the client sends a pass (not /end) when far / on flushLeave and keeps the
  card playable on return; elapsed accumulates; no Reveal answer UI remains.
