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
- Tailwind for styling. The app's own colors; nothing that looks like Wordle.
- JSON fields are snake_case, in `lib/types.ts` too.
- Tests: Vitest + React Testing Library, next to the code (`*.test.ts(x)`), TDD every task.
  Pure feed rules live in `lib/feedLogic.ts` so they test without a DOM.

## Laptop layout
Left sidebar (For you, Games, Stats, today's streaks), game card in the center, button column
beside it (Like · Give up · Stats · Less), up/down arrows at the far right. No visible timer.

## Key handling
- A game listens on `window` in the capture phase only while it is the active card, and calls
  `preventDefault` on every key it uses.
- The feed listens in the bubble phase and ignores events with `defaultPrevented`.

## Conventions added by later tasks
The `GameProps` contract arrives in Task 5. Add it here then.
