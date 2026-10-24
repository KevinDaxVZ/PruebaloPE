"""Avisos de "volvió tu talla"."""

import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Partner, PartnerStatus, Product, ProductStatus, ProductVariant, StockAlert
from app.services import email as mail

log = logging.getLogger("tienda.stock")


async def notify_restocked(db: AsyncSession) -> int:
    """Avisa a quienes esperaban una talla que ya tiene stock y borra esos avisos. Devuelve cuántos avisó.

    Se llama al liberar stock (pedidos vencidos) y con `python -m app.cli stock-alerts` (cron / reposición).
    """
    rows = (await db.scalars(
        select(StockAlert).join(StockAlert.variant).join(ProductVariant.product).join(Product.partner)
        .where(ProductVariant.stock > 0, Product.status == ProductStatus.approved,
               Partner.status == PartnerStatus.active)
        .options(selectinload(StockAlert.variant).selectinload(ProductVariant.product))
    )).all()
    sent = 0
    for a in rows:
        v = a.variant
        try:
            await mail.send_back_in_stock(a.email, v.product.name, v.product.slug, v.size, v.color_name)
        except Exception:  # un correo que falla no debe tumbar la compra de otro cliente
            log.exception("No se pudo enviar el aviso de stock %s", a.id)
            continue
        await db.delete(a)
        sent += 1
    if sent:
        await db.commit()
    return sent
