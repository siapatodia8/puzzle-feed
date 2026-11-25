"""Streaks, streak slots in the feed, and the Games API."""

import random

import pytest
from sqlmodel import select
from test_word_guess import wrong_words

from app import services
from app.games import GAMES
from app.games.word_guess import WordGuess
from app.models import Card, GameState, Puzzle
from app.schemas import CardOut

YESTERDAY, TODAY = "2026-12-01", "2026-12-02"


def _set_streak(session, game, days, last_date, best=None, level=None):
    state = session.get(GameState, game) or GameState(game=game)
    state.streak_days, state.streak_last_date = days, last_date
    state.best_streak = days if best is None else best
    if level is not None:
        state.level = level
    session.add(state)
    session.commit()


def _state(session, game):
    session.expire_all()
    return session.get(GameState, game)


def _feed(client, count, date=TODAY):
    response = client.get(f"/feed/next?count={count}&local_date={date}")
    assert response.status_code == 200
    return response.json()


def _tab(client, game, date=TODAY):
    response = client.get(f"/games/{game}/puzzle?local_date={date}")
    assert response.status_code == 200, response.text
    return response.json()


def _solution(session, card_id):
    session.expire_all()
    return session.get(Puzzle, session.get(Card, card_id).puzzle_id).solution


def _move(client, card_id, move, date=TODAY):
    body = client.post(f"/cards/{card_id}/move", json={"move": move, "local_date": date}).json()
    assert body["error"] is None, (move, body)
    return body


def _solve_guess(client, session, card_id, date=TODAY):
    assert _move(client, card_id, {"guess": _solution(session, card_id)["answer"]}, date)["solved"]
    response = client.post(f"/cards/{card_id}/end", json={
        "reason": "completed", "started": True, "elapsed_ms": 5000, "local_date": date})
    assert response.status_code == 200


def _games(client, date=TODAY):
    response = client.get(f"/games?local_date={date}")
    assert response.status_code == 200
    return {g["game"]: g for g in response.json()}


# --- streak slots in the feed ---

def test_streak_game_forced_early(client, session):
    _set_streak(session, "mini_sudoku", 2, YESTERDAY)
    games = [c["game"] for c in _feed(client, 3)]
    assert "mini_sudoku" in games
    assert games[0] == "mini_sudoku"


def test_first_three_cards_are_the_longest_streaks(client, session):
    _set_streak(session, "word_guess", 2, YESTERDAY)
    _set_streak(session, "word_ladder", 7, TODAY)
    _set_streak(session, "mini_sudoku", 4, YESTERDAY)
    assert [c["game"] for c in _feed(client, 3)] == ["word_ladder", "mini_sudoku", "word_guess"]


@pytest.mark.parametrize("seed", range(5))
def test_fourth_streak_comes_at_feed_card_index_four(session, monkeypatch, seed):
    # only three games exist, so register a fourth one for this test (CardOut's GameId check skipped)
    monkeypatch.setitem(GAMES, "word_guess_two", WordGuess())
    monkeypatch.setattr(services, "CardOut", CardOut.model_construct)
    _set_streak(session, "word_guess", 4, YESTERDAY)
    _set_streak(session, "word_ladder", 3, YESTERDAY)
    _set_streak(session, "mini_sudoku", 5, YESTERDAY)
    _set_streak(session, "word_guess_two", 1, YESTERDAY)  # no cards yet, so the picker can't pick it before its slot
    games = [c.game for c in services.serve_cards(session, random.Random(seed), 5, "feed", TODAY)]
    assert games[:3] == ["mini_sudoku", "word_guess", "word_ladder"]
    assert games[3] != "word_guess_two"  # card index 3: no slot
    assert games[4] == "word_guess_two"  # card index 4: the spread slot


def test_streak_game_forced_once_per_day_across_calls(client, session):
    _set_streak(session, "word_guess", 5, YESTERDAY)
    _set_streak(session, "word_ladder", 3, YESTERDAY)
    assert [c["game"] for c in _feed(client, 1)] == ["word_guess"]
    assert [c["game"] for c in _feed(client, 1)] == ["word_ladder"]


def test_solved_today_streak_game_not_forced(client, session):
    _set_streak(session, "word_guess", 5, YESTERDAY)
    _set_streak(session, "word_ladder", 3, YESTERDAY)
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    assert [c["game"] for c in _feed(client, 1)] == ["word_ladder"]


def test_games_tab_card_does_not_use_up_the_feed_slot(client, session):
    _set_streak(session, "word_ladder", 3, YESTERDAY)
    assert _tab(client, "word_guess")["game"] == "word_guess"  # games tab never uses slots
    _tab(client, "word_ladder")  # shown in the Games tab, not in the feed
    assert [c["game"] for c in _feed(client, 1)] == ["word_ladder"]


def test_lapsed_streak_not_forced(client, session):
    _set_streak(session, "word_ladder", 9, "2026-11-29")  # last solve 3+ days before every date below
    firsts = []
    for day in range(2, 12):  # a new date each time, so each card is that day's first feed card
        card = services.serve_cards(session, random.Random(day), 1, "feed", f"2026-12-{day:02d}")[0]
        firsts.append(card.game)
        assert card.streak == 0
    assert set(firsts) != {"word_ladder"}  # a live streak would make every first card word ladder
    assert len(set(firsts)) > 1


# --- recording solves ---

def test_games_tab_solve_extends_streak(client, session):
    _set_streak(session, "word_guess", 2, YESTERDAY, best=6)
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date, state.best_streak) == (3, TODAY, 6)


def test_second_solve_same_day_counts_once(client, session):
    _set_streak(session, "word_guess", 2, YESTERDAY)
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date, state.best_streak) == (3, TODAY, 3)


def test_first_solve_starts_streak_and_best(client, session):
    card_id = _tab(client, "word_guess")["card_id"]
    assert _move(client, card_id, {"guess": _solution(session, card_id)["answer"]})["solved"]  # no /end needed
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date, state.best_streak) == (1, TODAY, 1)


def test_feed_solve_counts_and_gap_resets(client, session):
    _set_streak(session, "word_guess", 4, "2026-11-28", best=4)
    card_id = services.serve_cards(session, random.Random(1), 1, "feed", TODAY, game="word_guess")[0].card_id
    _solve_guess(client, session, card_id)
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date, state.best_streak) == (1, TODAY, 4)


def test_give_up_never_touches_streak(client, session):
    _set_streak(session, "word_guess", 2, YESTERDAY)
    card_id = _tab(client, "word_guess")["card_id"]
    _move(client, card_id, {"guess": "tree" if _solution(session, card_id)["answer"] != "tree" else "bees"})
    client.post(f"/cards/{card_id}/end", json={
        "reason": "gave_up", "started": True, "elapsed_ms": 5000, "local_date": TODAY})
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date) == (2, YESTERDAY)


def test_failed_card_never_touches_streak(client, session):
    _set_streak(session, "word_guess", 2, YESTERDAY)
    card_id = _tab(client, "word_guess")["card_id"]
    answer = _solution(session, card_id)["answer"]
    session.expire_all()
    max_guesses = session.get(Puzzle, session.get(Card, card_id).puzzle_id).public["max_guesses"]
    for word in wrong_words(answer, max_guesses):
        body = _move(client, card_id, {"guess": word})
    assert body["progress"]["out_of_guesses"]  # lives left: the card waits for a life or a decline
    assert _move(client, card_id, {"decline": True})["failed"]
    assert client.post(f"/cards/{card_id}/end", json={
        "reason": "completed", "started": True, "elapsed_ms": 5000, "local_date": TODAY}).json()["signal"] == "fail"
    state = _state(session, "word_guess")
    assert (state.streak_days, state.streak_last_date, state.best_streak) == (2, YESTERDAY, 2)


def test_card_streak_shows_live_streak(client, session):
    _set_streak(session, "word_guess", 4, YESTERDAY)
    assert _tab(client, "word_guess")["streak"] == 4
    assert _tab(client, "word_ladder")["streak"] == 0
    feed_card = _feed(client, 1)[0]
    assert (feed_card["game"], feed_card["streak"]) == ("word_guess", 4)
    assert _tab(client, "word_guess", date="2026-12-04")["streak"] == 0  # missed a day


# --- GET /games ---

def test_games_endpoint(client, session):
    _set_streak(session, "word_ladder", 3, YESTERDAY, best=8, level=4)
    _set_streak(session, "mini_sudoku", 5, "2026-11-20", best=5)  # lapsed
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    _solve_guess(client, session, _tab(client, "word_guess")["card_id"])
    _tab(client, "word_ladder")  # shown, not solved
    response = client.get(f"/games?local_date={TODAY}")
    assert response.status_code == 200
    body = response.json()
    assert [g["game"] for g in body] == ["word_guess", "word_ladder", "mini_sudoku"]
    assert body[0] == {"game": "word_guess", "name": "Word guess", "description": GAMES["word_guess"].description,
                       "streak": 1, "best_streak": 1, "level": 2, "solved_today": 2}  # two fast solves: level 2
    assert {k: body[1][k] for k in ("name", "streak", "best_streak", "level", "solved_today")} == {
        "name": "Word ladder", "streak": 3, "best_streak": 8, "level": 4, "solved_today": 0}
    assert {k: body[2][k] for k in ("name", "streak", "best_streak", "solved_today")} == {
        "name": "Mini sudoku", "streak": 0, "best_streak": 5, "solved_today": 0}
    assert "started" not in body[0]


def test_never_solved_game(client):
    games = _games(client)
    assert len(games) == 3
    for game in games.values():
        assert (game["streak"], game["best_streak"], game["level"], game["solved_today"]) == (0, 0, 1, 0)


def test_solved_today_counts_only_that_date(client, session):
    _solve_guess(client, session, _tab(client, "word_guess", date=YESTERDAY)["card_id"], date=YESTERDAY)
    assert _games(client, date=YESTERDAY)["word_guess"]["solved_today"] == 1
    assert _games(client, date=TODAY)["word_guess"]["solved_today"] == 0
    assert _games(client, date=TODAY)["word_guess"]["streak"] == 1  # solved yesterday: still live


def test_games_endpoint_bad_date(client):
    assert client.get("/games?local_date=2026-12").status_code == 422
    assert client.get("/games").status_code == 422


# --- GET /games/{game}/puzzle ---

def test_puzzle_route_returns_games_tab_card(client, session):
    _set_streak(session, "mini_sudoku", 0, None, level=3)
    card = _tab(client, "mini_sudoku")
    assert (card["game"], card["level"], card["ended"], card["result"]) == ("mini_sudoku", 3, False, None)
    session.expire_all()
    row = session.get(Card, card["card_id"])
    assert (row.source, row.local_date) == ("games_tab", TODAY)
    assert "solution" not in card and "answer" not in str(card["puzzle"])


def test_puzzle_route_unknown_game(client, session):
    assert client.get(f"/games/chess/puzzle?local_date={TODAY}").status_code == 404
    session.expire_all()
    assert session.exec(select(Card)).all() == []


def test_puzzle_route_bad_date(client):
    assert client.get("/games/word_guess/puzzle?local_date=12/02/2026").status_code == 422
    assert client.get("/games/word_guess/puzzle").status_code == 422
