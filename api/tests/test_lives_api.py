"""Daily lives: 3 per local date, shared by all games, spent by a game's life move."""

import random

import pytest
from sqlmodel import select
from test_word_guess import wrong_words

from app import services
from app.engine.lives import MAX_LIVES, lives_left
from app.models import Card, Event, GameState, LifeUse, Puzzle

DATE, NEXT_DAY = "2026-12-01", "2026-12-02"


def _serve(session, game, seed=1):
    return services.serve_cards(session, random.Random(seed), 1, "games_tab", DATE, game=game)[0].card_id


def _puzzle(session, card_id):
    session.expire_all()
    return session.get(Puzzle, session.get(Card, card_id).puzzle_id)


def _card(session, card_id):
    session.expire_all()
    return session.get(Card, card_id)


def _post(client, card_id, move, life=False, date=DATE):
    response = client.post(f"/cards/{card_id}/move", json={"move": move, "life": life, "local_date": date})
    assert response.status_code == 200, response.text
    return response.json()


def _ok(client, card_id, move, life=False, date=DATE):
    body = _post(client, card_id, move, life, date)
    assert body["error"] is None, (move, body)
    return body


def _life(client, card_id, move=None, date=DATE):
    return _post(client, card_id, move or {}, life=True, date=date)


def _lives(client, date=DATE):
    response = client.get(f"/lives?local_date={date}")
    assert response.status_code == 200
    return response.json()


def _uses(session):
    session.expire_all()
    return session.exec(select(LifeUse).order_by(LifeUse.id)).all()


def _ladder_with_step(client, session, seed=1):
    card_id = _serve(session, "word_ladder", seed)
    _ok(client, card_id, {"word": _puzzle(session, card_id).solution["path"][1]})
    return card_id


def _end(client, card_id, reason="completed", elapsed_ms=5000, date=DATE):
    response = client.post(f"/cards/{card_id}/end", json={
        "reason": reason, "started": True, "elapsed_ms": elapsed_ms, "local_date": date})
    assert response.status_code == 200
    return response.json()


def test_lives_left_is_pure():
    assert MAX_LIVES == 3
    assert [lives_left(n) for n in (0, 1, 2, 3, 4)] == [3, 2, 1, 0, 0]


def test_get_lives_fresh_day(client):
    assert _lives(client) == {"max": 3, "used": 0, "left": 3}


@pytest.mark.parametrize("query", ["", "?local_date=2026-13-01", "?local_date=today"])
def test_get_lives_bad_date_422(client, query):
    assert client.get(f"/lives{query}").status_code == 422


def test_life_move_spends_a_life_and_logs_it(client, session):
    card_id = _ladder_with_step(client, session)
    start = _puzzle(session, card_id).public["start"]
    body = _life(client, card_id)
    assert body["error"] is None
    assert body["progress"] == {"path": [start], "lives_used": 1}
    assert body["lives_left"] == 2
    assert (body["solved"], body["failed"]) == (False, False)
    [use] = _uses(session)
    assert (use.local_date, use.card_id, use.game, use.kind) == (DATE, card_id, "word_ladder", "undo")
    assert use.created_at is not None
    assert _card(session, card_id).progress["lives_used"] == 1
    assert _lives(client) == {"max": 3, "used": 1, "left": 2}


def test_every_move_reports_lives_left(client, session):
    card_id = _serve(session, "word_ladder")
    assert _post(client, card_id, {"word": "zzz"})["lives_left"] == 3  # an error move too
    word = _puzzle(session, card_id).solution["path"][1]
    assert _ok(client, card_id, {"word": word})["lives_left"] == 3
    _life(client, card_id)
    assert _ok(client, card_id, {"word": word})["lives_left"] == 2


def test_lives_used_survives_later_moves(client, session):
    card_id = _ladder_with_step(client, session)
    _life(client, card_id)
    path = _puzzle(session, card_id).solution["path"]
    body = _ok(client, card_id, {"word": path[1]})
    assert body["progress"]["lives_used"] == 1
    _life(client, card_id)
    for word in path[1:]:
        body = _ok(client, card_id, {"word": word})
    assert body["solved"] and body["progress"]["lives_used"] == 2


def test_failed_life_move_spends_nothing(client, session):
    card_id = _serve(session, "word_ladder")
    before = _card(session, card_id).progress
    body = _life(client, card_id)
    assert body["error"] == "Nothing to undo"
    assert body["progress"] == before and "lives_used" not in body["progress"]
    assert body["lives_left"] == 3
    assert _uses(session) == []
    assert _card(session, card_id).started is False


def test_three_lives_a_day_shared_by_all_games_then_reset(client, session):
    ladder = _ladder_with_step(client, session)
    sudoku = _serve(session, "mini_sudoku")
    puzzle = _puzzle(session, sudoku)
    empty = [(r, c) for r, row in enumerate(puzzle.public["grid"]) for c, v in enumerate(row) if v == 0]
    assert _life(client, ladder)["lives_left"] == 2
    assert _life(client, sudoku, {"row": empty[0][0], "col": empty[0][1]})["lives_left"] == 1
    assert _life(client, sudoku, {"row": empty[1][0], "col": empty[1][1]})["lives_left"] == 0
    before = _card(session, sudoku).progress
    out = _life(client, sudoku, {"row": empty[2][0], "col": empty[2][1]})
    assert out["error"] == "No lives left today"
    assert out["lives_left"] == 0 and out["progress"] == before
    assert len(_uses(session)) == 3
    assert _lives(client) == {"max": 3, "used": 3, "left": 0}
    # A new local date has 3 again; the move's own local_date decides which day pays.
    assert _lives(client, NEXT_DAY) == {"max": 3, "used": 0, "left": 3}
    later = _life(client, sudoku, {"row": empty[2][0], "col": empty[2][1]}, date=NEXT_DAY)
    assert later["error"] is None and later["lives_left"] == 2
    assert [u.local_date for u in _uses(session)] == [DATE, DATE, DATE, NEXT_DAY]
    assert [u.kind for u in _uses(session)] == ["undo", "hint", "hint", "hint"]


def test_a_hint_on_a_cell_already_right_costs_a_life_and_shows_a_note(client, session):
    card_id = _serve(session, "mini_sudoku")
    puzzle = _puzzle(session, card_id)
    r, c = next((r, c) for r, row in enumerate(puzzle.public["grid"]) for c, v in enumerate(row) if v == 0)
    _ok(client, card_id, {"row": r, "col": c, "value": puzzle.solution["grid"][r][c]})
    out = _life(client, card_id, {"row": r, "col": c})
    assert out["error"] is None
    assert out["feedback"]["note"] == "Your instincts were right on that one."
    assert out["lives_left"] == MAX_LIVES - 1
    assert out["progress"]["hinted"] == [[r, c]] and out["progress"]["lives_used"] == 1
    assert [u.kind for u in _uses(session)] == ["hint"]


def test_no_lives_left_wins_over_the_games_own_errors(client, session):
    for _ in range(MAX_LIVES):
        _life(client, _ladder_with_step(client, session))
    card_id = _serve(session, "word_ladder", seed=2)
    assert _life(client, card_id)["error"] == "No lives left today"  # not "Nothing to undo"


def test_spending_is_checked_atomically(client, session, monkeypatch):
    for _ in range(MAX_LIVES):
        _life(client, _ladder_with_step(client, session))
    card_id = _ladder_with_step(client, session, seed=2)
    before = _card(session, card_id).progress
    # Another request spent the last life after this one counted: the insert itself must refuse.
    monkeypatch.setattr(services, "_lives_used", lambda session, local_date: 0)
    body = _life(client, card_id)
    assert body["error"] == "No lives left today" and body["lives_left"] == 0
    assert _card(session, card_id).progress == before
    assert len(_uses(session)) == MAX_LIVES


def test_each_life_takes_the_next_slot_of_its_day(client, session):
    for _ in range(MAX_LIVES):
        _life(client, _ladder_with_step(client, session))
    _life(client, _ladder_with_step(client, session, seed=2), date=NEXT_DAY)
    assert [(u.local_date, u.slot) for u in _uses(session)] == [(DATE, 1), (DATE, 2), (DATE, 3), (NEXT_DAY, 1)]


def test_a_taken_slot_refuses_the_spend(client, session):
    # Two requests that both counted 1 use both try slot 2: the unique (local_date, slot) lets only one in.
    other = _ladder_with_step(client, session, seed=2)
    session.add(LifeUse(local_date=DATE, slot=2, card_id=other, game="word_ladder", kind="undo"))
    session.commit()
    card_id = _ladder_with_step(client, session)
    before = _card(session, card_id).progress
    body = _life(client, card_id)
    assert body["error"] == "No lives left today" and body["lives_left"] == 0
    assert _card(session, card_id).progress == before
    assert [u.card_id for u in _uses(session)] == [other]


def test_life_move_on_ended_card_409(client, session):
    card_id = _ladder_with_step(client, session)
    _end(client, card_id, "gave_up")
    response = client.post(f"/cards/{card_id}/move", json={"move": {}, "life": True, "local_date": DATE})
    assert response.status_code == 409
    assert _uses(session) == []


def test_life_defaults_to_false(client, session):
    card_id = _ladder_with_step(client, session)
    body = client.post(f"/cards/{card_id}/move", json={"move": {"undo": True}, "local_date": DATE}).json()
    assert body["error"] == "Letters only"  # the free undo is gone; a plain move is never a life
    assert _uses(session) == []


def _state(session, game):
    session.expire_all()
    return session.get(GameState, game)


def _solve_ladder(client, session, card_id):
    for word in _puzzle(session, card_id).solution["path"][1:]:
        body = _ok(client, card_id, {"word": word})
    assert body["solved"]


def test_a_solve_with_a_life_is_never_fast(client, session):
    first, second, third = (_serve(session, "word_ladder", seed=s) for s in (1, 2, 3))
    _solve_ladder(client, session, first)
    assert _end(client, first)["signal"] == "solve"
    assert _state(session, "word_ladder").fast_in_a_row == 1
    _ok(client, second, {"word": _puzzle(session, second).solution["path"][1]})
    _life(client, second)  # undo: steps stay at par, time is fast
    _solve_ladder(client, session, second)
    out = _end(client, second)
    assert out["signal"] == "solve" and (out["level_before"], out["level_after"]) == (1, 1)
    state = _state(session, "word_ladder")
    assert (state.level, state.fast_in_a_row) == (1, 0)  # a slow solve: the fast run starts again
    assert (state.streak_days, state.streak_last_date) == (1, DATE)  # still a solve for streaks
    _solve_ladder(client, session, third)
    assert _end(client, third)["level_after"] == 1


def test_a_failed_use_life_does_not_block_fast(client, session):
    ids = [_serve(session, "word_ladder", seed=s) for s in (1, 2)]
    for card_id in ids:
        _life(client, card_id)  # "Nothing to undo": nothing spent
        _solve_ladder(client, session, card_id)
    assert [_end(client, card_id)["level_after"] for card_id in ids] == [1, 2]


# Word guess: running out of guesses waits for a life, unless none are left today.

def _guess_card(session, seed=1):
    card_id = _serve(session, "word_guess", seed)
    puzzle = _puzzle(session, card_id)
    return card_id, puzzle.solution["answer"], puzzle.public["max_guesses"]


def _run_out(client, session, seed=1):
    card_id, answer, max_guesses = _guess_card(session, seed)
    *used, spare = wrong_words(answer, max_guesses + 1)
    for word in used:
        body = _ok(client, card_id, {"guess": word})
    return card_id, answer, spare, body


def test_out_of_guesses_waits_for_a_life_and_hides_the_answer(client, session):
    card_id, answer, _, body = _run_out(client, session)
    assert body["failed"] is False and body["solved"] is False
    assert body["progress"]["out_of_guesses"] is True
    assert body["feedback"]["marks"] == body["progress"]["guesses"][-1]["marks"]
    assert body["lives_left"] == 3
    card = _card(session, card_id)
    assert card.result is None and card.ended is False
    assert answer not in str(body)
    assert client.post(f"/cards/{card_id}/end", json={  # not finished, so no reveal by "completed"
        "reason": "completed", "started": True, "elapsed_ms": 10, "local_date": DATE}).status_code == 409


def test_out_of_guesses_life_keeps_going(client, session):
    card_id, answer, spare, _ = _run_out(client, session)
    kept = _life(client, card_id)
    assert kept["error"] is None and kept["lives_left"] == 2
    assert kept["progress"]["out_of_guesses"] is False and kept["progress"]["extra_guesses"] == 1
    assert kept["progress"]["lives_used"] == 1
    assert [u.kind for u in _uses(session)] == ["extra_guess"]
    body = _ok(client, card_id, {"guess": answer})
    assert body["solved"] and _card(session, card_id).result == "solved"


def test_out_of_guesses_decline_fails(client, session):
    card_id, _, _, _ = _run_out(client, session)
    body = _ok(client, card_id, {"decline": True})
    assert body["failed"] is True and body["lives_left"] == 3
    assert _card(session, card_id).result == "failed"
    assert _end(client, card_id)["signal"] == "fail"
    assert _uses(session) == []


def test_out_of_guesses_with_no_lives_fails_at_once(client, session):
    for _ in range(MAX_LIVES):
        _life(client, _ladder_with_step(client, session))
    card_id, _, _, body = _run_out(client, session)
    assert body["failed"] is True and body["solved"] is False
    assert body["progress"]["out_of_guesses"] is False
    assert body["feedback"]["marks"] == body["progress"]["guesses"][-1]["marks"]  # the last guess still scores
    assert body["lives_left"] == 0
    assert _card(session, card_id).result == "failed"


def _spend_all(client, session, date=DATE):
    for seed in range(10, 10 + MAX_LIVES):
        assert _life(client, _ladder_with_step(client, session, seed=seed), date=date)["error"] is None


@pytest.mark.parametrize("move, life", [({"guess": "x"}, False), ({}, True), ({"decline": True}, False)])
def test_a_waiting_card_with_no_lives_left_fails_on_any_move(client, session, move, life):
    card_id, _, _, body = _run_out(client, session)
    assert body["progress"]["out_of_guesses"] is True  # lives were left then
    _spend_all(client, session)  # the last life goes elsewhere
    out = _post(client, card_id, move, life)
    assert out["error"] is None
    assert out["failed"] is True and out["progress"]["out_of_guesses"] is False
    assert out["lives_left"] == 0
    assert _card(session, card_id).result == "failed"
    assert len(_uses(session)) == MAX_LIVES  # the life move spent nothing


def test_a_waiting_card_on_a_day_with_lives_still_waits(client, session):
    card_id, _, _, _ = _run_out(client, session)
    _spend_all(client, session, date=NEXT_DAY)  # another day's lives don't matter
    assert _post(client, card_id, {"guess": "x"})["error"] == "Out of guesses"
    assert _card(session, card_id).result is None


def test_give_up_while_waiting_counts_as_a_fail(client, session):
    _set_level(session, "word_guess", 3)
    card_id, answer, _, _ = _run_out(client, session)
    out = _end(client, card_id, "gave_up")
    assert out["signal"] == "fail"
    assert (out["level_before"], out["level_after"]) == (3, 2)
    assert out["reveal"] == {"answer": answer}
    card = _card(session, card_id)
    assert (card.result, card.signal, card.end_reason) == ("failed", "fail", "gave_up")
    assert card.progress["out_of_guesses"] is False
    events = session.exec(select(Event).where(Event.card_id == card_id)).all()
    assert [e.type for e in events] == ["fail"]


def test_give_up_while_not_waiting_is_still_gave_up(client, session):
    card_id, answer, _ = _guess_card(session)
    _ok(client, card_id, {"guess": wrong_words(answer, 1)[0]})
    assert _end(client, card_id, "gave_up")["signal"] == "gave_up"


def _set_level(session, game, level):
    state = session.get(GameState, game)
    state.level = level
    session.commit()


def test_word_guess_life_while_playing_adds_a_row(client, session):
    card_id, answer, max_guesses = _guess_card(session)
    body = _life(client, card_id)
    assert body["error"] is None and body["progress"]["extra_guesses"] == 1
    *used, _ = wrong_words(answer, max_guesses + 1)
    for word in used:
        body = _ok(client, card_id, {"guess": word})
    assert body["progress"]["out_of_guesses"] is False  # the extra row is still open
    assert _ok(client, card_id, {"guess": answer})["solved"]
