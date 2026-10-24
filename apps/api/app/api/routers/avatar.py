import io
import secrets
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, select

from app.api.deps import DB, CurrentUser
from app.core.config import get_settings
from app.models import Avatar
from app.schemas.auth import MessageOut
from app.schemas.avatar import AvatarIn, AvatarOut

router = APIRouter(prefix="/avatars", tags=["avatar"])

MAX_FACE_BYTES = 600_000
MAX_PROFILES = 6


def _faces_dir() -> Path:
    d = Path(get_settings().private_dir) / "faces"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _out(a: Avatar) -> AvatarOut:
    out = AvatarOut.model_validate(a)
    out.has_face = bool(a.face_file)
    return out


async def _get(db: DB, user_id: int, avatar_id: int) -> Avatar:
    """Perfil del usuario; uno ajeno responde igual que uno inexistente."""
    a = await db.scalar(select(Avatar).where(Avatar.id == avatar_id, Avatar.user_id == user_id))
    if not a:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Perfil de avatar no encontrado")
    return a


def _drop_face(a: Avatar) -> None:
    if a.face_file:
        (_faces_dir() / a.face_file).unlink(missing_ok=True)
    a.face_file = None
    a.face_consent_at = None


@router.get("", response_model=list[AvatarOut])
async def list_avatars(user: CurrentUser, db: DB):
    rows = await db.scalars(select(Avatar).where(Avatar.user_id == user.id).order_by(Avatar.id))
    return [_out(a) for a in rows]


@router.post("", response_model=AvatarOut, status_code=status.HTTP_201_CREATED)
async def create_avatar(data: AvatarIn, user: CurrentUser, db: DB):
    count = await db.scalar(select(func.count()).select_from(Avatar).where(Avatar.user_id == user.id))
    if (count or 0) >= MAX_PROFILES:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Puedes tener hasta {MAX_PROFILES} perfiles de avatar")
    a = Avatar(user_id=user.id, **data.model_dump())
    db.add(a)
    await db.commit()
    return _out(a)


@router.put("/{avatar_id}", response_model=AvatarOut)
async def save_avatar(avatar_id: int, data: AvatarIn, user: CurrentUser, db: DB):
    a = await _get(db, user.id, avatar_id)
    for k, v in data.model_dump().items():
        setattr(a, k, v)
    await db.commit()
    return _out(a)


@router.delete("/{avatar_id}", response_model=MessageOut)
async def delete_avatar(avatar_id: int, user: CurrentUser, db: DB):
    a = await _get(db, user.id, avatar_id)
    _drop_face(a)
    await db.delete(a)
    await db.commit()
    return {"detail": "Perfil eliminado"}


@router.put("/{avatar_id}/face", response_model=MessageOut)
async def upload_face(avatar_id: int, file: UploadFile, user: CurrentUser, db: DB):
    """Recibe el recorte del rostro (ya procesado en el navegador). Guardarlo implica consentimiento."""
    a = await _get(db, user.id, avatar_id)
    raw = await file.read(MAX_FACE_BYTES + 1)
    if len(raw) > MAX_FACE_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "La imagen es demasiado grande")
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "El archivo no es una imagen válida") from None
    if img.width > 1024 or img.height > 1024:
        img.thumbnail((1024, 1024))
    # Se re-codifica: elimina metadatos (EXIF, GPS) y cualquier contenido que no sea la imagen
    name = f"{secrets.token_hex(16)}.png"
    img.convert("RGBA").save(_faces_dir() / name, "PNG")
    _drop_face(a)
    a.face_file = name
    a.face_consent_at = datetime.now(UTC)
    await db.commit()
    return {"detail": "Rostro guardado"}


@router.get("/{avatar_id}/face")
async def get_face(avatar_id: int, user: CurrentUser, db: DB):
    a = await _get(db, user.id, avatar_id)
    if not a.face_file or not (_faces_dir() / a.face_file).exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sin rostro guardado")
    return FileResponse(_faces_dir() / a.face_file, media_type="image/png",
                        headers={"Cache-Control": "private, no-store"})


@router.delete("/{avatar_id}/face", response_model=MessageOut)
async def delete_face(avatar_id: int, user: CurrentUser, db: DB):
    a = await _get(db, user.id, avatar_id)
    _drop_face(a)
    await db.commit()
    return {"detail": "Rostro eliminado"}
