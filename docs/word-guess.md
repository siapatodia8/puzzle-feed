# Word guess

Game id `word_guess`. Part of Nybblets. General rules (points, interest, the picker, how levels move) are in
[engine.md](engine.md); this page covers only this game.

## 1. What it is
You try to find a hidden word. After every guess the game colors each letter to say how close you are. There is no
timer pressure on the rules, but there is a guess limit: run out and the card is failed, unless you spend a life
on one more guess.

## 2. How to play
1. Type a real word of the right length (4, 5 or 6 letters, depending on level) and press Enter.
2. Each letter gets a mark: **hit** (right letter, right spot), **present** (in the word, wrong spot), **miss** (not in the word).
3. Use the marks to guess again, until you solve it or run out of guesses.

**Worked example** (the word is MOST, from the How to play card):
| Guess | Marks | Meaning |
|---|---|---|
| SAND | present, miss, miss, miss | S is in the word, but not first |
| MOPS | hit, hit, miss, present | M and O are placed; S still needs to move |
| MOST | hit, hit, hit, hit | solved in 3 guesses |

Repeated letters: marks are handed out like this. First every exact hit is marked. Then a letter is "present" only
if the answer still has an unused copy. So guessing MOOT for MOST gives hit, hit, miss, hit: the second O is a miss
because MOST has only one O.

## 3. Rules the server enforces
The guess is trimmed and lowercased first (` Most ` counts as `most`). Checks run in this order and the first
failure wins. A rejected guess is not counted, is not a mistake, and does not use up a guess.
| # | Check | Error message |
|---|---|---|
| 0 | Out of guesses, waiting for a life or a decline | `Out of guesses` |
| 1 | The card is already solved, or failed (all guesses used and declined) | `Game over` |
| 2 | Not only letters a-z | `Letters only` |
| 3 | Wrong length | `Use {length} letters` (e.g. `Use 5 letters`) |
| 4 | Uses a letter already ruled out | `{LETTER} is ruled out` (e.g. `A is ruled out`) |
| 5 | Not in the allowed word list | `Not in word list` |

- **Ruled out** means a letter that was marked miss in some earlier guess and never hit or present in any guess.
  Example: the answer is MOST, you guessed SAND. A, N and D are ruled out (S is not: it was present). Guessing BAND
  now says `A is ruled out`. The game checks letters left to right and reports the first one.
- **Valid guesses** are any word in the allowed list (about 21,000 words, 3-6 letters), not only common ones.
- **Repeats are allowed**: you may guess the same word twice (it counts as a guess). Note that a repeat would
  usually contain ruled-out letters anyway.
- **Mistakes**: none. A wrong word is normal play, so `mistake` is always false.
- **No undo**, no hints.
- **Guess limit** = `max_guesses` + `progress.extra_guesses` (one per life spent on the card).

**Lives** (3 a day, shared by all games; [engine.md](engine.md), Lives). A life move
(`{"move": {}, "life": true}`, `use_life`) adds one guess row (`extra_guesses` + 1), while playing or when out of
guesses. Errors: `No lives left today` (services, first), `Game over` (solved or failed). A rejected life spends nothing.

**Out of guesses.** When the last allowed guess is wrong, the move is scored as usual but does not fail the card:
`progress.out_of_guesses` becomes true and the card waits. Then only two moves work: a life move (clears
`out_of_guesses`, adds a row, play goes on) or `{"decline": true}` (the card fails, `failed: true`). With no life left
today the server declines at once, so the last guess fails the card in the same move, as before lives. A card already
waiting when the day's last life goes elsewhere fails on its next move (any move). Give up while waiting declines
first, so it ends as **Failed** (signal `fail`), not Gave up. A decline when
not waiting says `Nothing to decline` (or `Game over` once the card is over). The answer stays secret while waiting.
Progress: `{guesses, extra_guesses, out_of_guesses}` (old cards may have only `guesses`), plus `lives_used` once a
life was spent.

## 4. How a card ends
| Ending | What it is | Reveal |
|---|---|---|
| Solved | your guess equals the answer | answer shown when the card ends (`/end`) |
| Failed | you used the last guess without solving and declined a life (or had none left today) | same |
| Gave up | you press Give up (while waiting for a life it counts as Failed) | same |
| Scrolled past | you leave the card | nothing is revealed; the card stays playable if you come back |

The server records "solved" or "failed" at the moment of the move, even if the page closes before `/end`. The answer
(`{"answer": ...}`) is returned only by `/end`; until then the answer never leaves the server.
Outcomes and points: see [engine.md section 1](engine.md).

## 5. Fast solve
`is_fast_solve` in `api/app/games/word_guess.py`: time under `FAST_MS` (60,000 ms) **and** guesses at most
`FAST_MAX_GUESSES` (4). Time is the active time on the card across visits.
- Fast: solved in 3 guesses after 40 s. Also fast: 4 guesses after 59 s.
- Slow: solved in 3 guesses after 70 s (too slow). Slow: solved in 5 guesses after 20 s (too many guesses).
- Never fast: any solve that used a life (an extra guess), whatever the time.

Two fast solves in a row raise the level by one ([engine.md section 4](engine.md)).

## 6. Levels 1-10
The code is `LEVELS` = (length, max_tier, max_guesses). **Word tier**: words are bucketed by how common they are.
Tier 1 = everyday words, tier 2 = fairly common, tier 3 = less common. "Max tier 2" means tiers 1 and 2 together.
"Answer pool" is how many words can be the answer after removing plurals and -ed forms (section 7).
| Level | Letters | Word tiers | Guesses | Answer pool |
|---|---|---|---|---|
| 1 | 4 | 1 | 7 | 798 |
| 2 | 4 | 1 | 6 | 798 |
| 3 | 5 | 1 | 6 | 895 |
| 4 | 5 | 1-2 | 6 | 2,068 |
| 5 | 5 | 1-3 | 6 | 2,765 |
| 6 | 5 | 1-3 | 5 | 2,765 |
| 7 | 6 | 1 | 6 | 1,069 |
| 8 | 6 | 1-2 | 6 | 3,046 |
| 9 | 6 | 1-3 | 6 | 4,254 |
| 10 | 6 | 1-3 | 5 | 4,254 |

**What gets harder:** longer words, rarer words, and fewer guesses. Level 7 steps back to everyday words
because the word got longer (6 letters), then rarer words come back in 8-9.
Example answers (random picks from the pool): level 1 `deaf`, `salt`, `wood`; level 10 `barium`, `spiral`, `unpack`.

## 7. How puzzles are generated
- Take all words of the level's length from tiers 1..max_tier (lists built from SCOWL, American spelling, see
  `api/data/words/README`; a blocklist removes slurs and explicit words).
- Remove words that look like plurals or -ed forms (`is_inflected`): ends in -s (not -ss) and dropping the s (or -es)
  leaves an allowed word; or ends in -ed and dropping -ed or -d leaves an allowed word, including doubled letters
  (`planned` -> `plan`). So `cats`, `walked` and `planned` are never answers, but you may still guess them.
- Remove answers already used by earlier puzzles (`answer_key` = the answer word, stored on every puzzle). Pick one
  at random. If every word in the pool was used, the game reuses answers rather than fail.
- The player sees only `length` and `max_guesses`; the answer stays in `solution`.

## 8. Where it lives in code
| File | What |
|---|---|
| `api/app/games/word_guess.py` | `LEVELS`, `score_guess`, `answer_pool`, `ruled_out`, `WordGuess` (moves, errors, fast rule, reveal) |
| `api/app/words.py` | tier lists, allowed list, `is_inflected` |
| `api/data/words/` | `tier1-3.txt`, `allowed.txt`, `blocklist.txt` (`README` explains the build) |
| `api/tests/test_word_guess.py` | tests for all of the above |
| `web/lib/gameInfo.ts`, `web/components/games/WordGuessHowTo.tsx` | How to play text and the MOST example |

## 9. Known gaps and ideas to explore
**Agreed (STATUS "Later"):**
- The plural/-ed filter is a suffix guess with false positives: `feed` is skipped because `fee` is a word. Replace it
  with a real inflection source (a lemma list or SCOWL/ESDB part-of-speech data), compare which answers change, and
  update `test_is_inflected`'s feed case.
- A two-row variant (a pre-scored clue row, then you guess; fewer guesses = better) is planned as a new game.

**My suggestions (not agreed):**
- Levels 2 and 3 and 6 and 10 differ by only one knob, so the step feels uneven; consider tuning in smaller steps.
- Tier 3 words in levels 5, 6, 9, 10 include very obscure words (`macron`, `abbess`); a "familiar word" filter could help.
- "Fast" is a fixed 60 s / 4 guesses at every level; harder levels (6 letters, 5 guesses) may deserve a longer time.
- Hard mode: also require revealed hits to stay in place (today only ruled-out letters are enforced).
- Show a short hint after Give up, or the definition of the answer, to make failing feel useful.
