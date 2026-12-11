import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Numeric, String, false
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class BodySex(enum.StrEnum):
    female = "female"
    male = "male"


class Avatar(TimestampMixin, Base):
    """Perfil de avatar del probador: medidas corporales (cm) y apariencia.

    Un usuario puede tener varios (el suyo, el de un amigo a quien le regala ropa…).
    """

    __tablename__ = "avatars"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40), server_default="Yo")
    sex: Mapped[BodySex] = mapped_column(Enum(BodySex, name="body_sex"))
    height: Mapped[float] = mapped_column(Numeric(5, 1))
    weight: Mapped[float | None] = mapped_column(Numeric(5, 1))
    chest: Mapped[float] = mapped_column(Numeric(5, 1))
    waist: Mapped[float] = mapped_column(Numeric(5, 1))
    belly: Mapped[float | None] = mapped_column(Numeric(5, 1))  # abdomen (parte más saliente de la barriga)
    hip: Mapped[float] = mapped_column(Numeric(5, 1))
    shoulder: Mapped[float] = mapped_column(Numeric(5, 1))
    inseam: Mapped[float] = mapped_column(Numeric(5, 1))
    head: Mapped[float] = mapped_column(Numeric(5, 1))
    foot: Mapped[float] = mapped_column(Numeric(4, 1))
    skin: Mapped[str] = mapped_column(String(7))
    hair_color: Mapped[str] = mapped_column(String(7))
    hair_style: Mapped[str] = mapped_column(String(12))
    # Usa silla de ruedas: el probador lo muestra sentado y da consejos para la ropa al estar sentado
    seated: Mapped[bool] = mapped_column(Boolean, server_default=false(), default=False)
    # Cómo le gusta la ropa (ajustado, regular, holgado): el probador la usa para recomendar la talla
    fit_pref: Mapped[str] = mapped_column(String(8), server_default="regular", default="regular")
    # Recorte del rostro (dato biométrico): archivo privado, solo con consentimiento explícito
    face_file: Mapped[str | None] = mapped_column(String(120))
    face_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
