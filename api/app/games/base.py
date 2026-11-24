"""The Game protocol every game implements. Pure Python: no web or database code."""

import random
from dataclasses import dataclass
from typing import Literal, Protocol

GameId = Literal["word_guess", "word_ladder", "mini_sudoku"]


@dataclass
class Generated:
    public: dict  # sent to the browser; never holds the answer
    solution: dict  # stays on the server until the puzzle is over
    answer_key: str | None  # used to avoid serving the same answer twice


@dataclass
class MoveResult:
    progress: dict
    feedback: dict
    solved: bool
    failed: bool
    mistake: bool
    error: str | None = None  # when set, progress is unchanged and the move doesn't count


class Game(Protocol):
    id: GameId
    name: str
    description: str

    def generate(self, level: int, rng: random.Random, exclude: set[str]) -> Generated: ...

    def initial_progress(self, public: dict) -> dict: ...

    def apply_move(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult: ...

    def solve_stats(self, public: dict, progress: dict) -> dict: ...

    def is_fast_solve(self, elapsed_ms: int, stats: dict) -> bool:
        """A fast solve (two in a row level up). stats is this game's solve_stats."""
        ...

    def reveal(self, solution: dict, progress: dict) -> dict: ...
