"""Build a lived-in demo database: about 6 months of play, through the real services.

Run from api/: `uv run python -m scripts.seed_demo` (writes ./demo.db, deleting any old one first).
Every card is served, played and ended by app.services, so levels, streaks, events, interest and the Stats
calendar are made by the engine itself. The story it leaves (spec: docs/superpowers/specs/2026-11-25-demo-seed-design.md):
- Word ladder: the favorite. 21-day live streak, level 6, Liked a lot lately.
- Mini sudoku: 7-day live streak (best 15, back when it was 6x6), level 3 with one fast solve counted,
  so one more fast 4x4 solve levels it up to 6x6 live.
- Word guess: streak broken (best 12, last solve 3 days ago), level 4, skipped and marked Less lately.
- Nothing played today: 3 lives, and the feed opens with the streak games.
"""

import random
import sys
from datetime import date, timedelta
from pathlib import Path

from sqlmodel import Session, func, select

from app import services
from app.db import init_db, make_engine
from app.models import Card, GameState, Puzzle
from app.schemas import EndIn, PassIn
from app.words import allowed_words

HISTORY_DAYS = 185  # a little over 26 weeks: fills the Stats 6-month calendar
FAST_MS, SLOW_MS = 20_000, 200_000
RECENT_DAYS = 10  # the last days shape interest: ladder Liked, word guess skipped


# Which days back (1 = yesterday) each game is solved on. Runs are what make the streaks.
LADDER_DAYS = set(range(1, 22)) | {d for d in range(23, HISTORY_DAYS + 1) if d % 7}  # live 21; older runs of 6
SUDOKU_DAYS = (set(range(1, 8)) | set(range(60, 75))  # live 7; best 15 (days 60-74, during its 6x6 spell)
               | {d for d in range(9, HISTORY_DAYS + 1) if d % 3 == 0 and d != 75})  # else every third day
GUESS_DAYS = ({3} | set(range(30, 42))  # last solve 3 days ago (streak broken); best 12 (days 30-41)
              | {d for d in range(43, HISTORY_DAYS + 1) if d % 4 == 0})  # else every fourth day
NO_TRY_GIVE_UP_EVERY = 3  # every 3rd day: one Give up before any move (a loss for Stats; levels stay put)


def _target(game: str, d: int) -> int:
    """The level each game drifts toward on day d back: climbing over the months, then settling."""
    if game == "word_ladder":
        return 1 if d > 128 else 2 if d > 106 else 3 if d > 84 else 4 if d > 62 else 5 if d > 40 else 6
    if game == "mini_sudoku":  # up to 4 (6x6) for a while, then back to 3 (4x4)
        return 1 if d > 125 else 2 if d > 100 else 3 if d > 85 else 4 if d > 45 else 3
    return 1 if d > 125 else 2 if d > 100 else 3 if d > 75 else 4


class _Player:
    def __init__(self, session: Session, rng: random.Random, today: date):
        self.session, self.rng, self.today = session, rng, today

    def day(self, d: int) -> str:
        return (self.today - timedelta(days=d)).isoformat()

    def serve(self, game: str, d: int) -> int:
        return services.serve_cards(self.session, self.rng, 1, "feed", self.day(d), game=game)[0].card_id

    def _puzzle(self, card_id: int) -> Puzzle:
        return self.session.get(Puzzle, self.session.get(Card, card_id).puzzle_id)

    def _move(self, card_id: int, move: dict, d: int) -> None:
        out = services.apply_move(self.session, card_id, move, self.day(d))
        assert out.error is None, (move, out.error)

    def _wrong_guess(self, card_id: int, d: int) -> None:
        answer = self._puzzle(card_id).solution["answer"]
        words = [w for w in allowed_words(len(answer)) if w != answer]
        self._move(card_id, {"guess": self.rng.choice(words)}, d)

    def one_move(self, game: str, card_id: int, d: int) -> None:
        """One valid move that doesn't solve the card."""
        puzzle = self._puzzle(card_id)
        if game == "word_guess":
            self._wrong_guess(card_id, d)
        elif game == "word_ladder":
            self._move(card_id, {"word": puzzle.solution["path"][1]}, d)
        else:
            r, c = next((r, c) for r, row in enumerate(puzzle.public["grid"]) for c, v in enumerate(row) if not v)
            self._move(card_id, {"row": r, "col": c, "value": puzzle.solution["grid"][r][c]}, d)

    def solve(self, game: str, card_id: int, d: int, fast: bool) -> None:
        puzzle = self._puzzle(card_id)
        if game == "word_guess":
            if not fast or self.rng.random() < 0.5:  # a slow solve always has a wrong guess first
                self._wrong_guess(card_id, d)
            self._move(card_id, {"guess": puzzle.solution["answer"]}, d)
        elif game == "word_ladder":
            for word in puzzle.solution["path"][1:]:
                self._move(card_id, {"word": word}, d)
        else:
            for r, row in enumerate(puzzle.public["grid"]):
                for c, value in enumerate(row):
                    if not value:
                        self._move(card_id, {"row": r, "col": c, "value": puzzle.solution["grid"][r][c]}, d)
        self.end(card_id, "completed", FAST_MS if fast else SLOW_MS, d)

    def end(self, card_id: int, reason: str, elapsed_ms: int, d: int) -> None:
        services.end_card(self.session, card_id, EndIn(reason=reason, elapsed_ms=elapsed_ms, local_date=self.day(d)))

    def give_up(self, game: str, d: int, tried: bool) -> None:
        card_id = self.serve(game, d)
        if tried:
            self.one_move(game, card_id, d)
        self.end(card_id, "gave_up", SLOW_MS, d)

    def skip(self, game: str, d: int, less: bool = False) -> None:
        card_id = self.serve(game, d)
        services.pass_card(self.session, card_id, PassIn(elapsed_ms=5_000, local_date=self.day(d)))
        if less:
            services.react(self.session, card_id, "show_less", self.day(d))

    def play_solve(self, game: str, d: int, fast: bool, like: bool = False) -> None:
        card_id = self.serve(game, d)
        self.solve(game, card_id, d, fast)
        if like:
            services.react(self.session, card_id, "like", self.day(d))


def seed(session: Session, rng: random.Random, today: date) -> None:
    """Play HISTORY_DAYS days, oldest first, ending yesterday. Nothing is played on `today`."""
    player = _Player(session, rng, today)
    solve_days = {"word_guess": GUESS_DAYS, "mini_sudoku": SUDOKU_DAYS, "word_ladder": LADDER_DAYS}
    last_sudoku = min(SUDOKU_DAYS)
    for d in range(HISTORY_DAYS, 0, -1):
        recent = d <= RECENT_DAYS
        if d % NO_TRY_GIVE_UP_EVERY == 2:
            player.give_up(rng.choice(["word_ladder", "mini_sudoku"]), d, tried=False)
        if recent and d not in GUESS_DAYS:
            player.skip("word_guess", d, less=d == 2)  # lately word guess gets scrolled past
        for game, days in solve_days.items():  # ladder last each day: the newest cards are the favorite's
            if d not in days:
                continue
            state = session.get(GameState, game) or GameState(game=game)
            target = _target(game, d)
            if state.level > target:  # step down: a Give up after one valid move costs a level
                player.give_up(game, d, tried=True)
            # Below target: fast solves (two in a row = +1). At target: slow, except the very last sudoku
            # solve, which is fast so the demo needs only one more fast solve to level up.
            fast = state.level < target or (game == "mini_sudoku" and d == last_sudoku)
            player.play_solve(game, d, fast, like=game == "word_ladder" and recent and d % 2 == 1)


def main(db_path: Path = Path("demo.db"), today: date | None = None) -> None:
    db_path = Path(db_path)
    db_path.unlink(missing_ok=True)
    engine = make_engine(f"sqlite:///{db_path}")
    init_db(engine)
    with Session(engine) as session:
        seed(session, random.Random(2026), today or date.today())
        games = services.list_games(session, (today or date.today()).isoformat())
        cards = session.exec(select(func.count()).select_from(Card)).one()
    engine.dispose()
    summary = ", ".join(f"{g.name}: level {g.level}, streak {g.streak} (best {g.best_streak})" for g in games)
    print(f"Seeded {db_path}: {cards} cards. {summary}", file=sys.stderr)


if __name__ == "__main__":
    main()
