"""Levels: two fast solves in a row level up, a fail or give up levels down."""

from dataclasses import dataclass
from typing import Literal

MIN_LEVEL, MAX_LEVEL = 1, 10
FAST_IN_A_ROW = 2

Outcome = Literal["fast", "slow", "fail", "none"]


def level_outcome(signal: str, fast: bool, started: bool) -> Outcome:
    """What a card's signal means for its game's level. fast comes from the game's own is_fast_solve.

    A give up with no valid move (not started) leaves the level alone.
    """
    if signal == "solve":
        return "fast" if fast else "slow"
    if signal == "fail" or (signal == "gave_up" and started):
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
