from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Cookie, HTTPException, Request, Response, status
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy import func, select, update

from app.api.deps import ACCESS_COOKIE, DB, REFRESH_COOKIE, CurrentUser
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Role, TokenPurpose, User, UserToken
from app.schemas.auth import EmailIn, LoginIn, MessageOut, RegisterIn, ResetPasswordIn, TokenIn
from app.schemas.user import UserOut
from app.services import email as mail
from app.services.tokens import consume_token, issue_token

router = APIRouter(prefix="/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address)

# Hash fijo para que el login tarde lo mismo exista o no el usuario
_DUMMY_HASH = hash_password("dummy-password-1")


def _set_session_cookies(response: Response, access: str, refresh: str) -> None:
    s = get_settings()
    common = {"httponly": True, "secure": s.cookie_secure, "samesite": "lax", "domain": s.cookie_domain}
    response.set_cookie(ACCESS_COOKIE, access, max_age=s.access_token_minutes * 60, path="/", **common)
    response.set_cookie(REFRESH_COOKIE, refresh, max_age=s.refresh_token_days * 86400,
                        path="/api/auth", **common)


def _clear_session_cookies(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(ACCESS_COOKIE, path="/", domain=s.cookie_domain)
    response.delete_cookie(REFRESH_COOKIE, path="/api/auth", domain=s.cookie_domain)


async def _start_session(db: DB, response: Response, user: User) -> None:
    refresh = await issue_token(db, user, TokenPurpose.refresh,
                                timedelta(days=get_settings().refresh_token_days))
    user.last_login_at = datetime.now(UTC)
    await db.commit()
    _set_session_cookies(response, create_access_token(user.id, user.role.value), refresh)


@router.post("/register", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register(request: Request, data: RegisterIn, db: DB, tasks: BackgroundTasks):
    email = data.email.lower()
    if await db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo")
    user = User(email=email, password_hash=hash_password(data.password), full_name=data.full_name,
                role=Role.customer, marketing_opt_in=data.marketing_opt_in)
    db.add(user)
    await db.flush()
    token = await issue_token(db, user, TokenPurpose.verify_email,
                              timedelta(hours=get_settings().email_token_hours))
    await db.commit()
    tasks.add_task(mail.send_verification_email, user.email, user.full_name, token)
    if not get_settings().require_email_verification:
        return {"detail": "Cuenta creada. Ya puedes ingresar."}
    return {"detail": "Cuenta creada. Revisa tu correo para confirmarla."}


@router.post("/verify-email", response_model=MessageOut)
async def verify_email(data: TokenIn, db: DB):
    row = await consume_token(db, data.token, (TokenPurpose.verify_email,))
    if not row:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Enlace inválido o vencido")
    user = await db.get(User, row.user_id)
    user.email_verified = True
    await db.commit()
    return {"detail": "Correo confirmado"}


@router.post("/resend-verification", response_model=MessageOut)
@limiter.limit("3/minute")
async def resend_verification(request: Request, data: EmailIn, db: DB, tasks: BackgroundTasks):
    user = await db.scalar(select(User).where(func.lower(User.email) == data.email.lower()))
    if user and not user.email_verified:
        token = await issue_token(db, user, TokenPurpose.verify_email,
                                  timedelta(hours=get_settings().email_token_hours))
        await db.commit()
        tasks.add_task(mail.send_verification_email, user.email, user.full_name, token)
    return {"detail": "Si la cuenta existe y no está confirmada, te enviamos un nuevo enlace."}


@router.post("/login", response_model=UserOut)
@limiter.limit("10/minute")
async def login(request: Request, data: LoginIn, response: Response, db: DB):
    user = await db.scalar(select(User).where(func.lower(User.email) == data.email.lower()))
    if not user or not user.password_hash:
        verify_password(data.password, _DUMMY_HASH)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos")
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cuenta desactivada")
    if not user.email_verified and get_settings().require_email_verification:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Confirma tu correo antes de ingresar")
    await _start_session(db, response, user)
    return user


@router.post("/refresh", response_model=UserOut)
async def refresh(response: Response, db: DB,
                  refresh_token: Annotated[str | None, Cookie()] = None):
    row = await consume_token(db, refresh_token, (TokenPurpose.refresh,)) if refresh_token else None
    user = await db.get(User, row.user_id) if row else None
    if not user or not user.is_active:
        await db.rollback()
        _clear_session_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesión expirada")
    await _start_session(db, response, user)  # rotación del refresh token
    return user


@router.post("/logout", response_model=MessageOut)
async def logout(response: Response, db: DB,
                 refresh_token: Annotated[str | None, Cookie()] = None):
    if refresh_token:
        await consume_token(db, refresh_token, (TokenPurpose.refresh,))
        await db.commit()
    _clear_session_cookies(response)
    return {"detail": "Sesión cerrada"}


@router.post("/forgot-password", response_model=MessageOut)
@limiter.limit("3/minute")
async def forgot_password(request: Request, data: EmailIn, db: DB, tasks: BackgroundTasks):
    user = await db.scalar(select(User).where(func.lower(User.email) == data.email.lower()))
    if user and user.is_active:
        token = await issue_token(db, user, TokenPurpose.reset_password,
                                  timedelta(hours=get_settings().reset_token_hours))
        await db.commit()
        tasks.add_task(mail.send_reset_email, user.email, user.full_name, token)
    return {"detail": "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña."}


@router.post("/reset-password", response_model=MessageOut)
async def reset_password(data: ResetPasswordIn, db: DB):
    row = await consume_token(db, data.token, (TokenPurpose.reset_password, TokenPurpose.invite))
    if not row:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Enlace inválido o vencido")
    user = await db.get(User, row.user_id)
    user.password_hash = hash_password(data.password)
    user.email_verified = True  # el enlace llegó a su correo
    # Cierra todas las sesiones abiertas
    await db.execute(
        update(UserToken)
        .where(UserToken.user_id == user.id, UserToken.purpose == TokenPurpose.refresh,
               UserToken.used_at.is_(None))
        .values(used_at=datetime.now(UTC))
    )
    await db.commit()
    return {"detail": "Contraseña actualizada. Ya puedes iniciar sesión."}


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser):
    return user
