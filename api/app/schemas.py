"""Request and response models. No response model may carry a puzzle's solution or answer_key."""

from datetime import date
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.games.base import GameId

LOCAL_DATE_PATTERN = r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"  # [0-9], not \d: \d also matches non-ASCII digits


def _real_date(value: str) -> str:
    date.fromisoformat(value)  # ValueError (-> 422) for 2026-13-01, 2026-02-30 ...
    return value


# The one local-date type for bodies and query params: "YYYY-MM-DD" and a real calendar date.
LocalDate = Annotated[str, StringConstraints(pattern=LOCAL_DATE_PATTERN), AfterValidator(_real_date)]


class CardOut(BaseModel):
    card_id: int
    game: GameId
    level: int
    streak: int
    puzzle: dict
    progress: dict
    result: Literal["solved", "failed"] | None
    ended: bool


class GameOut(BaseModel):
    game: GameId
    name: str
    description: str
    streak: int  # the live streak (0 once a day is missed)
    best_streak: int  # 0 = never solved
    level: int
    solved_today: int  # cards of this game solved on the request's local_date


class MoveIn(BaseModel):
    move: dict
    life: bool = False  # spend a life on this card: the game's use_life, given `move` (e.g. a sudoku cell)
    local_date: LocalDate  # also the day a life is spent from


class MoveOut(BaseModel):
    progress: dict
    feedback: dict
    solved: bool
    failed: bool
    error: str | None = None
    lives_left: int  # lives left on the move's local_date, after this move


class LivesOut(BaseModel):
    max: int
    used: int
    left: int


class EndIn(BaseModel):
    """No `started`: the server knows whether the card had a valid move (Card.started)."""

    reason: Literal["completed", "gave_up"]
    elapsed_ms: int = Field(ge=0)
    local_date: LocalDate


class EndOut(BaseModel):
    signal: str | None
    level_before: int | None
    level_after: int | None
    reveal: dict


class PassIn(BaseModel):
    elapsed_ms: int = Field(ge=0)
    local_date: LocalDate


class ReactIn(BaseModel):
    local_date: LocalDate


class StatsGameOut(BaseModel):
    game: GameId
    name: str
    level: int
    streak: int  # the live streak on local_date
    best_streak: int
    easy: int  # puzzles solved at levels 1-3
    medium: int  # levels 4-7
    hard: int  # levels 8-10


class StatsDayGame(BaseModel):
    game: GameId
    solved: int  # puzzles of this game solved that day
    streak: int  # this game's streak as of that day


class StatsDay(BaseModel):
    date: str
    games: list[StatsDayGame]  # only games solved that day, in GAMES order


class StatsOut(BaseModel):
    solved: int
    win_rate: float  # solves / (solves + fails + gave-ups); solve/fail by card result, gave up by /end; 0 when none
    best_streak: int
    per_game: list[StatsGameOut]
    days: list[StatsDay]  # days with a solve in the last 371 days up to local_date, oldest first
