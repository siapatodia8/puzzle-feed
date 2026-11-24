import random
import re

from sqlmodel import Session, select

from app.db import init_db, make_engine
from app.games import GAMES
from app.schemas import EndIn, PassIn
from app.models import Card, Event, GameState, Puzzle
from app import services

DATE = "2026-12-01"


def _feed(client, count=2):
    response = client.get(f"/feed/next?count={count}&local_date={DATE}")
    assert response.status_code == 200
    return response.json()


def _guess(session, seed=42):
    """A word guess card, served like the feed does (fresh Random(seed)) regardless of which game the feed would serve next."""
    return services.serve_cards(session, random.Random(seed), 1, "feed", DATE, game="word_guess")[0].card_id


def _answer(session, card_id):
    session.expire_all()
    card = session.get(Card, card_id)
    return session.get(Puzzle, card.puzzle_id).answer_key


def _end(client, card_id, reason="gave_up", started=True, elapsed_ms=1000):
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
        assert card["level"] == 1
    assert "answer" not in response.text


def test_move_scores_guess(client, session):
    card_id = _guess(session)
    response = client.post(f"/cards/{card_id}/move", json={"move": {"guess": "tree"}, "local_date": DATE})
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
    gave_up = _guess(session)
    assert _end(client, gave_up, "gave_up").json()["reveal"]["answer"] == _answer(session, gave_up)


def test_end_reveals_answer_when_solved(client, session):
    card_id = _guess(session)
    answer = _answer(session, card_id)
    client.post(f"/cards/{card_id}/move", json={"move": {"guess": answer}, "local_date": DATE})
    assert _end(client, card_id, "completed").json()["reveal"]["answer"] == answer


def _pass(client, card_id, elapsed_ms=2000, started=False):
    return client.post(
        f"/cards/{card_id}/pass", json={"started": started, "elapsed_ms": elapsed_ms, "local_date": DATE}
    )


def _pass_events(session, card_id):
    session.expire_all()
    return session.exec(select(Event).where(Event.card_id == card_id, Event.type == "pass")).all()


def test_pass_marks_card_once(client, session):
    card_id = _guess(session)
    assert _pass(client, card_id).status_code == 200
    assert _pass(client, card_id, elapsed_ms=9000).status_code == 200
    card = session.get(Card, card_id)
    assert card.passed is True and card.ended is False
    events = _pass_events(session, card_id)
    assert len(events) == 1 and events[0].elapsed_ms == 2000


def test_move_after_pass_plays_on(client, session):
    card_id = _guess(session)
    answer = _answer(session, card_id)
    _pass(client, card_id)
    other = "tree" if answer != "tree" else "bees"
    moved = client.post(f"/cards/{card_id}/move", json={"move": {"guess": other}, "local_date": DATE})
    assert moved.status_code == 200
    assert len(moved.json()["progress"]["guesses"]) == 1
    client.post(f"/cards/{card_id}/move", json={"move": {"guess": answer}, "local_date": DATE})
    assert _end(client, card_id, "completed").json()["reveal"]["answer"] == answer


def test_pass_ignored_when_over(client, session):
    solved = _guess(session)
    client.post(f"/cards/{solved}/move", json={"move": {"guess": _answer(session, solved)}, "local_date": DATE})
    ended = _guess(session)
    _end(client, ended, "gave_up")
    for card_id in (solved, ended):
        assert _pass(client, card_id).status_code == 200
        session.expire_all()
        assert session.get(Card, card_id).passed is False
        assert _pass_events(session, card_id) == []


def test_pass_loses_race_with_end(tmp_path, client):
    engine, a, b, card_id, _loaded = _two_sessions(tmp_path, client)
    services.end_card(b, card_id, EndIn(reason="gave_up", started=True, elapsed_ms=10, local_date=DATE))
    # a still sees the card in play, so only the UPDATE's guard stops the pass
    services.pass_card(a, card_id, PassIn(started=True, elapsed_ms=5, local_date=DATE))
    with Session(engine) as check:
        assert check.get(Card, card_id).passed is False
        assert [e.type for e in check.exec(select(Event).where(Event.card_id == card_id)).all()] == ["end"]
    a.close(); b.close(); engine.dispose()


def test_pass_unknown_card_404(client):
    assert _pass(client, 9999).status_code == 404


def test_pass_validates_body(client, session):
    card_id = _guess(session)
    assert _pass(client, card_id, elapsed_ms=-1).status_code == 422
    bad = {"started": False, "elapsed_ms": 1, "local_date": "nope"}
    assert client.post(f"/cards/{card_id}/pass", json=bad).status_code == 422


def test_end_rejects_moved_on(client, session):
    assert _end(client, _guess(session), "moved_on").status_code == 422


def test_reveal_route_gone(client, session):
    card_id = _guess(session)
    _end(client, card_id, "gave_up")
    assert client.get(f"/cards/{card_id}/reveal").status_code in (404, 405)


def test_old_moved_on_card_reads_back(client, session):
    card_id = _guess(session)
    card = session.get(Card, card_id)
    card.ended, card.end_reason = True, "moved_on"
    session.add(card)
    session.commit()
    response = _end(client, card_id, "gave_up")
    assert response.status_code == 200
    assert response.json()["reveal"]["answer"] == _answer(session, card_id)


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
    card_id = _guess(session)
    answer = _answer(session, card_id)
    move = client.post(f"/cards/{card_id}/move", json={"move": {"guess": answer}, "local_date": DATE}).json()
    assert move["solved"] is True
    response = _end(client, card_id, "completed")
    assert response.status_code == 200
    session.expire_all()
    assert session.get(Card, card_id).result == "solved"


def test_invalid_move_does_not_start_card(client, session):
    card_id = _guess(session)
    body = client.post(f"/cards/{card_id}/move", json={"move": {"guess": "zz"}, "local_date": DATE}).json()
    assert body["error"]
    assert body["progress"]["guesses"] == []
    session.expire_all()
    assert session.get(Card, card_id).started is False
    assert session.get(GameState, "word_guess").started is False


def test_valid_move_marks_started(client, session):
    card_id = _guess(session)
    client.post(f"/cards/{card_id}/move", json={"move": {"guess": "tree"}, "local_date": DATE})
    session.expire_all()
    assert session.get(Card, card_id).started is True
    assert session.get(GameState, "word_guess").started is True


def test_bad_local_date_422(client):
    assert client.get("/feed/next?count=1&local_date=12-01-2026").status_code == 422
    card_id = _feed(client, 1)[0]["card_id"]
    bad = {"move": {"guess": "tree"}, "local_date": "nope"}
    assert client.post(f"/cards/{card_id}/move", json=bad).status_code == 422
    end = {"reason": "gave_up", "started": True, "elapsed_ms": 1, "local_date": "nope"}
    assert client.post(f"/cards/{card_id}/end", json=end).status_code == 422
    assert client.post(f"/cards/{card_id}/like", json={"local_date": "nope"}).status_code == 422
    assert client.post(f"/cards/{card_id}/show-less", json={"local_date": "nope"}).status_code == 422


def test_negative_elapsed_422(client):
    card_id = _feed(client, 1)[0]["card_id"]
    assert _end(client, card_id, elapsed_ms=-1).status_code == 422


def test_answers_not_repeated(client, session):
    # Two word guess cards, each with a fresh Random(42): only `exclude` keeps the answers apart.
    ids = [_guess(session) for _ in range(2)]
    assert _answer(session, ids[0]) != _answer(session, ids[1])


def test_responses_never_carry_solution(client, session):
    card = _feed(client, 1)[0]
    assert card["game"] == "word_guess"  # the feed's first card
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
    body = EndIn(reason="gave_up", started=True, elapsed_ms=10, local_date=DATE)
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


def _ladder_solution(session, card_id):
    session.expire_all()
    return session.get(Puzzle, session.get(Card, card_id).puzzle_id).solution


def _step(client, card_id, move):
    response = client.post(f"/cards/{card_id}/move", json={"move": move, "local_date": DATE})
    assert response.status_code == 200
    body = response.json()
    assert body["error"] is None, (move, body["error"])
    return body


def test_feed_alternates_word_guess_and_word_ladder(client):
    games = [c["game"] for c in _feed(client, 4)]
    assert games == ["word_guess", "word_ladder", "word_guess", "word_ladder"]
    # The count carries over between requests: the 5th card ever served is word guess.
    assert [c["game"] for c in _feed(client, 2)] == ["word_guess", "word_ladder"]


def test_feed_uses_each_games_level(client, session):
    session.get(GameState, "word_ladder").level = 3
    session.commit()
    assert [(c["game"], c["level"]) for c in _feed(client, 2)] == [("word_guess", 1), ("word_ladder", 3)]


def test_ladder_card_hides_path(client, session):
    response = client.get(f"/feed/next?count=2&local_date={DATE}")
    card = response.json()[1]
    assert card["game"] == "word_ladder"
    puzzle = card["puzzle"]
    assert set(puzzle) == {"start", "target", "length", "par"}
    assert card["progress"] == {"path": [puzzle["start"]], "undo_used": False}
    middle = _ladder_solution(session, card["card_id"])["path"][1:-1]
    assert middle  # level 1 is 3 steps, so the path has words between start and target
    tokens = set(re.findall(r"\w+", response.text))
    assert not tokens & set(middle)


def test_ladder_flow(client, session):
    card_id = _feed(client, 2)[1]["card_id"]
    solution = _ladder_solution(session, card_id)
    path = solution["path"]
    assert _step(client, card_id, {"word": path[1]})["progress"]["path"] == path[:2]
    assert _step(client, card_id, {"undo": True})["progress"] == {"path": path[:1], "undo_used": True}
    for word in path[1:]:
        body = _step(client, card_id, {"word": word})
    assert body["solved"] is True
    response = _end(client, card_id, "completed")
    assert response.status_code == 200
    assert response.json()["reveal"] == {"path": path, "shortest_count": solution["shortest_count"]}


def test_ladder_reveal_from_last_word(client, session):
    card_id = _feed(client, 2)[1]["card_id"]
    _step(client, card_id, {"word": _ladder_solution(session, card_id)["path"][1]})
    reveal = _end(client, card_id, "gave_up").json()["reveal"]
    path = _ladder_solution(session, card_id)["path"]
    assert reveal["from_last"]["word"] == path[1]
    assert reveal["from_last"]["path"][0] == path[1] and reveal["from_last"]["path"][-1] == path[-1]
