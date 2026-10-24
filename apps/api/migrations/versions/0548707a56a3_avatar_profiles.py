"""avatar profiles

Revision ID: 0548707a56a3
Revises: 546715559629
Create Date: 2026-10-23 16:33:12.191518

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0548707a56a3'
down_revision: Union[str, Sequence[str], None] = '546715559629'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Varios perfiles de avatar por usuario: sin unique en user_id y con nombre."""
    op.drop_constraint('avatars_user_id_key', 'avatars', type_='unique')
    op.create_index('ix_avatars_user_id', 'avatars', ['user_id'])
    op.add_column('avatars', sa.Column('name', sa.String(length=40), server_default='Yo', nullable=False))


def downgrade() -> None:
    """Deja solo el primer perfil de cada usuario y vuelve a uno por usuario."""
    op.execute("DELETE FROM avatars a USING avatars b WHERE a.user_id = b.user_id AND a.id > b.id")
    op.drop_column('avatars', 'name')
    op.drop_index('ix_avatars_user_id', 'avatars')
    op.create_unique_constraint('avatars_user_id_key', 'avatars', ['user_id'])
