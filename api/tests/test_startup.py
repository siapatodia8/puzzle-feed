"""Where the database address comes from, and who runs migrations: startup on SQLite, scripts.migrate when hosted."""

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app import db
from app.games import GAMES
from app.main import app
from app.models import GameState
from scripts import migrate

HOSTED = "postgresql://user:hunter2@db.example.com:5432/postgres"


@pytest.fixture
def migrated(monkeypatch):
    """The engines init_db was called with (it does nothing else)."""
    calls = []
    monkeypatch.setattr(db, "init_db", calls.append)
    return calls


@pytest.mark.parametrize("env", [{}, {"DATABASE_URL": ""}])
def test_local_default_is_sqlite(env):
    assert db.database_url(env) == "sqlite:///./puzzle_feed.db"


@pytest.mark.parametrize("env", [{}, {"VERCEL": "1"}])
def test_database_url_is_used_when_set(env):
    assert db.database_url({**env, "DATABASE_URL": HOSTED}) == HOSTED


@pytest.mark.parametrize("env", [{"VERCEL": "1"}, {"VERCEL": "1", "DATABASE_URL": ""}])
def test_vercel_without_database_url_fails(env):
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        db.database_url(env)


def test_startup_migrates_sqlite(monkeypatch, migrated):
    engine = db.make_engine("sqlite://")
    monkeypatch.setattr(db, "engine", engine)
    with TestClient(app):
        pass
    assert migrated == [engine]


def test_startup_leaves_postgres_alone(monkeypatch, migrated):
    monkeypatch.setattr(db, "engine", db.make_engine(HOSTED))
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
    assert migrated == []


def test_migrate_script_migrates_database_url(monkeypatch, tmp_path, capsys):
    url = f"sqlite:///{tmp_path / 'hosted.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    migrate.main()
    assert url not in "".join(capsys.readouterr())
    engine = db.make_engine(url)
    with Session(engine) as session:
        assert sorted(session.exec(select(GameState.game, GameState.level)).all()) == [(g, 1) for g in sorted(GAMES)]
    engine.dispose()


def test_migrate_script_never_prints_the_address(monkeypatch, migrated, capsys):
    monkeypatch.setenv("DATABASE_URL", HOSTED)
    monkeypatch.setattr(migrate, "current_revision", lambda engine: "0004")
    migrate.main()
    assert [engine.url.host for engine in migrated] == ["db.example.com"]
    out = "".join(capsys.readouterr())
    assert "0004" in out
    assert "hunter2" not in out and "db.example.com" not in out


def test_migrate_script_needs_database_url(monkeypatch, migrated):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(SystemExit, match="DATABASE_URL"):
        migrate.main()
    assert migrated == []
