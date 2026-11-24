# Fixed card size (design)

Date: 2026-11-24 · Status: proposed (Sia picked "one fixed size"; details await her approval)

## Why
Cards change height as you play: an ended Word ladder card is 314px, a playing Word guess card 594px, a gave-up
level-10 ladder 683px. How to play is the back of the card, so on a short card it gets cut off (an ended ladder
hides ~200px of it). Sia wants every game card the same size, so How to play always fits and the feed feels steady.

## Goals
- Every game card, front and back, is exactly 380 × 600px, in every state (playing, ended, How to play).
- How to play always fits without scrolling for today's games (Word guess needs 588px, Word ladder 520px).
- More breathing room between the puzzle and the keypad.
- Mini sudoku (Task 10) drops into the same frame.

## Non-goals
- No change to Word guess rules or row counts (7 rows at level 1, 5 at the hardest stay as they are).
- No change to the leave/skip rules (separate design: 2026-11-24-pass-not-end-design.md).
- Loading/error message cards keep their own size.

## Anti-goals
- A card that jumps in height while you play or when it ends.
- Content cut off with no way to reach it.

## Approaches considered
- **A. One fixed size (picked by Sia).** Fixed 600px card; a flexible board area plus a fixed bottom area.
- B. Minimum size only (≥ 600px, may grow). Cheaper, but tall ladders still grow and sizes differ.
- C. Keep sizes, make How to play scroll. Cheapest, but sizes keep changing, which Sia doesn't want.

## Design
```
┌ header ─────────────────┐  name, streak, i (fixed)
│ board area              │  flex-1, min-h-0: takes the leftover height
│                         │
├─────────────────────────┤
│ bottom area             │  playing: the game's controls (status line, undo, keypad)
│                         │  ended: the result panel
└─────────────────────────┘
```
- CardFrame's front `article` and HowToCard's back are `h-[600px]` (one shared constant/class), laid out as a
  column: header, then the game screen filling the rest. The result panel no longer stacks under the screen;
  it takes the bottom area once the card has ended, replacing the game's controls.
- Game screens split into two parts the frame places: a **board** (flex-1, min-h-0) and **controls** (the
  bottom). How the split is expressed (two components per game in GAME_SCREENS, or one screen that renders
  `board` + `controls` slots, or a layout component the screen uses) is the builder's call; keep the
  "a new game is a registry entry plus a screen" rule.
- **Word guess:** the grid is centered vertically in the board area; status line + keypad are the controls.
- **Word ladder:** chips and the start word at the top of the board, the target pinned to the bottom of the
  board, the steps (ScrollBox) fill the space between and scroll once full (replacing the 194px cap); status
  line + undo pill + keypad are the controls.
- **Ended card:** the board stays (read-only); the result panel replaces the controls. If the result is taller
  than the controls were (a gave-up ladder with its mini ladder), the board shrinks and its steps scroll; the
  result's mini ladder keeps its own ScrollBox cap.
- **How to play:** the back is the same 600px; its content keeps a ScrollBox fallback for future games.
- Fold in the two follow-ups from PR #10's last review: ScrollBox's bottom edge uses a 1px tolerance
  (fractional scrollTop), and WordLadder's catch resets errorFromWord.

## Constraints
- Laptop layout (≥ 1024px wide). 600px fits a 13" laptop viewport with the feed's padding.
- Tokens only; the Sticker look is unchanged. Word guess must look the same apart from the extra space.
- CardFrame and HowToCard are shared with the main chat: coordinate via STATUS.md.

## Left to the builder
- The exact mechanism for the board/controls split (see above).
- Whether 600px is a CSS constant, a token, or a Tailwind class.
- Tests: card height is the same in playing, ended and How to play states (class-level), Word guess and
  ladder still pass their tests, /kit shows a fixed-size card in each state; a browser check at levels 1 and 10.
