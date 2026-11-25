# How the feed learns (engine v1)

One place for every rule that decides **what you see next** and **how hard it is**: points, interest, the
picker and levels. Written in plain words with examples, so it is easy to question and improve.
If you change a rule, change it here too. Code lives in `api/app/engine/` and in each game's module. Each game's own rules and levels: docs/word-guess.md,
docs/word-ladder.md, docs/mini-sudoku.md.

## The loop in one picture
```
you play a card ──► outcome (solve, fail, gave up, skip…) ──┬─► points ──► interest per game ──► picker: next game
                                                             └─► level for that game (only on a real end)
```
Two separate questions:
- **Which game next?** Interest (do you like it?) + some randomness.
- **How hard?** The game's level, 1–10 (are you good at it right now?).

## 1. Outcomes and points
Every card ends up with at most one outcome. A later, stronger outcome replaces an earlier one
(scroll past a card, come back and solve it: it counts as a solve, not a skip).

| Outcome | When | Points |
|---|---|---|
| solve | you solved it | +1 |
| fail | you ran out of guesses and didn't keep going with a life (Word guess) | 0 |
| gave up | you pressed Give up | 0 |
| skip | you scrolled past without making a valid move | −1 |
| weak skip | you scrolled past after making at least one valid move | −0.5 |
| like | Like is on for that card | +3 (on top of the outcome) |
| show less | Less is on for that card | −3 (on top of the outcome) |

Which outcome a card has, in order: its `/end` (solve / fail / gave up) → else a result the server already
recorded (solved or failed, but the page closed before `/end`) → else skip / weak skip if you scrolled past →
else nothing (0). Old cards ended as "moved_on" (before pass-not-end) count as a skip.

**Example.** A Word ladder card you liked and solved: 1 + 3 = **+4**. A Mini sudoku you scrolled past
untouched and marked Less: −1 − 3 = **−4**.

## 2. Interest: which games you like right now
Interest is **recency-weighted**: only the last **30 cards** (any game, feed and Games tab) count, and newer cards
count more. The newest card counts ×1, the one before ×0.9, then ×0.81, ×0.73 … (×0.9 per step back).

```
interest(game) = Σ over the last 30 cards of that game:  points(card) × 0.9^(how many cards ago)
```
It is recomputed from the card history every time the feed picks, so nothing has to be "undone".

**Example** (newest first): ladder solved (+1), guess skipped (−1), ladder liked + solved (+4), sudoku solved (+1).
- Word ladder: 1×1 + 4×0.81 = **4.24**
- Word guess: −1×0.9 = **−0.9**
- Mini sudoku: 1×0.729 = **0.73**

Why this shape: an all-time total never forgets (one game ends up flooding the feed), and a hard "last 20" window
makes scores jump when a card drops out. Decay is smooth, reacts within a few cards, and a game you haven't seen
in a while drifts back toward 0, so it gets another chance.

## 3. The picker: which game next
1. Streak slots come first. The first 3 feed cards of a day go to your longest live streaks that you haven't
   solved or been **served** in the feed today. If more streak games are left, one more comes every
   `STREAK_SPREAD_EVERY` = 2 feed cards after that (the 5th card, the 7th, the 9th …) until each has been served
   once that day. A streak game that would be a third in a row waits for the next card.
   "Served" means the server made the feed card, not that you saw it: the feed loads 2 cards ahead, so a
   prefetched card you never scrolled to still counts: for slots, in the interest window (it takes one of the
   last 30 places, with 0 points) and for the three-in-a-row rule.
   (Fix later: docs/backlog.md.)
2. Never the same game three times in a row in the feed.
3. 20% of the time: pick at random from the games left (exploration).
4. Otherwise pick at random, weighted by `max(interest, 0) + 1`.

**Example** with the interests above (ladder 4.24, guess −0.9, sudoku 0.73) and nothing ruled out:
weights 5.24, 1, 1.73 (total 7.97). Chance of each next card:
- Word ladder: 0.2 × 1/3 + 0.8 × 5.24/7.97 = **59%**
- Word guess: 0.2 × 1/3 + 0.8 × 1/7.97 = **17%**
- Mini sudoku: 0.2 × 1/3 + 0.8 × 1.73/7.97 = **24%**

Every game keeps at least ~7% (its share of the random 20%), so a game you dislike can still win you back.
Games-tab cards (you chose the game) skip the picker but still count toward interest.
They never use or fill a streak slot.

**Streak slot example.** Live streaks: Word ladder 7 days, Mini sudoku 4, Word guess 2; you already solved
Word guess today. Today's feed starts Word ladder, Mini sudoku, then the picker decides every card after that.

### Streaks
- A game's streak grows by one for each local day on which you **solve** at least one of its puzzles (feed or
  Games tab). A second solve the same day changes nothing; a fail or Give up never counts.
- Solve on the day right after your last solve: +1. Miss a day: the streak shows **0**, and your next solve
  starts again at 1.
- `best_streak` keeps your longest streak ever (0 = never solved).
- A solve counts on the card's own date (the day it was served). An older card solved after a newer day's solve
  changes nothing.

**Example.** Solve Word guess on Dec 1 (streak 1), twice on Dec 2 (2), skip Dec 3 (shows 0), solve on Dec 4 (1).
Best streak: 2.

### Stats tab
- **Puzzles solved** and **win rate** count the same way: solves and fails come from the card's recorded result
  (so a solve whose `/end` never landed still counts in both), and a give up from its `/end`.
  Win rate = solves ÷ (solves + fails + give-ups); 0 when none.
- The calendar's per-day streak is worked out from every solve date, while the game's streak (above) ignores an
  older card solved after a newer day's solve. So in that rare case the calendar can show a longer streak on a day
  than the game's streak had. Both agree whenever cards are solved on the day they were served.

## 4. Levels: how hard
Every game starts at level 1 and moves between 1 and 10. Levels change **only when a card ends** (solve, fail,
Give up), never on a scroll past.

| What happened | Level change |
|---|---|
| fast solve, and the previous solve was fast too | +1 (then the count starts again) |
| fast solve, first in a row | none yet (count = 1) |
| slow solve | none, count resets |
| fail, or Give up after at least one valid move | −1, count resets |
| Give up before any valid move | none (you didn't try; it still counts as "gave up" for interest) |
| scrolled past | none |

A **valid move** is one the server accepted (a word in the list, a number in a changeable cell, a life move that
went through). Typing, clicking or a rejected move doesn't count. The server decides from its own record of the
card (`Card.started`); the browser never says.

**What counts as fast** (each game owns its own rule, `is_fast_solve` in its module):
| Game | Fast solve |
|---|---|
| Word guess | under 60 s and 4 or fewer guesses |
| Word ladder | under 60 s and steps ≤ par + 1 |
| Mini sudoku | 4×4: under 45 s; 6×6: under 150 s; and at most 1 mistake |

Time is the total active time on the card, across visits. A solve that used a life is never fast (see Lives).

**Example.** Word guess at level 3: fast solve (count 1) → fast solve → **level 4** (count 0) → slow solve
(count 0) → Give up after two guesses → **level 3**.

### What each level means
| Level | Word guess (letters, word tier, guesses) | Word ladder (letters, par, word tier) | Mini sudoku (grid, starting numbers) |
|---|---|---|---|
| 1 | 4, common, 7 | 3, 3, common | 4×4, 10 |
| 2 | 4, common, 6 | 3, 4, common | 4×4, 8 |
| 3 | 5, common, 6 | 4, 4, common | 4×4, 6 |
| 4 | 5, tiers 1–2, 6 | 4, 5, common | 6×6, 24 |
| 5 | 5, tiers 1–3, 6 | 4, 5, tiers 1–2 | 6×6, 21 |
| 6 | 5, tiers 1–3, 5 | 4, 6, tiers 1–2 | 6×6, 18 |
| 7 | 6, common, 6 | 5, 5, common | 6×6, 16 |
| 8 | 6, tiers 1–2, 6 | 5, 6, common | 6×6, 14 |
| 9 | 6, tiers 1–3, 6 | 5, 6, tiers 1–2 | 6×6, 12 |
| 10 | 6, tiers 1–3, 5 | 5, 7, tiers 1–2 | 6×6, 10 |
Word tiers: 1 = everyday words … 3 = less common (SCOWL sizes, see `api/data/words/README`).
Word ladder start and target differ in every letter, so its par is never below the word length.

### Lives
- **3 lives a day** (`MAX_LIVES` in `api/app/engine/lives.py`), shared by all games. They come back at local
  midnight: a life is spent from the move's `local_date`, and lives left = 3 − that day's `LifeUse` rows. Each row
  takes the day's next `slot` (1–3); a unique (local_date, slot) means two racing requests can't both spend the
  last life, on any database.
- A life is spent on a card by a **life move** (`{"move": {...}, "life": true}`), never from the sidebar. Each game
  decides what it buys (`use_life` in its module, logged as `life_kind`):
  | Game | One life buys | Errors (nothing spent) |
  |---|---|---|
  | Word ladder | undo the last word (no free undo any more; every undo costs a life) | `Game over`, `Nothing to undo` |
  | Mini sudoku | the answer in the chosen cell (`{"row", "col"}`: empty, wrong or already right); the cell is then fixed like a given | `Game over`, `Not a cell`, `That number is fixed` |
  | Word guess | one more guess row, while playing or when out of guesses | `Game over` |
- A Mini sudoku hint on a cell that already held the answer still costs the life (the cell becomes hinted); the
  move's feedback carries `note`: "Your instincts were right on that one.", which the status line shows muted.
- Several lives may go on one card. With none left today a life move says `No lives left today` (checked first).
  A life move whose game rejects it spends nothing.
- **Word guess out of guesses:** the last wrong guess doesn't fail the card. With a life left the card waits:
  a life adds a row and play goes on; `{"decline": true}` fails it as usual. With no life left today it fails at
  once, as before lives, and so does a waiting card on any move once the day's last life is gone (spent on
  another card). **Give up** while it waits also declines first: it counts as a **fail** (level −1), not a give up.
  The answer stays secret while it waits (the card isn't over).
- **Engine:** a solve that used any life (`progress.lives_used` > 0) still counts as a solve for streaks, interest
  and Stats, but is **never fast**: for levels it is a slow solve (the fast count resets).

**Example.** Ladder at level 1, one fast solve so far (count 1). Next card: you step, spend a life to undo, then
solve at par in 40 s. It counts as a solve (streak +1), but not fast: count back to 0, level stays 1. Lives left: 2.

## 5. Where it lives in code
| Rule | File |
|---|---|
| points, outcome order, classify end/pass | `api/app/engine/signals.py` |
| level steps (two fast up, fail down) | `api/app/engine/difficulty.py` |
| what "fast" means per game | `is_fast_solve` in `api/app/games/<game>.py` |
| recency-weighted interest | `api/app/engine/interest.py` |
| the picker | `api/app/engine/picker.py` |
| streaks and streak slots | `api/app/engine/streaks.py` |
| wiring (end, pass, serve) | `api/app/services.py` |
| level tables | `LEVELS` in each `api/app/games/<game>.py` |
| lives a day; what a life buys | `api/app/engine/lives.py`; `use_life` in each game; spending in `services.apply_move` |

## 6. Known gaps and ideas to explore
- **Fixed knobs.** 30 cards, ×0.9, 20% random, +3/−3 for Like/Less were picked by judgement, not data.
- **Like/Less vs play.** One Like (+3) outweighs three solves. Is that right?
- **Fail scores 0, same as Give up.** Failing after trying hard may mean "I like it but it's too hard"; that's
  the level's job, but interest treats it as neutral.
- **Same thresholds for everyone.** "Fast" is a fixed time, not relative to your own usual time.
- **Levels are coarse.** One step per change; a much-too-easy game climbs slowly (2 fast solves per level).
- **Cold start.** A new player starts with all games at 0 interest and level 1 (fine for one player; revisit
  for many).
- **No per-player model of skill.** The spec's stretch idea: an Elo-style rating per game (`GameState.rating`
  exists, unused) to pick puzzle difficulty more finely than 10 levels.
- **A proper bandit.** Thompson sampling (each game has an "engage" probability; sample and pick the best)
  explores when unsure and exploits when confident, without a fixed 20%. Harder to explain.
- **Two cards of one game ending at the same instant** can lose one level update (rare with one player).
- **A Word guess card waiting for a life** that you scroll past and never come back to counts as a weak skip, not
  a fail (nothing ends it; any later move on a day with no lives fails it).

## 7. How to test and tune it
**Today's tests** (`api/tests/test_signals.py`, `test_difficulty.py`, `test_picker.py`, `test_interest.py`,
`test_engine_api.py`, `test_streaks.py`, `test_games_api.py`, and each game's fast-solve boundaries in `test_word_guess.py`, `test_word_ladder.py`,
`test_mini_sudoku.py`): exact cases for every rule, plus picker tests that sample many picks with a seeded random
generator.

**Ideas for checking changes with numbers.** None of these are built yet. Each one says what it checks, how to run
it, and what "pass" means. The targets (bands, thresholds) are first guesses: pick your own before running a test,
not after seeing the result.

### 7.1 Player simulator
- **What it checks:** does the feed learn what a player likes, and how fast? It is the base for 7.3 and 7.5, and
  the fair way to compare two versions of a rule.
- **How it works:** a script (e.g. `api/scripts/simulate_engine.py`) creates fake players and lets each play
  hundreds of cards through the real engine code (in-memory database, fixed random seeds). Each fake player has:
  - a taste per game: the chance they engage (solve or Like) rather than scroll past, e.g. ladder 80%, guess 50%,
    sudoku 10%;
  - a skill per game: the chance of a fast solve at each level, e.g. 90% at level 1 dropping to 10% at level 10.
- **How to run:** 20 seeds × 500 cards per player type, for the current rules and for the changed rules, using the
  same players and seeds for both.
- **Metrics and pass:**
  - *Taste match:* after the first 50 cards, the player's favorite game gets at least 50% of the feed, and their
    least favorite gets 5–15% (still some, thanks to exploration).
  - *Adaptation speed:* switch the player's favorite at card 250. Count the cards until the new favorite reaches
    50% of the last 30 cards. Pass: within 30 cards.
  - *Comparing two rule versions:* measure the engagement rate (cards solved or liked ÷ cards shown) for each seed
    under both versions. Take the difference per seed and its 95% confidence interval. The new version wins only
    if the whole interval is above 0. That means the improvement is bigger than random luck.

### 7.2 Is the picker fair? (chi-square test)
- **What it checks:** that the picker really picks games with the chances we think it does (section 3), with no
  hidden bias from a coding mistake.
- **How to run:** fix the inputs, e.g. interests ladder 4.24, guess −0.9, sudoku 0.73, and nothing excluded. Make
  10,000 picks with a seeded random generator and count each game.
- **Metric:** expected counts = 10,000 × each game's chance (5,930 / 1,670 / 2,400 in the example). The chi-square
  statistic adds up, for each game, (observed − expected)² ÷ expected. It is small when the counts are close to
  what we expect.
- **Pass:** with 3 games, the statistic must be under 9.21. That is the 1% cut-off: a fair picker lands above it
  only 1 time in 100. Also run it with a game excluded by the "no three in a row" rule: that game must get exactly 0.
- **In plain words:** it checks that the dice aren't loaded differently from what the rules say.

### 7.3 Where do levels settle? (staircase analysis)
- **What it checks:** that levels end up where the game feels right: hard enough to be interesting, easy enough to
  win most of the time.
- **Background:** the level rule is close to a "2-up / 1-down staircase", a classic method from psychology
  experiments. In the classic version (two successes in a row → harder, any miss → easier) the level settles where
  your success chance is about 71%, because P(success)² ≈ 0.5 balances the steps. Ours differs: a slow solve only
  resets the count and does not step down, so it settles at a harder level. Only a measurement tells where.
- **How to run:** with the simulator (7.1), one game and one fake player, play 2,000 cards and ignore the first
  200 (warm-up). Record the level and the outcome of each card.
- **Metrics:**
  - *Settled level:* the median level after warm-up.
  - *Solve rate at that level:* solved cards ÷ ended cards.
  - *Steadiness:* how much the level moves, as its standard deviation.
- **Pass:**
  - The solve rate is within the band you want (suggested 70–85%), and its 95% Wilson interval sits inside the
    band. A Wilson interval is the range the true rate very likely falls in; it gets narrower with more cards.
  - The level's standard deviation is at most 1.5 levels, so it doesn't bounce wildly.
  - The level isn't stuck at 1 or 10 for a typical player. If it is, the level table's range is wrong.

### 7.4 Real play logs
- **What it checks:** the same questions as 7.1–7.3, for you instead of fake players.
- **How to run:** a small script or SQL query over the `event` and `card` tables (types solve, fail, gave_up,
  pass, plus elapsed_ms and mistakes), grouped per game and per week.
- **Metrics per game:**
  - *solve rate* = solves ÷ (solves + fails + give-ups);
  - *fast-solve rate* = fast solves ÷ solves;
  - *skip rate* = cards passed and never ended ÷ cards shown;
  - *level over time*: average and range;
  - *median time per solve*.
- **Pass:**
  - The solve rate is in the target band (70–85%).
  - The skip rate is under 30% or falling.
  - No game sits at level 1 or level 10 for a whole week.
  - Judge only with at least 30 ended cards per game, and show Wilson intervals. With one player the numbers are
    small and noisy.

### 7.5 Feed variety
- **What it checks:** the feed has a favorite without becoming one game only, and it isn't so mixed that it
  ignores what you like.
- **How to run:** from the simulator or the real feed, slide a window of 30 feed cards and compute two numbers
  each time.
- **Metrics:**
  - *Entropy*, a standard "how mixed" score: −Σ share × log₂(share) over the games. With 3 games it ranges from
    0 bits (one game only) to 1.58 bits (perfectly even).
  - *Longest run* of one game in a row.
- **Pass:**
  - The longest run is never more than 2 (the rule guarantees it, so this is a bug check).
  - For a player with a clear favorite, entropy is 0.9–1.5 bits. For reference, shares 59/17/24 give 1.38 bits and
    80/10/10 give 0.92.
  - For a player who likes all games equally, entropy is close to 1.58.
  - Below 0.9 means the feed is too narrow. Staying at 1.58 for a player with a strong favorite means it isn't
    learning.
