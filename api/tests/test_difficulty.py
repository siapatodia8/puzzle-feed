from app.engine.difficulty import LevelState, level_outcome, next_level
from app.games import GAMES


def test_every_game_owns_its_fast_solve_rule():
    for game in GAMES.values():
        assert callable(getattr(game, "is_fast_solve", None)), game.id


def test_level_outcome():
    assert level_outcome("solve", fast=True, started=True) == "fast"
    assert level_outcome("solve", fast=False, started=True) == "slow"
    assert level_outcome("fail", fast=False, started=True) == "fail"
    assert level_outcome("gave_up", fast=False, started=True) == "fail"
    assert level_outcome("skip", fast=False, started=False) == "none"
    assert level_outcome("weak_skip", fast=False, started=True) == "none"


def test_untouched_give_up_keeps_level():
    assert level_outcome("gave_up", fast=False, started=False) == "none"


def _run(state, outcomes):
    for outcome in outcomes:
        state = next_level(state, outcome)
    return state


def test_two_fast_to_level_up():
    assert _run(LevelState(1, 0), ["fast"]) == LevelState(1, 1)
    assert _run(LevelState(1, 0), ["fast", "fast"]) == LevelState(2, 0)
    assert _run(LevelState(1, 0), ["fast", "slow", "fast"]) == LevelState(1, 1)


def test_fail_levels_down_and_clamps():
    assert next_level(LevelState(1, 0), "fail") == LevelState(1, 0)
    assert next_level(LevelState(5, 1), "fail") == LevelState(4, 0)


def test_top_level_clamps():
    assert _run(LevelState(10, 0), ["fast", "fast"]) == LevelState(10, 0)


def test_none_changes_nothing():
    assert next_level(LevelState(3, 1), "none") == LevelState(3, 1)
