"""add users.recovery_code_hash (Phase 70: account recovery codes)

Revision ID: 0011
Revises: 0010
Create Date: 2027-01-01

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0011'
down_revision: Union[str, None] = '0010'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("recovery_code_hash", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "recovery_code_hash")
