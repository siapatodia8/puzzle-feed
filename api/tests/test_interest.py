import pytest

from app.engine.interest import recency_scores


def test_weights_decay_by_age():
    scores = recency_scores([("word_guess", 1), ("word_guess", 1), ("word_ladder", 1)])
    assert scores["word_guess"] == pytest.approx(1 + 0.9)
    assert scores["word_ladder"] == pytest.approx(0.81)


def test_missing_games_are_zero():
    assert recency_scores([]) == {"word_guess": 0.0, "word_ladder": 0.0, "mini_sudoku": 0.0}


def test_negative_scores_allowed():
    scores = recency_scores([("mini_sudoku", -1), ("word_guess", 0), ("mini_sudoku", -3)])
    assert scores["mini_sudoku"] == pytest.approx(-1 - 3 * 0.81)


def test_window_cut_at_30():
    cards = [("word_ladder", 0)] * 30 + [("word_guess", 5)]
    assert recency_scores(cards)["word_guess"] == 0.0
    cards = [("word_ladder", 0)] * 29 + [("word_guess", 5)]
    assert recency_scores(cards)["word_guess"] == pytest.approx(5 * 0.9 ** 29)


def test_custom_decay_and_window():
    scores = recency_scores([("word_guess", 2), ("word_guess", 2), ("word_guess", 2)], decay=0.5, window=2)
    assert scores["word_guess"] == pytest.approx(3)
