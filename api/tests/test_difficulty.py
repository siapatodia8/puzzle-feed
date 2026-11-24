from app.engine.difficulty import LevelState, is_fast_solve, level_outcome, next_level


def test_fast_thresholds():
    assert is_fast_solve("word_guess", 59_999, {"guesses": 4}) is True
    assert is_fast_solve("word_guess", 59_999, {"guesses": 5}) is False
    assert is_fast_solve("word_guess", 60_000, {"guesses": 1}) is False
    assert is_fast_solve("mini_sudoku", 46_000, {"size": 4, "mistakes": 0}) is False
    assert is_fast_solve("mini_sudoku", 44_999, {"size": 4, "mistakes": 1}) is True
    assert is_fast_solve("mini_sudoku", 44_999, {"size": 4, "mistakes": 2}) is False
    assert is_fast_solve("mini_sudoku", 149_000, {"size": 6, "mistakes": 1}) is True
    assert is_fast_solve("mini_sudoku", 150_000, {"size": 6, "mistakes": 0}) is False


def test_fast_ladder_steps_par_plus_one():
    assert is_fast_solve("word_ladder", 59_999, {"steps": 4, "par": 3}) is True
    assert is_fast_solve("word_ladder", 59_999, {"steps": 5, "par": 3}) is False
    assert is_fast_solve("word_ladder", 60_000, {"steps": 3, "par": 3}) is False


def test_level_outcome():
    assert level_outcome("solve", fast=True) == "fast"
    assert level_outcome("solve", fast=False) == "slow"
    assert level_outcome("fail", fast=False) == "fail"
    assert level_outcome("gave_up", fast=False) == "fail"
    assert level_outcome("skip", fast=False) == "none"
    assert level_outcome("weak_skip", fast=False) == "none"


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
