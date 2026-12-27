import logging
import os

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, select

from app import models
from app.db import _alembic_config, init_db, make_engine, run_migrations
from app.games import GAMES

TABLES = {"puzzle", "card", "event", "gamestate", "lifeuse", "alembic_version"}

needs_postgres = pytest.mark.skipif(
    "TEST_POSTGRES_URL" not in os.environ,
    reason="set TEST_POSTGRES_URL to run the Postgres migration tests (CI sets it)",
)


def version(engine: Engine) -> str:
    with engine.connect() as conn:
        return conn.execute(text("select version_num from alembic_version")).scalar_one()


def drift(engine: Engine) -> list:
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True})
        return compare_metadata(context, SQLModel.metadata)


def downgrade_to_base(engine: Engine) -> None:
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "base")


def level(engine: Engine, game: str = "word_guess") -> int:
    with Session(engine) as session:
        return session.get(models.GameState, game).level


def test_migrations_create_the_tables():
    engine = make_engine("sqlite://")
    run_migrations(engine)
    assert set(inspect(engine).get_table_names()) == TABLES
    assert version(engine) == "0004"


def test_card_has_passed_column():
    engine = make_engine("sqlite://")
    run_migrations(engine)
    column = next(c for c in inspect(engine).get_columns("card") if c["name"] == "passed")
    assert column["nullable"] is False
    with engine.begin() as conn:  # a row written without `passed` (an old row) reads back False
        conn.execute(text(
            "insert into card (puzzle_id, source, local_date, shown_at, progress, started, ended, liked,"
            " showed_less, mistakes) values (1, 'feed', '2026-12-01', '2026-12-01 00:00:00', '{}', 0, 0, 0, 0, 0)"
        ))
        assert conn.execute(text("select passed from card")).scalar_one() in (0, False)


def test_lifeuse_table():
    engine = make_engine("sqlite://")
    run_migrations(engine)
    columns = {c["name"]: c["nullable"] for c in inspect(engine).get_columns("lifeuse")}
    assert columns == {"id": False, "local_date": False, "slot": False, "card_id": False, "game": False,
                       "kind": False, "created_at": False}
    assert sorted(i["column_names"] for i in inspect(engine).get_indexes("lifeuse")) == [["card_id"], ["local_date"]]
    [unique] = inspect(engine).get_unique_constraints("lifeuse")
    assert (unique["name"], unique["column_names"]) == ("uq_lifeuse_local_date_slot", ["local_date", "slot"])
    [fk] = inspect(engine).get_foreign_keys("lifeuse")
    assert (fk["referred_table"], fk["constrained_columns"]) == ("card", ["card_id"])


def test_models_match_migrations():
    engine = make_engine("sqlite://")
    run_migrations(engine)
    assert drift(engine) == []


def test_downgrade_then_upgrade():
    engine = make_engine("sqlite://")
    run_migrations(engine)
    downgrade_to_base(engine)
    assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    run_migrations(engine)
    assert set(inspect(engine).get_table_names()) == TABLES
    assert drift(engine) == []


def test_unversioned_file_db_is_renamed_and_rebuilt(tmp_path, caplog):
    url = f"sqlite:///{tmp_path / 'puzzle_feed.db'}"
    old = make_engine(url)
    SQLModel.metadata.create_all(old)
    with Session(old) as session:
        session.add(models.GameState(game="word_guess", level=5))
        session.commit()
    old.dispose()

    engine = make_engine(url)
    with caplog.at_level(logging.WARNING, logger="app.db"):
        init_db(engine)

    assert len(list(tmp_path.glob("puzzle_feed.db.bak-*"))) == 1
    assert version(engine) == "0004"
    assert level(engine) == 1
    assert any(r.levelno == logging.WARNING and "puzzle_feed.db.bak-" in r.getMessage() for r in caplog.records)
    engine.dispose()


def test_versioned_file_db_keeps_its_data(tmp_path):
    url = f"sqlite:///{tmp_path / 'puzzle_feed.db'}"
    engine = make_engine(url)
    init_db(engine)
    with Session(engine) as session:
        session.get(models.GameState, "word_guess").level = 5
        session.commit()
    engine.dispose()

    engine = make_engine(url)
    init_db(engine)
    assert list(tmp_path.glob("*.bak-*")) == []
    assert level(engine) == 5
    engine.dispose()


def test_init_db_twice_is_harmless():
    engine = make_engine("sqlite://")
    init_db(engine)
    init_db(engine)
    with Session(engine) as session:
        assert sorted(session.exec(select(models.GameState.game)).all()) == sorted(GAMES)


@pytest.fixture
def pg_engine():
    engine = make_engine(os.environ["TEST_POSTGRES_URL"])

    def clean() -> None:
        with engine.begin() as conn:
            for table in ("alembic_version", "lifeuse", "event", "card", "puzzle", "gamestate"):
                conn.execute(text(f"drop table if exists {table} cascade"))

    clean()
    yield engine
    clean()
    engine.dispose()


@needs_postgres
def test_postgres_migrations_round_trip(pg_engine):
    run_migrations(pg_engine)
    assert set(inspect(pg_engine).get_table_names()) == TABLES
    assert version(pg_engine) == "0004"
    assert drift(pg_engine) == []
    downgrade_to_base(pg_engine)
    assert set(inspect(pg_engine).get_table_names()) == {"alembic_version"}
    run_migrations(pg_engine)
    assert set(inspect(pg_engine).get_table_names()) == TABLES
    assert drift(pg_engine) == []


@needs_postgres
def test_postgres_unversioned_database_raises(pg_engine):
    models.GameState.__table__.create(pg_engine)
    with pytest.raises(RuntimeError, match="alembic_version"):
        init_db(pg_engine)
    assert "alembic_version" not in inspect(pg_engine).get_table_names()
    assert "gamestate" in inspect(pg_engine).get_table_names()


def rls(engine: Engine) -> dict[str, bool]:
    """Whether each public table has row-level security on."""
    with engine.connect() as conn:
        return dict(conn.execute(text(
            "select relname, relrowsecurity from pg_class"
            " where relkind = 'r' and relnamespace = 'public'::regnamespace"
        )).tuples().all())


@needs_postgres
def test_postgres_every_table_has_rls_and_no_policies(pg_engine):
    # Supabase can serve public tables over its Data API; RLS with no policies keeps answers out of it.
    # A new table fails here until its migration enables RLS too.
    init_db(pg_engine)
    assert rls(pg_engine) == dict.fromkeys(TABLES, True)
    with pg_engine.connect() as conn:
        assert conn.execute(text("select count(*) from pg_policies where schemaname = 'public'")).scalar_one() == 0
    with Session(pg_engine) as session:  # the API connects as the owner, which RLS doesn't restrict
        assert len(session.exec(select(models.GameState)).all()) == len(GAMES)


@needs_postgres
def test_postgres_rls_downgrade(pg_engine):
    run_migrations(pg_engine)
    with pg_engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "0003")
    assert version(pg_engine) == "0003"
    assert rls(pg_engine) == dict.fromkeys(TABLES, False)


@needs_postgres
def test_postgres_rls_hides_rows_from_other_roles(pg_engine):
    init_db(pg_engine)
    with pg_engine.connect() as conn:  # rolled back at the end, so the role never outlives the test
        conn.execute(text("create role rls_probe"))
        conn.execute(text("grant usage on schema public to rls_probe"))
        conn.execute(text("grant select on all tables in schema public to rls_probe"))
        conn.execute(text("set local role rls_probe"))
        assert conn.execute(text("select count(*) from gamestate")).scalar_one() == 0
