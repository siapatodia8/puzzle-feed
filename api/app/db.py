import logging
import os
import random
import ssl
from collections.abc import Iterator, Mapping
from datetime import datetime, timezone
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect
from sqlalchemy.engine import URL, Connection, Engine, make_url
from sqlalchemy.pool import NullPool, StaticPool
from sqlmodel import Session, create_engine

logger = logging.getLogger(__name__)

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"
SUPABASE_CA = Path(__file__).resolve().parent.parent / "certs" / "supabase-ca.crt"


def database_url(env: Mapping[str, str]) -> str:
    """DATABASE_URL, or the local SQLite file. On Vercel that file would silently lose data, so it's an error."""
    url = env.get("DATABASE_URL")
    if url:
        return url
    if env.get("VERCEL"):
        raise RuntimeError("DATABASE_URL is not set. Add it to the Vercel project's environment variables.")
    return "sqlite:///./puzzle_feed.db"


def _tls(url: URL) -> ssl.SSLContext | bool:
    """Verified TLS (certificate and hostname) for every Postgres host except this machine.

    Never weaken this to get past a certificate error: fix the trusted roots in certs/ instead.
    """
    if url.host in ("localhost", "127.0.0.1") and "host" not in url.query:  # ?host= would override url.host
        return False
    context = ssl.create_default_context()
    context.load_verify_locations(SUPABASE_CA)
    return context


def _make_postgres_engine(url: URL) -> Engine:
    """pg8000, with no pool: serverless instances come and go, and Supabase's pooler does the pooling."""
    # Pasted URLs may carry settings pg8000 doesn't know. sslmode is dropped, not obeyed: _tls decides.
    url = url.set(drivername="postgresql+pg8000").difference_update_query(["sslmode", "pgbouncer"])
    return create_engine(url, poolclass=NullPool, connect_args={"ssl_context": _tls(url)})


def make_engine(url: str) -> Engine:
    """Build an engine. In-memory SQLite shares one connection so every session sees the same data."""
    parsed = make_url(url)
    if parsed.get_backend_name() in ("postgresql", "postgres"):
        return _make_postgres_engine(parsed)
    kwargs: dict = {"connect_args": {"check_same_thread": False}}
    if url in ("sqlite://", "sqlite:///:memory:"):
        kwargs["poolclass"] = StaticPool
    return create_engine(url, **kwargs)


DATABASE_URL = database_url(os.environ)
engine = make_engine(DATABASE_URL)


def _alembic_config(connection: Connection) -> Config:
    """Alembic config built in code (no ini file), bound to an open connection."""
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS_DIR))
    config.attributes["connection"] = connection
    return config


def run_migrations(engine: Engine) -> None:
    """Upgrade the database to the latest migration, using this engine."""
    with engine.begin() as connection:
        command.upgrade(_alembic_config(connection), "head")


def _set_aside_unversioned(engine: Engine) -> None:
    """A database with tables but no alembic_version predates migrations.

    A file SQLite database is renamed out of the way (migrations then build a fresh one);
    anything else is left alone and reported.
    """
    tables = inspect(engine).get_table_names()
    if not tables or "alembic_version" in tables:
        return
    database = engine.url.database
    if engine.dialect.name != "sqlite" or not database or database == ":memory:":
        raise RuntimeError(
            "The database has tables but no alembic_version table, so it was not built by migrations. "
            "Refusing to touch it: stamp it with Alembic or use an empty database."
        )
    engine.dispose()
    path = Path(database)
    backup = path.with_name(f"{path.name}.bak-{datetime.now(timezone.utc):%Y%m%d-%H%M%S}")
    path.rename(backup)
    logger.warning("Database %s predates migrations; moved it to %s and built a new one.", path, backup)


def init_db(engine: Engine) -> None:
    """Apply migrations and seed one GameState (level 1) per registered game if missing."""
    from app import models
    from app.games import GAMES

    _set_aside_unversioned(engine)
    run_migrations(engine)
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
