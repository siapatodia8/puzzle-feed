import random
from collections import Counter

import pytest

from app.engine.picker import pick_next_game

ZERO = {"word_guess": 0.0, "word_ladder": 0.0, "mini_sudoku": 0.0}


def test_forced_first():
    rng = random.Random(0)
    assert pick_next_game(ZERO, ["mini_sudoku", "mini_sudoku"], ["mini_sudoku", "word_guess"], rng) == "mini_sudoku"


def test_picker_no_three_in_a_row():
    rng = random.Random(0)
    scores = {"word_guess": 100.0, "word_ladder": 0.0, "mini_sudoku": 0.0}
    picks = {pick_next_game(scores, ["word_guess", "word_guess"], [], rng) for _ in range(200)}
    assert "word_guess" not in picks


def test_picker_two_different_recent_drops_nothing():
    rng = random.Random(0)
    picks = Counter(pick_next_game(ZERO, ["word_guess", "word_ladder"], [], rng) for _ in range(300))
    assert set(picks) == set(ZERO)


def test_picker_prefers_high_score():
    rng = random.Random(1)
    scores = {"word_guess": 10.0, "word_ladder": 0.0, "mini_sudoku": 0.0}
    picks = Counter(pick_next_game(scores, [], [], rng) for _ in range(1000))
    assert picks["word_guess"] > 600
    assert all(picks[game] >= 1 for game in scores)


def test_negative_scores_weigh_like_zero():
    rng = random.Random(2)
    scores = {"word_guess": -50.0, "word_ladder": 0.0, "mini_sudoku": 0.0}
    picks = Counter(pick_next_game(scores, [], [], rng) for _ in range(3000))
    for game in scores:
        assert picks[game] == pytest.approx(1000, abs=150)
