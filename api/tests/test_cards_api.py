import random

from sqlmodel import Session, select

from app.db import init_db, make_engine
from app.games import GAMES
from app.schemas import EndIn
from app.models import Card, Event, GameState, Puzzle
from app import services

DATE = "2026-12-01"


def _feed(client, count=2):
    response = client.get(f"/feed/next?count={count}&local_date={DATE}")
    assert response.status_code == 200
    return response.json()


def _answer(session, card_id):
    session.expire_all()
    card = session.get(Card, card_id)
    return session.get(Puzzle, card.puzzle_id).answer_key


def _end(client, card_id, reason="moved_on", started=True, elapsed_ms=1000):
    return client.post(
        f"/cards/{card_id}/end",
        json={"reason": reason, "started": started, "elapsed_ms": elapsed_ms, "local_date": DATE},
    )


def _end_events(session, card_id):
    session.expire_all()
    events = session.exec(select(Event).where(Event.card_id == card_id)).all()
    return [e for e in events if e.type == "end"]


def test_feed_next_returns_cards(client):
    response = client.get(f"/feed/next?count=2&local_date={DATE}")
    cards = response.json()
    assert len(cards) == 2
    for card in cards:
        assert card["game"] == "word_guess"
        assert card["level"] == 1
    assert "answer" not in response.text


def test_move_scores_guess(client):
    card = _feed(client, 1)[0]
    response = client.post(f"/cards/{card['card_id']}/move", json={"move": {"guess": "tree"}, "local_date": DATE})
    assert response.status_code == 200
    body = response.json()
    assert len(body["progress"]["guesses"]) == 1
    assert len(body["progress"]["guesses"][0]["marks"]) == 4


def test_end_twice_counts_once(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    first = _end(client, card_id)
    second = _end(client, card_id, elapsed_ms=5)
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert len(_end_events(session, card_id)) == 1


def test_move_after_end_rejected(client):
    card_id = _feed(client, 1)[0]["card_id"]
    _end(client, card_id)
    response = client.post(f"/cards/{card_id}/move", json={"move": {"guess": "tree"}, "local_date": DATE})
    assert response.status_code == 409


def test_like_once_per_card(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    for _ in range(2):
        assert client.post(f"/cards/{card_id}/like", json={"local_date": DATE}).status_code == 200
    session.expire_all()
    likes = session.exec(select(Event).where(Event.card_id == card_id, Event.type == "like")).all()
    assert len(likes) == 1
    assert session.get(Card, card_id).liked is True


def test_show_less_once_per_card(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    for _ in range(2):
        assert client.post(f"/cards/{card_id}/show-less", json={"local_date": DATE}).status_code == 200
    session.expire_all()
    events = session.exec(select(Event).where(Event.card_id == card_id, Event.type == "show_less")).all()
    assert len(events) == 1


def test_end_reveals_answer(client, session):
    moved = _feed(client, 1)[0]["card_id"]
    response = _end(client, moved, "moved_on")
    assert response.status_code == 200
    assert response.json()["reveal"] is None
    assert _end(client, moved, "moved_on").json()["reveal"] is None  # repeat reads back the same shape
    gave_up = _feed(client, 1)[0]["card_id"]
    assert _end(client, gave_up, "gave_up").json()["reveal"]["answer"] == _answer(session, gave_up)


def test_end_reveals_answer_when_solved(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    answer = _answer(session, card_id)
    client.post(f"/cards/{card_id}/move", json={"move": {"guess": answer}, "local_date": DATE})
    # even a moved_on end reveals once the puzzle is over
    assert _end(client, card_id, "moved_on").json()["reveal"]["answer"] == answer


def test_reveal_endpoint(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    assert client.get(f"/cards/{card_id}/reveal").status_code == 409
    _end(client, card_id, "moved_on")
    response = client.get(f"/cards/{card_id}/reveal")
    assert response.status_code == 200
    assert response.json() == {"reveal": {"answer": _answer(session, card_id)}}
    assert client.get("/cards/9999/reveal").status_code == 404


def _events(session, card_id):
    session.expire_all()
    return [e.type for e in session.exec(
        select(Event).where(Event.card_id == card_id).order_by(Event.id)).all()
        if e.type != "end"]


def _delete(client, card_id, what):
    return client.request("DELETE", f"/cards/{card_id}/{what}", json={"local_date": DATE})


def test_like_unlike_like_writes_three_events(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    body = {"local_date": DATE}
    assert client.post(f"/cards/{card_id}/like", json=body).status_code == 200
    assert _delete(client, card_id, "like").status_code == 200
    assert session.get(Card, card_id).liked is False
    assert client.post(f"/cards/{card_id}/like", json=body).status_code == 200
    assert _events(session, card_id) == ["like", "unlike", "like"]
    assert session.get(Card, card_id).liked is True


def test_undo_when_already_off_writes_nothing(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    assert _delete(client, card_id, "like").status_code == 200
    assert _delete(client, card_id, "show-less").status_code == 200
    assert _events(session, card_id) == []


def test_undo_show_less(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    client.post(f"/cards/{card_id}/show-less", json={"local_date": DATE})
    assert _delete(client, card_id, "show-less").status_code == 200
    assert session.get(Card, card_id).showed_less is False
    assert _events(session, card_id) == ["show_less", "undo_show_less"]


def test_like_then_show_less_are_exclusive(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    body = {"local_date": DATE}
    client.post(f"/cards/{card_id}/like", json=body)
    client.post(f"/cards/{card_id}/show-less", json=body)
    session.expire_all()
    card = session.get(Card, card_id)
    assert (card.liked, card.showed_less) == (False, True)
    assert _events(session, card_id) == ["like", "unlike", "show_less"]
    client.post(f"/cards/{card_id}/like", json=body)
    session.expire_all()
    card = session.get(Card, card_id)
    assert (card.liked, card.showed_less) == (True, False)
    assert _events(session, card_id) == ["like", "unlike", "show_less", "undo_show_less", "like"]


def test_react_and_undo_work_on_ended_card(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    _end(client, card_id)
    body = {"local_date": DATE}
    assert client.post(f"/cards/{card_id}/like", json=body).status_code == 200
    assert _delete(client, card_id, "like").status_code == 200
    assert _events(session, card_id) == ["like", "unlike"]


def test_undo_unknown_card_404(client):
    assert _delete(client, 9999, "like").status_code == 404
    assert _delete(client, 9999, "show-less").status_code == 404


def test_undo_bad_local_date_422(client):
    card_id = _feed(client, 1)[0]["card_id"]
    assert client.request("DELETE", f"/cards/{card_id}/like", json={"local_date": "nope"}).status_code == 422


def test_unknown_card_404(client):
    body = {"move": {"guess": "tree"}, "local_date": DATE}
    assert client.post("/cards/9999/move", json=body).status_code == 404
    assert _end(client, 9999).status_code == 404
    assert client.post("/cards/9999/like", json={"local_date": DATE}).status_code == 404
    assert client.post("/cards/9999/show-less", json={"local_date": DATE}).status_code == 404


def test_completed_on_unfinished_card_409(client):
    card_id = _feed(client, 1)[0]["card_id"]
    assert _end(client, card_id, "completed").status_code == 409


def test_completed_after_solving(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    answer = _answer(session, card_id)
    move = client.post(f"/cards/{card_id}/move", json={"move": {"guess": answer}, "local_date": DATE}).json()
    assert move["solved"] is True
    response = _end(client, card_id, "completed")
    assert response.status_code == 200
    session.expire_all()
    assert session.get(Card, card_id).result == "solved"


def test_invalid_move_does_not_start_card(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    body = client.post(f"/cards/{card_id}/move", json={"move": {"guess": "zz"}, "local_date": DATE}).json()
    assert body["error"]
    assert body["progress"]["guesses"] == []
    session.expire_all()
    assert session.get(Card, card_id).started is False
    assert session.get(GameState, "word_guess").started is False


def test_valid_move_marks_started(client, session):
    card_id = _feed(client, 1)[0]["card_id"]
    client.post(f"/cards/{card_id}/move", json={"move": {"guess": "tree"}, "local_date": DATE})
    session.expire_all()
    assert session.get(Card, card_id).started is True
    assert session.get(GameState, "word_guess").started is True


def test_bad_local_date_422(client):
    assert client.get("/feed/next?count=1&local_date=12-01-2026").status_code == 422
    card_id = _feed(client, 1)[0]["card_id"]
    bad = {"move": {"guess": "tree"}, "local_date": "nope"}
    assert client.post(f"/cards/{card_id}/move", json=bad).status_code == 422
    end = {"reason": "moved_on", "started": True, "elapsed_ms": 1, "local_date": "nope"}
    assert client.post(f"/cards/{card_id}/end", json=end).status_code == 422
    assert client.post(f"/cards/{card_id}/like", json={"local_date": "nope"}).status_code == 422
    assert client.post(f"/cards/{card_id}/show-less", json={"local_date": "nope"}).status_code == 422


def test_negative_elapsed_422(client):
    card_id = _feed(client, 1)[0]["card_id"]
    assert _end(client, card_id, elapsed_ms=-1).status_code == 422


def test_answers_not_repeated(client, session):
    # Two requests, each with a fresh Random(42): only `exclude` keeps the answers apart.
    ids = [_feed(client, 1)[0]["card_id"] for _ in range(2)]
    assert _answer(session, ids[0]) != _answer(session, ids[1])


def test_responses_never_carry_solution(client, session):
    card = _feed(client, 1)[0]
    text = str(card) + client.post(
        f"/cards/{card['card_id']}/move", json={"move": {"guess": "tree"}, "local_date": DATE}
    ).text
    assert "solution" not in text and "answer_key" not in text
    assert _answer(session, card["card_id"]) not in text


def test_game_state_seeded(client, session):
    for game_id in GAMES:
        state = session.get(GameState, game_id)
        assert state is not None
        assert state.level == 1


def _two_sessions(tmp_path, client):
    """Two sessions on one temp-file database, each with the card already loaded (stale view)."""
    engine = make_engine(f"sqlite:///{tmp_path}/race.db")
    init_db(engine)
    with Session(engine) as setup:
        cards = services.serve_cards(setup, random.Random(1), 1, "feed", DATE)
    a, b = Session(engine), Session(engine)
    # Keep references: the identity map is weak, and a dropped card would be re-read fresh.
    loaded = [s.get(Card, cards[0].card_id) for s in (a, b)]
    return engine, a, b, cards[0].card_id, loaded


def test_concurrent_end_counts_once(tmp_path, client):
    engine, a, b, card_id, _loaded = _two_sessions(tmp_path, client)
    body = EndIn(reason="moved_on", started=True, elapsed_ms=10, local_date=DATE)
    first = services.end_card(a, card_id, body)
    second = services.end_card(b, card_id, body)
    assert first == second
    with Session(engine) as check:
        events = check.exec(select(Event).where(Event.card_id == card_id)).all()
    assert [e.type for e in events] == ["end"]
    a.close(); b.close(); engine.dispose()


def test_concurrent_like_and_show_less_count_once(tmp_path, client):
    engine, a, b, card_id, _loaded = _two_sessions(tmp_path, client)
    for kind in ("like", "show_less"):
        services.react(a, card_id, kind, DATE)
        services.react(b, card_id, kind, DATE)
    with Session(engine) as check:
        types = sorted(e.type for e in check.exec(select(Event).where(Event.card_id == card_id)).all())
    assert types == ["like", "show_less", "unlike"]  # (sorted) show less undoes the like first
    a.close(); b.close(); engine.dispose()


def test_concurrent_unlike_counts_once(tmp_path, client):
    engine, a, b, card_id, _loaded = _two_sessions(tmp_path, client)
    services.react(a, card_id, "like", DATE)
    services.undo_react(a, card_id, "like", DATE)
    services.react(a, card_id, "like", DATE)
    # b still holds a stale view of the card (liked False); both undo, only one wins
    services.undo_react(a, card_id, "like", DATE)
    services.undo_react(b, card_id, "like", DATE)
    with Session(engine) as check:
        types = [e.type for e in check.exec(select(Event).where(Event.card_id == card_id).order_by(Event.id)).all()]
    assert types == ["like", "unlike", "like", "unlike"]
    a.close(); b.close(); engine.dispose()
