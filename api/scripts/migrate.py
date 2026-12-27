"""Migrate the database in DATABASE_URL to the latest version and add missing level 1 rows.

Run from api/ with DATABASE_URL set: `uv run python -m scripts.migrate`. The hosted app never migrates at startup,
so this is how a hosted database changes; run it before merging code that needs the change. For Supabase use the
session pooler (port 5432). Never prints the address.
"""

import os
import sys

from alembic.runtime.migration import MigrationContext
from sqlalchemy.engine import Engine

from app import db


def current_revision(engine: Engine) -> str | None:
    with engine.connect() as connection:
        return MigrationContext.configure(connection).get_current_revision()


def main() -> None:
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("Set DATABASE_URL to the database to migrate.")
    engine = db.make_engine(url)
    db.init_db(engine)
    print(f"Database is at migration {current_revision(engine)}.")
    engine.dispose()


if __name__ == "__main__":
    main()
