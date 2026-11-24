"""Database tables only. Logic lives in services.py."""

from datetime import datetime, timezone

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Puzzle(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    game: str = Field(index=True)
    level: int
    public: dict = Field(default_factory=dict, sa_column=Column(JSON))
    solution: dict = Field(default_factory=dict, sa_column=Column(JSON))
    answer_key: str | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Card(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    puzzle_id: int = Field(foreign_key="puzzle.id", index=True)
    source: str  # "feed" | "games_tab"
    local_date: str
    shown_at: datetime = Field(default_factory=utcnow)
    progress: dict = Field(default_factory=dict, sa_column=Column(JSON))
    result: str | None = None  # "solved" | "failed" | None
    started: bool = False
    ended: bool = False
    end_reason: str | None = None  # EndIn.reason of the first /end
    liked: bool = False
    showed_less: bool = False
    mistakes: int = 0
    signal: str | None = None
    level_before: int | None = None
    level_after: int | None = None


class Event(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    card_id: int = Field(foreign_key="card.id", index=True)
    game: str
    type: str  # "end" | "like" | "unlike" | "show_less" | "undo_show_less"
    elapsed_ms: int | None = None
    mistakes: int | None = None
    local_date: str
    created_at: datetime = Field(default_factory=utcnow)


class GameState(SQLModel, table=True):
    game: str = Field(primary_key=True)
    level: int = 1
    fast_in_a_row: int = 0
    interest: float = 0.0
    rating: float | None = None
    streak_days: int = 0
    best_streak: int = 0
    streak_last_date: str | None = None
    started: bool = False
