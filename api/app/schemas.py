"""Request and response models. No response model may carry a puzzle's solution or answer_key."""

from typing import Literal

from pydantic import BaseModel, Field

from app.games.base import GameId

LOCAL_DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}$"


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
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)


class MoveOut(BaseModel):
    progress: dict
    feedback: dict
    solved: bool
    failed: bool
    error: str | None = None


class EndIn(BaseModel):
    reason: Literal["completed", "gave_up"]
    started: bool
    elapsed_ms: int = Field(ge=0)
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)


class EndOut(BaseModel):
    signal: str | None
    level_before: int | None
    level_after: int | None
    reveal: dict


class PassIn(BaseModel):
    started: bool
    elapsed_ms: int = Field(ge=0)
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)


class ReactIn(BaseModel):
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)
