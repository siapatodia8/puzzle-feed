"""Database tables only. Logic lives in services.py."""

from datetime import datetime, timezone

from sqlalchemy import Column, UniqueConstraint
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel

# Stable constraint and index names, so migrations can drop and alter them on any database.
SQLModel.metadata.naming_convention = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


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
    passed: bool = False  # scrolled past while still in play (POST /pass); the card stays playable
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
    type: str  # end signal ("solve" | "fail" | "gave_up") | "pass" | "like" | "unlike" | "show_less" | "undo_show_less"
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


class LifeUse(SQLModel, table=True):
    """One life spent: lives left on a day = MAX_LIVES - its rows with that local_date."""

    # A day's lives fill slots 1..MAX_LIVES; two requests racing for the same slot can't both be stored.
    __table_args__ = (UniqueConstraint("local_date", "slot", name="uq_lifeuse_local_date_slot"),)

    id: int | None = Field(default=None, primary_key=True)
    local_date: str = Field(index=True)  # the player's local day the move was made on (the day that pays)
    slot: int  # 1..MAX_LIVES: this life's place in its day
    card_id: int = Field(foreign_key="card.id", index=True)
    game: str
    kind: str  # what the life bought: the game's life_kind ("undo" | "hint" | "extra_guess")
    created_at: datetime = Field(default_factory=utcnow)
