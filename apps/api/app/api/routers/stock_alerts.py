from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select

from app.api.deps import DB, OptionalUser
from app.api.routers.auth import limiter
from app.models import Partner, PartnerStatus, Product, ProductStatus, ProductVariant, StockAlert

router = APIRouter(prefix="/stock-alerts", tags=["stock"])


class StockAlertIn(BaseModel):
    variant_id: int
    email: EmailStr


@router.post("", status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def create_alert(request: Request, data: StockAlertIn, db: DB, user: OptionalUser):
    """Pide un correo cuando vuelva una talla agotada. Funciona sin cuenta."""
    v = await db.scalar(
        select(ProductVariant).join(ProductVariant.product).join(Product.partner)
        .where(ProductVariant.id == data.variant_id, Product.status == ProductStatus.approved,
               Partner.status == PartnerStatus.active)
    )
    if not v:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prenda no encontrada")
    if v.stock > 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esa talla tiene stock: ya puedes comprarla")
    email = data.email.lower()
    if not await db.scalar(select(StockAlert.id).where(StockAlert.variant_id == v.id, StockAlert.email == email)):
        db.add(StockAlert(variant_id=v.id, email=email, user_id=user.id if user else None))
        await db.commit()
    return {"ok": True}
