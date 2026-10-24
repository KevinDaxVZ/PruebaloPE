"""Reglas de los pedidos: envío por zona, reserva de stock, pago y estados del seguimiento."""

import logging
import secrets
import unicodedata
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.models import Order, OrderEvent, OrderStatus, Package, PackageStatus, ProductVariant, ShippingZone
from app.services import stock_alerts

log = logging.getLogger("tienda.orders")

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sin 0/O ni 1/I: se dicta por teléfono sin confusión

# Qué puede hacer la socia con su paquete (cancelar o devolver lo ve el admin con Mercado Pago)
TRANSITIONS: dict[PackageStatus, set[PackageStatus]] = {
    PackageStatus.paid: {PackageStatus.preparing, PackageStatus.shipped},
    PackageStatus.preparing: {PackageStatus.shipped},
    PackageStatus.shipped: {PackageStatus.delivered},
}

ORDER_LOAD = (
    selectinload(Order.packages).selectinload(Package.items),
    selectinload(Order.packages).selectinload(Package.events),
    selectinload(Order.packages).selectinload(Package.partner),
)


def now() -> datetime:
    return datetime.now(UTC)


def aware(dt: datetime) -> datetime:
    """SQLite devuelve fechas sin zona; en la BD todo está en UTC."""
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))


def _norm(text: str) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().strip().lower()


def zone_for(department: str, province: str) -> ShippingZone:
    lima = {"lima", "callao"}
    return ShippingZone.lima if _norm(department) in lima and _norm(province) in lima else ShippingZone.province


def package_shipping(zone: ShippingZone, subtotal: Decimal) -> Decimal:
    s = get_settings()
    if zone == ShippingZone.province:
        return s.shipping_province
    free = s.free_shipping_lima_from > 0 and subtotal >= s.free_shipping_lima_from
    return Decimal("0.00") if free else s.shipping_lima


async def change_stock(db: AsyncSession, order: Order, sign: int) -> bool:
    """Reserva (sign=-1) o libera (sign=+1) el stock del pedido. Al reservar, falla si ya no alcanza."""
    lines = [it for pkg in order.packages for it in pkg.items if it.variant_id]
    variants = {v.id: v for v in await db.scalars(
        select(ProductVariant).where(ProductVariant.id.in_([it.variant_id for it in lines])).with_for_update()
    )}
    if sign < 0 and any(it.variant_id not in variants or variants[it.variant_id].stock < it.quantity for it in lines):
        return False
    for it in lines:
        if it.variant_id in variants:
            variants[it.variant_id].stock += sign * it.quantity
    return True


async def expire_stale(db: AsyncSession) -> None:
    """Pedidos que no se pagaron a tiempo: vencen y devuelven su stock."""
    rows = (await db.scalars(
        select(Order).where(Order.status == OrderStatus.pending_payment, Order.expires_at < now())
        .options(selectinload(Order.packages).selectinload(Package.items))
    )).all()
    for order in rows:
        await change_stock(db, order, +1)
        order.status = OrderStatus.expired
    if rows:
        await db.commit()
        await stock_alerts.notify_restocked(db)


async def apply_payment(db: AsyncSession, order: Order, payment: dict) -> bool:
    """Aplica un pago consultado a Mercado Pago. Devuelve True si el pedido acaba de quedar pagado.

    Es idempotente: el retorno del navegador y el webhook pueden llegar los dos, en cualquier orden.
    """
    if str(payment.get("external_reference")) != order.code:
        return False
    order.mp_payment_id = str(payment.get("id"))
    order.payment_status = payment.get("status")
    if payment.get("status") != "approved" or order.status == OrderStatus.paid:
        return False
    amount = Decimal(str(payment.get("transaction_amount", "0")))
    if payment.get("currency_id", "PEN") != "PEN" or abs(amount - order.total) > Decimal("0.01"):
        log.warning("Pago %s de %s no coincide con el pedido %s (%s)", order.mp_payment_id, amount, order.code,
                    order.total)
        order.payment_status = "amount_mismatch"
        return False

    note = None
    if order.status != OrderStatus.pending_payment and not await change_stock(db, order, -1):
        # Pagó después de vencer y alguien más compró la última unidad
        note = "Pago recibido sin stock: coordinar cambio o devolución"
        log.warning("Pedido %s pagado sin stock", order.code)
    order.status = OrderStatus.paid
    order.paid_at = now()
    for pkg in order.packages:
        pkg.status = PackageStatus.paid
        pkg.events.append(OrderEvent(status=PackageStatus.paid, note=note))
    return True
