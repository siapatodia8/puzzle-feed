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

- [x] Task 6: Word ladder game logic · `feat/word-ladder-logic` · tests: 68 passing in api (20 new, word ladder)
  How it works: Words are linked when they differ by one letter, found with wildcard buckets (`c_ld` holds
  cold and cord). One graph per length covers every allowed word, so par (a BFS distance) is the true fewest
  steps any player can take. Start and target come from the level's tier words minus plurals and -ed forms;
  up to 50 random starts look for a target at exactly the level's distance, else the closest distance found.
  The stored solution path walks back down BFS distances from the target, preferring common words. Any allowed
  word one letter off the last word is a step (repeats allowed), one undo per game, and rejected words only
  return a message: nothing is saved or counted. `WordLadder` is registered in `GAMES`.
