# Pass, not end Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scrolling past a card records a skip for the engine but never ends the card; a card ends only on solve, fail or Give up.

**Architecture:** A new `Card.passed` flag and `POST /cards/{id}/pass` (once-only, logs a `pass` event) replace the client's moved_on `/end`. `/end` accepts only `completed | gave_up`, always reveals the answer, and the reveal-on-request route goes away. CardFrame's leave path sends a pass and keeps the card playable; Task 8 will read each card's latest outcome.

**Tech Stack:** FastAPI, SQLModel, Alembic (SQLite + Postgres), pytest; Next.js 16, React, Vitest + RTL.

**Spec:** docs/superpowers/specs/2026-11-24-pass-not-end-design.md

## Global Constraints
- Answers never leave the server until a puzzle is over (solved, failed, gave up). With no moved_on end, only `/end` reveals.
- JSON snake_case. Services never raise HTTPException; routes map domain errors (unknown card 404).
- Every model change ships an Alembic migration; the drift test (`api/tests/test_migrations.py`) passes; CI runs Postgres.
- The event log is append-only.
- `SEEN_MS = 1500`, `LEAVE_DISTANCE = 2` unchanged; never-seen cards send nothing.
- A pass never changes a level. Pass kinds for Task 8: not started → skip; started → weak skip.
- Commit messages: no Co-Authored-By line. TDD every task.

## Review Focus
1. Page closes with a solving move in flight: the pass arrives (or not) but the recorded solve wins; the pass on a card with `result` set writes nothing.
2. Scroll past, come back, solve: the card plays normally, `/end` completes it, and the earlier pass stays in the log (Task 8 replaces it).
3. Pass twice (far, then leaving the feed): one `pass` event only.
4. Leaving the feed from a card that has a move in flight: no `/end` is sent; nothing hangs.
5. A card shown before this change with `end_reason="moved_on"` still reads back on repeat `/end` without error.

---

### Task 1: Server: pass route, /end without moved_on, no reveal route

**Files:**
- Modify: `api/app/models.py` (`Card.passed: bool = False`)
- Create: `api/migrations/versions/0002_card_passed.py` (add column `passed`, boolean, not null, server default false)
- Modify: `api/app/schemas.py` (`EndIn.reason: Literal["completed", "gave_up"]`; new `PassIn {started: bool, elapsed_ms: int >= 0, local_date: pattern}`; `EndOut.reveal: dict`; remove `RevealOut`)
- Modify: `api/app/services.py` (`pass_card`; `_end_out` always reveals; remove `reveal_card`)
- Modify: `api/app/routes/cards.py` (`POST /{card_id}/pass`; remove `GET /{card_id}/reveal`)
- Test: `api/tests/test_cards_api.py` (replace moved_on/reveal-route tests), `api/tests/test_migrations.py` if it lists revisions
- Modify: `api/CLAUDE.md` (Conventions: the answers line now says `/end` always reveals; passes are logged with `POST /cards/{id}/pass`)

**Interfaces:**
- Produces: `pass_card(session: Session, card_id: int, body: PassIn) -> None` (raises the existing unknown-card domain error); route `POST /cards/{card_id}/pass` → 200, no body. Event `type="pass"`.

- [ ] **Step 1: Write the failing tests**
  - `test_pass_marks_card_once`: serve a card, `POST /pass` twice with `{started: false, elapsed_ms: 2000, local_date}` → both 200; `card.passed is True`, `card.ended is False`; exactly one Event with `type == "pass"` and `elapsed_ms == 2000`.
  - `test_move_after_pass_plays_on`: pass, then a valid move → 200 and progress updated; then solve and `/end` completed → `reveal` has the answer.
  - `test_pass_ignored_when_over`: a solved-by-move card (result set, no `/end`) and an ended card: `POST /pass` → 200, `passed` stays False, no pass event.
  - `test_pass_unknown_card_404`.
  - `test_end_rejects_moved_on`: `/end` with `reason: "moved_on"` → 422.
  - `test_reveal_route_gone`: `GET /cards/{id}/reveal` → 404 or 405.
  - `test_old_moved_on_card_reads_back`: a card row with `ended=True, end_reason="moved_on"` set directly in the session; a repeat `/end` (gave_up) returns 200 with the reveal.
  - Migration: the drift test passes with the new column (add an assertion that `passed` exists after `upgrade head` if the file has a per-column check).
- [ ] **Step 2: Run** `cd api && uv run pytest tests/test_cards_api.py -v` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** as listed above. `pass_card`: unknown → error; `ended or result is not None` → return; atomic flip `passed False → True` (like `_flip`); on a flip, add the Event and commit. Delete tests that asserted the moved_on `reveal: null` and the reveal route; keep their intent in the new tests.
- [ ] **Step 4: Run** `cd api && uv run pytest -v` — Expected: all PASS, warning-free.
- [ ] **Step 5: Commit** `git commit -m "feat: pass marks a skip without ending the card"`

### Task 2: Client: leaving passes, the card stays playable

**Files:**
- Modify: `web/lib/types.ts` (`EndReason = "completed" | "gave_up"`; `PassIn = {started: boolean; elapsed_ms: number; local_date: string}`; `EndOut.reveal: Record<string, unknown>`)
- Modify: `web/lib/api.ts` (`passCard(cardId: number, body: Omit<PassIn, "local_date">): Promise<void>` with `keepalive: true`; remove `revealAnswer`)
- Modify: `web/lib/feedLogic.ts` (`leaveBody` → `passBody(card: Pick<CardView,"ended"|"started">, elapsedMs: number): Omit<PassIn,"local_date"> | null`; LEAVE_DISTANCE comment)
- Modify: `web/lib/activeCard.ts` (doc comment: callbacks pass, not end)
- Modify: `web/components/CardFrame.tsx` (leave sends a pass once per mount, does not set ended, keeps the card registered; remove Reveal answer, revealFailed, "Skipped"/"Moved on" labels)
- Test: `web/lib/feedLogic.test.ts`, `web/lib/api.test.ts`, `web/components/CardFrame.test.tsx`, `web/components/leaveFeed.test.tsx`, `web/components/Feed.test.tsx` (update moved_on expectations)
- Modify: `web/CLAUDE.md` ("Leaving a card"), `docs/design.md` (screen state 3: drop Moved on / Skipped / Reveal answer), `STATUS.md` (Decisions: pass-not-end; Task 8 guidance: outcome order ended > result > passed; pass kinds skip/weak skip; levels never move on a pass)

**Interfaces:**
- Consumes: Task 1's `POST /cards/{id}/pass` body `{started, elapsed_ms, local_date}`.

- [ ] **Step 1: Write the failing tests**
  - feedLogic `passBody`: `{ended:false, started:true}, 5000` → `{started: true, elapsed_ms: 5000}`; ended → null.
  - api `passCard(7, {started:false, elapsed_ms:0})` → POST `/api/cards/7/pass` with `keepalive: true` and a `local_date`.
  - CardFrame `it("passes a seen card when far, and keeps it playable")`: active for > SEEN_MS, then inactive + far → `passCard` called once, `endCard` not called, no Result section; back to active → typing works (onMove reaches `move`).
  - CardFrame `it("sends one pass even when far and the feed is left")`: far then `flushLeave()` → `passCard` called once.
  - CardFrame `it("has no Reveal answer and no Skipped or Moved on chips")`: after give up the result shows "Gave up"; nothing named "Reveal answer" exists anywhere in a rendered feed.
  - leaveFeed: leaving the feed (sidebar click / pagehide) passes seen cards and sends no `/end`.
- [ ] **Step 2: Run** `npm --prefix web test` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** CardFrame `leave(immediate)`: if ended, already passed this mount, or not seen → return; else `passCard(id, passBody(...))` (fire and forget, errors ignored), mark passed. Keep the pending registration while unended (a later flush is harmless). Remove `revealAnswer`, `answer`, `revealFailed`, `onReveal` and the moved-on stop labels; `stopLabelFor` keeps failedLabel and "Gave up".
- [ ] **Step 4: Run** `npm --prefix web test`, `npm --prefix web run lint`, and `cd api && uv run pytest -q` — Expected: all PASS.
- [ ] **Step 5: Browser check:** scroll 2 cards past a seen card, come back: it is still playable, no result panel; solve it: the result shows. Leave the feed via the sidebar and return: cards behave the same.
- [ ] **Step 6: Commit** `git commit -m "feat: leaving a card passes it instead of ending it"`
