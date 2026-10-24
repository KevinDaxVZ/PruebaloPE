from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class AnalyticsEvent(Base):
    """Evento de analítica propia (visitas, vistas de producto, probador, búsquedas…).

    Sin consentimiento de cookies solo se guardan datos agregables (sin visitante, sesión ni usuario).
    """

    __tablename__ = "analytics_events"
    __table_args__ = (Index("ix_analytics_events_name_created", "name", "created_at"),)

    # BIGINT en Postgres; INTEGER en SQLite (tests) para que sea autoincremental
    id: Mapped[int] = mapped_column(BigInteger().with_variant(Integer(), "sqlite"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    name: Mapped[str] = mapped_column(String(32))
    path: Mapped[str] = mapped_column(String(300))
    label: Mapped[str | None] = mapped_column(String(120))  # término buscado, talla probada…
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"), index=True)
    partner_id: Mapped[int | None] = mapped_column(ForeignKey("partners.id", ondelete="SET NULL"), index=True)
    # Solo con consentimiento
    visitor_id: Mapped[str | None] = mapped_column(String(36), index=True)
    session_id: Mapped[str | None] = mapped_column(String(36))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    # Origen y dispositivo (no identifican a la persona)
    source: Mapped[str | None] = mapped_column(String(80))  # utm_source o dominio de referencia
    medium: Mapped[str | None] = mapped_column(String(40))
    campaign: Mapped[str | None] = mapped_column(String(80))
    device: Mapped[str | None] = mapped_column(String(10))  # mobile | tablet | desktop
