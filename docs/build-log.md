# Build log

Finished tasks, newest last. One entry per task: branch, commit, tests, how it works.

- [x] Task 1: Repo, both apps, one dev command, agent instructions · `chore/scaffold` · commit 0023e55 · merged via PR #1 · tests: 2 passing (1 api, 1 web)
  How it works: The browser only ever talks to localhost:3000. Next.js rewrites `/api/:path*` to the
  FastAPI app on localhost:8000, so there is no CORS setup. `npm run dev` at the repo root uses
  `concurrently` to start `next dev` and `uvicorn --reload` together. The API creates its SQLite tables
  on startup through FastAPI's lifespan, and tests swap in an in-memory database and a seeded
  `Random(42)` through dependency overrides.

- [x] Task 2: Word lists · `feat/word-lists` · merged via PR #2 (squash a85bad3) · tests: 8 passing (words)
  How it works: SCOWL sizes are commonness ranks, so the tiers are just size buckets (tier1 = 10+20,
  tier2 = 35, tier3 = 40+50) and each word is kept only in its lowest bucket. `allowed.txt` holds every
  word up to size 70, so any answer is also a valid guess. `scripts/build_wordlists.py` filters to 3-6
  letter American words and drops `blocklist.txt`; `app/words.py` loads the files once and serves them.

- [x] Task 3: Word guess game logic · `feat/word-guess-logic` · merged via PR #3 (squash be4561d) · tests: 20 passing (word guess)
  How it works: `score_guess` makes two passes. First it marks exact hits, so a repeated letter can't be
  counted twice; then it hands out "present" only from the answer's leftover letter counts. Answers come
  from the level's tiers minus plural and -ed forms (a suffix heuristic); every allowed word is a valid guess.
  `WordGuess` implements the `Game` protocol in `app/games/base.py` and is registered in `GAMES`.

- [x] Task 4: Data model and card API (word guess only) · `feat/card-api` · merged via PR #4 (squash 4a1c894) · tests: 45 passing in api (16 new, cards)
  How it works: The card row is the source of truth. Each card stores its progress, mistakes and result, and
  the first `/end` freezes the outcome on the card (`ended`, `signal`, levels) and writes one event. A repeat
  `/end` just reads that back, so it returns the same body and writes nothing. Services raise small domain
  errors and the routes map them to 404 or 409; the solution never appears in a response schema.

- [x] Task 5: Frontend shell, feed and word guess screen · `feat/feed-and-word-guess-screen` · tests: 61 passing in web (60 new)
  How it works: The feed is a scroll-snapped list, one card per screen, and an IntersectionObserver (60%)
  decides which card is active; the active card's game listens for keys. Each card sends exactly one `/end`
  (solved or failed, Give up, or scrolling away), guarded on the client; the server makes repeats harmless
  anyway. The "Sticker" look lives in Tailwind theme tokens (docs/design.md).

- [x] Task 5b: Card UX follow-ups (Sia's request, not in the plan) · `feat/card-ux` · tests: 63 api, 99 web
  How it works: Leaving a card is pending until you are clearly gone: a card counts only once seen for
  1.5s, and its moved_on `/end` waits until the feed is two cards past it or you leave the feed, so coming
  back resumes play. The answer only leaves the server when you ask for it: a moved-on card shows Reveal
  answer, which calls `GET /cards/{id}/reveal`. Plus a How to play card, a keypad, and Like/Less toggles.

- [x] Task 6: Word ladder game logic · `feat/word-ladder-logic` · PR #7 · tests: 89 passing in api (25 word ladder)
  How it works: Words are linked when they differ by one letter, found with wildcard buckets (`c_ld` holds
  cold and cord). Puzzles come from a "common" graph of the level's tier words: up to 50 random starts look for
  a target at exactly the level's BFS distance (else the closest one), and par is that distance, so it is always
  reachable with everyday words. The stored path prefers common words, and `shortest_count` counts every
  shortest route (BFS layer counting). Moves accept any allowed word one letter off the last word, so rarer
  words can beat par; repeats are fine, one undo per game, 40 words at most, and rejected words only return a
  message. `allowed_words` and `is_inflected` live in app/words.py so games don't import each other.

- [x] Task 5c: Alembic migrations (Sia's request, not in the plan) · `chore/alembic-migrations` · tests: 95 api with main (6 new) + 2 Postgres-only
  How it works: Startup (`init_db`) runs `alembic upgrade head` through the app's own engine, then seeds one
  GameState per game. A SQLite file that has tables but no `alembic_version` predates migrations: it is renamed
  to `.bak-<UTC time>` and rebuilt, once. Test fixtures build their in-memory database through the same
  migrations, and a drift test compares `models.py` with the migrations so a model change without one fails CI.
  CI also runs the migrations on a real Postgres 17 (pg8000 driver) to keep the Supabase path open.

- [x] Task 7: Word ladder screen · `feat/word-ladder-screen` · PR #10 · tests: 106 api, 186 web
  How it works: The screen shows the start word, your steps (the changed letter in pink), a typing row and the
  target pinned at the bottom; keys and the keypad send `{word}`, the heart pill sends `{undo: true}` once, and
  the server decides every step. When a card ends, `reveal(solution, progress)` adds the shortest way from your
  last word (BFS over all allowed words), and the result panel's new generic hook lets the ladder add a par chip
  ("Par!", "+2", "1 under par") and its own section ("The shortest was N steps, and there were K ways."). Shared
  pieces (`Tile`, `StatusLine`, `LifePill`) live in components/ and show on the dev-only `/kit` page. Until Task 8,
  the feed alternates Word guess and Word ladder.

- [x] Task 9: Mini sudoku game logic · `feat/mini-sudoku-logic` · tests: 121 api (26 mini sudoku) + 2 Postgres-only
  How it works: `full_grid` fills a 4x4 or 6x6 grid by backtracking with shuffled digits; `make_puzzle` removes
  cells in random order and puts one back whenever `count_solutions` (a bitmask solver that stops at 2) finds a
  second solution, keeping the best of up to 20 grids, so every puzzle has exactly one answer (all levels hit
  their givens target, under 10 ms). A move rebuilds `conflicts` from scratch, so both clashing cells light up and
  fixing either clears them; a move is a mistake when its own cell clashes. There is no fail state.

- [x] Fixed card size (Sia's request, not in the plan) · `feat/fixed-card-size` · tests: 197 web
  How it works: Every game card is a fixed 380 × 600 (`CARD_SIZE`). CardFrame's front is a column: header, the
  game screen (`data-part="screen"`, flex-1, min-h-0), then the result panel (shrink-0) once the card ends. Each
  screen splits into a `board` (flex-1) and, only while playing, `controls` (status line, keypad), so the result
  panel takes the controls' place; How to play (the absolute back) gets the same box and scrolls through
  `ScrollBox` if it ever overflows. Word ladder sits compact at the top and grows a row per step; once the target
  reaches the bottom of the board, the steps scroll, and a ResizeObserver keeps the newest step in view.

- [x] Trackpad swipes (Sia's report, not in the plan) · `fix/trackpad-swipes` · PR #12 · tests: 216 web
  How it works: `wheelGesture` counts one card per gesture and ignores momentum. A same-direction swipe counts as new
  only once the tail has slowed steadily for 5 events (a finger still on the pad speeds up and slows), and then either
  two events jump out of the tail or three speed up from a near-stop (≤ 8px). The peak only grows by a speed held for
  two events, so one coalesced frame can't fake a tail. Two real MacBook recordings are test fixtures.

- [x] Pass, not end (Sia's request, not in the plan) · `feat/pass-not-end` · tests: 214 web, 141 api
  How it works: Leaving a seen card (2 cards past it, or leaving the feed) sends `POST /cards/{id}/pass` once: the
  server sets `Card.passed` (migration 0002) and logs one `pass` event, atomically and only while the card is not over.
  The card is never ended, so coming back resumes it, time keeps adding up, and only solve, fail or Give up send
  `/end` (which always reveals). Task 8 treats an unfinished passed card as a skip (weak skip if a move was made).

- [x] Ladder pink rule (Sia's request, not in the plan) · `fix/ladder-pink-rule` · PR #14 · tests: 215 web
  How it works: `LadderRow` takes the target word; on a step, the changed letter is `present` (pink) only if the
  target contains it, otherwise every tile is `miss`. The game screen, the result's mini ladder and the How to play
  example all pass the target, so FLY → FRY (towards THY) shows no pink and FRY → TRY shows only the T.

- [x] Task 10: Mini sudoku screen · `feat/mini-sudoku-screen` · tests: 253 web (new MiniSudoku + CardFrame cases), 141 api
  How it works: `MiniSudoku` renders a calm paper grid (`SudokuGrid`, shared with How to play) on the fixed card's board
  and a plain-digit pad as its controls. Click selects only changeable cells; arrows (capture phase) skip givens and
  stop at the edge; digits 1..size enter and Backspace/Delete/0 clear. The server decides conflicts, solves and errors;
  the client only counts digits to fade pad keys. When a card ends, CardFrame now passes the `/end` reveal into the
  screen, which draws the answer on the board; `tallyWhenGaveUp` lets only Sudoku keep its "N mistakes" chip after
  Give up. /kit shows the playing, gave-up and solved states with the real screen.

- [x] Task 8: Engine v1 (signals, levels, interest, picker) · `feat/engine-v1` · tests: 196 api + 2 Postgres-only
  How it works: every card gets one outcome (its /end signal, else a recorded result, else skip / weak skip if
  scrolled past) worth points, plus +3/-3 for Like/Less. Interest per game is recomputed from the newest 30 cards,
  each worth 0.9^age, so a later solve simply replaces an earlier skip. The feed picks with forced games first, never
  three in a row, 20% at random, else weighted by max(interest, 0) + 1. Levels move only on /end: two fast solves in
  a row (each game's own `is_fast_solve`) go up, a fail or a Give up after trying goes down. Full rules in
  docs/engine.md; each game's rules and levels in docs/word-guess.md, word-ladder.md, mini-sudoku.md.

- [x] Task 7b: Word ladder pink rule and start words (Sia's request) · `fix/ladder-pink-and-start` · tests: 201 api, 261 web
  How it works: a step's tile is pink when it already matches the target in that spot, whichever step put it there.
  Generation filters each BFS result to targets that differ from the start in every letter before choosing exact,
  reused or closest pairs, so every path gets the rule. Par is never below the word length, so the level table
  moved (levels 3–8 changed); with 100 random starts per puzzle every level hits its exact par in at least 99.6% of
  seeds, in under ~10 ms.

- [x] Task 11: Streaks and Games tab · `feat/streaks-games-tab` · tests: 250 api + 2 Postgres-only, 297 web
  How it works: the server records a streak the moment a move solves a card (one solve per local day; a missed day
  shows 0; a late solve of an older card never resets a live streak). The feed's first 3 cards of a day are the longest
  live streaks not yet solved or shown, then one more every 2 cards (`streak_slot`, pure). `GET /games` lists each
  game's streak, best streak, level and solves today; the Games tab shows them as pastel tiles, and Play opens a
  one-game feed: the same Feed with a different card loader (`gamePuzzle`), one How to play button in the header,
  no i on the cards. The sidebar's Today's progress reloads after each solve, at local midnight and on wake.
  Every local_date the API accepts must be a real calendar date (422 otherwise).

- [x] Task 12: Stats tab · `feat/stats-tab` · tests: 264 api + 2 Postgres-only, 319 web
  How it works: `GET /stats` returns the totals (solved, win rate over ended cards, best streak), each game's level,
  streak and solves by difficulty (levels 1–3 / 4–7 / 8–10), and every solve day of the last 53 weeks with each
  game's solves and its streak as of that day (`streaks_by_day`, pure). The page shows a one-line summary, a per-game
  table with a stacked Easy/Medium/Hard bar and the streak, and a GitHub-style calendar: 6 months or a full year, All
  or one game, darker = more games (or puzzles) solved that day; each square reads its date and per-game breakdown.

- [x] Daily lives (Sia's stretch, not in the plan) · `feat/daily-lives` · tests: 306 api + 2 Postgres-only, 371 web
  How it works: each life used is a `LifeUse` row (migration 0003) with a per-day slot 1–3 under a unique constraint,
  so a fourth life can't be spent even by racing requests. A life is a move with `life: true`; services check the
  day's lives, call the game's pure `use_life` (ladder: undo; sudoku: fill the selected cell; word guess: one more
  row) and record the use in one transaction. Word guess holds a card that runs out of guesses (`out_of_guesses`)
  so the player can keep going or end it; with no lives left it fails at once. A solve that used a life is never
  fast. In the app the card's action column has a heart button named by game, and the sidebar shows the hearts.

- [x] Final review (all tasks + daily lives) · `fix/final-review` · tests: 311 api + 2 Postgres-only, 379 web
  What changed: the Word guess board scrolls (ScrollBox) so extra life rows stay reachable; a Sudoku hint works on
  any changeable cell and always costs a life ("Your instincts were right on that one." when it was right), so
  hints can't check answers for free; a Give up keeps the level unless the server accepted a move (`started` left
  EndIn/PassIn); Stats counts solves and fails from the card's result; feed tests wait on React turns, not the
  clock. docs/backlog.md collects the small follow-ups; the doc map lists the engine and game docs.

- [x] Demo seed and runbook (not in the plan) · `feat/demo-seed` · tests: 320 api + 2 Postgres-only
  How it works: `npm run demo` runs `api/scripts/seed_demo.py`, which deletes `api/demo.db` and plays 185 days of
  history through the real services (serve, move with the stored solution, end, pass, Like/Less) on past local dates,
  then starts the app with `DATABASE_URL=sqlite:///./demo.db`. Fixed solve-day sets make the streaks (ladder 21 live,
  sudoku 7 live / best 15, word guess best 12, broken); each game steers toward a target level with fast solves (up)
  and tried give-ups (down); the last sudoku solve is fast so one more fast 4×4 levels it up live. Runbook:
  docs/demo.md.
