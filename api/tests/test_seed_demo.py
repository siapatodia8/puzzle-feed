"""The demo seed: the story it leaves (docs/superpowers/specs/2026-11-25-demo-seed-design.md)."""

import random
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date, timedelta

import pytest
from sqlmodel import Session, func, select

from app import services
from app.db import init_db, make_engine
from app.models import Card, GameState, LifeUse, Puzzle
from app.schemas import EndIn
from app.words import allowed_words
from scripts.seed_demo import main, seed

TODAY = date(2026, 11, 30)
TODAY_S = TODAY.isoformat()


def _day(days_back: int) -> str:
    return (TODAY - timedelta(days=days_back)).isoformat()


@contextmanager
def _seeded() -> Iterator[Session]:
    engine = make_engine("sqlite://")
    init_db(engine)
    with Session(engine) as session:
        seed(session, random.Random(2026), TODAY)
        yield session
    engine.dispose()


@pytest.fixture(scope="module")
def seeded() -> Iterator[Session]:
    with _seeded() as session:
        yield session


def test_streaks_and_levels(seeded):
    states = {g: seeded.get(GameState, g) for g in ("word_ladder", "mini_sudoku", "word_guess")}
    live = {g.game: g.streak for g in services.list_games(seeded, TODAY_S)}

    assert live == {"word_ladder": 21, "mini_sudoku": 7, "word_guess": 0}
    assert {g: s.best_streak for g, s in states.items()} == {"word_ladder": 21, "mini_sudoku": 15, "word_guess": 12}
    assert {g: s.streak_last_date for g, s in states.items()} == {
        "word_ladder": _day(1), "mini_sudoku": _day(1), "word_guess": _day(3)}
    assert states["word_ladder"].level in (5, 6)
    assert states["mini_sudoku"].level == 3
    assert states["mini_sudoku"].fast_in_a_row == 1
    assert states["word_guess"].level == 4


def test_nothing_played_today(seeded):
    assert seeded.exec(select(func.count()).select_from(Card).where(Card.local_date == TODAY_S)).one() == 0
    assert seeded.exec(select(func.count()).select_from(LifeUse).where(LifeUse.local_date == TODAY_S)).one() == 0


def test_history_shape(seeded):
    dates = seeded.exec(select(Card.local_date)).all()
    solve_days = set(seeded.exec(select(Card.local_date).where(Card.result == "solved")).all())
    span = {_day(n) for n in range(1, 186)}

    assert _day(185) <= min(dates) <= _day(182)  # the 6-month calendar (26 weeks) is filled from its first week
    assert len(solve_days) >= 120
    assert len(span - solve_days) >= 5


def test_stats_look_real(seeded):
    stats = services.get_stats(seeded, TODAY_S)

    assert 0.75 <= stats.win_rate <= 0.85
    assert stats.best_streak == 21
    for row in stats.per_game:
        assert row.easy > 0 and row.medium > 0, row.game


def test_interest_favors_ladder(seeded):
    scores = services.interest_scores(seeded)
    seeded.rollback()  # interest_scores writes the GameState cache; keep the shared fixture unchanged

    assert scores["word_ladder"] > scores["mini_sudoku"] > scores["word_guess"]
    assert scores["word_guess"] < 0


def test_feed_opens_with_streak_games():
    with _seeded() as session:
        cards = services.serve_cards(session, random.Random(1), 2, "feed", TODAY_S)
        assert [c.game for c in cards] == ["word_ladder", "mini_sudoku"]


def _solve_sudoku(session: Session, card_id: int) -> None:
    puzzle = session.get(Puzzle, session.get(Card, card_id).puzzle_id)
    for r, row in enumerate(puzzle.public["grid"]):
        for c, value in enumerate(row):
            if not value:
                services.apply_move(session, card_id, {"row": r, "col": c, "value": puzzle.solution["grid"][r][c]},
                                    TODAY_S)


def test_sudoku_level_up_demo():
    with _seeded() as session:
        card = services.serve_game_card(session, random.Random(1), "mini_sudoku", TODAY_S)
        assert (card.level, card.puzzle["size"]) == (3, 4)

        _solve_sudoku(session, card.card_id)
        end = services.end_card(session, card.card_id,
                                EndIn(reason="completed", elapsed_ms=20_000, local_date=TODAY_S))
        assert (end.level_before, end.level_after) == (3, 4)

        nxt = services.serve_game_card(session, random.Random(2), "mini_sudoku", TODAY_S)
        assert nxt.puzzle["size"] == 6


def test_word_guess_give_up_demo():
    with _seeded() as session:
        card = services.serve_game_card(session, random.Random(1), "word_guess", TODAY_S)
        answer = session.get(Puzzle, session.get(Card, card.card_id).puzzle_id).solution["answer"]
        wrong = next(w for w in allowed_words(len(answer)) if w != answer)
        out = services.apply_move(session, card.card_id, {"guess": wrong}, TODAY_S)
        assert out.error is None

        end = services.end_card(session, card.card_id, EndIn(reason="gave_up", elapsed_ms=30_000, local_date=TODAY_S))
        assert (end.level_before, end.level_after) == (4, 3)


def test_main_rebuilds_from_scratch(tmp_path):
    path = tmp_path / "demo.db"

    def card_count() -> int:
        engine = make_engine(f"sqlite:///{path}")
        with Session(engine) as session:
            n = session.exec(select(func.count()).select_from(Card)).one()
        engine.dispose()
        return n

    main(path, today=TODAY)
    first = card_count()
    main(path, today=TODAY)

    assert first > 0
    assert card_count() == first
