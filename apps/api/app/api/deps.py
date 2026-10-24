from collections.abc import Callable
from typing import Annotated

import jwt
from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import decode_access_token
from app.models import Role, User

DB = Annotated[AsyncSession, Depends(get_db)]

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"


async def get_current_user(
    db: DB, access_token: Annotated[str | None, Cookie()] = None
) -> User:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "No autenticado")
    if not access_token:
        raise unauthorized
    try:
        payload = decode_access_token(access_token)
    except jwt.PyJWTError:
        raise unauthorized from None
    user = await db.get(User, int(payload["sub"]))
    if not user or not user.is_active:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_optional_user(db: DB, access_token: Annotated[str | None, Cookie()] = None) -> User | None:
    try:
        return await get_current_user(db, access_token)
    except HTTPException:
        return None


OptionalUser = Annotated[User | None, Depends(get_optional_user)]


def require_roles(*roles: Role) -> Callable:
    async def checker(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No tienes permiso")
        return user

    return checker


AdminUser = Annotated[User, Depends(require_roles(Role.admin))]
PartnerUser = Annotated[User, Depends(require_roles(Role.partner, Role.admin))]
