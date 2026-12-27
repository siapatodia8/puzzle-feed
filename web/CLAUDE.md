# web/ (Next.js, frontend only)

Next.js App Router with TypeScript and Tailwind. It renders and sends input; it never decides.
Next.js 16 differs from older versions: check `node_modules/next/dist/docs/` before using an API.

## Commands
- `npm run dev` from the repo root starts web and api together. `npm --prefix web test` runs Vitest.
- `npm --prefix web run lint` runs ESLint.

## Rules
- No API routes or server actions with logic. All game and engine logic is in `api/`.
- The browser calls `/api/*`; `next.config.ts` rewrites it to FastAPI on :8000 (local dev; hosted, `vercel.json` does it). No CORS.
- Feed and game screens are client components (`"use client"`). The three tabs are routes
  sharing one layout (the sidebar).
- Tailwind for styling. Visual design: docs/design.md — use the theme tokens, never raw hex in components.
- Tests: Vitest + React Testing Library, next to the code (`*.test.ts(x)`), TDD every task.
  Pure feed rules live in `lib/feedLogic.ts` so they test without a DOM. Shared fixtures: `test/fixtures/`.
  Wait for mocked loads with `settle` (test/settle.ts: React turns, not ms), not `waitFor`, so a slow run can't flake.

## Laptop layout
Left sidebar, game card in the center, button column beside it, up/down arrows at the far right.
No visible timer. Pieces, button order and screen states: docs/design.md.

## Key handling
- A game listens on `window` in the capture phase only while it is the active card, and calls
  `preventDefault` on every key it uses.
- The feed listens in the bubble phase and ignores events with `defaultPrevented`.
- One wheel or trackpad gesture moves one card (`wheelGesture`, lib/feedLogic.ts): the feed cancels the
  native wheel scroll and ignores the gesture's momentum. A new gesture starts on a change of direction
  (not a single tiny opposite event), on a fresh swipe once the tail has slowed steadily (two events in a
  row jump out of it, or three speed up from a near-stop), or after 450ms of quiet. A finger still speeding up
  and slowing down doesn't count. Recorded trackpad sessions: test/fixtures/wheelTrace.ts.
  Wheel, arrow keys and arrow buttons step from where the feed is heading (`target`), not the observed card.

## Leaving a card
- `CardFrame` sends the card's one `/end`, only when the card is over: solved, out of guesses, Give up
  (`completed | gave_up`). An end waits for a move in flight, so a solve that lands counts as completed.
- Seen: active and visible for `SEEN_MS` (1.5s) in total, or touched (first input). Never-seen cards send nothing.
  `/end` and `/pass` never say whether the card was started: the server knows which moves it accepted.
- Leaving never ends a card. A seen card that stops being active is passed once per mount
  (`POST /cards/{id}/pass`, `keepalive`; `passBody`, `passCard`) when the active card is `LEAVE_DISTANCE` (2) cards away (`far`), or on leaving the
  feed: a plain sidebar click (not modifier or new-tab clicks), back/forward off or between feed pages, "/" or /games/* (Sidebar's pathname
  effect), or `pagehide`. Each calls `flushLeave()` (`lib/activeCard.ts`); entries outlive unmount.
  A pass is a skip signal for the engine: the card stays playable (no result panel, keys work on return).
- `elapsed_ms` counts only while active, the page is visible and How to play is closed; it keeps adding up
  across visits and the eventual `/end` carries the total. `/end` uses `keepalive` too.
- `/end` always returns the answer. There is no Reveal answer, and no Skipped or Moved on chip.

## Feeds
- `Feed` takes its card loader as a prop (`load(count)`, default `nextCards`), plus `showHowTo` (default true: each card's i button)
  and `paused` (a page-level How to play panel is open: no card is active, so no keys or play time).
- The For you feed is `<Feed />`. The one-game feed (`components/GameFeed.tsx`, route `/games/[game]`) is
  `<Feed load={...gamePuzzle(game)} showHowTo={false} />` under a header with "All games" and one How to play button.
- `CardFrame` announces a solve once its `/end` lands (`lib/progressEvents.ts`); the Sidebar reloads Today's progress
  from `GET /games` on that event, on mount and at local midnight (`summarizeProgress`, lib/progress.ts).

## Games on the client
- `GameProps` (lib/types.ts): `{card, active, ended, reveal?, onMove(m, life?) => Promise<MoveOut>, onFirstInput(), registerLife?(control | null)}`;
  `reveal` is the `/end` reveal once the card has ended (Mini sudoku draws the answer on its board).
  `CardFrame` renders the screen, sends moves, and owns the card's single `/end`.
- Cards are a fixed `CARD_SIZE` (380x600). A screen renders a full-height column (`h-full flex-col`): a `data-part="board"` child (`flex-1 min-h-0`) and, while playing only, a `data-part="controls"` child (`shrink-0`).
- Lives (docs/design.md, Daily lives): the card's heart button (`GAME_LIFE[game].label`) is owned by `CardFrame`; the game screen owns
  the state. A screen calls `useLifeControl(registerLife, blocked, use)` (components/games/useLifeControl.ts): `blocked` is the reason
  it can't use a life now (or null), `use` sends one life move with `onMove(move, true)` and applies the result like any move. The frame
  also disables the button when the card is over or no lives are left, and sends `lives_left` from every move to `lib/lives.ts`
  (`setLivesLeft`), the store the sidebar hearts and the frame read (`useLives`; `reloadLives` does `GET /lives`).
- A new game, client side (no feed or frame edits):
  - its id in the `GameId` union (lib/types.ts), matching the server's `GameId` Literal (api/app/games/base.py);
  - a pastel token: a short `--color-..` in app/globals.css `@theme` (like `--color-wg`), and its row in
    docs/design.md's token table;
  - one entry each in `GAME_THEME` (lib/games.ts: name, pastel class), `GAME_SCREENS` and `GAME_RESULTS`
    (components/games/index.ts: screen, result-panel copy; optional `badge`, `Section`, and `tallyWhenGaveUp` to
    show the tally chip after Give up too);
  - optionally `GAME_LIFE` (components/games/index.ts: the heart button's label; no entry, no life button).
- How to play: one `GAME_INFO` entry (lib/gameInfo.ts: `rules` string + `Body` component with the game's key and example, e.g. `WordGuessHowTo`) inside HowToCard's fixed frame; no entry, no i button.
- Reuse the shared pieces (`components/tiles.tsx`, `components/ui.tsx`, `Keypad`) and add any new shared piece to the dev-only `/kit` page (`app/kit/page.tsx`).
