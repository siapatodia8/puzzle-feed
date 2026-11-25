"""life uses

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-25 03:49:30.705463
"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel  # noqa: F401  (autogenerate renders sqlmodel.sql.sqltypes.AutoString)
from alembic import op


revision: str = '0003'
down_revision: str | None = '0002'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('lifeuse',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('local_date', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
    sa.Column('slot', sa.Integer(), nullable=False),
    sa.Column('card_id', sa.Integer(), nullable=False),
    sa.Column('game', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
    sa.Column('kind', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
    sa.Column('created_at', sqlmodel.sql.sqltypes.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['card_id'], ['card.id'], name=op.f('fk_lifeuse_card_id_card')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_lifeuse')),
    sa.UniqueConstraint('local_date', 'slot', name='uq_lifeuse_local_date_slot')
    )
    with op.batch_alter_table('lifeuse', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_lifeuse_card_id'), ['card_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_lifeuse_local_date'), ['local_date'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('lifeuse', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_lifeuse_local_date'))
        batch_op.drop_index(batch_op.f('ix_lifeuse_card_id'))

    op.drop_table('lifeuse')
