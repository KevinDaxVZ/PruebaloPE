from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, computed_field

from app.models import GarmentTemplate, ImageView


class ImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    url: str
    width: int
    height: int
    view: ImageView
    alt: str
    credit_author: str | None
    credit_license: str | None
    credit_url: str | None
    cutout_url: str | None = None


class VariantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    size: str
    color_name: str
    color_hex: str
    stock: int
    measurements: dict


class BrandOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    business_name: str
    slug: str


class CategoryRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    slug: str
    garment_template: GarmentTemplate | None = None


def _discount(price: Decimal, compare_at: Decimal | None) -> int | None:
    if not compare_at or compare_at <= price:
        return None
    return round((1 - price / compare_at) * 100)


class CardSize(BaseModel):
    """Una talla de la tarjeta: stock de todos los colores y medidas (para "Tu talla" según el avatar)."""

    size: str
    stock: int
    measurements: dict


class ProductCard(BaseModel):
    id: int
    slug: str
    name: str
    price: Decimal
    compare_at_price: Decimal | None
    brand: str
    brand_slug: str
    image: ImageOut | None
    hover_image: ImageOut | None
    colors: list[str]  # hex
    template: GarmentTemplate | None = None  # None: no se puede probar en el avatar
    sizes: list[CardSize] = []
    adaptive: list[str] = []  # moda adaptable (claves de ADAPTIVE_FEATURES)

    @computed_field
    @property
    def discount_pct(self) -> int | None:
        return _discount(self.price, self.compare_at_price)


class ProductStyle(BaseModel):
    # straps = tirantes finos; tank = tirante ancho; sleeveless = sin mangas, con los hombros cubiertos
    sleeves: Literal["straps", "tank", "sleeveless", "short", "long"] | None = None
    neckline: Literal["round", "v", "collar"] | None = None
    slit: bool = False
    fabric: Literal["satin"] | None = None


class ProductDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    description: str
    material: str | None
    price: Decimal
    compare_at_price: Decimal | None
    partner: BrandOut
    category: CategoryRef
    breadcrumb: list[CategoryRef] = []
    images: list[ImageOut]
    variants: list[VariantOut]
    style: ProductStyle | None = None
    adaptive: list[str] = []

    @computed_field
    @property
    def discount_pct(self) -> int | None:
        return _discount(self.price, self.compare_at_price)


class Facet(BaseModel):
    value: str
    label: str
    count: int
    hex: str | None = None


class ProductPage(BaseModel):
    items: list[ProductCard]
    total: int
    page: int
    pages: int
    category: CategoryRef | None
    subcategories: list[CategoryRef]
    sizes: list[Facet]
    colors: list[Facet]
    brands: list[Facet]
    adaptive: list[Facet] = []
    price_min: Decimal | None
    price_max: Decimal | None


class StoreOut(BaseModel):
    business_name: str
    slug: str
    product_count: int
    since: datetime


class Recommendations(BaseModel):
    complements: list[ProductCard]  # otros tipos de prenda que combinan
    similar: list[ProductCard]  # misma categoría, precio parecido
    store: list[ProductCard]  # más de la misma tienda
