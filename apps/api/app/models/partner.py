import enum
from decimal import Decimal

from sqlalchemy import Enum, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class PartnerStatus(enum.StrEnum):
    active = "active"
    suspended = "suspended"


class Partner(TimestampMixin, Base):
    __tablename__ = "partners"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    business_name: Mapped[str] = mapped_column(String(200))
    ruc: Mapped[str | None] = mapped_column(String(11), unique=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    # Porcentaje que se queda la plataforma por cada venta (ej. 15.00)
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    status: Mapped[PartnerStatus] = mapped_column(
        Enum(PartnerStatus, name="partner_status"), default=PartnerStatus.active
    )
    bank_name: Mapped[str | None] = mapped_column(String(100))
    bank_account: Mapped[str | None] = mapped_column(String(40))  # CCI

    user: Mapped["User"] = relationship(back_populates="partner")  # noqa: F821
