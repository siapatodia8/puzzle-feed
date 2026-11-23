# Puzzle feed: design

Relay internal hackathon project · Sia · drafted 2026-11-23

## 1. What this is and why

A TikTok-style feed of puzzle games: you scroll through games one at a time, and the feed learns from how you play. It shows more of the games you like, and it makes a game harder when you solve it quickly and easier when you give up.

It is built for Relay's internal hackathon, which is a fun, low-pressure day to build a personal project. Success means two things:

1. The feed visibly works: you can scroll through games, and you can see it adapting to you.
2. Sia comes away understanding the parts she built from the ground up: the backend, the game algorithms and the learning engine. Code she scaffolded without understanding counts as a miss.

Sia is the main and only user.

## 2. Goals, non-goals, anti-goals

**Goals**
- A scrolling feed of three puzzle games, each generated on demand at 10 difficulty levels.
- A learning engine that adapts both *which* game you see and *how hard* it is.
- Per-game daily streaks.
- Three tabs: For you (the feed), Games (pick a game directly), Stats (LeetCode-style progress).
- A real backend (FastAPI + SQLite) that owns the puzzles, the answers, the event log and the engine.
- A **laptop** web app, laid out like TikTok's desktop site. This is the hackathon version.

**Non-goals (for this version)**
- The phone version. Phone is the final product, but it comes after the hackathon (see 5.5). The backend and game logic are shared, so only the layout and input change later.
- Accounts, login or multiple users.
- Deploying to the internet. It runs locally for the demo.
- Multiplayer, leaderboards or sharing.
- More than three games before the core works. Chess puzzles and Mastermind come after.

**Anti-goals (would make it a failure even if it works)**
- Leaning on generated code Sia can't explain, especially in the backend and the engine.
- Copying Wordle's look (green/yellow tiles, its name). The NYT has sent takedowns over exact copies.
- A feed that feels like a menu. Moving to the next game must stay instant and be the main way to move.

## 3. Constraints

- One person, one hackathon day. Setup and plumbing can be done beforehand (see section 10).
- Stack: Next.js (App Router, React + TypeScript) frontend; Python + FastAPI backend; SQLite database.
- Laptop first: physical keyboard, mouse or trackpad. Games are played by clicking and typing. Vertical scrolling belongs to the feed.
- Open-source code may only be used under permissive licenses (MIT, BSD). Avoid GPL code (for example the Lichess `chessground` board, if chess is added later).

## 4. Approaches considered

### Where the logic lives

| Approach | Trade-off | Decision |
|---|---|---|
| 1. Browser only (state in browser storage) | Fastest and simplest; data lost on cache clear; little backend learning | Not chosen |
| 2. FastAPI backend + SQLite, server picks the next card | ~2 extra hours; real backend practice; testable engine; stats from SQL | **Chosen** |
| 3. Hand-written adaptive math (Elo, explore/exploit) | Deepest learning; risk of tuning rabbit holes; little data from one player | **Chosen, layered on 2**: simple rules first, Elo as version 2 |

### How games are chosen

| Approach | Trade-off | Decision |
|---|---|---|
| TikTok feed only | Novel; engine learns taste and difficulty; but the algorithm can kill your streaks by showing a game less | Not chosen alone |
| LeetCode-style library only | Streaks are natural; engine learns little about taste; very common | Not chosen alone |
| Hybrid: feed as home, plus Games and Stats tabs | Both benefits; small extra cost since a stats page was planned anyway | **Chosen** |

### Frontend framework

| Approach | Trade-off | Decision |
|---|---|---|
| React + Vite (single-page app) | Fewer concepts, one rendering model; routing added by hand | Not chosen |
| Next.js (App Router) | Sia uses it daily at work; built-in routes and a shared layout fit the three tabs; rewrites replace CORS setup; risk of logic drifting into API routes, ruled out in 9.1 | **Chosen** |

## 5. Screens and interactions

### 5.1 Laptop layout (hackathon scope), modeled on TikTok's desktop site
- **Left sidebar:** the three tabs (For you, Games, Stats), with today's streaks listed at the bottom.
- **Center:** the current game card, sized for a laptop.
- **Beside the card (right):** a column of visible buttons: Like · Give up · Stats (shows the current level) · Less ("Show less of this").
- **Far right:** up and down arrow buttons. The scroll wheel, trackpad and the up/down arrow keys also move between cards (CSS scroll-snap).
- Typing goes to the game on screen (letters, Enter, Backspace for the word games; digits for Sudoku). Arrow keys move between cards only when the game isn't using them.

### 5.2 For you (the feed)
- One game card at a time. Header: game name and that game's streak. Level is **not** shown on the card.
- The client keeps the next 2 cards loaded so moving to the next card never waits on the server.
- No timer is shown while you play. Time is measured in the background (Claude's call).
- When a puzzle ends, the card shows a short result (time, guesses or steps, and a "level up" or "level down" note if the level changed), then waits for you to move on. It does not advance by itself (Claude's call).
- "Like" is one per game per card; pressing it again does nothing (Claude's call).

### 5.3 Games tab
- A card per game: name, short description, streak, and a Play button that opens a puzzle at your current level.
- A game you've never started shows "Play once to start a streak".

### 5.4 Stats tab (LeetCode-style)
- Totals: puzzles solved, win rate, best streak.
- A table per game: current level, and solved counts by difficulty. Easy = levels 1–3, Medium = 4–7, Hard = 8–10.
- "Why you see what you see": each game's interest points in plain words (for example "Word guess: liked 4 times", "Mini sudoku: skipped 3 times").

### 5.5 Phone version (future, not in hackathon scope)
- One game fills the screen; vertical swipe moves to the next card.
- The four actions move behind a **long press**, like TikTok: hold anywhere outside the game board, including the header, to open a menu with Like · Give up · Stats · Show less. Holding a board cell or key never opens it.
- Needs an on-screen keyboard for the word games, and serving the app over the local network for testing. Moves the database from SQLite to Supabase so the same data shows on laptop and phone.
- To make this easy later, build the laptop input with pointer events (which treat mouse and touch the same way) and keep game logic separate from layout.

## 6. The games

All puzzles are generated on the server. **Answers never leave the server**: the client sends moves and the server returns feedback.

### 6.1 Word guess (Wordle-style, own name and look)
- Guess a hidden word. Feedback per letter: right letter in the right spot, right letter in the wrong spot, not in the word.
- Scoring uses the two-pass method so repeated letters are handled correctly: mark exact matches first, then give "wrong spot" only while that letter still has unused copies in the answer. Unit-tested.
- Answers come from a frequency-tiered list (common words only at low levels). Valid guesses come from a larger list.
- **Level dials:** word length (4 → 6), how common the answer is (tier), guesses allowed (7 → 5).

### 6.2 Word ladder
- Get from a start word to a target word by changing one letter at a time. Every step must be a real word.
- The server builds a graph of words that differ by one letter, once at startup, by grouping words under wildcard patterns ("c_ld" → cold, cord…). The graph uses common words only, so paths don't run through obscure words.
- Puzzle generation: pick a start word, run BFS, pick a target at the distance the level asks for. The shortest distance is "par".
- **Level dials:** word length (3 → 5), path length (3 → 7), word commonness.
- Input: the player types each next word (Claude's call). The server checks it's a real word that differs by exactly one letter.

### 6.3 Mini Sudoku
- 4×4 grids (2×2 boxes) and 6×6 grids (2×3 boxes).
- Generator (written in Python, not a library): fill a full valid grid by backtracking, then remove numbers one at a time. After each removal, a solver counts solutions (stopping at 2) to make sure the puzzle still has exactly one answer. If it can't reach the target number of givens, retry with a new grid.
- **Level dials:** levels 1–3 are 4×4 with 10 / 8 / 6 givens; levels 4–10 are 6×6 with 24 / 21 / 18 / 16 / 14 / 12 / 10 givens. Starting values, tune as needed.
- Mistakes: an entry that clashes with its row, column or box is highlighted right away and counted as a mistake (Claude's call).

### 6.4 Later, if time allows
- **Chess puzzles:** sample a few thousand puzzles from the Lichess puzzle database (public domain) across ratings into SQLite. Use chess.js (BSD) and chessboard.js (MIT), click-to-move (not drag). Each puzzle has its own rating, which suits Elo.
- **Mastermind:** reuses the word-guess feedback logic with colors.

## 7. The learning engine

### 7.1 Signals: what leaving a card means
The client reports how a card ended. The **server** classifies it, so all the rules live in one place (Python).

- **Started** = the player made a first input (typed a letter, entered a cell).
- **Cutoff** = 12 seconds (one constant, tunable).

| How the card ended | Classified as | Interest points | Difficulty |
|---|---|---|---|
| Solved | solve | +1 | see 7.2 |
| Failed (out of guesses) or the "Give up" button | fail | 0 | counts as a fail |
| Moved to the next card, not started (any time) | skip | −1 | no change |
| Moved to the next card, started, before the cutoff | weak skip | −0.5 | no change |
| Moved to the next card, started, after the cutoff | gave up | 0 | counts as a fail |
| "Like" button | like | +3 | — |
| "Less" button ("Show less of this") | show less | −3 | — |

"Not started, moved on after the cutoff" is treated as a skip (Claude's call; it wasn't in the original rules).

### 7.2 Difficulty, version 1 (rules)
- Each game has a level from 1 to 10. Every game starts at level 1.
- **Fast solve** = solved under the game's target time with few mistakes. Starting values:
  - Word guess: under 60 s and 4 or fewer guesses.
  - Word ladder: under 60 s, at most par + 1 steps, at most 2 invalid words.
  - Mini Sudoku: under 45 s (4×4) or 150 s (6×6), at most 1 mistake.
- Two fast solves in a row → level +1. A slow solve → no change. A fail → level −1. Levels never go below 1 or above 10.

### 7.3 Difficulty, version 2 (Elo)
- Each game has a player rating. Each level has a fixed rating.
- Each attempt is a match between player and puzzle: a fast solve is a win, a slow solve is half a win, a fail is a loss. Update the player rating with the standard Elo formula.
- The next puzzle's level is the one whose rating is closest to the player's.
- Version 1 must work end to end before version 2 is started.

### 7.4 Choosing the next game
- Each game keeps an interest score (the sum of points from 7.1, starting at 0).
- **Explore:** 20% of the time, pick a game at random.
- **Exploit:** otherwise, pick at random weighted toward higher scores (for example weight = max(score, 0) + 1).
- **Guardrails:**
  - Never the same game three times in a row.
  - Every game with an active streak that hasn't been solved today appears at least once in the first 3 cards of the day (Claude's call on the "at least one slot a day" rule).
- Puzzles from the Games tab feed the same signals and levels, but they don't count toward the "three in a row" rule.

## 8. Streaks
- Each game has its own daily streak.
- A day counts when at least one puzzle of that game is **solved** that day. Giving up doesn't count.
- A game that has never been started has no streak.
- "Today" is the player's local date, sent by the client with each event (Claude's call).
- Streak freezes are a stretch goal.

## 9. Architecture

### 9.1 Shape
- `web/`: Next.js (App Router) + TypeScript, used as the frontend only. The three tabs are routes that share one layout (the sidebar). The feed and game screens are client components ("use client"). No game or engine logic goes in Next.js API routes or server actions: FastAPI owns all of it. Next.js rewrites forward /api/* to FastAPI, so no CORS setup is needed. The feed uses CSS scroll-snap and an IntersectionObserver to know which card is on screen.
- `api/`: FastAPI + SQLite. Game logic and the engine are plain Python modules, unit-tested with pytest, with no web code mixed in. Database access goes through SQLModel (not raw sqlite3). The database address comes from a DATABASE_URL environment variable, timestamps are stored in UTC, and no SQLite-only SQL is used. That keeps a later move to Supabase (Postgres) to a connection-string change.
- One command starts both for development.

### 9.2 API sketch (the builder may rename)
- `GET /feed/next?count=2` → the next cards: card id, game, level, puzzle data without the answer.
- `GET /games/{game}/puzzle` → a puzzle at your current level, for the Games tab.
- `POST /cards/{card_id}/move` → submit a guess, ladder step or Sudoku entry; returns feedback and whether it's solved.
- `POST /cards/{card_id}/end` → how the card ended (solved / failed / gave up / moved on), time spent, started yes/no, local date. The server classifies it (7.1) and updates the engine.
- `POST /cards/{card_id}/like` and `/show-less`.
- `GET /games` → games with streaks, for the Games tab.
- `GET /stats` → everything for the Stats tab.

### 9.3 Data model
- `puzzles`: id, game, level, payload (JSON), solution (JSON), created_at.
- `cards`: id, puzzle_id, source (feed or games tab), shown_at.
- `events`: id, card_id, game, type, elapsed_ms, mistakes, local_date, created_at. **Every action is one row; stats are calculated from this log.**
- `game_state`: game (key), level, fast_solves_in_a_row, interest, rating (for version 2), streak_days, streak_last_date, started.
- Word-guess answers already served are not repeated.

## 10. Plan for the day

### Before the day (setup and plumbing)
- GitHub repo on the personal account (siapatodia8).
- Both apps created and connected: Next.js rewrites forwarding /api/* to FastAPI, one test endpoint, one command to start both.
- Word lists downloaded and filtered into frequency tiers.
- Frontend mockups designed.
- Optional: chess puzzle sample imported, for later.

### On the day (the parts to learn from)
Build order, with a cut line:
1. Feed shell with one placeholder card type, plus the `end` event round trip.
2. Word guess (game logic and its screen).
3. Word ladder.
4. Engine version 1: signals, levels, interest, feed choice.
5. Mini Sudoku.
6. Streaks, Games tab, Stats tab.
7. *Cut line.* Then: Elo (version 2), chess puzzles, Mastermind, streak freezes.

If the day runs short, two games plus the engine still show everything.

## 11. Calls Claude made (check these)
- Start level 1 for every game; the level dial tables in section 6.
- "Fast solve" thresholds in 7.2.
- Cutoff of 12 seconds; "not started, moved on after the cutoff" counts as a skip.
- Arrow keys move between cards only when the game on screen isn't using them.
- Word ladder: the player types each next word.
- Mini Sudoku: clashing entries are shown right away and count as mistakes.
- Streak slot rule: unsolved streak games appear in the first 3 cards of the day.
- Easy/Medium/Hard on the Stats tab = levels 1–3 / 4–7 / 8–10.
- Explore rate 20%; interest weight = max(score, 0) + 1.
- The server, not the client, classifies how a card ended.
- No visible timer during play; a short result screen after each puzzle; no auto-advance.

## 12. Left to the builder
- Exact visual design (Sia's mockups), colors and animations.
- Library choices inside each app beyond those fixed in 9.1.
- Exact word lists and tier cut-offs.
- File and module layout beyond `web/` and `api/`.

## 13. References
- Prior art: Hoora, Nanogram, Reel Games (TikTok-style arcade feeds); Puzzmo, NYT Games, LinkedIn Games (daily puzzle hubs with per-game streaks).
- Lichess puzzle database (public domain) and its Glicko-2 puzzle ratings: model for version 2.
- `sudoku-gen`, `poople` (MIT): reference implementations if stuck.
- Simon Tatham's Portable Puzzle Collection (MIT): source for more games later.
