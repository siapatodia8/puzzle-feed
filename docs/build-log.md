# Build log

Finished tasks, newest last. One entry per task: branch, commit, tests, how it works.

- [x] Task 1: Repo, both apps, one dev command, agent instructions · `chore/scaffold` · commit 0023e55 · merged via PR #1 · tests: 2 passing (1 api, 1 web)
  How it works: The browser only ever talks to localhost:3000. Next.js rewrites `/api/:path*` to the
  FastAPI app on localhost:8000, so there is no CORS setup. `npm run dev` at the repo root uses
  `concurrently` to start `next dev` and `uvicorn --reload` together. The API creates its SQLite tables
  on startup through FastAPI's lifespan, and tests swap in an in-memory database and a seeded
  `Random(42)` through dependency overrides.

- [x] Task 2: Word lists · `feat/word-lists` · tests: 8 passing (words)
  How it works: SCOWL sizes are commonness ranks, so the tiers are just size buckets (tier1 = 10+20,
  tier2 = 35, tier3 = 40+50) and each word is kept only in its lowest bucket. `allowed.txt` holds every
  word up to size 70, so any answer is also a valid guess. `scripts/build_wordlists.py` filters to 3-6
  letter American words and drops `blocklist.txt`; `app/words.py` loads the files once and serves them.
