# Nybblets visual design: "Sticker"

Locked by Sia in Task 5. Light mode only, laptop layout (>= 1024px). Tokens live in
`web/app/globals.css` (`@theme`); components use the classes (`bg-wg`, `shadow-sticker`, `text-muted`),
never raw hex. The default Tailwind palette is switched off (`--color-*: initial`), so only these exist.

## Color tokens
| Token | Value | Use |
|---|---|---|
| `ink` | #000000 | all text, borders, shadows |
| `page` | #FFFFFF | page background, buttons, chips |
| `muted` | #5E5873 | secondary text |
| `wg` | #EFE6FF | Word guess card fill; ring track |
| `wl` | #D6F3E4 | Word ladder card fill |
| `ms` | #FFE2CF | Mini sudoku card fill |
| `hit` / `on-hit` | #2F2A8F / #FFFFFF | right letter, right spot; "Level up" chip; ring arc |
| `present` / `on-present` | #FF8FB1 / #4A0F25 | right letter, wrong spot; pressed Like and Less |
| `miss` / `miss-line` / `on-miss` | #FFFFFF / #CFC4EA / #3D3A47 | not in the word (2px border) |
| `empty-line` | #B9A8E0 | empty tile slot (2px dashed) |
| `error` | #9A1239 | inline guess error |
| `flame` | #E8590C | streak flame icon |

## Shape and type tokens
| Token | Value | Use |
|---|---|---|
| `rounded-sticker` | 24px | game cards |
| `rounded-bubble` | 14px | popovers |
| `rounded-tile` | 12px | letter tiles |
| `shadow-sticker` | 5px 6px 0 ink | game cards |
| `shadow-bubble` | 3px 4px 0 ink | popovers |
| `shadow-button` / `-hover` | 2px 3px / 3px 4px 0 ink | buttons |
| `font-sans` | Gabarito 400/500/600/800 | the only font family |

## Component utilities (globals.css `@utility`)
- `sticker`: 3px ink border, 24px radius, sticker shadow. Add the game's fill and `p-4`.
- `bubble`: white, 2.5px ink border, 14px radius, bubble shadow.
- `press`: white, 2.5px ink border, button shadow. Hover: translate(-1px,-1px) and the hover shadow.
  Active: translate(2px,3px), no shadow ("pressed into the page"). Focus: 2px ink outline, 2px offset.
  `aria-pressed="true"` fills it with `present`.
- `chip`: white pill, 2px ink border, 12px/600, lucide icon 14px.

## Pieces
- Round action button: 42px `press` circle, lucide icon 19px, label below 11px/500.
  Order in the column: Like, Give up, Level, Less. Give up on an ended card looks disabled (40%).
- Nav arrows (far right of the feed): 36px `press` circles, chevron up and down.
- Sidebar: wordmark "Nybblets" 20px/800, tight tracking. Nav: active = black pill, white text, 600;
  inactive = muted text. Today's progress at the bottom.
- Tiles: 44px squares, 12px radius, letter 600 weight, shown uppercase.
  Scored tiles carry `data-mark` (hit, present, miss); typed and empty ones carry `data-state`.
- Pastel per game: set in the game registries (see web/CLAUDE.md, "Games on the client").
- Icons: lucide-react only.

## Screen states
1. **Playing.** Sticker card, header "Word guess" (800, 18px) with flame and streak number on the right
   only when streak > 0. Grid = max_guesses rows by length tiles: past guesses colored by mark, the
   current row shows typed letters (white, 2.5px ink border), empty slots dashed. Under the grid:
   "Type a word, press Enter" (muted, 13px) or the server's error verbatim in `error`.
2. **Solved.** Grid read-only. Below a 2px ink divider, centered chips: "Solved" (check), time m:ss
   (clock), "N guesses" (list), and "Level up" (arrow-up, `hit` fill) only if level_after > level_before.
3. **Not solved** (out of guesses, gave up, or moved on and came back). "The word was" (muted 12px),
   then the answer uppercase 24px/800, letter-spaced. Chips: "Out of guesses", "Gave up" or "Moved on"
   (flag), time, and "Level down" (arrow-down, white) only if level_after < level_before.
4. **Level popover.** From the Level button, a `bubble` to its right: game name (muted 11px) over
   "Level N of 10" (800, 16px). Closes on a click outside or Escape.
5. **Loading / error.** A `sticker` card with `wg` fill: "Loading puzzles…", or "Couldn't reach the
   puzzle server" with a "Try again" pill (`press`, rounded-full). When a top-up fails or brings no new
   cards, a small `wg` bubble under the last card says so ("No more puzzles right now") with Try again.
6. **Games and Stats tabs.** Heading plus one muted line "Coming soon" until Tasks 11 and 12.

## Today's progress (sidebar)
- Goal = games with a streak of at least `STREAK_GOAL_MIN` (3) days, in `web/lib/progress.ts`.
- `TodayProgress {counted, keptToday, solvedToday, longestStreak}`:
  - counted > 0, not all kept: ring (`wg` track, `hit` arc) + "{kept} of {counted}" (800, 20px) + "streaks kept".
  - counted > 0, all kept: full ring + "All streaks kept".
  - counted = 0: no ring; "Solved today: N" + "Play a game 3 days in a row to add it here".
  - longestStreak > 0: flame + "Longest streak N".
- Task 5 renders the counted = 0 state with zeros; Task 11 wires real data.

## Motion
Exactly one moment: when a guess is scored, its tiles pop in left to right (`animate-pop`, 60ms stagger,
small scale bounce). Only guesses scored while on screen animate. Off under `prefers-reduced-motion`.
No other entrance or hover animation beyond the button press.

## Copy rules
- Sentence case. No ALL-CAPS labels (the revealed word and tile letters are the exception).
- No "→" on buttons, no middle-dot-joined meta strings, no "please" or "successfully".
- App name: Nybblets. Game names: "Word guess", "Word ladder", "Mini sudoku".
