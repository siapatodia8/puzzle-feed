# Fixed card size Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every game card, front and back, is exactly 380 × 600px in every state, with a flexible board area and a fixed bottom area.

**Architecture:** CardFrame's front `article` gets a fixed height and becomes a column: header, the game screen (flex-1, min-h-0), then the result panel (shrink-0) once ended. Each game screen is a full-height column of a **board** (flex-1, min-h-0) and **controls** (shrink-0, only while playing), so the result panel takes the controls' place. HowToCard already fills the same box (absolute inset-0), so it inherits the height.

**Tech Stack:** Next.js 16, React, Tailwind 4, Vitest + React Testing Library.

**Spec:** docs/superpowers/specs/2026-11-24-fixed-card-size-design.md

## Global Constraints
- Card size: exactly 380 × 600px (`w-[380px] h-[600px]`) for every game card, playing, ended and How to play.
- Tokens only (no raw hex); the Sticker look and Word guess visuals unchanged apart from extra space.
- Word guess rows unchanged (7 at level 1, 5 at the hardest).
- Key handling unchanged (capture phase only while active; Space left to the feed).
- Loading/error `MessageCard` keeps its own size.
- Commit messages: no Co-Authored-By line. TDD every task. `npm --prefix web test` and `npm --prefix web run lint` clean.

## Review Focus
1. A gave-up level-10 ladder (long ladder + mini ladder in the result): nothing is cut off; the steps and the mini ladder scroll inside the 600px card.
2. A solved Word guess at level 1 (7 rows + result panel): fits without scrolling.
3. Wheel over the ladder steps still scrolls the steps (ScrollBox), and at its edges the feed still moves one card.
4. How to play on an ended (smallest) ladder card: fully visible, "Got it" reachable without scrolling.
5. Zoomed/HiDPI browser: the ScrollBox bottom edge no longer swallows the wheel (1px tolerance).

---

### Task 1: Fixed frame and Word guess board/controls

**Files:**
- Modify: `web/components/CardFrame.tsx` (front article classes; wrapper around the screen; ResultPanel placement)
- Modify: `web/components/games/WordGuess.tsx` (root becomes board + controls)
- Test: `web/components/CardFrame.test.tsx`, `web/components/games/WordGuess.test.tsx`
- Modify: `docs/design.md` (Pieces/Screen states: the fixed card size and the board/controls layout), `web/CLAUDE.md` (Games on the client: screens render a full-height column with `data-part="board"` and `data-part="controls"`)

**Interfaces:**
- Produces: `CARD_SIZE = "w-[380px] h-[600px]"` exported from `web/lib/games.ts`, used by CardFrame's card wrapper. Game screens render a root `div` with `className` containing `h-full flex-col`, a child `data-part="board"` (flex-1 min-h-0) and, while playing, a child `data-part="controls"` (shrink-0). Task 2 follows the same contract.

- [ ] **Step 1: Write the failing tests**
  - CardFrame: `it("keeps the card 600px tall while playing and after it ends")` — render a word guess view, assert the card wrapper (the element holding the `article`) has classes `w-[380px]` and `h-[600px]`; end it (Give up) and assert the same; assert the `article` has `h-full` and `flex-col`, and the screen wrapper has `min-h-0` and `flex-1`.
  - WordGuess: `it("splits into a board and controls")` — `container.querySelector('[data-part="board"]')` contains the `grid` role; `[data-part="controls"]` contains the "Keyboard" group and the status line; when `card.result` is `"solved"` there is no `[data-part="controls"]`.
- [ ] **Step 2: Run** `npm --prefix web test -- CardFrame WordGuess` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Add `CARD_SIZE` to `lib/games.ts`. CardFrame: the card wrapper uses `CARD_SIZE`, the inner rotating div and the `article` are `h-full`, the article is `flex flex-col`, the screen sits in `<div className="flex min-h-0 flex-1 flex-col">`, and ResultPanel gets `shrink-0`. WordGuess: root `flex h-full flex-col items-center`; board = `flex min-h-0 flex-1 items-center` around the grid; controls = status line + keypad, rendered only while playing.
- [ ] **Step 4: Run** `npm --prefix web test` and `npm --prefix web run lint` — Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: every card is 380 by 600"`

### Task 2: Word ladder fills the board, and the two review follow-ups

**Files:**
- Modify: `web/components/games/WordLadder.tsx` (board/controls split; steps ScrollBox flex-1 instead of `max-h-[194px]`; catch resets `errorFromWord`)
- Modify: `web/components/ScrollBox.tsx` (bottom edge tolerance)
- Modify: `web/app/kit/page.tsx` (a fixed-size card shown in playing, ended and How to play states for each game)
- Test: `web/components/games/WordLadder.test.tsx`, `web/components/ScrollBox.test.tsx`
- Modify: `docs/design.md` (screen state 7: ladder fills the board; drop the "~6 rows" wording)

**Interfaces:**
- Consumes: Task 1's contract (`data-part="board"` / `data-part="controls"`, full-height root).

- [ ] **Step 1: Write the failing tests**
  - WordLadder `it("fills the board: chips and start on top, target at the bottom, steps flex between")` — the steps ScrollBox element has `flex-1` and `min-h-0` and no `max-h-[194px]`; `[data-part="board"]` holds the ladder list; `[data-part="controls"]` holds the status line, the undo pill and the keypad; no controls when solved.
  - WordLadder `it("clears the error look when a later send fails on the network")` — onMove resolves `{error: "Not in word list"}` for "cxrd", then rejects for the next word: the typed tiles are not `data-state="error"` and the status line says "Couldn't reach the puzzle server".
  - ScrollBox `it("lets the feed have the wheel at the bottom even with a fractional scrollTop")` — scrollHeight 300, clientHeight 100, scrollTop 199.5, wheel deltaY 10: a parent listener receives the event.
- [ ] **Step 2: Run** `npm --prefix web test -- WordLadder ScrollBox` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** WordLadder: root `flex h-full flex-col`; board = chips, start row, steps ScrollBox (`min-h-0 flex-1`, keep `bottomKey`), typing row, connector, target; controls = status + undo pill + keypad (only while playing). ScrollBox: "can scroll down" is `el.scrollTop + el.clientHeight < el.scrollHeight - 1`. WordLadder catch: `setErrorFromWord(false)`. Kit: show each game's fixed-size card states.
- [ ] **Step 4: Run** `npm --prefix web test`, `npm --prefix web run lint` — Expected: all PASS.
- [ ] **Step 5: Browser check** (`npm run dev`, http://localhost:3000; set a ladder level to 10 in the local `api/puzzle_feed.db` gamestate to test, then set it back): Review Focus items 1–4 by eye; card heights via `article.getBoundingClientRect().height === 600` in each state.
- [ ] **Step 6: Commit** `git commit -m "feat: word ladder fills the fixed card"`
