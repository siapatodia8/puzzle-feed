# Word ladder

Game id `word_ladder`. Part of Nybblets. General rules (points, interest, picker, level steps) are in
[engine.md](engine.md); this page covers only this game.

## 1. What it is
You get a start word and a target word of the same length that share no letter in the same spot (COLD and WARM:
every letter has to change at least once). Change one letter at a time, making a real word at every step, until you
reach the target. Fewer steps is better; the fewest possible is called **par**. There is no fail
state: you either reach the target or give up.

## 2. How to play
1. Read the start word (top) and the target (pinned at the bottom).
2. Type a word that differs from your last word by exactly one letter, then Enter.
3. Keep going until you type the target. Undo costs a life (3 a day, shared by all games).

**Worked example** (COLD to WARM, par 4, from the How to play card):
| Step | Word | What changed |
|---|---|---|
| start | cold | |
| 1 | cord | L becomes R |
| 2 | card | O becomes A |
| 3 | ward | C becomes W |
| 4 | warm | D becomes M: par! |

Colors: in each step, every letter already in its spot in the target is pink, whichever step changed it; a letter
that is in the target but in another spot is not (TIN to TEN to PEN toward PET: TEN shows pink on E only, PEN on P
and E). In the example above, CORD has R pink, CARD A and R, WARD W, A and R. The start row is plain and the target
row is green.

## 3. Rules the server enforces
A step is the word you type (trimmed, lowercased). Checks run in this order; the first failure wins. A rejected move
is never a mistake and only shows a message.
| # | Check | Error message |
|---|---|---|
| 1 | You already reached the target | `Game over` |
| 2 | Your path already has 40 words (`MAX_PATH`) | `Too many steps` |
| 3 | Not only letters a-z | `Letters only` |
| 4 | Wrong length | `Use {length} letters` |
| 5 | Not in the allowed word list | `Not in word list` |
| 6 | Not exactly one letter different from your last word | `Not one letter different` |

**Undo = a life** (`{"move": {}, "life": true}`, `use_life`) removes your last step. There is no free undo any
more; you can undo as often as you have lives. Checks in order (a rejected undo spends no life):
| # | Check | Error message |
|---|---|---|
| 0 | No lives left today (services, before the game) | `No lives left today` |
| 1 | Already at the target | `Game over` |
| 2 | Only the start word is on the path | `Nothing to undo` |

- **Any allowed word is a valid step**, not only common ones, so a rarer word can find a shortcut and beat par.
- **Repeats are allowed**, including going back to a word you used. Steps = words in your path minus the start.
- Undo still works when you are at the 40-word cap. Undo shortens your path, so it also lowers your step count,
  but a solve that used a life is never fast ([engine.md](engine.md), Lives).
- Old cards may carry `undo_used` in their progress (the free undo before lives); it is ignored.
- **Mistakes**: none; `mistake` is always false.

## 4. How a card ends
| Ending | What it is | Reveal |
|---|---|---|
| Solved | your last word is the target | at `/end` |
| Failed | does not exist for this game | - |
| Gave up | you press Give up | at `/end` |
| Scrolled past | you leave the card | nothing revealed; the card stays playable |

At `/end` the server reveals the stored shortest path, how many shortest paths exist (`shortest_count`), and, if you
stopped midway, the shortest way on from your last word (`from_last`, searched over all allowed words; it can be
`null` on a dead end). Before that, the solution never leaves the server. Results screen: a par chip ("Par!", "+2",
"1 under par") and "The shortest was N steps, and there were K ways."

## 5. Fast solve
`is_fast_solve` in `api/app/games/word_ladder.py`: time under `FAST_MS` (60,000 ms) **and** steps at most
par + `FAST_EXTRA_STEPS` (1). Rejected words and undone steps do not count as steps. A solve that used a life
(an undo) is never fast; services check that, not this rule.
- Par 4: solved in 5 steps after 55 s is fast. 4 steps after 55 s is fast.
- Slow: 6 steps after 30 s (two over par). Slow: 4 steps after 70 s (too slow).

## 6. Levels 1-10
`LEVELS` = (length, path_length, max_tier). **Par** (= path_length) is the exact number of steps in the shortest
path between start and target when only the level's everyday words are used. **Word tiers**: 1 = everyday, 2 = fairly
common (see [word-guess.md](word-guess.md) section 6). "Start/target pool" is the number of words that can be a start
or target; "graph" is how many words the puzzle's path is built from.
| Level | Letters | Par | Word tiers | Start/target pool | Graph |
|---|---|---|---|---|---|
| 1 | 3 | 3 | 1 | 275 | 275 |
| 2 | 3 | 4 | 1 | 275 | 275 |
| 3 | 4 | 4 | 1 | 798 | 924 |
| 4 | 4 | 5 | 1 | 798 | 924 |
| 5 | 4 | 5 | 1-2 | 1,487 | 1,868 |
| 6 | 4 | 6 | 1-2 | 1,487 | 1,868 |
| 7 | 5 | 5 | 1 | 895 | 1,364 |
| 8 | 5 | 6 | 1 | 895 | 1,364 |
| 9 | 5 | 6 | 1-2 | 2,068 | 3,445 |
| 10 | 5 | 7 | 1-2 | 2,068 | 3,445 |

Start and target differ in every letter, so par is never below the word length: every level has par >= letters.

**What gets harder:** longer words, a longer par (more steps to plan), and rarer words in the middle. Par is not
strictly rising: level 7 (par 5) is shorter than level 6 (par 6), but its words are longer.
Examples (from the generator, one possible puzzle each):
- Level 1: EAR to BIG, par 3: ear, bar, bag, big.
- Level 10: LYING to CHEEK, par 7: lying, tying, thing, think, thick, chick, check, cheek.

**Measured** (`ATTEMPTS` 100; seeds 0-999 at levels 7 and 8, seeds 0-99 at the other levels; graphs already built;
dev laptop, 2026-11-24): every puzzle has an all-different pair. Exact par: 100% at every level except level 7,
99.6% (4 misses in 1,000 seeds, each par 6 instead of 5). Time per puzzle: mean 0.3-3.5 ms, max 10.4 ms (level 9);
building a level's graph the first time adds up to 11 ms.

## 7. How puzzles are generated
- Build a **graph**: two words are neighbors if they differ in one letter (found fast with wildcard buckets, e.g.
  `c_ld` holds cold and cord). The graph uses the level's tier words.
- Pick a random start from the pool (no plurals or -ed forms as start or target, via `is_inflected`). **BFS**
  (breadth-first search) measures the exact number of steps to every other word. Look for a target at exactly the
  level's par that differs from the start in every letter (`all_different`; words sharing a letter in the same spot
  are never paired, in the fallbacks too). Up to 100 random starts (`ATTEMPTS`) are tried.
- Prefer a fresh pair, i.e. one not seen before. `answer_key` is `start-target` with the two words sorted, so A-B and
  B-A count as the same pair. If only used pairs fit, a used pair at the exact par is reused.
- If no pair at the exact par exists in 100 tries, take the closest distance among all-different pairs (fresh pairs
  first, then nearest to the level's par, then shorter). Then the puzzle's par is that real distance (never below
  the word length). (The original plan said "farthest".) If no all-different pair is reachable at all, generation
  raises; with the real word lists that never happens.
- The stored path is a shortest path that prefers the most common words at each step (alphabetical ties), plus the
  count of all shortest paths. The path may include plurals or -ed words; only start and target avoid them.
- Moves may use any allowed word, so par is always reachable with everyday words, but players can beat it.

## 8. Where it lives in code
| File | What |
|---|---|
| `api/app/games/word_ladder.py` | `LEVELS`, graph, BFS, `shortest_path`, `count_shortest_paths`, pair picking, moves, errors, reveal |
| `api/app/words.py` | word tiers, allowed list, `is_inflected` |
| `api/tests/test_word_ladder.py` | tests |
| `web/components/games/LadderRow.tsx`, `WordLadderHowTo.tsx`, `web/lib/gameInfo.ts` | rows, pink rule, How to play |

## 9. Known gaps and ideas to explore
**Agreed (STATUS "Later", stretch):**
- An "Is there a way?" hint (move `{hint: true}`); a hinted card is not a fast solve.
- A flip to show a shortest ladder after solving.

**My suggestions (not agreed):**
- Par is only the shortest path, but many puzzles have exactly one (`shortest_count` 1 at levels 3-10 in my samples);
  those feel rigid. Consider requiring 2 or more routes at low levels.
- Level 7 and 8 are 5-letter words at par 5-6, while level 6 is 4-letter par 6 with tier 2; check the order by play data.
- Fast solve is a fixed 60 s at every par; par 7 in 60 s is very hard. Make time scale with par (for example 12 s per step).
- When 100 tries find no exact par (0.4% of level 7 puzzles in 1,000 seeds, none seen elsewhere), the real par
  drifts from the table; log it.
- Count a rare-word shortcut under par as a bonus, since players already find them.
- Reject dead-end words earlier (a word with no path to the target) with a hint.
