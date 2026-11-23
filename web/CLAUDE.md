# web/ (Next.js, frontend only)

Next.js App Router with TypeScript and Tailwind. It renders and sends input; it never decides.
Next.js 16 differs from older versions: check `node_modules/next/dist/docs/` before using an API.

## Commands
- `npm run dev` from the repo root starts web and api together. `npm --prefix web test` runs Vitest.
- `npm --prefix web run lint` runs ESLint.

## Rules
- No API routes or server actions with logic. All game and engine logic is in `api/`.
- The browser calls `/api/*`; `next.config.ts` rewrites it to FastAPI on :8000. No CORS.
- Feed and game screens are client components (`"use client"`). The three tabs are routes
  sharing one layout (the sidebar).
- Tailwind for styling. Visual design: docs/design.md — use the theme tokens, never raw hex in components.
- Tests: Vitest + React Testing Library, next to the code (`*.test.ts(x)`), TDD every task.
  Pure feed rules live in `lib/feedLogic.ts` so they test without a DOM. Shared fixtures: `test/fixtures/`.

## Laptop layout
Left sidebar, game card in the center, button column beside it, up/down arrows at the far right.
No visible timer. Pieces, button order and screen states: docs/design.md.

## Key handling
- A game listens on `window` in the capture phase only while it is the active card, and calls
  `preventDefault` on every key it uses.
- The feed listens in the bubble phase and ignores events with `defaultPrevented`.
- One wheel or trackpad gesture moves one card: the feed cancels the native wheel scroll, and the
  wheel stays locked until it has been quiet for 450ms.

## Leaving a card
- `CardFrame` sends the card's one `/end`: completed, gave_up, or moved_on when it stops being
  active. An end waits for a move in flight, so a solve that lands counts as completed.
- Leaving the feed (a sidebar link, or `pagehide`) calls `flushLeave()` in `lib/activeCard.ts`,
  which ends the active card as moved_on. `/end` uses `fetch` with `keepalive`.

## Games on the client
- `GameProps` (lib/types.ts): `{card, active, ended, onMove(m) => Promise<MoveOut>, onFirstInput()}`.
  `CardFrame` renders the screen, sends moves, and owns the card's single `/end`.
- A new game adds one entry each to `GAME_THEME` (lib/games.ts: name, pastel class), `GAME_SCREENS`
  and `GAME_RESULTS` (components/games/index.ts: screen, result-panel copy). No feed or frame edits.
