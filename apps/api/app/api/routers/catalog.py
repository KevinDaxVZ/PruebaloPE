import math
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB
from app.models import Category, Partner, PartnerStatus, Product, ProductStatus, ProductVariant
from app.schemas.catalog import CategoryRef, Facet, ProductCard, ProductDetail, ProductPage

router = APIRouter(tags=["catalog"])

SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "2", "4", "6", "8", "10", "12", "14", "16",
              "26", "28", "30", "32", "34", "36", "35", "37", "38", "39", "40", "41", "42", "43", "44", "Única"]


def _size_key(size: str) -> tuple[int, str]:
    return (SIZE_ORDER.index(size) if size in SIZE_ORDER else len(SIZE_ORDER), size)


def _visible() -> list:
    """Solo productos aprobados de socios activos."""
    return [Product.status == ProductStatus.approved, Partner.status == PartnerStatus.active]


def to_card(p: Product) -> ProductCard:
    colors = list(dict.fromkeys(v.color_hex for v in p.variants))
    return ProductCard(
        id=p.id, slug=p.slug, name=p.name, price=p.price, compare_at_price=p.compare_at_price,
        brand=p.partner.business_name,
        image=p.images[0] if p.images else None,
        hover_image=p.images[1] if len(p.images) > 1 else None,
        colors=colors,
    )


async def _category_ids(db: DB, slug: str) -> tuple[Category, list[int]]:
    cat = await db.scalar(select(Category).where(Category.slug == slug, Category.is_active.is_(True)))
    if not cat:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoría no encontrada")
    ids, frontier = [cat.id], [cat.id]
    while frontier:  # incluye todas las subcategorías
        frontier = list(await db.scalars(select(Category.id).where(Category.parent_id.in_(frontier))))
        ids += frontier
    return cat, ids


@router.get("/products", response_model=ProductPage)
async def list_products(
    db: DB,
    category: str | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    sizes: Annotated[list[str], Query()] = [],  # noqa: B006
    colors: Annotated[list[str], Query()] = [],  # noqa: B006
    brands: Annotated[list[str], Query()] = [],  # noqa: B006
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    sort: Literal["new", "price_asc", "price_desc", "discount"] = "new",
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=60)] = 24,
):
    base: Select = select(Product.id).join(Product.partner).where(*_visible())
    cat = None
    subcategories: list[CategoryRef] = []
    if category:
        cat, ids = await _category_ids(db, category)
        base = base.where(Product.category_id.in_(ids))
        subs = await db.scalars(select(Category).where(Category.parent_id == cat.id, Category.is_active.is_(True))
                                .order_by(Category.position))
        subcategories = [CategoryRef.model_validate(c) for c in subs]
    if q:
        like = f"%{q.strip()}%"
        base = base.where(or_(Product.name.ilike(like), Product.description.ilike(like),
                              Partner.business_name.ilike(like)))

    # Facetas sobre el conjunto sin filtros de talla/color/marca/precio (para poder cambiarlos)
    facet_ids = base.subquery()
    in_set = ProductVariant.product_id.in_(select(facet_ids.c.id))
    n_products = func.count(func.distinct(ProductVariant.product_id))
    size_rows = (await db.execute(
        select(ProductVariant.size, n_products).where(in_set).group_by(ProductVariant.size)
    )).all()
    color_rows = (await db.execute(
        select(ProductVariant.color_name, func.min(ProductVariant.color_hex), n_products)
        .where(in_set).group_by(ProductVariant.color_name).order_by(ProductVariant.color_name)
    )).all()
    brand_rows = (await db.execute(
        select(Partner.slug, Partner.business_name, func.count(Product.id))
        .join(Product, Product.partner_id == Partner.id)
        .where(Product.id.in_(select(facet_ids.c.id)))
        .group_by(Partner.slug, Partner.business_name).order_by(Partner.business_name)
    )).all()
    price_min, price_max = (await db.execute(
        select(func.min(Product.price), func.max(Product.price)).where(Product.id.in_(select(facet_ids.c.id)))
    )).one()

    filtered = base
    if sizes:
        filtered = filtered.where(Product.variants.any(ProductVariant.size.in_(sizes)))
    if colors:
        filtered = filtered.where(Product.variants.any(ProductVariant.color_name.in_(colors)))
    if brands:
        filtered = filtered.where(Partner.slug.in_(brands))
    if min_price is not None:
        filtered = filtered.where(Product.price >= min_price)
    if max_price is not None:
        filtered = filtered.where(Product.price <= max_price)

    total = await db.scalar(select(func.count()).select_from(filtered.subquery())) or 0
    order = {
        "new": [Product.created_at.desc(), Product.id.desc()],
        "price_asc": [Product.price.asc(), Product.id],
        "price_desc": [Product.price.desc(), Product.id],
        "discount": [(func.coalesce(Product.compare_at_price, Product.price) - Product.price).desc(), Product.id],
    }[sort]
    rows = await db.scalars(
        select(Product).where(Product.id.in_(filtered)).join(Product.partner)
        .options(selectinload(Product.images), selectinload(Product.variants), selectinload(Product.partner))
        .order_by(*order).offset((page - 1) * per_page).limit(per_page)
    )

    return ProductPage(
        items=[to_card(p) for p in rows],
        total=total, page=page, pages=max(1, math.ceil(total / per_page)),
        category=CategoryRef.model_validate(cat) if cat else None,
        subcategories=subcategories,
        sizes=[Facet(value=s, label=s, count=n) for s, n in sorted(size_rows, key=lambda r: _size_key(r[0]))],
        colors=[Facet(value=c, label=c, count=n, hex=h) for c, h, n in color_rows],
        brands=[Facet(value=s, label=name, count=n) for s, name, n in brand_rows],
        price_min=price_min, price_max=price_max,
    )


@router.get("/products/{slug}", response_model=ProductDetail)
async def product_detail(slug: str, db: DB):
    p = await db.scalar(
        select(Product).join(Product.partner).where(Product.slug == slug, *_visible())
        .options(selectinload(Product.images), selectinload(Product.variants),
                 selectinload(Product.partner), selectinload(Product.category))
    )
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Producto no encontrado")
    breadcrumb, cat = [], p.category
    while cat:
        breadcrumb.insert(0, CategoryRef.model_validate(cat))
        cat = await db.get(Category, cat.parent_id) if cat.parent_id else None
    detail = ProductDetail.model_validate(p)
    detail.breadcrumb = breadcrumb
    detail.variants.sort(key=lambda v: (v.color_name, _size_key(v.size)))
    return detail
