import enum
from decimal import Decimal

from sqlalchemy import JSON, Enum, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class ProductStatus(enum.StrEnum):
    draft = "draft"
    pending = "pending"  # esperando aprobación del admin
    approved = "approved"
    rejected = "rejected"


class ImageView(enum.StrEnum):
    """Qué muestra la foto: el probador usa front/back como textura de la prenda."""

    front = "front"
    back = "back"
    side = "side"
    detail = "detail"
    model = "model"  # puesta en una persona


# Moda adaptable: lo que hace una prenda más fácil de poner o de llevar (sentado, con una mano, sin botones…).
# Las claves se guardan en product_adaptive; el orden es el de los filtros y la ficha.
ADAPTIVE_FEATURES = {
    "magnetic": "Cierre magnético",
    "velcro": "Cierre con velcro",
    "no_buttons": "Sin botones",
    "side_opening": "Apertura lateral",
    "one_hand": "Se pone con una mano",
    "elastic_waist": "Cintura elástica",
    "seated_cut": "Corte para estar sentado",
    "no_back_pockets": "Sin bolsillos traseros",
    "flat_seams": "Costuras planas",
    "wide_opening": "Abertura amplia",
}


class Product(TimestampMixin, Base):
    __tablename__ = "products"
    __table_args__ = (Index("ix_products_status_category", "status", "category_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    partner_id: Mapped[int] = mapped_column(ForeignKey("partners.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    material: Mapped[str | None] = mapped_column(String(160))
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    # Precio "antes" para mostrar descuento; null = sin oferta
    compare_at_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    status: Mapped[ProductStatus] = mapped_column(
        Enum(ProductStatus, name="product_status"), default=ProductStatus.pending
    )
    # Cómo es la prenda, para dibujarla en el probador: {"sleeves": "straps"|"tank"|"short"|"long",
    # "neckline": "round"|"v"|"collar", "slit": bool, "fabric": "satin"}. null = lo típico de su tipo.
    style: Mapped[dict | None] = mapped_column(JSON)

    partner: Mapped["Partner"] = relationship()  # noqa: F821
    category: Mapped["Category"] = relationship()  # noqa: F821
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product", order_by="ProductImage.position", cascade="all, delete-orphan"
    )
    variants: Mapped[list["ProductVariant"]] = relationship(
        back_populates="product", order_by="ProductVariant.position", cascade="all, delete-orphan"
    )
    adaptive_rows: Mapped[list["ProductAdaptive"]] = relationship(cascade="all, delete-orphan")

    @property
    def adaptive(self) -> list[str]:
        have = {r.feature for r in self.adaptive_rows}
        return [k for k in ADAPTIVE_FEATURES if k in have]

    @adaptive.setter
    def adaptive(self, features: list[str]) -> None:
        self.adaptive_rows = [ProductAdaptive(feature=f) for f in dict.fromkeys(features) if f in ADAPTIVE_FEATURES]


class ProductAdaptive(Base):
    """Una característica de moda adaptable de una prenda (ver ADAPTIVE_FEATURES)."""

    __tablename__ = "product_adaptive"

    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    feature: Mapped[str] = mapped_column(String(30), primary_key=True, index=True)


class ProductImage(Base):
    __tablename__ = "product_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    url: Mapped[str] = mapped_column(String(500))
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    position: Mapped[int] = mapped_column(Integer, default=0)
    view: Mapped[ImageView] = mapped_column(Enum(ImageView, name="image_view"), default=ImageView.front)
    alt: Mapped[str] = mapped_column(String(200), default="")
    # Prenda recortada (sin fondo, piel ni modelo) para la textura del probador; la genera app.services.cutout
    cutout_url: Mapped[str | None] = mapped_column(String(500))
    # Crédito cuando la foto viene de un banco de imágenes con licencia que lo exige
    credit_author: Mapped[str | None] = mapped_column(String(160))
    credit_license: Mapped[str | None] = mapped_column(String(80))
    credit_url: Mapped[str | None] = mapped_column(String(500))

    product: Mapped[Product] = relationship(back_populates="images")


class ProductVariant(Base):
    __tablename__ = "product_variants"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    sku: Mapped[str] = mapped_column(String(64), unique=True)
    size: Mapped[str] = mapped_column(String(12), index=True)
    color_name: Mapped[str] = mapped_column(String(40), index=True)
    color_hex: Mapped[str] = mapped_column(String(7))
    stock: Mapped[int] = mapped_column(Integer, default=0)
    position: Mapped[int] = mapped_column(Integer, default=0)
    # Medidas de la prenda en cm para esta talla (pecho, cintura, cadera, largo, tiro, contorno_cabeza…).
    # Las usa el probador para decir si te queda ajustado, justo u holgado.
    measurements: Mapped[dict] = mapped_column(JSON, default=dict)

    product: Mapped[Product] = relationship(back_populates="variants")
