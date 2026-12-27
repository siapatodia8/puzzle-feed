# api/ (FastAPI + SQLModel)

FastAPI owns all game and engine logic. The frontend never decides anything.

## Commands (run in api/)
- `uv sync` install; `uv run pytest -v` all tests; `uv run pytest tests/test_x.py -v` one file
- Dev server alone: `.venv/bin/uvicorn app.main:app --reload --port 8000`
- Add deps with `uv add` / `uv add --dev`; commit `pyproject.toml` and `uv.lock`.

## Layout (planned; files appear as tasks land)
```
alembic.ini            Alembic CLI settings (no database address: it comes from app.db.DATABASE_URL)
migrations/            env.py, script.py.mako, versions/0001_initial.py ...
certs/supabase-ca.crt  Supabase's public root certificates, trusted by app/db.py
app/main.py            FastAPI app (lifespan calls init_db on SQLite only), includes routers
app/db.py              database_url(env), make_engine(url), engine, get_session, run_migrations, init_db, get_rng
app/models.py          SQLModel tables: Puzzle, Card, Event, GameState, LifeUse
app/schemas.py         request/response models
app/words.py           tiered word lists
app/games/             base.py (Game protocol), __init__.py (GAMES registry), one file per game
app/engine/            signals.py, difficulty.py, interest.py, picker.py, streaks.py, lives.py, elo.py (stretch)
app/services.py        serve_cards, apply_move, end_card, react
app/routes/            feed.py, cards.py, games.py, stats.py, lives.py
data/words/            tier1-3, allowed, blocklist .txt
scripts/               build_wordlists.py, seed_demo.py, migrate.py (migrates a hosted database)
tests/                 conftest.py + test_*.py
```

## Rules
- Game logic and the engine are plain Python modules with no web code. Pure engine functions
  take plain values, not database rows.
- Services depend on the `Game` protocol, an injected session and an injected rng, not on
  concrete games or a global database.
- SQLModel only: no raw `sqlite3`, no SQLite-only SQL. Timestamps in UTC.
- Word lists: `app/words.py` reads `data/words/*.txt`, which `scripts/build_wordlists.py` generates (see
  `data/words/README`); don't hand-edit them except `blocklist.txt`.
- Routes are thin: parse, call a service in `app/services.py`, return a schema, map domain errors to HTTP codes.
  Services never raise `HTTPException`.
- Never put a puzzle's `solution` or `answer_key` in any response schema.
- Database address comes from `DATABASE_URL` (default `sqlite:///./puzzle_feed.db`; on Vercel a missing one is an
  error). Never print or log it.
- Postgres always uses pg8000, no connection pool, and TLS with the certificate and hostname verified, except on
  localhost. `sslmode` in a URL is ignored. Never turn verification off to get past an error: fix the roots in `certs/`.

## Tests
- Fixtures in `tests/conftest.py`: `client` (TestClient with `get_session` and `get_rng`
  overridden; rng is `random.Random(42)`) and `session`. Both run on `engine`: in-memory SQLite
  (`sqlite://`, StaticPool), so tests never create a `.db` file (check with `ls *.db`), and Postgres as well when
  `TEST_POSTGRES_URL` is set. Race tests need several connections: use `shared_engine`.
- Fixtures build the in-memory DB through the migrations (`init_db`), not `create_all`. The drift test in
  `tests/test_migrations.py` fails if a model changes without a migration.
- `TEST_POSTGRES_URL` is set in CI only; locally the Postgres migration tests skip. Those tests drop every table, so
  never point it at a real database.
- The app lifespan uses `db.engine`; the fixtures patch it to the test one.
- TDD loop: write the test, run it and see it fail for the right reason, implement, run it
  green, then the full suite, then commit. Output must be warning-free.

## Schema changes
1. Change the model in `app/models.py`.
2. `uv run alembic revision --autogenerate --rev-id 000N -m "what changed"`.
3. Read and fix the generated file (autogenerate misses renames and data moves), run the tests.
4. Commit the model and the migration together.

A migration that adds a table must also enable row-level security on it on Postgres, as 0004 does (a test checks):
Supabase can serve `public` tables over its Data API, and `puzzle.solution` must never leave the server.

Never edit a migration that is already on main; add a new one. Locally, startup applies migrations (`init_db`). The
hosted app never does: for hosted changes, run the migration before merging, with `DATABASE_URL` set to the session
pooler (port 5432): `uv run python -m scripts.migrate`. It must also work with the code already live. An old local DB made before migrations is renamed to `puzzle_feed.db.bak-<time>` once; a
non-SQLite database in that state raises instead.

## Conventions added by later tasks
- Every game implements the `Game` protocol in `app/games/base.py` and registers in `GAMES`
  (`app/games/__init__.py`).
- Game modules are pure: no FastAPI or SQLModel imports.
- Answers live only in `solution` (and `answer_key`): never in `public`, nor in `progress`/`feedback` before the end.
- Answers leave only when earned: `/end` (reasons `completed`, `gave_up`) always reveals. Scrolling past a card is
  `POST /cards/{id}/pass`: it logs a `pass` event once, never ends the card (it stays playable) and is ignored once
  the card is over. Like/Less undo (`DELETE`) appends `unlike` /
  `undo_show_less` events (the log is append-only), and Like and Less exclude each other.
- Engine v1: an end event's `type` is its signal (`solve` | `fail` | `gave_up`). Levels move only on `/end`;
  a give up with no valid move (`card.started` False) leaves the level alone; `/end` and `/pass` take no
  `started` (the server knows). Each game owns its fast-solve rule (`Game.is_fast_solve(elapsed_ms, stats)`,
  stats = its `solve_stats`).
  Interest is recomputed from the newest 30 card rows (`services.interest_scores`) on every write that changes an
  outcome or reaction and before each feed pick; `GameState.interest` is only a cache of it.
- Streaks (Task 11a): the solving move (`apply_move`) records the solve on the card's `local_date`
  (`engine/streaks.py`); `serve_cards` fills the feed's streak slot as the picker's `forced`; Games-tab cards
  (`GET /games/{game}/puzzle`, source `games_tab`) never use slots. `GameState.started` is still set but no response uses it.
- Lives (3 a day, `engine/lives.py`; docs/engine.md "Lives"): a life move is `POST /cards/{id}/move` with
  `life: true`; `MoveOut.lives_left` is after the move; `GET /lives?local_date=` -> `{max, used, left}`. Services
  check lives (`No lives left today`), call the game's pure `use_life`, and on success insert a `LifeUse` row and
  bump `progress.lives_used` in the move's transaction (a use_life error spends nothing). Games keep progress keys
  they don't own (`{**progress, ...}`). A game paused on "keep going?" says so with `awaiting_life(progress)` and
  takes `DECLINE_MOVE`; services decline it when no life is left today (after the move that pauses it, or on any
  later move), and `/end` gave_up declines first (signal `fail`). `LifeUse` rows take the day's next `slot`; the
  unique (local_date, slot) is the double-spend guard (IntegrityError = no life). `end_card`: a solve with
  `lives_used` is never fast. Lives are generic: a new game adds `life_kind`, `use_life` and `awaiting_life`, no services edits.
