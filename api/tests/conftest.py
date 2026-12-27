import os
import random
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlmodel import Session

from app import db
from app.db import get_rng, get_session, init_db, make_engine
from app.main import app


# Every test that uses `engine` runs on in-memory SQLite and, when TEST_POSTGRES_URL is set (CI), on Postgres too.
DATABASES = ["sqlite", "postgres"] if os.environ.get("TEST_POSTGRES_URL") else ["sqlite"]


def drop_everything(engine: Engine) -> None:
    """Empty the shared Postgres test database, whichever migration it is at."""
    with engine.begin() as conn:
        conn.execute(text("set local lock_timeout = '10s'"))  # a session left open fails the test, not hangs it
        for table in ("alembic_version", "lifeuse", "event", "card", "puzzle", "gamestate"):
            conn.execute(text(f"drop table if exists {table} cascade"))


@pytest.fixture
def pg_engine() -> Iterator[Engine]:
    """An empty Postgres database, dropped again afterwards, so tests can share the one in TEST_POSTGRES_URL."""
    engine = make_engine(os.environ["TEST_POSTGRES_URL"])
    drop_everything(engine)
    yield engine
    drop_everything(engine)
    engine.dispose()


@pytest.fixture(params=DATABASES)
def engine(request, monkeypatch) -> Iterator[Engine]:
    engine = request.getfixturevalue("pg_engine") if request.param == "postgres" else make_engine("sqlite://")
    # The app lifespan uses db.engine; point it at the test engine, never a file.
    monkeypatch.setattr(db, "engine", engine)
    init_db(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def shared_engine(engine, tmp_path) -> Iterator[Engine]:
    """A migrated database that takes several connections at once, for race tests (in-memory SQLite has only one)."""
    if engine.dialect.name != "sqlite":
        yield engine
        return
    file_engine = make_engine(f"sqlite:///{tmp_path}/race.db")
    init_db(file_engine)
    yield file_engine
    file_engine.dispose()


@pytest.fixture
def session(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session


@pytest.fixture
def client(session) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_rng] = lambda: random.Random(42)
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
