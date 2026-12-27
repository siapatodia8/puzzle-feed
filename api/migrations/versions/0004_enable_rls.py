"""enable rls

Row-level security with no policies, on Postgres only: Supabase can serve public tables over its Data API, and this
returns nothing there (puzzle.solution must never leave the server). The API connects as the tables' owner, which
RLS doesn't restrict.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-27 12:00:00.000000
"""

from collections.abc import Sequence

from alembic import op


revision: str = '0004'
down_revision: str | None = '0003'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ('puzzle', 'card', 'event', 'gamestate', 'lifeuse', 'alembic_version')


def _set_rls(action: str) -> None:
    if op.get_context().dialect.name != 'postgresql':
        return
    for table in TABLES:
        op.execute(f'ALTER TABLE {table} {action} ROW LEVEL SECURITY')


def upgrade() -> None:
    _set_rls('ENABLE')


def downgrade() -> None:
    _set_rls('DISABLE')
