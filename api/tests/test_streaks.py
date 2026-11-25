from app.engine.streaks import (
    STREAK_SPREAD_EVERY, display_streak, record_solve, streak_candidates, streak_slot, streaks_by_day,
)


def test_same_day_counts_once():
    assert record_solve(3, "2026-12-01", "2026-12-01") == (3, "2026-12-01")


def test_next_day_extends():
    assert record_solve(3, "2026-12-01", "2026-12-02") == (4, "2026-12-02")


def test_next_day_across_month_and_year():
    assert record_solve(3, "2026-11-30", "2026-12-01") == (4, "2026-12-01")
    assert record_solve(3, "2026-12-31", "2027-01-01") == (4, "2027-01-01")


def test_gap_resets():
    assert record_solve(3, "2026-12-01", "2026-12-03") == (1, "2026-12-03")


def test_first_solve_starts_at_one():
    assert record_solve(0, None, "2026-12-01") == (1, "2026-12-01")


def test_solve_dated_before_last_date_changes_nothing():
    # a card served yesterday, solved after a card of today: it must not reset today's streak
    assert record_solve(4, "2026-12-03", "2026-12-02") == (4, "2026-12-03")


def test_display_zero_after_missed_day():
    assert display_streak(5, "2026-12-01", "2026-12-03") == 0
    assert display_streak(5, "2026-12-01", "2026-12-02") == 5


def test_display_today_and_never():
    assert display_streak(5, "2026-12-01", "2026-12-01") == 5
    assert display_streak(0, None, "2026-12-01") == 0


def test_spread_constant():
    assert STREAK_SPREAD_EVERY == 2


def test_slot_first_three_cards():
    for k in (0, 1, 2):
        assert streak_slot(k, ["word_ladder", "word_guess"]) == "word_ladder"


def test_slot_then_one_every_two_cards():
    cands = ["mini_sudoku"]
    assert streak_slot(3, cands) is None
    assert streak_slot(4, cands) == "mini_sudoku"
    assert streak_slot(5, cands) is None
    assert streak_slot(6, cands) == "mini_sudoku"
    assert streak_slot(7, cands) is None
    assert streak_slot(8, cands) == "mini_sudoku"


def test_slot_no_candidates():
    for k in (0, 1, 2, 3, 4, 6):
        assert streak_slot(k, []) is None


STREAKS = {  # GAMES order; (streak_days, last_date)
    "word_guess": (2, "2026-12-01"),
    "word_ladder": (5, "2026-12-02"),
    "mini_sudoku": (2, "2026-12-01"),
}


def test_candidates_by_streak_then_games_order():
    assert streak_candidates(STREAKS, "2026-12-02", set(), set()) == ["word_ladder", "word_guess", "mini_sudoku"]


def test_candidates_skip_lapsed_solved_and_shown():
    streaks = {**STREAKS, "word_guess": (9, "2026-11-29")}  # lapsed: display 0
    assert streak_candidates(streaks, "2026-12-02", set(), set()) == ["word_ladder", "mini_sudoku"]
    assert streak_candidates(STREAKS, "2026-12-02", {"word_ladder"}, set()) == ["word_guess", "mini_sudoku"]
    assert streak_candidates(STREAKS, "2026-12-02", set(), {"word_guess"}) == ["word_ladder", "mini_sudoku"]


def test_candidates_never_make_three_in_a_row():
    # the last two feed cards (maybe yesterday's) were word ladder: a third one waits for the next card
    assert streak_candidates(STREAKS, "2026-12-02", set(), set(), recent=["word_ladder", "word_ladder"]) == [
        "word_guess", "mini_sudoku"]
    assert streak_candidates(STREAKS, "2026-12-02", set(), set(), recent=["word_guess", "word_ladder"]) == [
        "word_ladder", "word_guess", "mini_sudoku"]


def test_streaks_by_day_across_a_gap():
    days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"]
    assert streaks_by_day(days) == {
        "2026-12-01": 1, "2026-12-02": 2, "2026-12-03": 3, "2026-12-05": 1, "2026-12-06": 2,
    }


def test_streaks_by_day_ignores_duplicates_and_order_and_spans_months():
    assert streaks_by_day(["2027-01-01", "2026-12-31", "2026-12-31"]) == {"2026-12-31": 1, "2027-01-01": 2}


def test_streaks_by_day_empty():
    assert streaks_by_day([]) == {}
