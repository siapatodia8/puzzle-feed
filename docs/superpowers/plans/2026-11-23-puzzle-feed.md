# Puzzle Feed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A laptop web app that shows a TikTok-style feed of three puzzle games (word guess, word ladder, mini Sudoku) and adapts which game you see and how hard it is, with per-game streaks, a Games tab and a LeetCode-style Stats tab.

**Architecture:** Next.js (App Router) is the frontend only: it renders the feed and tabs and forwards `/api/*` to FastAPI. FastAPI + SQLModel + SQLite owns everything else: puzzle generation, answers, move checking, the event log and the learning engine. Game logic and engine are plain Python modules with no web code, tested with pytest.

**Tech Stack:** Next.js (App Router, TypeScript), Python 3.12, FastAPI, SQLModel, SQLite, pytest, httpx, `concurrently`.

**Spec:** `docs/superpowers/specs/2026-11-23-puzzle-feed-design.md` (live copy: the "Puzzle feed: design" doc).

## Execution

All building happens in **Claude Code**, using **superpowers:subagent-driven-development**. Nothing in this plan is built in the planning chat.

**Agents.** One implementer agent per group of related tasks. Any agent may start its own sub-agents when a task has independent parts.

**Models by level of work.** Every agent and sub-agent is given a model that matches its work:

| Work | Model | Examples |
|---|---|---|
| Mechanical: setup, config, copying a known shape | `haiku` | Task 1 scaffolding, Task 2 list-building script, wiring a route to an existing service |
| Standard implementation | `sonnet` | API routes, schemas, screens, Games and Stats tabs |
| Tricky logic, and every review | `opus` | Wordle scoring, ladder BFS and generation, Sudoku generator and solver, engine and picker, Elo, all review agents |

| Agent | Tasks | When |
|---|---|---|
| Setup | 1–2 | Before the day |
| Word guess | 3–5 | Day, first |
| Word ladder | 6–7 | After 5 |
| Engine | 8 | After 7 |
| Mini Sudoku | 9–10 | After 8 (Task 9 may run in parallel with 6–8: pure Python, own file) |
| Streaks + tabs | 11–12 | After 10 |
| Elo (stretch) | 13 | Only past the cut line |

**Grill-me before every task.** Before writing any code for a task, the implementer runs a grill-me session with Sia: it asks questions one at a time until both agree on the task. It covers:
- what the task builds and why
- the Interfaces (names, signatures, JSON shapes)
- the tests and their exact values, and edge cases
- any call the plan leaves open
- what the reviewer will check for this task

No code is written until Sia confirms. Agreed decisions that differ from or add to the plan go in `STATUS.md` under "Decisions".

**TDD on every task, frontend included.**
- **Backend:** failing pytest test, then run it and see it fail, then the code, then run it and see it pass, then commit.
- **Frontend:** the same cycle with Vitest + React Testing Library (set up in Task 1). Each screen task's tests are listed in the task. The browser check comes after the tests pass.

**SOLID wherever it fits.**
- **Single responsibility:** one job per module (see File structure).
- **Open/closed:** adding a game means a new class registered in `GAMES` and a new screen component, with no edits to the engine, services or feed.
- **Liskov:** every game satisfies the `Game` protocol, and every screen takes the same `GameProps`, so any one can stand in for another.
- **Interface segregation:** small interfaces, so pure engine functions take plain values, not database rows.
- **Dependency inversion:** services depend on the `Game` protocol and on an injected session and rng, not on concrete games or a global database.

**Review.** After every task, a **separate review agent** that didn't write the code checks it before the next task starts:
- the task was built test-first, and its tests use the plan's exact values. `pytest -v` and `npm --prefix web test` both pass
- the SOLID points above hold for the code the task added
- the task's Review Focus items are covered
- Global Constraints hold. Especially: no game or engine logic in Next.js API routes or server actions; no answer in any response before a puzzle ends; no GPL code; no Wordle name or colors
- the Interfaces block matches what was built (names, signatures, JSON shapes)

The reviewer reports pass, or a list of fixes. The implementer fixes them and the reviewer checks again. When the last task is done, one final review covers the whole branch.

**Handoff between chats (`STATUS.md`).** The agent **never hands off on its own.** When the chat nears about **70% of its context window** (check with `/context`), it says so in one line ("Context is at about 70%. Say 'hand off' when you want me to.") and keeps working. **Only when Sia says to hand off** does it finish its current step and do the following, in order:
1. Run the tests.
2. Commit the work. Prefix the message with `wip:` if the task isn't finished.
3. Update `STATUS.md` (format in Task 1).
4. Commit `STATUS.md`.
5. Print the resume prompt below.

The next chat starts with that prompt and continues exactly where the last one stopped. Agents also update `STATUS.md` after every finished task, not only at handoff.

Resume prompt for a new chat:

```
Read CLAUDE.md and STATUS.md, then the plan's Execution section and the task named under "Next".
Continue from the "Next step" in STATUS.md using superpowers:subagent-driven-development.
Run a grill-me session with me before each task. Near ~70% context, tell me; hand off only when I say so.
```

**Understanding what was built.** For every finished task, the agent writes 2–4 plain sentences in `STATUS.md` under "How it works": what the code does and the one idea it hinges on (for example, "BFS from the start word finds every word's distance; the target is any word at the level's distance"). This keeps every part of the build explainable.

## Global Constraints

- Repo on GitHub account `siapatodia8`. Folders: `web/` (Next.js), `api/` (FastAPI).
- Next.js is frontend only: **no game or engine logic in Next.js API routes or server actions.** `next.config.ts` rewrites `/api/:path*` → `http://localhost:8000/:path*`. No CORS setup.
- Database through SQLModel only (no raw `sqlite3`). Address from env var `DATABASE_URL` (default `sqlite:///./puzzle_feed.db`). Timestamps in UTC. No SQLite-only SQL.
- **Answers never leave the server** until a puzzle is over (solved, failed, gave up, or moved on).
- Open-source code only under MIT/BSD-style licenses. No GPL.
- Not Wordle's name or look: the game is called "Word guess"; letter marks use the app's own colors.
- Game ids: `word_guess`, `word_ladder`, `mini_sudoku`. Display names: "Word guess", "Word ladder", "Mini sudoku".
- Levels 1–10 per game; every game starts at level 1.
- Cutoff `CUTOFF_MS = 12_000`. Explore rate `0.2`. Interest weight `max(score, 0) + 1`.
- Points: solve +1, fail 0, skip −1, weak skip −0.5, gave up 0, like +3, show less −3.
- Stats buckets: Easy = levels 1–3, Medium = 4–7, Hard = 8–10.
- JSON field names are snake_case on both sides.
- TDD on every task (pytest for `api/`, Vitest + React Testing Library for `web/`). SOLID wherever it fits (see Execution).
- Laptop layout: left sidebar (For you, Games, Stats, today's streaks), card in the center, button column beside it (Like · Give up · Stats · Less), up/down arrows at far right. No visible timer.

## Review Focus

1. **`/end` arrives twice for the same card** (the observer fires twice, or you scroll away and back). The engine must count the card once; the second call returns the first result. Test in Task 4.
2. **Scrolling back to a finished card.** It shows its result and accepts no moves; a move on an ended card is rejected with HTTP 409. Test in Task 4.
3. **Invalid word guesses** (not in the list, wrong length, not letters). Rejected with an error, not counted as a guess or a mistake. Test in Task 3.
4. **Streak dates.** Two solves on the same local date count once; consecutive dates extend; a gap of one day or more resets to 1; the displayed streak is 0 once a day is missed. Test in Task 11.
5. **A generator that can't hit its target** (no ladder pair at that distance; Sudoku stuck above its givens count). Every level of every game still returns a puzzle within 2 seconds. Tests in Tasks 6 and 9.

---

## File structure

```
package.json                     root: "dev" runs web + api together (concurrently)
api/
  pyproject.toml
  app/main.py                    FastAPI app, includes routers
  app/db.py                      engine from DATABASE_URL, get_session, init_db
  app/models.py                  SQLModel tables: Puzzle, Card, Event, GameState
  app/schemas.py                 request/response models
  app/words.py                   tiered word lists
  app/games/base.py              Game protocol, Generated, MoveResult, GameId
  app/games/__init__.py          GAMES registry
  app/games/word_guess.py
  app/games/word_ladder.py
  app/games/mini_sudoku.py
  app/engine/signals.py          classify_end, POINTS, CUTOFF_MS
  app/engine/difficulty.py       is_fast_solve, next_level
  app/engine/picker.py           pick_next_game
  app/engine/streaks.py          record_solve, display_streak
  app/engine/elo.py              (stretch, Task 13)
  app/services.py                serve_cards, apply_move, end_card, react
  app/routes/{feed,cards,games,stats}.py
  data/words/{tier1,tier2,tier3,allowed,blocklist}.txt
  scripts/build_wordlists.py
  tests/conftest.py              client fixture: in-memory DB, seeded rng
  tests/test_*.py
web/
  next.config.ts                 rewrites
  app/layout.tsx                 sidebar shell
  app/page.tsx                   For you
  app/games/page.tsx             Games tab
  app/games/[game]/page.tsx      play one game directly
  app/stats/page.tsx             Stats tab
  components/Sidebar.tsx
  components/Feed.tsx            scroll-snap, observer, prefetch, keys
  components/CardFrame.tsx       header, game, button column, result panel
  components/games/{WordGuess,WordLadder,MiniSudoku}.tsx
  lib/types.ts  lib/api.ts  lib/localDate.ts
  lib/feedLogic.ts               pure feed rules (what to fetch, what to send on leave)
  **/*.test.ts(x)                Vitest + React Testing Library tests next to the code
```

---

## Before the day

### Task 1: Repo, both apps, one dev command, agent instructions

**Files:**
- Create: `CLAUDE.md`, `STATUS.md`, `package.json`, `api/pyproject.toml`, `api/app/main.py`, `api/app/db.py`, `api/tests/conftest.py`, `api/tests/test_health.py`, `web/` (create-next-app), `web/next.config.ts`, `docs/superpowers/specs/2026-11-23-puzzle-feed-design.md`, this plan
- Test: `api/tests/test_health.py`

**Interfaces:**
- Produces: `GET /health → {"ok": true}`; `make_engine(url: str) -> Engine`; `get_session() -> Iterator[Session]` (FastAPI dependency); `init_db(engine) -> None`; `get_rng() -> random.Random` (dependency, overridable); test fixtures `client` (TestClient on `sqlite://` with `StaticPool`, `get_rng` overridden with `random.Random(42)`) and `session`.

- [ ] **Step 1:** Create the GitHub repo `puzzle-feed` on `siapatodia8`; commit the spec and this plan under `docs/superpowers/`.
- [ ] **Step 1b:** Create `CLAUDE.md` (Claude Code loads it at the start of every chat) with exactly this content:

```markdown
# Puzzle feed

Spec: docs/superpowers/specs/2026-11-23-puzzle-feed-design.md
Plan: docs/superpowers/plans/2026-11-23-puzzle-feed.md

## Start of every chat
1. Read STATUS.md. Continue from its "Next step"; don't redo finished work.
2. Read the plan's Execution and Global Constraints sections, then only the task you are on.
3. Build with superpowers:subagent-driven-development: one implementer per task group (sub-agents allowed; pick haiku / sonnet / opus by the plan's "Models by level of work" table), a separate review agent (opus) after every task.
4. Before writing code for any task, run a grill-me session with Sia (one question at a time) and wait for her confirmation.

## Rules
- Next.js (web/) is frontend only. All game and engine logic lives in FastAPI (api/).
- Answers never leave the server before a puzzle ends.
- TDD on every task: failing test first (pytest in api/, Vitest + React Testing Library in web/), see it fail, then code, then pass, then commit.
- SOLID wherever it fits: new games plug in through the GAMES registry and GameProps without touching the engine, services or feed.
- Commit after every task. Update STATUS.md after every task.
- Handoff: never on your own. Near ~70% context (check /context), say so in one line and keep working. Only when Sia says "hand off": finish the current step, run tests, commit (wip: if unfinished), update and commit STATUS.md, then print the resume prompt from the plan's Execution section.

## Commands
- Dev (both apps): npm run dev  -> http://localhost:3000
- API tests: cd api && .venv/bin/pytest -v
- Web tests: npm --prefix web test
```

  And create `STATUS.md` with this format (the first entry describes the empty starting state):

```markdown
# Status

Last updated: <YYYY-MM-DD HH:MM> · <which chat / agent>

## Next
Task <N>: <name> · Next step: <step number and what it is>

## Done
- [x] Task <N>: <name> · commit <short hash> · tests: <count> passing
  How it works: <2–4 plain sentences>

## In progress
<files touched, tests failing on purpose, anything half done>

## Decisions made during the build (not in the plan)
- <decision> · why

## Problems / blockers
- <problem> · what was tried
```
- [ ] **Step 2:** `api/pyproject.toml` with deps `fastapi`, `uvicorn[standard]`, `sqlmodel`; dev extras `pytest`, `httpx`. Create a venv and install with `pip install -e '.[dev]'`.
- [ ] **Step 3: Write the failing test** `test_health_ok`: `client.get("/health")` returns 200 and `{"ok": True}`.
- [ ] **Step 4:** Run `cd api && pytest tests/test_health.py -v`. Expected: FAIL (no app).
- [ ] **Step 5:** Implement `main.py` (app, `/health`, startup calls `init_db`), `db.py` (reads `DATABASE_URL`, default `sqlite:///./puzzle_feed.db`), `conftest.py`.
- [ ] **Step 6:** Run the test. Expected: PASS.
- [ ] **Step 7:** `npx create-next-app@latest web` with TypeScript and App Router (styling is your choice). Add rewrites in `next.config.ts`: `{ source: "/api/:path*", destination: "http://localhost:8000/:path*" }`.
- [ ] **Step 7b:** In `web/`, add devDependencies `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`; add `vitest.config.ts` (environment `jsdom`) and the script `"test": "vitest run"`. Write `web/lib/smoke.test.ts` asserting `1 + 1 === 2`; run `npm --prefix web test`. Expected: 1 passing.
- [ ] **Step 8:** Root `package.json`: devDependency `concurrently`; script `"dev": "concurrently -n web,api \"npm --prefix web run dev\" \"cd api && .venv/bin/uvicorn app.main:app --reload --port 8000\""`.
- [ ] **Step 9: Verify:** run `npm run dev`, open `http://localhost:3000/api/health`. Expected: `{"ok":true}` (the request went through the Next.js rewrite).
- [ ] **Step 10:** Update `STATUS.md` (Task 1 done; Next: Task 2, Step 1).
- [ ] **Step 11: Commit** `chore: scaffold web and api, agent instructions`.

### Task 2: Word lists

**Files:**
- Create: `api/scripts/build_wordlists.py`, `api/data/words/{tier1,tier2,tier3,allowed,blocklist}.txt`, `api/app/words.py`
- Test: `api/tests/test_words.py`

**Interfaces:**
- Produces: `words(length: int, max_tier: int) -> list[str]` (sorted, lowercase, tiers 1..max_tier combined); `is_allowed(word: str) -> bool` (word in `allowed.txt`). Both cached after first load.

Source: SCOWL (permissive license; keep its copyright notice in `data/words/README`). Download a SCOWL release manually. Tier 1 = `english-words.10` + `.20`; tier 2 = `.35`; tier 3 = `.50`; allowed = everything up to `.70`. Keep only `^[a-z]{3,6}$`. Remove anything in `blocklist.txt` (a short hand-made list of offensive words). Tiers don't overlap: a word sits in its lowest tier only.

- [ ] **Step 1: Write the failing tests:**
  - `test_tier1_five_letter_nonempty`: `len(words(5, 1)) > 300` and every word matches `^[a-z]{5}$`.
  - `test_tiers_cumulative`: `set(words(5, 1)) < set(words(5, 2)) <= set(words(5, 3))`.
  - `test_allowed`: `is_allowed("crane")` is True; `is_allowed("zzzzz")` is False.
  - `test_answers_are_allowed`: every word in `words(4, 3) + words(5, 3) + words(6, 3)` is allowed.
- [ ] **Step 2:** Run `pytest tests/test_words.py -v`. Expected: FAIL.
- [ ] **Step 3:** Write `build_wordlists.py` (`python scripts/build_wordlists.py <scowl_final_dir>` writes the four files), run it, then implement `words.py`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: tiered word lists from SCOWL`.

*Also before the day: design your frontend mockups for the components in Tasks 5, 7, 10, 11 and 12 (sidebar, card frame, button column, result panel, each game board, game cards, stats table).*

---

## On the day

### Task 3: Word guess game logic

**Files:**
- Create: `api/app/games/base.py`, `api/app/games/__init__.py`, `api/app/games/word_guess.py`
- Test: `api/tests/test_word_guess.py`

**Interfaces:**
- Produces (`base.py`):
  - `GameId = Literal["word_guess", "word_ladder", "mini_sudoku"]`
  - `@dataclass Generated: public: dict; solution: dict; answer_key: str | None`
  - `@dataclass MoveResult: progress: dict; feedback: dict; solved: bool; failed: bool; mistake: bool; error: str | None = None` (when `error` is set, `progress` is unchanged and the move doesn't count)
  - `class Game(Protocol)` with `id: GameId`, `name: str`, `description: str`, `generate(level: int, rng: random.Random, exclude: set[str]) -> Generated`, `initial_progress(public: dict) -> dict`, `apply_move(public: dict, solution: dict, progress: dict, move: dict) -> MoveResult`, `solve_stats(public: dict, progress: dict) -> dict`, `reveal(solution: dict) -> dict`
  - `GAMES: dict[GameId, Game]` in `__init__.py`
- Produces (`word_guess.py`): `score_guess(guess: str, answer: str) -> list[Literal["hit", "present", "miss"]]`; `LEVELS: dict[int, tuple[int, int, int]]` (length, max_tier, max_guesses).
- Shapes: public `{"length", "max_guesses"}`; solution `{"answer"}`; progress `{"guesses": [{"word", "marks"}]}`; move `{"guess"}`; `solve_stats → {"guesses": int}`; `reveal → {"answer"}`.

`LEVELS = {1:(4,1,7), 2:(4,1,6), 3:(5,1,6), 4:(5,2,6), 5:(5,3,6), 6:(5,3,5), 7:(6,1,6), 8:(6,2,6), 9:(6,3,6), 10:(6,3,5)}`. The answer is drawn from `words(length, max_tier)` minus `exclude`. Guesses must pass `is_allowed`. `answer_key` = the answer.

- [ ] **Step 1: Write the failing tests:**
  - `test_score_repeated_letters`: `score_guess("eerie", "speed") == ["present", "present", "miss", "miss", "miss"]`
  - `test_score_all_hit`: `score_guess("crane", "crane") == ["hit"] * 5`
  - `test_score_extra_copy_is_miss`: `score_guess("lolly", "hello") == ["miss", "present", "hit", "hit", "miss"]` (the first L is a miss because the answer's two L's are both used by hits)
  - `test_generate_respects_level`: level 7 public has `length == 6` and `max_guesses == 6`; the answer isn't in `exclude`
  - `test_invalid_guess_rejected` (Review Focus 3): guesses `"zzzzz"`, `"cran"`, `"cr4ne"` each return `error` set, with `progress` unchanged and `mistake is False`
  - `test_solve_and_fail`: the correct guess gives `solved=True`; running out of guesses wrong gives `failed=True`; `solve_stats` counts the guesses
- [ ] **Step 2:** Run `pytest tests/test_word_guess.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement `score_guess` with the two-pass method (exact matches first, then "present" only while that letter still has unused copies in the answer). Implement the `WordGuess` class and register it.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: word guess game logic`.

### Task 4: Data model and card API (word guess only, simple picker)

**Files:**
- Create: `api/app/models.py`, `api/app/schemas.py`, `api/app/services.py`, `api/app/routes/feed.py`, `api/app/routes/cards.py`
- Modify: `api/app/main.py` (include routers)
- Test: `api/tests/test_cards_api.py`

**Interfaces:**
- Consumes: `GAMES`, `Game` (Task 3); `get_session`, `get_rng` (Task 1).
- Produces:
  - Tables: `Puzzle(id, game, level, public: JSON, solution: JSON, answer_key: str | None, created_at)`; `Card(id, puzzle_id, source: "feed"|"games_tab", local_date: str, shown_at, progress: JSON, result: "solved"|"failed"|None, started: bool, ended: bool, liked: bool, signal: str | None, level_before: int | None, level_after: int | None)`; `Event(id, card_id, game, type, elapsed_ms: int | None, mistakes: int | None, local_date, created_at)`; `GameState(game PK, level=1, fast_in_a_row=0, interest=0.0, rating: float | None, streak_days=0, best_streak=0, streak_last_date: str | None, started=False)`.
  - Schemas: `CardOut{card_id, game, level, streak, puzzle, progress, result, ended}`; `MoveIn{move: dict, local_date}`; `MoveOut{progress, feedback, solved, failed, error}`; `EndIn{reason: "completed"|"gave_up"|"moved_on", started: bool, elapsed_ms: int, local_date}`; `EndOut{signal, level_before, level_after, reveal}`; `ReactIn{local_date}`.
  - Services: `serve_cards(session, rng, count: int, source: str, local_date: str, game: GameId | None = None) -> list[CardOut]`; `apply_move(session, card_id: int, move: dict, local_date: str) -> MoveOut`; `end_card(session, card_id: int, body: EndIn) -> EndOut`; `react(session, card_id: int, kind: Literal["like", "show_less"], local_date: str) -> None`.
  - Routes: `GET /feed/next?count=2&local_date=`, `POST /cards/{id}/move`, `POST /cards/{id}/end`, `POST /cards/{id}/like`, `POST /cards/{id}/show-less`.

For now `serve_cards` uses the `game` argument when given and otherwise picks `word_guess`, at that game's `GameState.level`. `streak` is 0 until Task 11. `end_card` records the event but leaves level and interest unchanged (Task 8 wires the engine in). `exclude` = answer keys already served for that game. A move sets `Card.started` and `GameState.started`. A move on an ended card raises HTTP 409.

- [ ] **Step 1: Write the failing tests:**
  - `test_feed_next_returns_cards`: `GET /feed/next?count=2&local_date=2026-12-01` returns 2 cards, `game == "word_guess"`, `level == 1`, and no `"answer"` anywhere in the response JSON
  - `test_move_scores_guess`: posting a guess returns `progress.guesses` of length 1 with marks
  - `test_end_twice_counts_once` (Review Focus 1): two `POST /end` calls for the same card return equal bodies, and only one end event exists in `Event`
  - `test_move_after_end_rejected` (Review Focus 2): a move after `/end` returns 409
  - `test_like_once_per_card`: liking twice stores one `like` event
  - `test_end_reveals_answer`: `/end` with `moved_on` returns `reveal.answer`
- [ ] **Step 2:** Run `pytest tests/test_cards_api.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement the models, schemas, services and routes. JSON columns use `sa_column=Column(JSON)`. Seed a `GameState` row per game on startup if missing.
- [ ] **Step 4:** Run all tests (`pytest -v`). Expected: PASS.
- [ ] **Step 5: Commit** `feat: card API with word guess`.

### Task 5: Frontend shell, feed and word guess screen

**Files:**
- Create: `web/lib/types.ts`, `web/lib/api.ts`, `web/lib/localDate.ts`, `web/lib/feedLogic.ts`, `web/components/Sidebar.tsx`, `web/components/Feed.tsx`, `web/components/CardFrame.tsx`, `web/components/games/WordGuess.tsx`
- Modify: `web/app/layout.tsx`, `web/app/page.tsx`

**Interfaces:**
- Consumes: the Task 4 routes through `/api/*`.
- Produces:
  - `types.ts`: `GameId`; `Card` (mirrors `CardOut`); `CardView = Card & { shown_at: number | null; started: boolean }` (the feed's per-card state on the client; `ended` comes from `Card`); `MoveOut`; `EndIn`; `EndOut`.
  - `feedLogic.ts`: `cardsToFetch(activeIndex: number, total: number): number`; `leaveBody(card: CardView, now: number): Omit<EndIn, "local_date"> | null`.
  - `api.ts`: `nextCards(count: number): Promise<Card[]>`, `move(cardId: number, move: object): Promise<MoveOut>`, `endCard(cardId: number, body: Omit<EndIn, "local_date">): Promise<EndOut>`, `like(cardId: number)`, `showLess(cardId: number)`. Each one adds `local_date`.
  - `localDate.ts`: `today(): string` = `new Date().toLocaleDateString("en-CA")` (YYYY-MM-DD).
  - Game component contract (`CardFrame` renders it): `type GameProps = { card: Card; active: boolean; ended: boolean; onMove: (m: object) => Promise<MoveOut>; onFirstInput: () => void }`.

Behavior to build:
- `layout.tsx`: sidebar (For you, Games, Stats links; today's streaks area, filled in Task 11) and the main area.
- `Feed.tsx` (`"use client"`): a vertical list with `scroll-snap-type: y mandatory`; each card `scroll-snap-align: start` and `scroll-snap-stop: always`. An IntersectionObserver (threshold 0.6) sets the active index. On first load it fetches 3 cards; whenever fewer than 2 are left past the active one, it fetches more. Up/down arrow buttons and the ArrowUp/ArrowDown keys (window listener in the bubble phase, ignoring events where `defaultPrevented` is true) scroll to the previous/next card.
- Per card: `shownAt` is set when it first becomes active. When a card stops being active and isn't ended, call `endCard({reason: "moved_on", started, elapsed_ms})`. When a move returns `solved` or `failed`, call `endCard({reason: "completed", …})` right away and show the result panel. The Give up button calls `endCard({reason: "gave_up", …})`. Ended cards are read-only and show their result.
- `CardFrame`: header (game name and streak), the game, the button column (Like, Give up, Stats showing the current level in a small popover, Less), and the result panel (time, guesses or steps, "Level up" or "Level down" when `level_after != level_before`, and the revealed answer if not solved).
- Game key handling: games listen on `window` in the capture phase only while `active`, and call `preventDefault()` on keys they use.
- `WordGuess.tsx`: a grid of `max_guesses` rows × `length` tiles; type letters, Backspace, Enter to submit; show `error` inline; the first key press calls `onFirstInput`.

- [ ] **Step 1: Write the failing tests** (Vitest; mock `lib/api.ts`):
  - `feedLogic.test.ts`: `cardsToFetch(activeIndex: number, total: number): number` returns how many to fetch to keep 2 cards ahead: `cardsToFetch(0, 3) === 0`, `cardsToFetch(1, 3) === 1`, `cardsToFetch(2, 3) === 2`. `leaveBody(card: CardView, now: number): Omit<EndIn, "local_date"> | null` returns `null` for an ended card, and `{reason: "moved_on", started, elapsed_ms: now - shown_at}` otherwise.
  - `WordGuess.test.tsx`: typing `c r a n e` + Enter calls `onMove({guess: "crane"})`; the first key calls `onFirstInput` once; with `ended` true, keys do nothing; an `error` from `onMove` shows inline.
  - `CardFrame.test.tsx`: Give up calls `endCard` with `reason: "gave_up"`; the result panel shows "Level up" when `level_after > level_before`; Like calls `like` once even when clicked twice.
  - `Sidebar.test.tsx`: renders links to `/`, `/games` and `/stats`.
- [ ] **Step 2:** Run `npm --prefix web test`. Expected: FAIL.
- [ ] **Step 3:** Build the types, API helpers, `localDate`, `feedLogic`, the layout and sidebar, then `Feed` and `CardFrame` with `WordGuess`.
- [ ] **Step 4:** Run `npm --prefix web test`. Expected: PASS.
- [ ] **Step 5: Verify** in the browser with `npm run dev`:
  - scrolling and the arrow keys move exactly one card at a time
  - a solved word shows the result panel
  - scrolling back to it shows the same result, and typing does nothing
  - Give up reveals the answer
  - the `events` table has exactly one end event per card
- [ ] **Step 6: Commit** `feat: feed, card frame and word guess screen`.

### Task 6: Word ladder game logic

**Files:**
- Create: `api/app/games/word_ladder.py`
- Modify: `api/app/games/__init__.py`
- Test: `api/tests/test_word_ladder.py`

**Interfaces:**
- Produces: `build_graph(words: list[str]) -> dict[str, list[str]]`; `bfs_distances(graph: dict[str, list[str]], start: str) -> dict[str, int]`; `LEVELS: dict[int, tuple[int, int, int]]` (length, path_length, max_tier).
- Shapes: public `{"start", "target", "length", "par"}`; solution `{"path"}` (one shortest path); progress `{"path": [start], "invalid": 0}`; move `{"word"}`; `solve_stats → {"steps", "par", "invalid"}`; `reveal → {"path"}`.

`LEVELS = {1:(3,3,1), 2:(3,4,1), 3:(4,3,1), 4:(4,4,1), 5:(4,5,1), 6:(4,5,2), 7:(5,4,1), 8:(5,5,1), 9:(5,6,2), 10:(5,7,2)}`. Build the graph with wildcard buckets (`"c_ld"` → `["cold", "cord"]`); cache one graph per (length, max_tier). Generation: up to 50 random starts, looking for a target at exactly `path_length`; if none is found, use the farthest reachable target found, with `par` = its real distance (my call, so generation never hangs). A move is valid if the word is in the graph and differs from the last word by exactly one letter; otherwise `invalid += 1`, `mistake=True`, and the error is set. Solved when the last word equals the target. There's no fail state; you can only give up.

- [ ] **Step 1: Write the failing tests:**
  - `test_graph_neighbors`: `build_graph(["cold", "cord", "card", "warm"])["cold"] == ["cord"]`
  - `test_bfs`: on that graph, `bfs_distances(g, "cold") == {"cold": 0, "cord": 1, "card": 2}`
  - `test_every_level_generates_fast` (Review Focus 5): for every level, `generate(level, Random(seed), set())` takes under 2 s and `par >= 1`; for levels 1–5, `par == path_length`
  - `test_invalid_step_counted`: a word two letters off returns an error with `invalid == 1`; a valid step extends the path
  - `test_solve`: playing the `solution.path` words solves it, and `solve_stats.steps == par`
- [ ] **Step 2:** Run `pytest tests/test_word_ladder.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement the game and register it.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: word ladder game logic`.

### Task 7: Word ladder screen

**Files:**
- Create: `web/components/games/WordLadder.tsx`
- Modify: `web/components/CardFrame.tsx` (pick the component by `card.game`)

**Interfaces:**
- Consumes: `GameProps` (Task 5); the ladder shapes (Task 6).

Show the start word at the top, the target at the bottom, the path so far in between, and an input for the next word (Enter to submit; error inline). Show "Par: N".

- [ ] **Step 1: Write the failing tests** (`WordLadder.test.tsx`): typing `cord` + Enter calls `onMove({word: "cord"})`; the path renders start → words → target; an `error` shows inline and the path doesn't grow; "Par: 4" shows for `par: 4`.
- [ ] **Step 2:** Run `npm --prefix web test`. Expected: FAIL.
- [ ] **Step 3:** Temporarily make `serve_cards` alternate between the two games (Task 8 replaces this) and build the screen.
- [ ] **Step 4:** Run `npm --prefix web test`. Expected: PASS. **Verify** in the browser: a ladder card plays to solved and shows steps vs par.
- [ ] **Step 5: Commit** `feat: word ladder screen`.

### Task 8: Engine version 1 (signals, levels, picking the next game)

**Files:**
- Create: `api/app/engine/signals.py`, `api/app/engine/difficulty.py`, `api/app/engine/picker.py`
- Modify: `api/app/services.py` (`end_card`, `react`, `serve_cards`)
- Test: `api/tests/test_signals.py`, `api/tests/test_difficulty.py`, `api/tests/test_picker.py`, `api/tests/test_engine_api.py`

**Interfaces:**
- Produces:
  - `signals.py`: `CUTOFF_MS = 12_000`; `POINTS = {"solve": 1, "fail": 0, "skip": -1, "weak_skip": -0.5, "gave_up": 0, "like": 3, "show_less": -3}`; `classify_end(result: str | None, reason: str, started: bool, elapsed_ms: int) -> Literal["solve", "fail", "skip", "weak_skip", "gave_up"]`.
  - `difficulty.py`: `is_fast_solve(game: GameId, elapsed_ms: int, stats: dict) -> bool`; `@dataclass LevelState: level: int; fast_in_a_row: int`; `next_level(state: LevelState, outcome: Literal["fast", "slow", "fail", "none"]) -> LevelState`.
  - `picker.py`: `pick_next_game(scores: dict[GameId, float], recent: list[GameId], forced: list[GameId], rng: random.Random) -> GameId`.

Rules (from spec 7.1, 7.2, 7.4):
- `classify_end`: result `"solved"` → solve; result `"failed"` or reason `"gave_up"` → fail; `moved_on` and not started → skip; `moved_on`, started, `elapsed_ms < CUTOFF_MS` → weak_skip; `moved_on`, started, `elapsed_ms >= CUTOFF_MS` → gave_up.
- Difficulty outcome: solve → fast or slow (`is_fast_solve`); fail or gave_up → fail; skip or weak_skip → none.
- `is_fast_solve`:
  - word_guess: `elapsed_ms < 60_000` and `guesses <= 4`
  - word_ladder: `< 60_000`, `steps <= par + 1`, `invalid <= 2`
  - mini_sudoku: `< 45_000` if `size == 4`, else `< 150_000`; `mistakes <= 1`
- `next_level`: fast → `fast_in_a_row += 1`, and at 2 → level +1 and reset; slow → no level change, reset; fail → level −1, reset; none → unchanged. Clamp the level to 1..10.
- `pick_next_game`:
  1. If `forced` is non-empty, return `forced[0]`.
  2. Drop any game equal to both of the last two entries in `recent`.
  3. With probability 0.2, pick uniformly from what's left.
  4. Otherwise, pick weighted by `max(score, 0) + 1`.
- Wire into services: `end_card` adds `POINTS[signal]` to `GameState.interest`, applies `next_level` (fills `level_before` / `level_after`), and stores the signal as the event type. `react` adds ±3. `serve_cards` (feed source) calls `pick_next_game` with `recent` = the games of the last 2 feed cards and `forced=[]` (Task 11 fills it). Games-tab cards don't count in `recent`.

- [ ] **Step 1: Write the failing tests:**
  - `test_classify` (table of cases): `("solved", "completed", True, 5000) → "solve"`; `(None, "gave_up", True, 3000) → "fail"`; `(None, "moved_on", False, 30000) → "skip"`; `(None, "moved_on", True, 11999) → "weak_skip"`; `(None, "moved_on", True, 12000) → "gave_up"`
  - `test_fast_thresholds`: `is_fast_solve("word_guess", 59_999, {"guesses": 4})` is True; with 5 guesses it's False; `("mini_sudoku", 46_000, {"size": 4, "mistakes": 0})` is False; `("mini_sudoku", 149_000, {"size": 6, "mistakes": 1})` is True
  - `test_two_fast_to_level_up`: from `LevelState(1, 0)`, fast then fast gives level 2; fast, slow, fast stays at level 1
  - `test_fail_levels_down_and_clamps`: fail at level 1 stays at 1; fail at level 5 gives 4
  - `test_picker_no_three_in_a_row`: with `recent=["word_guess", "word_guess"]`, 200 picks never return `"word_guess"`
  - `test_picker_prefers_high_score`: scores `{word_guess: 10, word_ladder: 0, mini_sudoku: 0}`, `Random(1)`, 1000 picks: word_guess > 60%; every game appears at least once
  - `test_end_updates_state`: two ladder cards created with `serve_cards(session, rng, 1, "games_tab", "2026-12-01", game="word_ladder")`, each solved fast and ended through `POST /cards/{id}/end`, move `GameState.level` from 1 to 2 and interest to 2
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the three modules and wire them in. Remove Task 7's temporary alternation.
- [ ] **Step 4:** Run `pytest -v`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: engine v1 (signals, levels, picker)`.

### Task 9: Mini Sudoku game logic

**Files:**
- Create: `api/app/games/mini_sudoku.py`
- Modify: `api/app/games/__init__.py`
- Test: `api/tests/test_mini_sudoku.py`

**Interfaces:**
- Produces: `box_shape(size: int) -> tuple[int, int]` (4 → (2, 2), 6 → (2, 3)); `full_grid(size: int, rng: random.Random) -> list[list[int]]`; `count_solutions(grid: list[list[int]], size: int, limit: int = 2) -> int`; `make_puzzle(size: int, givens: int, rng: random.Random) -> tuple[list[list[int]], list[list[int]]]`; `LEVELS: dict[int, tuple[int, int]]` (size, givens).
- Shapes: public `{"size", "box_rows", "box_cols", "grid"}` (0 = empty); solution `{"grid"}`; progress `{"entries": grid copy, "mistakes": 0, "conflicts": [[r, c], …]}`; move `{"row", "col", "value"}` (value 0 clears a cell); `solve_stats → {"size", "mistakes"}`; `reveal → {"grid"}`.

`LEVELS = {1:(4,10), 2:(4,8), 3:(4,6), 4:(6,24), 5:(6,21), 6:(6,18), 7:(6,16), 8:(6,14), 9:(6,12), 10:(6,10)}`. `make_puzzle`: remove cells in random order, putting a cell back if removing it allows a second solution; stop at `givens`. Try up to 20 fresh grids and keep the attempt with the fewest givens (my call, so generation never hangs). A move on a given cell → error. A value that clashes with its row, column or box among the current entries → `mistake=True`, and the cell is added to `conflicts` (the entry is kept so it can be highlighted). Solved when the grid is full with no conflicts.

- [ ] **Step 1: Write the failing tests:**
  - `test_full_grid_valid`: for sizes 4 and 6, every row, column and box contains 1..size exactly once
  - `test_puzzle_unique` (Review Focus 5): for every level, `make_puzzle` finishes in under 2 s, `count_solutions(puzzle) == 1`, and the givens are at most the target + 2; for levels 1–7 they equal the target exactly
  - `test_conflict_counts_mistake`: entering a digit already in that row → `mistake=True`, the cell is in `conflicts`, and `mistakes == 1`
  - `test_edit_given_rejected`: a move on a given cell returns `error`
  - `test_solve`: filling in the solution's missing cells → `solved=True`
- [ ] **Step 2:** Run `pytest tests/test_mini_sudoku.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement with backtracking (shuffled digits for `full_grid`; `count_solutions` stops at `limit`). Register the game.
- [ ] **Step 4:** Run the tests. Expected: PASS. If level 10 often misses its target by more than 2, report it and don't loosen the test.
- [ ] **Step 5: Commit** `feat: mini sudoku game logic`.

### Task 10: Mini Sudoku screen

**Files:**
- Create: `web/components/games/MiniSudoku.tsx`
- Modify: `web/components/CardFrame.tsx`

**Interfaces:**
- Consumes: `GameProps`; the Sudoku shapes (Task 9).

A grid with thick lines between boxes. Givens are fixed. Click a cell to select it. Digit keys `1..size` enter a value; Backspace or 0 clears; the arrow keys move the selection (handled in the capture phase, so the feed doesn't scroll). Conflicting cells are highlighted.

- [ ] **Step 1: Write the failing tests** (`MiniSudoku.test.tsx`): clicking an empty cell then pressing `3` calls `onMove({row, col, value: 3})`; Backspace sends `value: 0`; clicking a given does nothing; ArrowRight moves the selection and the event's `defaultPrevented` is true (so the feed won't scroll); cells listed in `progress.conflicts` carry a conflict class.
- [ ] **Step 2:** Run `npm --prefix web test`. Expected: FAIL.
- [ ] **Step 3:** Build the screen.
- [ ] **Step 4:** Run `npm --prefix web test`. Expected: PASS. **Verify** in the browser: the arrow keys stay inside the grid; solving shows the result panel.
- [ ] **Step 5: Commit** `feat: mini sudoku screen`.

### Task 11: Streaks and Games tab

**Files:**
- Create: `api/app/engine/streaks.py`, `api/app/routes/games.py`, `web/app/games/page.tsx`, `web/app/games/[game]/page.tsx`
- Modify: `api/app/services.py` (`end_card` records solves; `serve_cards` fills `forced`), `web/components/Sidebar.tsx` (today's streaks)
- Test: `api/tests/test_streaks.py`, `api/tests/test_games_api.py`

**Interfaces:**
- Produces:
  - `record_solve(streak_days: int, last_date: str | None, solved_date: str) -> tuple[int, str]`
  - `display_streak(streak_days: int, last_date: str | None, today: str) -> int`
  - `GET /games?local_date= → list[GameOut{game, name, description, streak, started, level}]`
  - `GET /games/{game}/puzzle?local_date= → CardOut` (source `games_tab`)

Rules:
- A solve on the same date as `last_date` → unchanged.
- On `last_date + 1 day` → +1.
- Otherwise → 1.
- Update `best_streak`.
- `display_streak` = `streak_days` if `last_date` is today or yesterday, else 0.
- Forced slots: while fewer than 3 feed cards exist for `local_date`, `forced` = started games with `display_streak > 0`, not solved today and not yet shown today, in a fixed order.
- A never-started game shows "Play once to start a streak".

- [ ] **Step 1: Write the failing tests** (Review Focus 4):
  - `test_same_day_counts_once`: `record_solve(3, "2026-12-01", "2026-12-01") == (3, "2026-12-01")`
  - `test_next_day_extends`: `record_solve(3, "2026-12-01", "2026-12-02") == (4, "2026-12-02")`
  - `test_gap_resets`: `record_solve(3, "2026-12-01", "2026-12-03") == (1, "2026-12-03")`
  - `test_display_zero_after_missed_day`: `display_streak(5, "2026-12-01", "2026-12-03") == 0`; with today `"2026-12-02"` it's 5
  - `test_streak_game_forced_early` (API): a game with an active streak that isn't solved today appears within the first 3 feed cards of the new date
  - `test_games_endpoint`: lists all three games; a never-played game has `started == False` and `streak == 0`
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 2b: Write the failing web tests** (`games/page.test.tsx`, mock `lib/api.ts`): a game with `started: false` shows "Play once to start a streak" and a "Try it" button; a started game shows its streak and "Play"; `Sidebar` lists today's streaks only for games with `streak > 0`. Run `npm --prefix web test`. Expected: FAIL.
- [ ] **Step 3:** Implement the backend, then the Games tab (a card per game with a Play / "Try it" button → `/games/[game]`, which shows one `CardFrame` with a "Play another" button after it ends), and the sidebar streak list.
- [ ] **Step 4:** Run `pytest -v` and `npm --prefix web test`. Expected: PASS. **Verify** the Games tab in the browser.
- [ ] **Step 5: Commit** `feat: streaks and games tab`.

### Task 12: Stats tab

**Files:**
- Create: `api/app/routes/stats.py`, `web/app/stats/page.tsx`
- Modify: `api/app/services.py` (`get_stats`)
- Test: `api/tests/test_stats_api.py`

**Interfaces:**
- Produces: `GET /stats → StatsOut{solved: int, win_rate: float, best_streak: int, per_game: [{game, level, easy, medium, hard}], why: [{game, text}]}`.

Calculated from `Event` joined to `Card` and `Puzzle`:
- `win_rate` = solves / (solves + fails + gave_ups), and 0 when nothing has been played.
- Buckets come from the puzzle level.
- `why` text: `"<Name>: liked N times, solved N, skipped N (score +X.X)"`, where skipped counts both skip and weak_skip.

- [ ] **Step 1: Write the failing tests:**
  - `test_stats_empty`: all zeros, and `win_rate == 0`
  - `test_stats_buckets`: solves at levels 2, 5 and 9 → easy 1, medium 1, hard 1
  - `test_win_rate`: 3 solves and 1 give-up → 0.75
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 2b: Write the failing web test** (`stats/page.test.tsx`, mock `lib/api.ts`): renders the three totals with win rate as a whole percent (`0.75` → "75%"), one table row per game with Easy / Medium / Hard counts, and each `why` line. Run `npm --prefix web test`. Expected: FAIL.
- [ ] **Step 3:** Implement the endpoint and the Stats page (three totals, the per-game table, "Why you see what you see").
- [ ] **Step 4:** Run `pytest -v` and `npm --prefix web test`. Expected: PASS. **Verify** the page in the browser.
- [ ] **Step 5: Commit** `feat: stats tab`.

---

### Cut line

Stop here if the day is over: the core is complete. Below is stretch work, in order.

### Task 13 (stretch): Engine version 2, Elo

**Files:** Create `api/app/engine/elo.py`; modify `services.py`. Test: `api/tests/test_elo.py`.

**Interfaces:**
- Produces: `LEVEL_RATING = {lvl: 800 + 100 * (lvl - 1)}`; `K = 32`; `expected(player: float, puzzle: float) -> float = 1 / (1 + 10 ** ((puzzle - player) / 400))`; `update(player: float, level: int, score: float) -> float` (fast 1, slow 0.5, fail 0); `level_for(rating: float) -> int` (the level with the closest rating, ties go to the lower level).

When `GameState.rating` is set, it replaces `next_level`. It starts at the rating of the current level when first switched on.

- [ ] **Step 1: Write the failing tests:** `expected(1000, 1000) == 0.5`; `update(1000, 3, 1.0) == 1016`; `level_for(1049) == 3`; `level_for(1051) == 4`.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement and wire it in behind the rating. **Step 4:** Run and see them pass. **Step 5: Commit** `feat: elo difficulty (v2)`.

*Later, each in its own plan:* chess puzzles, Mastermind, streak freezes, the phone version.
