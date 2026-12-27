# Puzzle feed

A hackathon laptop web app: a TikTok-style feed of puzzle games (Word guess, Word ladder,
Mini sudoku). You scroll one game at a time and the feed learns from how you play: more of what
you like, harder when you solve fast, easier when you give up. Next.js frontend in `web/`,
FastAPI + SQLModel + SQLite backend in `api/`.

## Start of every chat
1. Read STATUS.md. Continue from its "Next"; don't redo finished work.
2. Coordinating agent: also read docs/workflow.md (process, git, handoff).
3. Implementers: work from your task brief and the Interfaces in it. Never read the whole plan
   or spec; open only the sections your brief points to.

## Doc map
| File | For | Holds |
|---|---|---|
| CLAUDE.md | everyone | this file: constraints, commands |
| STATUS.md | coordinator | next step, in progress, decisions, blockers |
| docs/workflow.md | coordinator | process, models, git, CI, handoff |
| docs/build-log.md | rarely | finished tasks and how they work |
| api/CLAUDE.md | backend work | layout, fixtures, backend rules |
| web/CLAUDE.md | frontend work | layout, key handling, frontend rules |
| docs/design.md | frontend work | visual design tokens and screen states |
| docs/engine.md | engine and tuning work | points, interest, picker, streaks, levels, lives, stats in plain words; how to test them |
| docs/word-guess.md, docs/word-ladder.md, docs/mini-sudoku.md | game work | each game's rules, scoring, fast solve, levels |
| docs/superpowers/specs/2026-11-23-puzzle-feed-design.md | design questions | the spec |
| docs/superpowers/plans/2026-11-23-puzzle-feed.md | task details | the plan |
| docs/superpowers/specs/2026-11-24-fixed-card-size-design.md, plans/2026-11-24-fixed-card-size.md | card layout questions | fixed 380x600 card: spec and plan |
| docs/superpowers/specs/2026-11-24-pass-not-end-design.md, plans/2026-11-24-pass-not-end.md | leaving-a-card questions | scrolling past passes, never ends: spec and plan |
| docs/backlog.md | anyone with a spare moment | small follow-ups from the final review, by area |
| docs/demo.md | presenting | demo runbook: `npm run demo`, pre-flight, script, recovery |
| docs/deploy.md | hosting work | Vercel + Supabase: deploy, migrate, roll back, change the password, wake the database |

Agreed changes to the plan live under Decisions in STATUS.md and override the plan. When an engine or game rule
changes, update docs/engine.md or that game's doc in the same PR.

## Global constraints (bind everyone)
- Next.js is frontend only: no game or engine logic in API routes or server actions. FastAPI owns it.
- Answers never leave the server until a puzzle is over (solved, failed, gave up, or moved on).
- Open-source code under MIT/BSD-style licenses only. No GPL.
- Not Wordle's name or look: the game is "Word guess", with the app's own colors.
- Game ids: `word_guess`, `word_ladder`, `mini_sudoku`. Names: "Word guess", "Word ladder", "Mini sudoku".
- Levels 1-10 per game; every game starts at level 1.
- JSON field names are snake_case on both sides.
- TDD on every task: failing test, see it fail, code, see it pass, commit.
- SOLID where it fits: a new game is a registry entry plus a screen, no engine edits.

## Commands
- Dev (both apps): `npm run dev` -> http://localhost:3000
- Demo (fresh seeded `api/demo.db`): `npm run demo` (reseeds every start; docs/demo.md)
- API tests: `cd api && uv run pytest -v`
- Web tests: `npm --prefix web test`
- Install: `npm install` (repo root, for `npm run dev`), `cd api && uv sync`, `npm --prefix web ci`

## Config
- `DATABASE_URL`: database address, default `sqlite:///./puzzle_feed.db` (relative to `api/`).
- Ports: web 3000, api 8000. The browser only talks to :3000.
- `web/next.config.ts` rewrites `/api/:path*` to `http://localhost:8000/:path*`. No CORS setup.
- Hosted: `vercel.json` sends `/api/*` to FastAPI and the rest to Next.js. Merging to `main` deploys, even if CI fails;
  run database migrations before merging (docs/deploy.md).
- Python 3.13 via uv (`requires-python >=3.12`); Node 24.
