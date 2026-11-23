# Build log

Finished tasks, newest last. One entry per task: branch, commit, tests, how it works.

- [x] Task 1: Repo, both apps, one dev command, agent instructions · `chore/scaffold` · commit 0023e55 · tests: 2 passing (1 api, 1 web)
  How it works: The browser only ever talks to localhost:3000. Next.js rewrites `/api/:path*` to the
  FastAPI app on localhost:8000, so there is no CORS setup. `npm run dev` at the repo root uses
  `concurrently` to start `next dev` and `uvicorn --reload` together. The API creates its SQLite tables
  on startup through FastAPI's lifespan, and tests swap in an in-memory database and a seeded
  `Random(42)` through dependency overrides.
