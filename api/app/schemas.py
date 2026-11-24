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
    reason: Literal["completed", "gave_up", "moved_on"]
    started: bool
    elapsed_ms: int = Field(ge=0)
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)


class EndOut(BaseModel):
    signal: str | None
    level_before: int | None
    level_after: int | None
    reveal: dict | None  # None when you moved on from an unfinished puzzle; ask GET /cards/{id}/reveal


class RevealOut(BaseModel):
    reveal: dict


class ReactIn(BaseModel):
    local_date: str = Field(pattern=LOCAL_DATE_PATTERN)
