"""GET /stats: totals, the per-game table and the calendar's days."""

import pytest

from app.models import Card, Event, GameState, Puzzle

TODAY = "2026-12-10"


def _play(session, game, level, date, result="solved", signal=None):
    """One finished card. Solved cards default to signal "solve", failed to "fail"; signal=False: no /end yet."""
    puzzle = Puzzle(game=game, level=level)
    session.add(puzzle)
    session.flush()
    if signal is None and result is not None:
        signal = "solve" if result == "solved" else "fail"
    signal = signal or None
    card = Card(puzzle_id=puzzle.id, source="games_tab", local_date=date, result=result,
                ended=signal is not None, signal=signal)
    session.add(card)
    session.flush()
    if signal:
        session.add(Event(card_id=card.id, game=game, type=signal, local_date=date))
    session.commit()
    return card


def _stats(client, date=TODAY):
    response = client.get(f"/stats?local_date={date}")
    assert response.status_code == 200, response.text
    return response.json()


def test_stats_empty(client):
    body = _stats(client)
    assert body["solved"] == 0 and body["win_rate"] == 0 and body["best_streak"] == 0
    assert body["days"] == []
    assert [g["game"] for g in body["per_game"]] == ["word_guess", "word_ladder", "mini_sudoku"]
    assert [g["name"] for g in body["per_game"]] == ["Word guess", "Word ladder", "Mini sudoku"]
    for g in body["per_game"]:
        assert (g["level"], g["streak"], g["best_streak"], g["easy"], g["medium"], g["hard"]) == (1, 0, 0, 0, 0, 0)


def test_stats_buckets(client, session):
    for level in (2, 5, 9):
        _play(session, "word_guess", level, TODAY)
    _play(session, "word_guess", 3, TODAY)   # easy edge
    _play(session, "word_guess", 4, TODAY)   # medium edges: 4 and 7
    _play(session, "word_guess", 7, TODAY)
    _play(session, "word_guess", 8, TODAY)   # hard edge
    row = _stats(client)["per_game"][0]
    assert (row["easy"], row["medium"], row["hard"]) == (2, 3, 2)


def test_win_rate(client, session):
    for _ in range(3):
        _play(session, "word_guess", 1, TODAY)
    _play(session, "word_guess", 1, TODAY, result=None, signal="gave_up")
    body = _stats(client)
    assert body["win_rate"] == 0.75
    assert body["solved"] == 3


def test_win_rate_counts_fails_and_skips_unended_cards(client, session):
    _play(session, "word_guess", 1, TODAY)
    _play(session, "word_guess", 1, TODAY, result="failed")
    _play(session, "word_guess", 1, TODAY, result=None, signal=None)  # passed, never ended
    assert _stats(client)["win_rate"] == 0.5


def test_solves_and_fails_count_by_result_even_without_an_end(client, session):
    """A solve or fail whose /end never landed counts in both solved and win_rate; gave up needs its /end."""
    _play(session, "word_guess", 1, TODAY)  # solved and ended
    for _ in range(2):
        _play(session, "word_guess", 1, TODAY, signal=False)  # solved, the page closed before /end
    _play(session, "word_guess", 1, TODAY, result="failed", signal=False)  # failed, no /end
    _play(session, "word_guess", 1, TODAY, result=None, signal="gave_up")
    body = _stats(client)
    assert body["solved"] == 3
    assert body["win_rate"] == 0.6  # 3 solves / (3 solves + 1 fail + 1 gave up)


def test_per_game_streak_level_and_best(client, session):
    for game, values in (("word_ladder", (4, 3, 7, "2026-12-09")), ("mini_sudoku", (2, 5, 9, "2026-12-01"))):
        state = session.get(GameState, game) or GameState(game=game)
        state.level, state.streak_days, state.best_streak, state.streak_last_date = values
        session.add(state)
    session.commit()
    body = _stats(client)
    ladder, sudoku = body["per_game"][1], body["per_game"][2]
    assert (ladder["level"], ladder["streak"], ladder["best_streak"]) == (4, 3, 7)
    assert (sudoku["level"], sudoku["streak"], sudoku["best_streak"]) == (2, 0, 9)  # lapsed
    assert body["best_streak"] == 9


def test_days_counts_and_streak_as_of_day_across_a_gap(client, session):
    for date in ("2026-12-01", "2026-12-02", "2026-12-04"):
        _play(session, "word_guess", 1, date)
    _play(session, "word_guess", 1, "2026-12-04")
    _play(session, "mini_sudoku", 1, "2026-12-04")
    days = {d["date"]: d["games"] for d in _stats(client)["days"]}
    assert list(days) == ["2026-12-01", "2026-12-02", "2026-12-04"]  # oldest first, empty days left out
    assert days["2026-12-01"] == [{"game": "word_guess", "solved": 1, "streak": 1}]
    assert days["2026-12-02"] == [{"game": "word_guess", "solved": 1, "streak": 2}]
    assert days["2026-12-04"] == [{"game": "word_guess", "solved": 2, "streak": 1},
                                  {"game": "mini_sudoku", "solved": 1, "streak": 1}]


def test_days_window_is_371_days_and_streak_counts_older_solves(client, session):
    _play(session, "word_guess", 1, "2025-12-05")   # 371 days back incl. today: first day in
    _play(session, "word_guess", 1, "2025-12-04")   # one older: out of the list
    _play(session, "word_guess", 1, "2026-12-11")   # after local_date: out
    days = _stats(client)["days"]
    assert [d["date"] for d in days] == ["2025-12-05"]
    assert days[0]["games"] == [{"game": "word_guess", "solved": 1, "streak": 2}]  # the older solve still counts


def test_failed_cards_are_not_activity(client, session):
    _play(session, "word_guess", 1, TODAY, result="failed")
    assert _stats(client)["days"] == []


@pytest.mark.parametrize("query", ["", "?local_date=2026-02-30", "?local_date=nope"])
def test_bad_local_date_is_422(client, query):
    assert client.get(f"/stats{query}").status_code == 422
