# Demo seed and demo script (design)

Date: 2026-11-25 · Size: small change · Status: draft, waiting for Sia

## Why
Sia presents Nybblets live from her laptop on Monday (2026-11-30). A fresh database has no history, so Stats,
the calendar, streaks and levels look empty, and the engine (the main part) is hard to show. The demo needs a
database that already tells a story, and a script that shows the engine adapting in a few minutes.

## Goals
- One command gives a fresh, lived-in demo database and starts the app.
- Stats tab, activity calendar, streak flames, levels and difficulty bars all look real and agree.
- The state is set up so each engine rule can be shown live in about one card: level up, level down,
  streak slots, interest.
- A written runbook: pre-flight checklist, click-by-click script with what to say, recovery steps.

## Non-goals
- Hosting (Sia presents from her laptop; no shared link). No user accounts.
- New screens or an engine panel (option A was considered and not picked).
- Fixes from docs/backlog.md.

## Anti-goals
- Touching Sia's own `api/puzzle_feed.db`.
- Seed data the engine couldn't have produced (a streak that disagrees with the calendar, a level with no history).

## Approaches considered
- **A. Engine panel:** a demo-only panel showing interest, pick chances, levels and the last cards' points live.
  Most visible, about a day of work. Not picked.
- **B. Seed and script (picked):** no new UI. The seed puts the app one move away from each engine moment; the
  runbook tells Sia what to click and say. Cheapest; interest is narrated rather than seen.
- **C. Simulator chart:** offline proof the feed learns. Not live; more work. Not picked.

How to seed: playing puzzles through the real services (`serve_game_card`, `apply_move` with the known solution,
`end_card`, `pass_card`, `react`) on past `local_date`s, rather than inserting rows by hand. That way levels,
streaks, events, interest and the calendar are produced by the engine itself and always agree.

## The design
**Commands** (repo root `package.json`):
- `npm run demo:seed`: deletes `api/demo.db` (only that file) and rebuilds it with the script.
- `npm run demo`: `demo:seed`, then the usual dev servers with `DATABASE_URL=sqlite:///./demo.db`.
  Reseeding on every start keeps the dates relative to today and undoes rehearsal plays.

**Script:** `api/scripts/seed_demo.py`, a function `seed(session, rng, today)` plus a `main()` that opens
`demo.db`. Deterministic (fixed rng seed). `*.db` is already gitignored.

**The story it leaves** (today = the day it runs; nothing played today):
| Game | Live streak | Best | Level | Set up to show |
|---|---|---|---|---|
| Word ladder | about 3 weeks, solved yesterday | same | mid (about 5–6) | the favorite: feed opens with it, it shows up most |
| Mini sudoku | about 1 week, solved yesterday | longer, earlier | 3 (4×4), one fast solve already counted | **level up**: one fast 4×4 solve → "Level up" → next sudoku is 6×6 |
| Word guess | 0 (last solve a few days ago) | about 12 | about 4 | **level down**: a guess then Give up → level −1; broken streak on Stats |

- About 5 months of history, mostly 2–5 cards a day, a few days off (gaps in the calendar), so the 6-month
  calendar view looks full and real.
- Mostly solves (win rate around 75–85%), some fails and give-ups, a few Likes on ladder cards, a few skips and a
  Less on Word guess, so the last 30 cards make Word ladder the clear favorite for the picker.
- Puzzles at a spread of levels, so the Stats difficulty bars show easy, medium and hard.
- Lives: none used today (3 hearts).

**Tests** (`api/tests/test_seed_demo.py`, in-memory DB, TDD): after `seed`, check the table above:
streak, best streak and level per game, sudoku `fast_in_a_row == 1` at level 3, no cards dated today,
calendar days inside the 6-month window, win rate in band, Word ladder has the highest interest.

**Runbook:** `docs/demo.md`. Pre-flight (stop other dev servers, `npm run demo`, browser zoom, close
notifications, a backup screen recording), then the script, about 5 minutes:
1. Open the feed: the first cards are the streak games (ladder, then sudoku). Say why.
2. Solve the Mini sudoku fast → "Level up" badge → scroll on; the next sudoku is 6×6.
3. Word guess: one guess, then Give up → level drops (Level popover shows it).
4. Like a card / scroll past a few: explain interest and the 20% exploration in one line each.
5. Stats tab: summary line, per-game table, calendar (6 mo | year), the broken Word guess streak.
6. Games tab: streak tiles; one line on lives (3 a day).
Plus "if something goes wrong" (rerun `npm run demo`; which card to skip to).

## Left to the builder
- Exact day counts, card mixes and elapsed times, as long as the tests' targets hold.
- How the script solves each game from its `solution` (one solving path per game, through `apply_move`).
- Wording of the runbook's talking points (Sia reviews it).

## Doc updates
STATUS.md (Decisions: demo seed, runbook), CLAUDE.md Commands (`npm run demo`), docs/build-log.md.
