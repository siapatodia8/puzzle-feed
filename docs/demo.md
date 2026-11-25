# Demo runbook (Monday, from the laptop)

About 5 minutes, live, on a seeded database. `npm run demo` wipes and rebuilds `api/demo.db` with about 6 months
of history (through the real engine) and starts the app on it. Your own `api/puzzle_feed.db` is never touched.
Seed: `api/scripts/seed_demo.py`; design: docs/superpowers/specs/2026-11-25-demo-seed-design.md.

## What the seed leaves you
| Game | Streak | Level | Set up for |
|---|---|---|---|
| Word ladder | 21 days, live | 6 | the favorite: first in the feed, most cards, Liked lately |
| Mini sudoku | 7 days, live (best 15) | 3 (4×4), one fast solve already counted | **Level up**: one fast 4×4 solve → 6×6 |
| Word guess | 0 (best 12, last solve 3 days ago) | 4 | **Level down**: one guess + Give up |

Nothing is played today: 3 hearts, "0 of 2 streaks kept", and the feed opens with Word ladder then Mini sudoku.
Stats: about 285 solved, ~82% win rate, a full 6-month calendar with a few empty days.

## The night before
1. Run `npm run demo` and do the whole script once. Rehearse the 4×4 sudoku until it is under 45 seconds with at
   most 1 mistake: tap a cell, then a digit, and wait for the digit to show before the next tap (a tap during a
   save is dropped).
2. Record a 2-minute run-through as a backup (macOS: Cmd-Shift-5).
3. Ctrl-C. Rehearsing used up today's demo moments (sudoku is now level 4 and solved today), so never present on a
   rehearsed database: the day's `npm run demo` rebuilds it.

## Pre-flight (on the day, 10 minutes before)
1. Close any other dev server (ports 3000 and 8000 must be free). `npm run dev` from another chat counts.
2. Run `npm run demo` **on the day**. The history is relative to the day the seed runs, so a database
   seeded the night before shows every streak as broken.
3. Open http://localhost:3000 **once**, then don't refresh and don't leave For you until the demo starts. Each
   time the For you page loads (a refresh, or coming back from Games or Stats) it serves the next feed cards, and a
   streak game counts as "served" even if you never scrolled to it, so the feed no longer opens with ladder then
   sudoku. Want Games and Stats warm (the first visit compiles for a few seconds)? Open
   http://localhost:3000/games and /stats in a **second** browser tab, then close it. Slipped? Ctrl-C, then
   `npm run demo` again (about 10 seconds).
4. Browser full screen, zoom 100%, notifications off (macOS Focus). Close other tabs.
5. Don't play anything before the demo: no practice solves on this database.

## The script
**0. One line (before touching anything).** "Nybblets is a TikTok-style feed of small puzzles. You scroll one at a
time, and the feed learns from how you play: more of what you like, harder when you're fast, easier when you
struggle."

**1. Streaks open the day (feed, card 1: Word ladder).**
- Point at the 🔥 21 on the card and the sidebar: 3 hearts, "0 of 2 streaks kept", longest streak 21.
- Say: "The first cards of the day are the games you have streaks in, longest first, so the feed protects your
  streaks before it shows you anything new."
- Optional: solve it (par 6) and watch "1 of 2 streaks kept" and the streak tick to 22. Or just scroll on.

**2. Level up (card 2: Mini sudoku, 4×4).**
- Solve it fast. The result shows **Solved · 0:xx · No mistakes · ↑ Level up**, and the sidebar says
  "All streaks kept" if you solved the ladder.
- Say: "Two fast solves in a row move a game up a level. I solved one yesterday, so this one levels it up. Level 4
  is a 6×6 grid." Open Games → Mini sudoku → Play to show the 6×6 board, then ← All games.

**3. Level down (Games → Word guess → Play).**
- Type one word (e.g. CRANE), then press **Give up**. The result shows the word, **Gave up · ↓ Level down**.
- Say: "Struggle and it eases off. A Give up after a real try costs a level; a Give up before any move doesn't,
  because you didn't actually try." Back on Games, Word guess now shows Level 3.

**4. It learns what you like (feed).**
- Back to For you and scroll a few cards: mostly Word ladder, some sudoku, a little Word guess.
- Say: "Every card earns points: solve +1, scroll past untouched −1, Like +3, Less −3. Recent cards count more.
  The next game is picked by those scores, but 20% of the time it explores at random, so a game you've gone off can
  still win you back." Tap **Like** on a card while you say "+3".

**5. Stats tab.**
- Summary line (puzzles solved, win rate, best streak), the per-game table (level, Easy/Medium/Hard bar, streak:
  Word guess 0 with best 12), and the calendar: 6 months | Full year, All or one game; darker = more games solved
  that day.
- Say: "Everything here is computed from the play history on the server, so it can't drift from what you did."

**6. Close (sidebar).** Lives: "3 a day, shared by all games. A life buys an undo in Word ladder, a cell in
Sudoku, one more row in Word guess. A solve that used a life never counts as fast."

## The engine in 30 seconds (for questions)
- **Which game next:** points per card → interest per game (last 30 cards, ×0.9 per card back) → weighted random
  pick, 20% exploration, never three of one game in a row, streak slots first. docs/engine.md sections 1–3.
- **How hard:** levels 1–10 per game; two fast solves in a row → +1; a fail or a Give up after a valid move → −1.
  Each game defines "fast" (Word guess: < 60 s and ≤ 4 guesses; ladder: < 60 s and ≤ par + 1; 4×4 sudoku: < 45 s,
  ≤ 1 mistake). docs/engine.md section 4.
- **Where the answers are:** only on the server until the puzzle is over; the browser never decides anything.
- **What's next:** tune the knobs with a player simulator, an Elo-style skill rating per game, a bandit picker.
  docs/engine.md section 6.

## If something goes wrong
| Problem | Fix |
|---|---|
| Feed doesn't open with ladder then sudoku | You refreshed or opened the page twice. Ctrl-C, `npm run demo`, open once. Or use Games → Mini sudoku for step 2. |
| Sudoku solved but no "Level up" | It wasn't fast (over 45 s, or 2+ mistakes); the count reset. Say what the rule is, then rerun `npm run demo` if you want it again. |
| Port in use / app won't start | Another dev server is running. Stop it (Ctrl-C in its terminal), then `npm run demo`. |
| Anything else | Switch to the backup recording. |

## Why not hosted
Presenting from the laptop. A hosted copy would need the API on its own server (Render, Railway or Fly) plus
Postgres, because SQLite doesn't persist on Vercel. And with no accounts, everyone opening the link would share
one player.
