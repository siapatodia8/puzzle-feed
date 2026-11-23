import random
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app import db
from app.db import get_rng, get_session, init_db, make_engine
from app.main import app


@pytest.fixture
def engine(monkeypatch):
    engine = make_engine("sqlite://")
    # The app lifespan runs init_db(db.engine); point it at the in-memory engine, never a file.
    monkeypatch.setattr(db, "engine", engine)
    init_db(engine)
    yield engine
    engine.dispose()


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
