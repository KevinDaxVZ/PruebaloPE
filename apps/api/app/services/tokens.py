from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_token, new_opaque_token
from app.models import TokenPurpose, User, UserToken


async def issue_token(db: AsyncSession, user: User, purpose: TokenPurpose, ttl: timedelta) -> str:
    """Crea un token de un solo uso; invalida los anteriores del mismo tipo (salvo refresh)."""
    if purpose != TokenPurpose.refresh:
        await db.execute(
            update(UserToken)
            .where(UserToken.user_id == user.id, UserToken.purpose == purpose,
                   UserToken.used_at.is_(None))
            .values(used_at=datetime.now(UTC))
        )
    token, token_hash = new_opaque_token()
    db.add(UserToken(user_id=user.id, purpose=purpose, token_hash=token_hash,
                     expires_at=datetime.now(UTC) + ttl))
    return token


async def consume_token(
    db: AsyncSession, token: str, purposes: tuple[TokenPurpose, ...]
) -> UserToken | None:
    row = await db.scalar(
        select(UserToken).where(UserToken.token_hash == hash_token(token),
                                UserToken.purpose.in_(purposes))
    )
    if not row or row.used_at is not None:
        return None
    expires = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        return None
    row.used_at = datetime.now(UTC)
    return row
