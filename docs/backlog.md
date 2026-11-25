# Backlog

Small follow-ups found in the final review (2026-11-25), none urgent. Pick one when you have a spare moment:
each line is meant to be a short, self-contained change. Remove a line when it's done.

## Engine and API
- Streak slots, interest and "never three in a row" count every **served** feed card, including the 2 the feed
  prefetches and you may never see (docs/engine.md, section 3). Proper fix: the client tells the server which
  prefetched cards it dropped unseen, and those stop counting for slots, interest and three-in-a-row.
- Two new-day feed requests at once (two tabs) could both force the same streak game.
- Two cards of one game ending at the same instant can lose one level update (noted in docs/engine.md).
- `lives_left` in a move's response comes from a count taken before the move.
- `DECLINE_MOVE` is a special move, not a method on the `Game` protocol.
- `card_outcome` repeats `classify_end`'s result checks (api/app/engine/signals.py:41-44).
- Each feed card costs extra queries (interest recompute, `_solved_counts` per card).
- `_state` creates a missing `GameState` (api/app/services.py:50); harmless, since `init_db` seeds every game.
- api/app/routes/games.py:22 takes `game: str` rather than `GameId`.
- api/app/db.py:25 `kwargs: dict` is untyped.
- `init_db` imports inside the function (api/app/db.py:72-73).
- Frozen migrations import sqlmodel types; plain SQLAlchemy types would keep them independent of the models.
- api/scripts/build_wordlists.py:13 hard-codes the output folder (`OUT`).

## Web
- Any move error shows "Couldn't reach the puzzle server", even a 409 from the server.
- The tail "No more puzzles" bubble may overflow short viewports.
- A page restored from the back/forward cache doesn't re-register the active card for leaving.
- Space, PageDown and End scroll the feed natively; the feed `<section>` has no accessible name
  (web/components/Feed.tsx:234).
- A very gentle swipe that peaks around 20-21.5px during momentum doesn't register as a gesture.
- `scrollend` interrupts can leave a short transient state; Safari's `scrollend` support is new.
- Sidebar progress reloads can land out of order.
- The life move call shape `life ? onMove(move, true) : onMove(move)` repeats in each game screen.
- `turbopack.root` uses `import.meta.dirname`, which relies on Node 24 (pinned for now).
- web/lib/smoke-helper.ts exists only for the alias test.
- Stray `};;` at web/app/kit/page.tsx:168.
- /kit duplicates the sudoku test fixtures.

## Games
- Word guess answer filter has false positives (feed/fee): use a real inflection source
  (api/app/words.py:51 and its test).
- `generate` accepts level `True` or `1.0`; it should take a whole number only.
- Mini sudoku: a full but wrong grid has no auto-selected cell after a remount (click one to pick it).
- Mini sudoku and Word ladder: a move typed while one is in flight is dropped.
- Mini sudoku grid uses `role="grid"` without `role="row"` wrappers (web/components/games/SudokuGrid.tsx:37).

## Tests
- Run the lives and race API tests on Postgres in CI too (today only the migration tests do).
- No test pins `make_engine("sqlite://")` sharing one connection.
- `pytest -W error` fails 3 tests on SQLite `ResourceWarning`s from the fixtures.
- Race tests in api/tests/test_cards_api.py: session closing, an unused `client`, import order.
- The ladder hides-path test no longer goes through HTTP.
- Word ladder tests have their own all-different helper that duplicates the module's (fine, noted).
- No test checks the client registry wiring (`GAME_SCREENS`, `GAME_RESULTS`, `GAME_LIFE`).
- `void SUDOKU_4_SOLUTION` at web/components/games/MiniSudoku.test.tsx:347.
- With three web suites running at once some tests pass Vitest's 5 s per-test timeout; if a busy CI runner
  shows that, raise `testTimeout` in web/vitest.config.ts.

## Docs
- web/CLAUDE.md has lines over 120 characters.
- docs/design.md screen state 6 describes Word guess's How to play body as if every game had it.
- STATUS.md's timestamp has no time of day.
