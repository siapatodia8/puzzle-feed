"""Levels: two fast solves in a row level up, a fail or give up levels down."""

from dataclasses import dataclass
from typing import Literal

from app.games.base import GameId

MIN_LEVEL, MAX_LEVEL = 1, 10
FAST_IN_A_ROW = 2

Outcome = Literal["fast", "slow", "fail", "none"]


def _fast_word_guess(elapsed_ms: int, stats: dict) -> bool:
    return elapsed_ms < 60_000 and stats["guesses"] <= 4


def _fast_word_ladder(elapsed_ms: int, stats: dict) -> bool:
    return elapsed_ms < 60_000 and stats["steps"] <= stats["par"] + 1


def _fast_mini_sudoku(elapsed_ms: int, stats: dict) -> bool:
    limit = 45_000 if stats["size"] == 4 else 150_000
    return elapsed_ms < limit and stats["mistakes"] <= 1


# Keyed by game; stats are each game's solve_stats(public, progress).
_FAST = {"word_guess": _fast_word_guess, "word_ladder": _fast_word_ladder, "mini_sudoku": _fast_mini_sudoku}


def is_fast_solve(game: GameId, elapsed_ms: int, stats: dict) -> bool:
    rule = _FAST.get(game)
    return bool(rule and rule(elapsed_ms, stats))


def level_outcome(signal: str, fast: bool) -> Outcome:
    """What a card's signal means for its game's level."""
    if signal == "solve":
        return "fast" if fast else "slow"
    if signal in ("fail", "gave_up"):
        return "fail"
    return "none"


@dataclass(frozen=True)
class LevelState:
    level: int
    fast_in_a_row: int


def next_level(state: LevelState, outcome: Outcome) -> LevelState:
    if outcome == "fast":
        if state.fast_in_a_row + 1 >= FAST_IN_A_ROW:
            return LevelState(_clamp(state.level + 1), 0)
        return LevelState(state.level, state.fast_in_a_row + 1)
    if outcome == "slow":
        return LevelState(state.level, 0)
    if outcome == "fail":
        return LevelState(_clamp(state.level - 1), 0)
    return state


def _clamp(level: int) -> int:
    return max(MIN_LEVEL, min(MAX_LEVEL, level))
