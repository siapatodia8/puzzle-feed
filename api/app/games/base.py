"""The Game protocol every game implements. Pure Python: no web or database code."""

import random
from dataclasses import dataclass
from typing import Literal, Protocol

GameId = Literal["word_guess", "word_ladder", "mini_sudoku"]

# The move that turns down a "use a life to keep going?" offer (see Game.awaiting_life); the game then settles.
DECLINE_MOVE = {"decline": True}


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

    life_kind: str  # what one life buys here, logged on LifeUse.kind ("undo", "hint", "extra_guess")

    def use_life(self, public: dict, solution: dict, progress: dict, move: dict) -> MoveResult:
        """Spend a life on this card (services already checked one is left and record it when error is None).

        `move` holds whatever the life needs (e.g. a cell). An error means nothing was used and nothing is spent.
        Progress keys the game doesn't own (e.g. services' "lives_used") must be kept.
        """
        ...

    def awaiting_life(self, progress: dict) -> bool:
        """True while the card is paused on "use a life to keep going?". It then takes only a life move or
        DECLINE_MOVE; services apply DECLINE_MOVE at once when no life is left today."""
        ...

    def solve_stats(self, public: dict, progress: dict) -> dict: ...

    def is_fast_solve(self, elapsed_ms: int, stats: dict) -> bool:
        """A fast solve (two in a row level up). stats is this game's solve_stats."""
        ...

    def reveal(self, solution: dict, progress: dict) -> dict: ...
