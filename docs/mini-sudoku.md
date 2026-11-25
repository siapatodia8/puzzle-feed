# Mini sudoku

Game id `mini_sudoku`. Part of Nybblets. General rules (points, interest, picker, level steps) are in
[engine.md](engine.md); this page covers only this game.

## 1. What it is
A small sudoku: a 4x4 or 6x6 grid where every row, column and box must hold each number exactly once. Some cells are
filled in for you (**givens**). You fill the rest. Every puzzle has exactly one correct answer. There is no fail
state: mistakes never end the card.

## 2. How to play
1. Click an empty cell (givens cannot be selected).
2. Type or tap a number from 1 to the grid size (1-4 or 1-6). Backspace, Delete or 0 clears the cell.
3. Cells that clash are highlighted. Fix them. The card is solved when every cell is full with no clash.

Boxes: in a 4x4 grid they are 2x2; in a 6x6 grid each box is 2 rows by 3 columns.

**Worked example** (4x4, `.` = empty):
```
4 1 . 3        4 1 2 3
3 . . .   -->  3 2 4 1
2 3 1 .        2 3 1 4
. 4 3 2        1 4 3 2
```
Row 4 lacks only 1, row 3 lacks only 4, row 1 lacks only 2. Then the second row's first gap sees 1, 3, 4 in its
column, so it is 2; the last two cells are 4 and 1.

## 3. Rules the server enforces
Checks run in this order; the first failure wins. A rejected move does nothing and is not a mistake.
| # | Check | Error message |
|---|---|---|
| 1 | The grid is already solved | `Game over` |
| 2 | `row` or `col` is not a whole number from 0 to size-1 | `Not a cell` |
| 3 | `value` is not a whole number from 0 to size (0 = clear) | `Use 1 to {size}` (e.g. `Use 1 to 6`) |
| 4 | The cell is a given or was hinted | `That number is fixed` |

- **Conflicts**: after every move the server recomputes all cells that share a number with another cell in their row,
  column or box (givens included). Both cells of a clash are reported, so fixing either clears it.
- **A mistake** is a move that puts a number (not a clear) into a cell that clashes right after the move. Example:
  row 1 is `4 1 . 3`, you put a 4 in its empty cell: two 4s in the row, so the cell clashes, +1 mistake.
- Not a mistake: clearing a cell; a wrong number that clashes with nothing yet (the server only judges visible
  clashes, not the hidden answer); re-entering the number already in the cell (it changes nothing and counts nothing).
- Overwriting a cell with a new number is allowed. Each clashing placement counts again, even in the same cell.
- **Solved** = every cell filled and no conflicts. Because the puzzle has one solution, this equals the answer.
- No undo or notes. Mistakes never end the game.
- **Hint = a life** (`{"move": {"row": r, "col": c}, "life": true}`, `use_life`): the answer goes into that cell
  (empty, wrong or already right), conflicts are recomputed, and the cell is listed in `progress.hinted`
  (`[[r, c], ...]`) and fixed from then on like a given (a move on it says `That number is fixed`). A hint always
  costs the life. If the cell already held the answer, the feedback also carries
  `"note": "Your instincts were right on that one."` (`RIGHT_ALL_ALONG`), which the screen's status line shows in
  its muted style, not as an error. A hint is never a mistake and can finish the puzzle. The Hint button is on
  whenever a changeable cell is selected. Checks in order (a rejected hint spends no life):
  | # | Check | Error message |
  |---|---|---|
  | 0 | No lives left today (services) | `No lives left today` |
  | 1 | The grid is already solved | `Game over` |
  | 2 | `row`/`col` missing or not a cell | `Not a cell` |
  | 3 | A given or an already hinted cell | `That number is fixed` |

## 4. How a card ends
| Ending | What it is | Reveal |
|---|---|---|
| Solved | grid full, no conflicts | answer grid at `/end` |
| Failed | does not exist for this game | - |
| Gave up | you press Give up | answer grid at `/end` |
| Scrolled past | you leave the card | nothing revealed; the card stays playable |

At `/end` the server returns `{grid: <answer>}`. After Give up the screen fills blanks and wrong cells with the answer,
and still shows the "N mistakes" chip (`tallyWhenGaveUp`). Before that, only the cells you buy with a hint leave
the server, one at a time; the rest of the answer stays there.

## 5. Fast solve
`is_fast_solve` in `api/app/games/mini_sudoku.py`: time under `FAST_MS_4X4` (45,000 ms) for a 4x4 or `FAST_MS_LARGER`
(150,000 ms) for a 6x6, **and** mistakes at most `FAST_MAX_MISTAKES` (1).
- Fast: a 4x4 in 40 s with 1 mistake. A 6x6 in 2 min with 0 mistakes. Never fast if a hint (a life) was used.
- Slow: a 4x4 in 40 s with 2 mistakes. A 4x4 in 50 s with none. A 6x6 in 3 min.

## 6. Levels 1-10
`LEVELS` = (size, givens). **Givens** is the number of pre-filled cells the generator aims for; fewer givens means
more to work out. A 4x4 has 16 cells, a 6x6 has 36.
| Level | Grid | Givens | Empty cells |
|---|---|---|---|
| 1 | 4x4 | 10 | 6 |
| 2 | 4x4 | 8 | 8 |
| 3 | 4x4 | 6 | 10 |
| 4 | 6x6 | 24 | 12 |
| 5 | 6x6 | 21 | 15 |
| 6 | 6x6 | 18 | 18 |
| 7 | 6x6 | 16 | 20 |
| 8 | 6x6 | 14 | 22 |
| 9 | 6x6 | 12 | 24 |
| 10 | 6x6 | 10 | 26 |

**What gets harder:** the grid grows from 4x4 to 6x6 at level 4, and then fewer givens means more empty cells
and longer chains of reasoning. The fast-solve time also jumps at level 4 (45 s to 150 s).
Level 1 example is the grid in section 2 (10 givens). Level 10 example (10 givens, 6x6):
```
. 2 . . 4 6
. 3 . . . .
. . 1 6 . .
6 . . . 1 .
. . . 4 3 .
. . . . . .
```

## 7. How puzzles are generated
1. `full_grid`: fill a complete valid grid by backtracking, trying the digits in random order.
2. `_dig`: visit cells in random order and empty each one, but put it back if the puzzle would then have two or more
   solutions. A fast solver (`count_solutions`, a bitmask search that stops at 2) checks this each time. So every
   puzzle has exactly one solution (the **uniqueness** rule).
3. Stop when the given count reaches the level's target. `make_puzzle` tries up to 20 fresh grids (`GRID_ATTEMPTS`)
   and keeps the one with the fewest givens if none reaches the target, so it never hangs. In practice all levels
   reach their target.
4. **Repeats**: `answer_key` is the solved grid as one string of digits. The generator re-rolls up to 5 times
   (`KEY_ATTEMPTS`) to avoid a solved grid already used, then accepts a repeat. Note the key is the answer, not the
   puzzle: two different puzzles with the same answer count as a repeat.

## 8. Where it lives in code
| File | What |
|---|---|
| `api/app/games/mini_sudoku.py` | `LEVELS`, generation, `find_conflicts`, moves, errors, fast rule, reveal |
| `api/tests/test_mini_sudoku.py` | tests |
| `web/components/games/MiniSudoku.tsx`, `SudokuGrid.tsx`, `MiniSudokuHowTo.tsx` | screen, grid, How to play |
| `web/lib/gameInfo.ts` | How to play text |

## 9. Known gaps and ideas to explore
**Agreed (STATUS "Later"):**
- A compare view (your entries vs the answer) so you can learn from mistakes.

**My suggestions (not agreed):**
- Givens count is a weak difficulty measure: with few givens, two puzzles can need very different logic. Rate a
  puzzle by the techniques needed (for example, solvable with only "single candidates") and use that for levels.
- Pre-filled grids look random; levels 4 and 5 (24 and 21 givens) may be too easy a start on 6x6.
- Mistakes only count visible clashes, so guessing is not penalized. A "wrong vs answer" count would punish guessing,
  but it would give away information.
- The fast times (45 s / 150 s) are guesses; tune from real `elapsed_ms` data (see engine.md section 7).
- Add pencil marks (notes), and an undo.
- Dedupe by puzzle (the givens pattern), not just by answer grid.
- Add a 9x9 level above 10, or intermediate sizes.
