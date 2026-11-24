import pytest

from app.engine.signals import POINTS, card_outcome, card_points, classify_end, classify_pass


def test_points():
    assert POINTS == {"solve": 1, "fail": 0, "gave_up": 0, "skip": -1, "weak_skip": -0.5,
                      "like": 3, "show_less": -3}


@pytest.mark.parametrize("result, reason, expected", [
    ("solved", "completed", "solve"),
    ("solved", "gave_up", "solve"),  # a recorded solve beats the give up
    ("failed", "completed", "fail"),
    ("failed", "gave_up", "fail"),
    (None, "gave_up", "gave_up"),
])
def test_classify(result, reason, expected):
    assert classify_end(result, reason) == expected


def test_classify_completed_without_result_is_an_error():
    with pytest.raises(ValueError):
        classify_end(None, "completed")


@pytest.mark.parametrize("started, expected", [(False, "skip"), (True, "weak_skip")])
def test_classify_pass(started, expected):
    assert classify_pass(started) == expected


def _outcome(**kw):
    row = dict(ended=False, end_reason=None, signal=None, result=None, passed=False, started=False)
    row.update(kw)
    return card_outcome(**row)


def test_outcome_end_signal_first():
    assert _outcome(ended=True, end_reason="gave_up", signal="gave_up", passed=True) == "gave_up"
    assert _outcome(ended=True, end_reason="completed", signal="solve", result="solved", passed=True) == "solve"


def test_outcome_ended_without_signal_classifies_end():
    # Rows ended before the engine stored signals.
    assert _outcome(ended=True, end_reason="completed", result="solved") == "solve"
    assert _outcome(ended=True, end_reason="gave_up") == "gave_up"


def test_outcome_unknown_old_end_is_nothing():
    assert _outcome(ended=True, end_reason="completed") is None


def test_outcome_legacy_moved_on_is_skip():
    assert _outcome(ended=True, end_reason="moved_on", started=True) == "skip"


def test_outcome_result_beats_pass():
    assert _outcome(result="solved", passed=True, started=True) == "solve"
    assert _outcome(result="failed", passed=True, started=True) == "fail"


def test_outcome_pass_kinds():
    assert _outcome(passed=True) == "skip"
    assert _outcome(passed=True, started=True) == "weak_skip"


def test_outcome_nothing_yet():
    assert _outcome(started=True) is None


def test_card_points():
    assert card_points("solve", liked=False, showed_less=False) == 1
    assert card_points("weak_skip", liked=False, showed_less=False) == -0.5
    assert card_points(None, liked=True, showed_less=False) == 3
    assert card_points("skip", liked=False, showed_less=True) == -4
