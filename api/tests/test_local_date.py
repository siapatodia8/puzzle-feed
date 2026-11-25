"""local_date must be a real calendar date wherever it is accepted (pattern-shaped nonsense -> 422)."""

import random

import pytest

from app import services

BAD = ["2026-13-01", "2026-02-30", "2026-00-10", "2026-12-32"]
GOOD = "2026-12-01"


def _card(session):
    return services.serve_cards(session, random.Random(1), 1, "feed", GOOD, game="word_guess")[0].card_id


@pytest.mark.parametrize("bad", BAD)
def test_query_params_reject_unreal_dates(client, bad):
    assert client.get(f"/feed/next?local_date={bad}").status_code == 422
    assert client.get(f"/games?local_date={bad}").status_code == 422
    assert client.get(f"/games/word_guess/puzzle?local_date={bad}").status_code == 422


@pytest.mark.parametrize("bad", BAD)
def test_bodies_reject_unreal_dates(client, session, bad):
    card_id = _card(session)
    assert client.post(f"/cards/{card_id}/move", json={"move": {"guess": "tree"}, "local_date": bad}).status_code == 422
    assert client.post(f"/cards/{card_id}/pass",
                       json={"started": False, "elapsed_ms": 1, "local_date": bad}).status_code == 422
    assert client.post(f"/cards/{card_id}/end", json={
        "reason": "gave_up", "started": False, "elapsed_ms": 1, "local_date": bad}).status_code == 422
    assert client.post(f"/cards/{card_id}/like", json={"local_date": bad}).status_code == 422
    assert client.request("DELETE", f"/cards/{card_id}/show-less", json={"local_date": bad}).status_code == 422


def test_real_dates_still_accepted(client):
    for day in ("2028-02-29", "2026-12-31", GOOD):
        assert client.get(f"/games?local_date={day}").status_code == 200
    assert client.get("/games?local_date=2026-12-1").status_code == 422  # the shape rule still holds
    assert client.get("/games?local_date=２０２６-１２-０１").status_code == 422  # \d matches other digits
