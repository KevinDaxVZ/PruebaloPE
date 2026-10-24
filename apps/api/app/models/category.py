import enum

from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class GarmentTemplate(enum.StrEnum):
    """Plantilla 3D que usará el probador virtual para las prendas de la categoría."""

    tshirt = "tshirt"
    shirt = "shirt"
    jacket = "jacket"
    dress = "dress"
    pants = "pants"
    shorts = "shorts"
    skirt = "skirt"
    cap = "cap"
    shoes = "shoes"


class Category(TimestampMixin, Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    garment_template: Mapped[GarmentTemplate | None] = mapped_column(
        Enum(GarmentTemplate, name="garment_template")
    )

    children: Mapped[list["Category"]] = relationship(
        back_populates="parent", order_by="Category.position"
    )
    parent: Mapped["Category | None"] = relationship(back_populates="children", remote_side=[id])
