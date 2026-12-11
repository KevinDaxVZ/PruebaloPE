"""avatar fit_pref

Revision ID: 7c1e4b9a2d53
Revises: dc9052ad6856
Create Date: 2026-12-10 19:50:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7c1e4b9a2d53'
down_revision: Union[str, Sequence[str], None] = 'dc9052ad6856'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Preferencia de calce del avatar: ajustado, regular u holgado."""
    op.add_column('avatars', sa.Column('fit_pref', sa.String(length=8), server_default='regular', nullable=False))


def downgrade() -> None:
    op.drop_column('avatars', 'fit_pref')
