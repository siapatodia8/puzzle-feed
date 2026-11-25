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
| `present` / `on-present` | #FF8FB1 / #4A0F25 | right letter, wrong spot; pressed Like |
| `miss` / `miss-line` / `on-miss` | #FFFFFF / #CFC4EA / #3D3A47 | not in the word (2px border) |
| `empty-line` | #B9A8E0 | empty tile slot (2px dashed) |
| `error` | #9A1239 | inline guess error |
| `flame` | #E8590C | streak flame icon |
| `key-gone` / `key-gone-text` | #E3D8FA / #B6A9D6 | ruled-out keypad key (sinks into the card) |

## Shape and type tokens
| Token | Value | Use |
|---|---|---|
| `rounded-sticker` | 24px | game cards |
| `rounded-bubble` | 14px | popovers |
| `rounded-tile` | 12px | letter tiles |
| `rounded-key` | 8px | keypad keys; small tiles on the How to play card |
| `shadow-sticker` | 5px 6px 0 ink | game cards |
| `shadow-bubble` | 3px 4px 0 ink | popovers |
| `shadow-button` / `-hover` | 2px 3px / 3px 4px 0 ink | buttons |
| `shadow-mini` | 2px 2px 0 ink | the header i / close button |
| `font-sans` | Gabarito 400/500/600/800 | the only font family |

## Component utilities (globals.css `@utility`)
- `sticker`: 3px ink border, 24px radius, sticker shadow. Add the game's fill and `p-4`.
- `bubble`: white, 2.5px ink border, 14px radius, bubble shadow.
- `press`: white, 2.5px ink border, button shadow. Hover: translate(-1px,-1px) and the hover shadow.
  Active: translate(2px,3px), no shadow ("pressed into the page"). Focus: 2px ink outline, 2px offset.
  `aria-pressed="true"` fills it with `present`; with `data-tone="ink"` (Less) it fills ink with a white icon.
- `info-button`: 28px white circle, 2.5px ink border, `shadow-mini`; pressed: translate(2px,2px), no shadow.
- `chip`: white pill, 2px ink border, 12px/600, lucide icon 14px.

## Pieces
- Round action button: 42px `press` circle, lucide icon 19px, label below 11px/500.
  Order in the column: Like, life (Daily lives, below), Give up, Level, Less. Give up on an ended card looks disabled (40%).
  Like and Less are toggles (`aria-pressed`): click again to undo; turning one on turns the other off.
- Nav arrows (far right of the feed): 36px `press` circles, chevron up and down.
- Sidebar: wordmark "Nybblets" 20px/800, tight tracking. Nav: active = black pill, white text, 600;
  inactive = muted text. The lives and Today's progress sit at the bottom, 28px apart, with 56px clear under them (room for the dev indicator). Neither has a section label.
- Tiles: 44px squares, 12px radius, letter 600 weight, shown uppercase.
  Scored tiles carry `data-mark` (hit, present, miss); typed and empty ones carry `data-state`.
- Pastel per game: set in the game registries (see web/CLAUDE.md, "Games on the client").
- Keypad (Word guess, under the grid, full card width): QWERTY rows Q–P, A–L (inset), then Enter (left,
  wide), Z–M, Backspace (right, wide, lucide `Delete`, aria-label "Backspace"). Flat keys: no border,
  `rounded-key`, 38px high, 800 13px, 5px gaps. Key = best mark of its letter (hit > present > miss):
  untried `page`/ink; hit `hit`/`on-hit`; present `present`/`on-present`; ruled out (best is miss)
  `key-gone`/`key-gone-text`, aria-disabled. Enter: ink fill, white text. Replaced by the result panel.
  Keys are not tab stops (`tabIndex=-1`); names carry the state ("L, right spot", "S, in the word",
  "A, ruled out", "Q").
- Card size: every card is 380 by 600 (`CARD_SIZE`, lib/games.ts), playing or over, so nothing jumps. The
  header sits on top and the result panel (when over) at the bottom; the game screen fills the space between.
  A screen is a full-height column: `data-part="board"` (fills the space; Word guess centers its grid, Word ladder packs from the top) and,
  while playing, `data-part="controls"` (status line, keypad or buttons, pinned to the bottom).
- Icons: lucide-react only.

### Shared components
- `Tile` (components/tiles.tsx): letter tile, sizes lg/sm, looks hit, present, miss, typed, empty, start, error.
- `StatusLine` (ui.tsx): the hint under a grid (or a move's note, e.g. Mini sudoku's), or the server's error verbatim.
- `LivesHearts` (components/LivesHearts.tsx): the sidebar's hearts and count in words, see Daily lives below.
- `RoundButton` takes `hint`: the reason it is disabled, as its tooltip (`title`).
- `Keypad` (games/Keypad.tsx): QWERTY keys; marks are optional.
- `ScrollBox` (components/ScrollBox.tsx): an inner scroll area that wheel-scrolls inside the feed. Used by the Word ladder steps and
  the Word guess board (once lives add rows it can outgrow the card: it scrolls, pinned to the newest row after a guess or a life).
- `Chip`, `PillButton`, `RoundButton`, `MessageCard` (ui.tsx): result chips, pill and round buttons, message card.

See them all at /kit (dev only).

## Screen states
1. **Playing.** Sticker card, header "Word guess" (800, 18px); on the right the flame and streak number
   (only when streak > 0), then the `info-button` with lucide `Info` (aria-label "How to play"). Grid = max_guesses + extra_guesses rows by length tiles: past guesses colored by mark, the
   current row shows typed letters (white, 2.5px ink border), empty slots dashed. In the controls under the grid:
   "Type a word, press Enter" (muted, 13px) or the server's error verbatim in `error`, then the keypad.
2. **Solved.** Grid read-only. Below a 2px ink divider, centered chips: "Solved" (check), time m:ss
   (clock), "N guesses" (list), and "Level up" (arrow-up, `hit` fill) only if level_after > level_before.
3. **Not solved.** Out of guesses or gave up (scrolling past is a pass, not an end: the card stays playable): "The word was" (muted 12px), then the answer uppercase
   24px/800, letter-spaced. Chips: "Out of guesses" or "Gave up" (flag), time, and "Level down"
   (arrow-down, white) only if level_after < level_before.
4. **Level popover.** From the Level button, a `bubble` to its right: game name (muted 11px) over
   "Level N of 10" (800, 16px). Closes on a click outside or Escape.
5. **Loading / error.** A `sticker` card with `wg` fill: "Loading puzzles…", or "Couldn't reach the
   puzzle server" with a "Try again" pill (`press`, rounded-full). When a top-up fails or brings no new
   cards, a small `wg` bubble under the last card says so ("No more puzzles right now") with Try again.
6. **How to play** (back of the card; opens only from the i). Header "How to play" with the i turned into
   an × (lucide `X`, aria-label "Close how to play"); the rules sentence; a color key (28px tiles: hit
   "Right letter, right spot", present "In the word, wrong spot", miss "Not in the word"); "Example: the
   word is MOST" with rows SAND, MOPS, MOST and muted 12px captions; a black pill "Got it". Closes on
   Got it, × or Escape (Escape only on the active card). Rules and body per game: `GAME_INFO` (web/CLAUDE.md).
7. **Word ladder** (mint `wl` card). Playing: chips "Par N" (flag-triangle-right) and "Step N" (footprints); the
   ladder: start word (`start` look, drawn in the `miss` colors; only the typing row gets the bold ink border), each step with every letter that matches the target in the same spot in `present` (whichever step changed it), and the rest
   `miss`, the typing row (typed / dashed empty; `error` look after a rejected word), a dashed connector, then the
   target in `hit`. The ladder is compact and packed at the top of the board: chips, start, steps, typing row, a short dashed connector, target. Each new step pushes the target down one row; the spare space sits below the target, above the controls. Only once the ladder reaches the board's full height (target just above the controls) do the steps scroll, with the newest step kept in view, up to the step cap. Inner scrolling uses `ScrollBox`, which takes the wheel only while it can scroll and hands it to the feed at its edges. Under it: the status line, then the
   keypad without marks (undo is the card's Undo button, see Daily lives). Solved: the last row turns `hit`; chips add "N steps" and a par chip ("Par!" or
   "N under par" in `hit`, "+N" white); then "The shortest was N steps, and there were K ways." Gave up:
   the same line, then "From WORD you were N steps away:" with a 28px mini ladder (scrolls in a `ScrollBox` capped at 156px), or
   "WORD was a dead end: no path from there."; if you never moved, one shortest ladder from the start.
8. **Stats tab** (Task 12): see "Stats tab" below.

### Daily lives
3 lives a day, shared by all games, reset at local midnight. The server owns the count (`GET /lives`, and every move returns `lives_left`).
- **Sidebar hearts** (`LivesHearts`, above Today's progress, no label): one line, a 12px gap between three 22px hearts and the count in words
  (14px/600): "2 lives left", "1 life left", or "Back tomorrow" at 0. An unused life is a pink-filled `Heart` with an ink outline (2.5 stroke); a
  used one is a `HeartCrack` in `empty-line`. Used hearts sit on the right. The row is named and titled "N of 3 lives left · resets at
  midnight". Hidden until the first load. Refreshed on load, after every move (`lives_left`), at local midnight and when the page is shown again.
- **Card button**: a `HeartPulse` `RoundButton` in the action column, labelled by game (`GAME_LIFE`): "Undo" (Word ladder),
  "Hint" (Mini sudoku), "+1 guess" (Word guess). Order: Like, life, Give up, Level, Less. One click spends a life at once.
  Disabled (40% opacity, `aria-disabled`, the reason as tooltip) when: "No lives left today", "This puzzle is over", or the game
  says no ("Nothing to undo yet" on the ladder's start word; "Select a cell first" in Mini sudoku).
- **Word guess**: one extra row per life used. Out of guesses with a life left: the controls show "Out of guesses" (800, 16px), a muted
  line, and two pills: "Use a life to keep going" and "End" (decline: the card fails). With no lives left only "End" shows.
- **Mini sudoku hint**: works on any selected cell that isn't a given or already hinted (empty, wrong or right) and always costs a
  life. The hinted cell is drawn like a revealed answer (`hit`, semibold), is not selectable and stays fixed. If it already held
  the answer, the status line shows the server's note "Your instincts were right on that one." in its muted style.

### Stats tab (Task 12)
Page `max-w-[1100px]`, heading "Stats", then in order:
- Summary strip: one bold line with small icons: Target "N puzzles solved", "N% win rate" (whole percent), Trophy "best streak N"
  and a `flame` Flame. No cards.
- Per-game table in a `bubble`: Game (16px pastel dot with ink border + name), Level, Difficulty and Streak (Flame,
  `flame` only when live, then "· best N" muted). Difficulty is one stacked bar (12px high, 2px ink border, `rounded-full`)
  of Easy (levels 1-3), Medium (4-7) and Hard (8-10) solves as `hit` at 35 / 65 / 100%, widths proportional to the counts
  (empty `key-gone` bar with no solves), with "Easy 20 · Medium 31 · Hard 4" under it (12px, muted) and the same text as
  its accessible label.
- Activity (`bubble`, heading "Activity"): "6 months | Full year" toggle (22px / 10px squares, ink outline pill),
  All / game filter chips (`press`, the chosen game takes its pastel), "N active days · current streak N" for the selected
  filter (the streak counts from today, or yesterday while today is unsolved), month labels over the weeks, Mon-Sun rows
  (labels Mon, Wed, Fri, Sun), then a Less / More legend. A day is marked when any game was solved; shade = games solved
  that day (`hit` at 35 / 65 / 100%); with one game chosen, shade = puzzles of it solved (1, 2, 3+). Today has an ink
  outline; days after today are not drawn. Hover (`title`) = "Nov 24 · Word guess: 2 solved (streak 2) · ..." or
  "nothing solved". Component: `ActivityCalendar` (also in /kit).
- Loading and error use `MessageCard`, like the Games tab. A new player sees zeros and an empty calendar.

### Games tab and one-game page (Task 11b)
- Games tab: heading "Games", then a grid of `GameTile`s (`sticker`, the game's pastel, min 420px high): name (800, 24px)
  with a "Level N" chip, a one-line description, then at the bottom a streak line (flame, filled `flame` only when live),
  a "Solved today" check when solved_today > 0, and a `press` pill link to `/games/[game]`.
  Never solved: "Solve one to start a streak" + "Try it" (sparkles). Lapsed: "No streak — solve today to start one" + "Play".
  Live: "N-day streak" + "Play". Loading and error use the feed's `MessageCard`.
- One-game page (`/games/[game]`): header with "All games" (arrow-left), the game's name (h1) and one "How to play" pill
  (info icon) that opens the game's How to play card as a panel beside the cards. Cards have no i button. Same feed
  behavior as For you.
  Unknown game: 404.

### Mini sudoku (Task 10)
- Calm paper grid: 2.5px ink outer border (rounded-tile), 2px ink box lines, 1px `empty-line` cell lines, every cell
  `bg-page`. Cells 52px on 6x6 (22px digits), 72px on 4x4 (30px). Givens extrabold ink, entries medium ink/70; a
  clash only turns the digit `error` (weight kept); the selected cell is `present` at 35%.
- Controls: plain digits 1..size + an eraser icon, no key boxes; a digit fades once it is on the board `size` times
  (still clickable); the status line shows only an error.
- Ended: the board fills blanks and wrong entries with the answer in `hit` (indigo); no clash marks remain; chips
  only (Gave up / Solved, time, "N mistakes", or a "No mistakes" badge when solved clean).

## Today's progress (sidebar)
No visible heading (the section keeps the accessible name "Today's progress"). The ring is 48px, 14px from the text.
- Goal = games with a streak of at least `STREAK_GOAL_MIN` (3) days, in `web/lib/progress.ts`.
- `TodayProgress {counted, keptToday, solvedToday, longestStreak}`:
  - counted > 0, not all kept: ring (`wg` track, `hit` arc) + "{kept} of {counted}" (800, 20px) + "streaks kept".
  - counted > 0, all kept: full ring + "All streaks kept".
  - counted = 0: no ring; "Solved today: N" + "Play a game 3 days in a row to add it here".
  - longestStreak > 0: flame + "Longest streak N".
- Real data from `GET /games` (`summarizeProgress`): counted = games with a live streak >= goal, keptToday = those solved
  today, solvedToday = solves today across games, longestStreak = the best streak any game has reached (`best_streak`).

## Motion
- When a guess is scored, its tiles pop in left to right (`animate-pop`, 60ms stagger, small scale
  bounce). Only guesses scored while on screen animate.
- The card flips (rotateY, 350ms ease-out) to and from How to play.
- A ruled-out key, clicked or typed, shakes once (`animate-shake`, 250ms).
- All three are off under `prefers-reduced-motion` (the flip is instant). No other entrance or hover
  animation beyond the button press.

## Copy rules
- Sentence case. No ALL-CAPS labels (the revealed word and tile letters are the exception).
- No "→" on buttons, no middle-dot-joined meta strings, no "please" or "successfully".
- App name: Nybblets. Game names: "Word guess", "Word ladder", "Mini sudoku".
