"""The engine wired into the card routes: signals, levels, interest and the feed picker."""

import random

import pytest
from sqlmodel import select

from app import services
from app.models import Card, Event, GameState, Puzzle

DATE = "2026-12-01"


def _serve(session, game, source="games_tab", seed=1):
    return services.serve_cards(session, random.Random(seed), 1, source, DATE, game=game)[0].card_id


def _solution(session, card_id):
    session.expire_all()
    return session.get(Puzzle, session.get(Card, card_id).puzzle_id).solution


def _move(client, card_id, move):
    body = client.post(f"/cards/{card_id}/move", json={"move": move, "local_date": DATE}).json()
    assert body["error"] is None, (move, body)
    return body


def _end(client, card_id, reason, elapsed_ms=5000):
    response = client.post(f"/cards/{card_id}/end", json={
        "reason": reason, "elapsed_ms": elapsed_ms, "local_date": DATE})
    assert response.status_code == 200
    return response.json()


def _pass(client, card_id):
    response = client.post(f"/cards/{card_id}/pass", json={"elapsed_ms": 2000, "local_date": DATE})
    assert response.status_code == 200


def _solve_ladder(client, session, card_id):
    for word in _solution(session, card_id)["path"][1:]:
        body = _move(client, card_id, {"word": word})
    assert body["solved"]


def _solve_guess(client, session, card_id):
    assert _move(client, card_id, {"guess": _solution(session, card_id)["answer"]})["solved"]


def _wrong_guess(client, session, card_id):
    answer = _solution(session, card_id)["answer"]
    other = next(w for w in ("tree", "bees", "stone", "house", "planet", "garden")
                 if len(w) == len(answer) and w != answer)
    _move(client, card_id, {"guess": other})


def _state(session, game):
    session.expire_all()
    return session.get(GameState, game)


def _set_level(session, game, level):
    state = session.get(GameState, game)
    state.level = level
    session.commit()


def test_end_updates_state(client, session):
    ids = [_serve(session, "word_ladder", seed=s) for s in (1, 2)]
    outs = []
    for card_id in ids:
        _solve_ladder(client, session, card_id)
        outs.append(_end(client, card_id, "completed"))
    assert [o["signal"] for o in outs] == ["solve", "solve"]
    assert [(o["level_before"], o["level_after"]) for o in outs] == [(1, 1), (1, 2)]
    state = _state(session, "word_ladder")
    assert (state.level, state.fast_in_a_row) == (2, 0)
    assert state.interest == pytest.approx(1 + 0.9)


def test_slow_solve_resets_fast_run(client, session):
    first, second = _serve(session, "word_ladder", seed=1), _serve(session, "word_ladder", seed=2)
    _solve_ladder(client, session, first)
    _end(client, first, "completed")
    assert _state(session, "word_ladder").fast_in_a_row == 1
    _solve_ladder(client, session, second)
    out = _end(client, second, "completed", elapsed_ms=60_000)
    assert (out["level_before"], out["level_after"]) == (1, 1)
    assert _state(session, "word_ladder").fast_in_a_row == 0


def test_end_event_type_is_the_signal(client, session):
    card_id = _serve(session, "word_guess")
    _solve_guess(client, session, card_id)
    _end(client, card_id, "completed")
    session.expire_all()
    events = session.exec(select(Event).where(Event.card_id == card_id)).all()
    assert [e.type for e in events] == ["solve"]
    assert session.get(Card, card_id).signal == "solve"


def test_gave_up_lowers_level_and_clamps(client, session):
    _set_level(session, "word_guess", 3)
    card_id = _serve(session, "word_guess")
    _wrong_guess(client, session, card_id)
    out = _end(client, card_id, "gave_up")
    assert (out["signal"], out["level_before"], out["level_after"]) == ("gave_up", 3, 2)
    session.expire_all()
    assert [e.type for e in session.exec(select(Event).where(Event.card_id == card_id)).all()] == ["gave_up"]
    _set_level(session, "word_guess", 1)
    card_id = _serve(session, "word_guess", seed=2)
    _wrong_guess(client, session, card_id)
    out = _end(client, card_id, "gave_up")
    assert (out["level_before"], out["level_after"]) == (1, 1)
    assert _state(session, "word_guess").level == 1


def test_gave_up_counts_zero_interest(client, session):
    _end(client, _serve(session, "word_guess"), "gave_up")
    assert _state(session, "word_guess").interest == 0.0


def test_pass_never_changes_level(client, session):
    _set_level(session, "word_guess", 3)
    state = session.get(GameState, "word_guess")
    state.fast_in_a_row = 1
    session.commit()
    _pass(client, _serve(session, "word_guess"))
    state = _state(session, "word_guess")
    assert (state.level, state.fast_in_a_row) == (3, 1)


def test_pass_not_started_counts_skip(client, session):
    _pass(client, _serve(session, "word_guess"))
    assert _state(session, "word_guess").interest == -1


def test_passed_started_never_ended_counts_weak_skip(client, session):
    card_id = _serve(session, "word_guess")
    _wrong_guess(client, session, card_id)
    _pass(client, card_id)
    assert _state(session, "word_guess").interest == -0.5


def test_pass_then_later_solve_counts_only_solve(client, session):
    card_id = _serve(session, "word_guess")
    _pass(client, card_id)
    assert _state(session, "word_guess").interest == -1
    _solve_guess(client, session, card_id)
    out = _end(client, card_id, "completed")
    assert out["signal"] == "solve"
    assert _state(session, "word_guess").interest == 1


def test_like_adds_three_and_undo_removes_it(client, session):
    card_id = _serve(session, "word_guess")
    client.post(f"/cards/{card_id}/like", json={"local_date": DATE})
    assert _state(session, "word_guess").interest == 3
    client.request("DELETE", f"/cards/{card_id}/like", json={"local_date": DATE})
    assert _state(session, "word_guess").interest == 0
    client.post(f"/cards/{card_id}/show-less", json={"local_date": DATE})
    assert _state(session, "word_guess").interest == -3


def test_liked_solve_counts_four(client, session):
    card_id = _serve(session, "word_guess")
    _solve_guess(client, session, card_id)
    _end(client, card_id, "completed")
    client.post(f"/cards/{card_id}/like", json={"local_date": DATE})
    assert _state(session, "word_guess").interest == 4


def test_legacy_moved_on_counts_skip(client, session):
    card_id = _serve(session, "word_guess")
    card = session.get(Card, card_id)
    card.ended, card.end_reason, card.started = True, "moved_on", True
    session.commit()
    assert services.interest_scores(session)["word_guess"] == -1
    assert _state(session, "word_guess").interest == -1


def test_interest_uses_newest_cards_of_all_sources(client, session):
    liked = _serve(session, "word_guess")
    client.post(f"/cards/{liked}/like", json={"local_date": DATE})
    _serve(session, "word_ladder", source="feed")  # one newer card ages the like by one step
    assert services.interest_scores(session)["word_guess"] == pytest.approx(3 * 0.9)


def _no_three_in_a_row(games):
    return all(not (a == b == c) for a, b, c in zip(games, games[1:], games[2:]))


def test_feed_never_serves_a_game_three_times_in_a_row(client):
    games = []
    for _ in range(5):
        cards = client.get(f"/feed/next?count=10&local_date={DATE}").json()
        games += [c["game"] for c in cards]
    assert len(games) == 50
    assert _no_three_in_a_row(games)
    assert set(games) == {"word_guess", "word_ladder", "mini_sudoku"}


def test_feed_recent_ignores_games_tab_cards(session):
    for seed in range(30):
        _serve(session, "word_guess", source="feed", seed=seed)
        _serve(session, "word_guess", source="feed", seed=seed + 100)
        _serve(session, "word_ladder", source="games_tab", seed=seed)  # doesn't break the word guess run
        card = services.serve_cards(session, random.Random(seed), 1, "feed", DATE)[0]
        assert card.game != "word_guess"


def test_feed_counts_cards_picked_earlier_in_the_same_call(session):
    for seed in range(30):
        games = [c.game for c in services.serve_cards(session, random.Random(seed), 10, "feed", DATE)]
        assert _no_three_in_a_row(games)


def test_feed_serves_each_games_level(client, session):
    _set_level(session, "word_ladder", 3)
    cards = client.get(f"/feed/next?count=10&local_date={DATE}").json()
    assert all(c["level"] == (3 if c["game"] == "word_ladder" else 1) for c in cards)
    assert any(c["game"] == "word_ladder" for c in cards)


def test_solving_move_without_end_counts_solve(client, session):
    card_id = _serve(session, "word_guess")
    _pass(client, card_id)
    _solve_guess(client, session, card_id)  # e.g. the page closed before /end arrived
    assert _state(session, "word_guess").interest == 1


def test_untouched_give_up_keeps_level(client, session):
    _set_level(session, "word_guess", 3)
    state = session.get(GameState, "word_guess")
    state.fast_in_a_row = 1
    session.commit()
    card_id = _serve(session, "word_guess")
    out = _end(client, card_id, "gave_up")
    assert (out["signal"], out["level_before"], out["level_after"]) == ("gave_up", 3, 3)
    assert out["reveal"]["answer"] == _solution(session, card_id)["answer"]
    state = _state(session, "word_guess")
    assert (state.level, state.fast_in_a_row, state.interest) == (3, 1, 0)


def test_give_up_after_only_rejected_moves_keeps_level(client, session):
    """Typing and clicking that the server never accepted is not a valid move: the server's card.started decides."""
    _set_level(session, "word_guess", 3)
    card_id = _serve(session, "word_guess")
    rejected = client.post(f"/cards/{card_id}/move", json={"move": {"guess": "zz"}, "local_date": DATE}).json()
    assert rejected["error"] is not None
    response = client.post(f"/cards/{card_id}/end", json={  # an old client still sending started: ignored
        "reason": "gave_up", "started": True, "elapsed_ms": 5000, "local_date": DATE})
    assert response.status_code == 200
    out = response.json()
    assert (out["signal"], out["level_before"], out["level_after"]) == ("gave_up", 3, 3)


def test_give_up_after_an_accepted_move_lowers_level(client, session):
    _set_level(session, "word_guess", 3)
    card_id = _serve(session, "word_guess")
    _wrong_guess(client, session, card_id)
    out = _end(client, card_id, "gave_up")
    assert (out["signal"], out["level_before"], out["level_after"]) == ("gave_up", 3, 2)
