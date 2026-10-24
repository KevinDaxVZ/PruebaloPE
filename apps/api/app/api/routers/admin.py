import re
import unicodedata
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, AdminUser
from app.models import Partner, Role, TokenPurpose, User
from app.schemas.user import PartnerCreate, PartnerOut, PartnerUpdate
from app.services import email as mail
from app.services.tokens import issue_token

router = APIRouter(prefix="/admin", tags=["admin"])


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


@router.get("/partners", response_model=list[PartnerOut])
async def list_partners(_: AdminUser, db: DB):
    rows = await db.scalars(
        select(Partner).options(selectinload(Partner.user)).order_by(Partner.created_at.desc())
    )
    return rows.all()


@router.post("/partners", response_model=PartnerOut, status_code=status.HTTP_201_CREATED)
async def create_partner(data: PartnerCreate, _: AdminUser, db: DB, tasks: BackgroundTasks):
    email = data.email.lower()
    if await db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un usuario con ese correo")
    if data.ruc and await db.scalar(select(Partner.id).where(Partner.ruc == data.ruc)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un socio con ese RUC")

    base_slug = slugify(data.business_name) or "socio"
    slug, n = base_slug, 1
    while await db.scalar(select(Partner.id).where(Partner.slug == slug)):
        n += 1
        slug = f"{base_slug}-{n}"

    user = User(email=email, full_name=data.full_name, role=Role.partner)
    partner = Partner(user=user, business_name=data.business_name, ruc=data.ruc, slug=slug,
                      commission_rate=data.commission_rate)
    db.add(partner)
    await db.flush()
    token = await issue_token(db, user, TokenPurpose.invite, timedelta(days=7))
    await db.commit()
    tasks.add_task(mail.send_partner_invite, user.email, user.full_name, partner.business_name, token)
    await db.refresh(partner, ["user"])
    return partner


@router.patch("/partners/{partner_id}", response_model=PartnerOut)
async def update_partner(partner_id: int, data: PartnerUpdate, _: AdminUser, db: DB):
    partner = await db.get(Partner, partner_id, options=[selectinload(Partner.user)])
    if not partner:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Socio no encontrado")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(partner, field, value)
    if data.status is not None:
        partner.user.is_active = data.status.value == "active"
    await db.commit()
    return partner
