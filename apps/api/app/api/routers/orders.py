from collections import defaultdict
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, AdminUser, CurrentUser, PartnerUser
from app.core.config import get_settings
from app.models import (
    Address,
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    Package,
    PackageStatus,
    Partner,
    PartnerStatus,
    Product,
    ProductStatus,
    ProductVariant,
)
from app.schemas.order import (
    DEPARTMENTS,
    AddressOut,
    AdminOrderOut,
    ConfirmIn,
    OrderCreate,
    OrderCreated,
    OrderOut,
    OrderSummary,
    PackageOut,
    PackageUpdate,
    PartnerPackageOut,
    ShippingRates,
)
from app.services import email as mail
from app.services import orders as svc
from app.services import payments, stock_alerts

router = APIRouter(prefix="/orders", tags=["orders"])
payments_router = APIRouter(prefix="/payments", tags=["orders"])
partner_router = APIRouter(prefix="/partner/orders", tags=["orders"])
admin_router = APIRouter(prefix="/admin/orders", tags=["admin"])

LOAD = (
    *svc.ORDER_LOAD,
    selectinload(Order.packages).selectinload(Package.partner).selectinload(Partner.user),
    selectinload(Order.user),
)


def _package_out(pkg: Package) -> PackageOut:
    return PackageOut.model_validate({**_cols(pkg), "partner_name": pkg.partner.business_name,
                                      "items": pkg.items, "events": pkg.events})


def _cols(obj) -> dict:
    return {c.key: getattr(obj, c.key) for c in obj.__mapper__.column_attrs}


def _order_out(order: Order, cls=OrderOut, **extra) -> OrderOut:
    return cls.model_validate({**_cols(order), "packages": [_package_out(p) for p in order.packages], **extra})


async def _load(db: DB, code: str, user_id: int | None = None) -> Order:
    q = select(Order).where(Order.code == code).options(*LOAD).execution_options(populate_existing=True)
    if user_id is not None:
        q = q.where(Order.user_id == user_id)
    order = await db.scalar(q)
    if not order:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido no encontrado")
    return order


def _notify_paid(tasks: BackgroundTasks, order: Order) -> None:
    tasks.add_task(mail.send_order_paid, order.user.email, order.user.full_name, order)
    for pkg in order.packages:
        tasks.add_task(mail.send_new_package, pkg.partner.user.email, pkg.partner.business_name, order, pkg)


# --- cliente ---------------------------------------------------------------------------------


@router.get("/shipping", response_model=ShippingRates)
async def shipping_rates():
    s = get_settings()
    return ShippingRates(lima=s.shipping_lima, province=s.shipping_province,
                         free_lima_from=s.free_shipping_lima_from or None, departments=DEPARTMENTS)


@router.get("/address", response_model=AddressOut | None)
async def last_address(user: CurrentUser, db: DB):
    return await db.scalar(select(Address).where(Address.user_id == user.id))


@router.post("", response_model=OrderCreated, status_code=status.HTTP_201_CREATED)
async def create_order(data: OrderCreate, user: CurrentUser, db: DB):
    s = get_settings()
    if not payments.enabled() and s.is_production:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Los pagos no están disponibles por ahora")
    await svc.expire_stale(db)

    qty: dict[int, int] = defaultdict(int)
    for line in data.items:
        qty[line.variant_id] += line.quantity
    variants = {v.id: v for v in await db.scalars(
        select(ProductVariant).where(ProductVariant.id.in_(qty))
        .options(selectinload(ProductVariant.product).selectinload(Product.partner),
                 selectinload(ProductVariant.product).selectinload(Product.images))
    )}
    for vid, n in qty.items():
        v = variants.get(vid)
        if not v or v.product.status != ProductStatus.approved or v.product.partner.status != PartnerStatus.active:
            raise HTTPException(status.HTTP_409_CONFLICT, "Una de las prendas ya no está disponible")
        if v.stock < n:
            left = f"solo quedan {v.stock}" if v.stock else "se agotó"
            raise HTTPException(status.HTTP_409_CONFLICT, f"{v.product.name} talla {v.size}: {left}")

    a = data.address
    zone = svc.zone_for(a.department, a.province)
    by_partner: dict[int, list[ProductVariant]] = defaultdict(list)
    for vid in qty:
        by_partner[variants[vid].product.partner_id].append(variants[vid])

    packages = []
    for vs in by_partner.values():
        partner = vs[0].product.partner
        subtotal = sum((v.product.price * qty[v.id] for v in vs), Decimal("0.00"))
        items = []
        for v in vs:
            image = min(v.product.images, key=lambda im: im.position, default=None)
            items.append(OrderItem(variant_id=v.id, product_slug=v.product.slug, product_name=v.product.name,
                                   size=v.size, color_name=v.color_name, image_url=image.url if image else None,
                                   unit_price=v.product.price, quantity=qty[v.id]))
        packages.append(Package(
            partner_id=partner.id, subtotal=subtotal, shipping=svc.package_shipping(zone, subtotal),
            commission_rate=partner.commission_rate,
            commission=(subtotal * partner.commission_rate / 100).quantize(Decimal("0.01"), ROUND_HALF_UP),
            items=items,
        ))

    subtotal = sum((p.subtotal for p in packages), Decimal("0.00"))
    shipping = sum((p.shipping for p in packages), Decimal("0.00"))
    code = svc.new_code()
    while await db.scalar(select(Order.id).where(Order.code == code)):
        code = svc.new_code()
    order = Order(
        code=code, user_id=user.id, subtotal=subtotal, shipping=shipping, total=subtotal + shipping, zone=zone,
        ship_name=a.name, ship_dni=a.dni, ship_phone=a.phone, department=a.department, province=a.province,
        district=a.district, address=a.address, reference=a.reference,
        expires_at=svc.now() + timedelta(minutes=s.order_minutes_to_pay), packages=packages,
    )
    db.add(order)
    if not await svc.change_stock(db, order, -1):  # otro cliente compró en este mismo instante
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Una de las prendas se acaba de agotar")

    saved = await db.scalar(select(Address).where(Address.user_id == user.id))
    if not saved:
        saved = Address(user_id=user.id)
        db.add(saved)
    for k, v in a.model_dump().items():
        setattr(saved, k, v)
    await db.commit()

    if payments.enabled():
        try:
            order.mp_preference_id, order.payment_url = await payments.create_preference(order, user.email)
        except payments.PaymentsError:
            svc.log.exception("No se pudo crear la preferencia del pedido %s", code)
            await svc.change_stock(db, order, +1)
            order.status = OrderStatus.cancelled
            await db.commit()
            await stock_alerts.notify_restocked(db)
            raise HTTPException(status.HTTP_502_BAD_GATEWAY,
                                "No pudimos conectar con Mercado Pago. Intenta de nuevo en un momento.") from None
    else:  # desarrollo sin credenciales: la página de resultado ofrece simular el pago
        order.payment_url = payments.result_url(code) + "&simulado=1"
    await db.commit()
    return OrderCreated(code=code, payment_url=order.payment_url)


@router.get("", response_model=list[OrderSummary])
async def my_orders(user: CurrentUser, db: DB):
    await svc.expire_stale(db)
    rows = await db.scalars(
        select(Order).where(Order.user_id == user.id).options(*svc.ORDER_LOAD).order_by(Order.id.desc())
    )
    out = []
    for o in rows:
        items = [it for p in o.packages for it in p.items]
        out.append(OrderSummary(code=o.code, status=o.status, created_at=o.created_at, total=o.total,
                                items=sum(it.quantity for it in items),
                                image_url=items[0].image_url if items else None,
                                package_statuses=[p.status for p in o.packages]))
    return out


@router.get("/{code}", response_model=OrderOut)
async def my_order(code: str, user: CurrentUser, db: DB):
    await svc.expire_stale(db)
    return _order_out(await _load(db, code, user.id))


@router.post("/{code}/confirm", response_model=OrderOut)
async def confirm_payment(code: str, data: ConfirmIn, user: CurrentUser, db: DB, tasks: BackgroundTasks):
    """Al volver de Mercado Pago: se consulta el pago a MP (el payment_id de la URL solo dice cuál mirar)."""
    order = await _load(db, code, user.id)
    if order.status != OrderStatus.paid and payments.enabled():
        try:
            payment = (await payments.fetch_payment(data.payment_id) if data.payment_id
                       else await payments.latest_payment(code))
        except payments.PaymentsError:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY,
                                "No pudimos consultar tu pago. Intenta de nuevo.") from None
        if payment and await svc.apply_payment(db, order, payment):
            _notify_paid(tasks, order)
        await db.commit()
    return _order_out(await _load(db, code, user.id))


@payments_router.post("/webhook")
async def mercadopago_webhook(
    request: Request, db: DB, tasks: BackgroundTasks,
    data_id: Annotated[str | None, Query(alias="data.id")] = None,
    x_signature: Annotated[str | None, Header()] = None,
    x_request_id: Annotated[str | None, Header()] = None,
):
    """Aviso de Mercado Pago. Se valida la firma y, de todas formas, el pago se consulta a MP."""
    body = await request.json() if request.headers.get("content-type", "").startswith("application/json") else {}
    if (body.get("type") or request.query_params.get("type")) != "payment":
        return {"ok": True}
    data_id = data_id or str((body.get("data") or {}).get("id") or "")
    if not data_id or not payments.enabled():
        return {"ok": True}
    if not payments.valid_signature(x_signature, x_request_id, data_id):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Firma inválida")
    payment = await payments.fetch_payment(data_id)
    if not payment or not payment.get("external_reference"):
        return {"ok": True}
    order = await db.scalar(select(Order).where(Order.code == str(payment["external_reference"])).options(*LOAD))
    if order and await svc.apply_payment(db, order, payment):
        _notify_paid(tasks, order)
    await db.commit()
    return {"ok": True}


# --- socia -----------------------------------------------------------------------------------


def _partner_package_out(pkg: Package) -> PartnerPackageOut:
    o = pkg.order
    return PartnerPackageOut.model_validate({
        **_cols(pkg), "partner_name": pkg.partner.business_name, "items": pkg.items, "events": pkg.events,
        "order_code": o.code, "order_status": o.status, "created_at": o.created_at, "ship_name": o.ship_name,
        "ship_phone": o.ship_phone, "ship_dni": o.ship_dni, "zone": o.zone, "department": o.department,
        "province": o.province, "district": o.district, "address": o.address, "reference": o.reference,
    })


async def _my_partner(db: DB, user_id: int) -> Partner:
    partner = await db.scalar(select(Partner).where(Partner.user_id == user_id))
    if not partner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu cuenta no es de socia")
    return partner


PACKAGE_LOAD = (selectinload(Package.items), selectinload(Package.events), selectinload(Package.partner),
                selectinload(Package.order).selectinload(Order.user))


@partner_router.get("", response_model=list[PartnerPackageOut])
async def partner_packages(user: PartnerUser, db: DB):
    """Solo paquetes pagados: los pedidos sin pagar no son ventas todavía."""
    partner = await _my_partner(db, user.id)
    rows = await db.scalars(
        select(Package).where(Package.partner_id == partner.id, Package.status.is_not(None))
        .options(*PACKAGE_LOAD).order_by(Package.id.desc())
    )
    return [_partner_package_out(p) for p in rows]


@partner_router.post("/{package_id}/status", response_model=PartnerPackageOut)
async def update_package(package_id: int, data: PackageUpdate, user: PartnerUser, db: DB, tasks: BackgroundTasks):
    partner = await _my_partner(db, user.id)
    pkg = await db.scalar(select(Package).where(Package.id == package_id, Package.partner_id == partner.id)
                          .options(*PACKAGE_LOAD))
    if not pkg or pkg.status is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido no encontrado")
    if data.status not in svc.TRANSITIONS.get(pkg.status, set()):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ese cambio de estado no es posible")
    if data.status == PackageStatus.shipped:
        if not data.carrier:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Indica con qué empresa lo enviaste")
        tracking = (data.tracking_code or "").strip() or None
        if data.carrier in ("shalom", "olva") and not tracking:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Falta el código de seguimiento")
        pkg.carrier, pkg.tracking_code = data.carrier, tracking
    pkg.status = data.status
    pkg.events.append(OrderEvent(status=data.status))
    await db.commit()
    pkg = await db.scalar(select(Package).where(Package.id == package_id).options(*PACKAGE_LOAD)
                          .execution_options(populate_existing=True))
    if data.status == PackageStatus.shipped:
        tasks.add_task(mail.send_package_shipped, pkg.order.user.email, pkg.order.user.full_name, pkg.order, pkg)
    return _partner_package_out(pkg)


# --- admin -----------------------------------------------------------------------------------


@admin_router.get("", response_model=list[AdminOrderOut])
async def admin_orders(_: AdminUser, db: DB, only_paid: bool = True):
    await svc.expire_stale(db)
    q = select(Order).options(*LOAD).order_by(Order.id.desc()).limit(200)
    if only_paid:
        q = q.where(Order.status == OrderStatus.paid)
    return [_order_out(o, AdminOrderOut, customer_email=o.user.email,
                       commission=sum((p.commission for p in o.packages), Decimal("0.00")))
            for o in await db.scalars(q)]
