import enum
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class OrderStatus(enum.StrEnum):
    pending_payment = "pending_payment"
    paid = "paid"
    cancelled = "cancelled"
    expired = "expired"  # no se pagó a tiempo: el stock reservado se libera


class PackageStatus(enum.StrEnum):
    paid = "paid"
    preparing = "preparing"
    shipped = "shipped"
    delivered = "delivered"
    cancelled = "cancelled"


class Carrier(enum.StrEnum):
    shalom = "shalom"
    olva = "olva"
    own = "own"  # motorizado o reparto propio de la socia
    other = "other"


class ShippingZone(enum.StrEnum):
    lima = "lima"  # Lima Metropolitana y Callao
    province = "province"


class Order(TimestampMixin, Base):
    """Una compra = un pago en Mercado Pago. Se divide en un paquete por socia."""

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)  # público, va en la URL
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[OrderStatus] = mapped_column(
        Enum(OrderStatus, name="order_status"), default=OrderStatus.pending_payment, index=True
    )
    subtotal: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    shipping: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    total: Mapped[Decimal] = mapped_column(Numeric(10, 2))

    # Dirección de envío copiada en el pedido (si el cliente la cambia después, el pedido no cambia)
    zone: Mapped[ShippingZone] = mapped_column(Enum(ShippingZone, name="shipping_zone"))
    ship_name: Mapped[str] = mapped_column(String(150))
    ship_dni: Mapped[str] = mapped_column(String(12))
    ship_phone: Mapped[str] = mapped_column(String(30))
    department: Mapped[str] = mapped_column(String(40))
    province: Mapped[str] = mapped_column(String(60))
    district: Mapped[str] = mapped_column(String(60))
    address: Mapped[str] = mapped_column(String(200))
    reference: Mapped[str] = mapped_column(String(200), default="")

    mp_preference_id: Mapped[str | None] = mapped_column(String(80))
    payment_url: Mapped[str | None] = mapped_column(String(500))
    mp_payment_id: Mapped[str | None] = mapped_column(String(40))
    payment_status: Mapped[str | None] = mapped_column(String(30))  # último estado informado por MP
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    user: Mapped["User"] = relationship()  # noqa: F821
    packages: Mapped[list["Package"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="Package.id"
    )


class Package(TimestampMixin, Base):
    """Lo que envía una socia dentro de un pedido: tiene su propio estado y seguimiento."""

    __tablename__ = "order_packages"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    partner_id: Mapped[int] = mapped_column(ForeignKey("partners.id"), index=True)
    status: Mapped[PackageStatus | None] = mapped_column(Enum(PackageStatus, name="package_status"))  # None = sin pagar
    subtotal: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    shipping: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2))  # % de la socia al momento de la compra
    commission: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    carrier: Mapped[Carrier | None] = mapped_column(Enum(Carrier, name="carrier"))
    tracking_code: Mapped[str | None] = mapped_column(String(60))

    order: Mapped[Order] = relationship(back_populates="packages")
    partner: Mapped["Partner"] = relationship()  # noqa: F821
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="OrderItem.id"
    )
    events: Mapped[list["OrderEvent"]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="OrderEvent.id"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    package_id: Mapped[int] = mapped_column(ForeignKey("order_packages.id", ondelete="CASCADE"), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey("product_variants.id", ondelete="SET NULL"))
    # Copia del producto: el pedido se sigue viendo igual aunque la socia edite o borre la prenda
    product_slug: Mapped[str] = mapped_column(String(180))
    product_name: Mapped[str] = mapped_column(String(160))
    size: Mapped[str] = mapped_column(String(12))
    color_name: Mapped[str] = mapped_column(String(40))
    image_url: Mapped[str | None] = mapped_column(String(500))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    quantity: Mapped[int] = mapped_column(Integer)

    package: Mapped[Package] = relationship(back_populates="items")


class OrderEvent(Base):
    """Línea de tiempo del seguimiento."""

    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    package_id: Mapped[int] = mapped_column(ForeignKey("order_packages.id", ondelete="CASCADE"), index=True)
    status: Mapped[PackageStatus] = mapped_column(Enum(PackageStatus, name="package_status"))
    note: Mapped[str | None] = mapped_column(String(200))
    # Se fija en Python para que la hora exista apenas se agrega el evento (sin recargar de la BD)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now()
    )

    package: Mapped[Package] = relationship(back_populates="events")


class Address(TimestampMixin, Base):
    """Última dirección de envío del cliente, para no volver a escribirla."""

    __tablename__ = "addresses"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    name: Mapped[str] = mapped_column(String(150))
    dni: Mapped[str] = mapped_column(String(12))
    phone: Mapped[str] = mapped_column(String(30))
    department: Mapped[str] = mapped_column(String(40))
    province: Mapped[str] = mapped_column(String(60))
    district: Mapped[str] = mapped_column(String(60))
    address: Mapped[str] = mapped_column(String(200))
    reference: Mapped[str] = mapped_column(String(200), default="")
