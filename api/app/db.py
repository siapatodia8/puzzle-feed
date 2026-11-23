import os
import random
from collections.abc import Iterator

from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./puzzle_feed.db")


def make_engine(url: str) -> Engine:
    """Build an engine. In-memory SQLite shares one connection so every session sees the same data."""
    if not url.startswith("sqlite"):
        return create_engine(url)
    kwargs: dict = {"connect_args": {"check_same_thread": False}}
    if url in ("sqlite://", "sqlite:///:memory:"):
        kwargs["poolclass"] = StaticPool
    return create_engine(url, **kwargs)


engine = make_engine(DATABASE_URL)


def init_db(engine: Engine) -> None:
    """Create tables and seed one GameState (level 1) per registered game if missing."""
    from app import models  # noqa: F401  (registers the tables)
    from app.games import GAMES

    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        for game_id in GAMES:
            if session.get(models.GameState, game_id) is None:
                session.add(models.GameState(game=game_id))
        session.commit()


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session


def get_rng() -> random.Random:
    return random.Random()
