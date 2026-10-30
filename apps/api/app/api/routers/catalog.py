import math
from collections import defaultdict
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB
from app.models import (
    ADAPTIVE_FEATURES,
    Category,
    Partner,
    PartnerStatus,
    Product,
    ProductAdaptive,
    ProductStatus,
    ProductVariant,
)
from app.schemas.catalog import (
    CardSize,
    CategoryRef,
    Facet,
    ProductCard,
    ProductDetail,
    ProductPage,
    Recommendations,
    StoreOut,
)

router = APIRouter(tags=["catalog"])

SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "2", "4", "6", "8", "10", "12", "14", "16",
              "26", "28", "30", "32", "34", "36", "35", "37", "38", "39", "40", "41", "42", "43", "44", "Única"]


def _size_key(size: str) -> tuple[int, str]:
    return (SIZE_ORDER.index(size) if size in SIZE_ORDER else len(SIZE_ORDER), size)


def _visible() -> list:
    """Solo productos aprobados de socios activos."""
    return [Product.status == ProductStatus.approved, Partner.status == PartnerStatus.active]


# Lo que necesita una tarjeta de producto
CARD_LOAD = (selectinload(Product.images), selectinload(Product.variants), selectinload(Product.partner),
             selectinload(Product.category), selectinload(Product.adaptive_rows))


def to_card(p: Product) -> ProductCard:
    colors = list(dict.fromkeys(v.color_hex for v in p.variants))
    sizes: dict[str, CardSize] = {}
    for v in p.variants:
        if v.size in sizes:
            sizes[v.size].stock += v.stock
        else:
            sizes[v.size] = CardSize(size=v.size, stock=v.stock, measurements=v.measurements or {})
    return ProductCard(
        id=p.id, slug=p.slug, name=p.name, price=p.price, compare_at_price=p.compare_at_price,
        brand=p.partner.business_name, brand_slug=p.partner.slug,
        image=p.images[0] if p.images else None,
        hover_image=p.images[1] if len(p.images) > 1 else None,
        colors=colors,
        template=p.category.garment_template if p.category else None,
        sizes=sorted(sizes.values(), key=lambda x: _size_key(x.size)),
        adaptive=p.adaptive,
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
    store: str | None = None,  # slug de la socia: página de la tienda (las facetas también son solo suyas)
    sizes: Annotated[list[str], Query()] = [],  # noqa: B006
    colors: Annotated[list[str], Query()] = [],  # noqa: B006
    brands: Annotated[list[str], Query()] = [],  # noqa: B006
    adaptive: Annotated[list[str], Query()] = [],  # noqa: B006  características de moda adaptable (cualquiera)
    adaptable: bool = False,  # solo moda adaptable (página /moda-adaptable)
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
    if store:
        base = base.where(Partner.slug == store)
    if adaptable:
        base = base.where(Product.adaptive_rows.any())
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
    adaptive_rows = dict((await db.execute(
        select(ProductAdaptive.feature, func.count(func.distinct(ProductAdaptive.product_id)))
        .where(ProductAdaptive.product_id.in_(select(facet_ids.c.id))).group_by(ProductAdaptive.feature)
    )).all())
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
    if adaptive:
        filtered = filtered.where(Product.adaptive_rows.any(ProductAdaptive.feature.in_(adaptive)))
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
        .options(*CARD_LOAD)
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
        adaptive=[Facet(value=k, label=label, count=adaptive_rows[k]) for k, label in ADAPTIVE_FEATURES.items()
                  if k in adaptive_rows],
        price_min=price_min, price_max=price_max,
    )


@router.get("/products/{slug}", response_model=ProductDetail)
async def product_detail(slug: str, db: DB):
    p = await db.scalar(
        select(Product).join(Product.partner).where(Product.slug == slug, *_visible())
        .options(*CARD_LOAD)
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


@router.get("/partners/{slug}", response_model=StoreOut)
async def store_page(slug: str, db: DB):
    """Datos públicos de una tienda socia (nunca RUC, comisión ni cuenta bancaria)."""
    partner = await db.scalar(select(Partner).where(Partner.slug == slug, Partner.status == PartnerStatus.active))
    if not partner:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tienda no encontrada")
    count = await db.scalar(
        select(func.count(Product.id)).join(Product.partner).where(Product.partner_id == partner.id, *_visible())
    )
    return StoreOut(business_name=partner.business_name, slug=partner.slug, product_count=count or 0,
                    since=partner.created_at)


# Lugar del cuerpo de cada plantilla (igual que SLOT en apps/web/src/lib/avatar/fit.ts)
SLOT = {"tshirt": "top", "shirt": "top", "jacket": "outer", "dress": "dress", "pants": "bottom",
        "shorts": "bottom", "skirt": "bottom", "shoes": "shoes", "cap": "cap"}


def _conflicts(a: str, b: str) -> bool:
    """Como en el probador: mismo lugar, o vestido contra polo/pantalón."""
    return a == b or {a, b} in ({"dress", "top"}, {"dress", "bottom"})


def _interleave(products, limit: int) -> list[Product]:
    """Un poco de cada tipo de prenda (si no, una fila sale llena de polos)."""
    by_kind: dict[str, list[Product]] = defaultdict(list)
    for p in products:
        by_kind[p.category.garment_template if p.category else ""].append(p)
    out: list[Product] = []
    while len(out) < limit and any(by_kind.values()):
        for kind in list(by_kind):
            if by_kind[kind] and len(out) < limit:
                out.append(by_kind[kind].pop(0))
    return out


@router.get("/recommendations", response_model=Recommendations)
async def recommendations(
    db: DB,
    slugs: Annotated[list[str], Query()] = [],  # noqa: B006
    limit: Annotated[int, Query(ge=1, le=24)] = 8,
):
    """Para la ficha (una prenda) o el probador (lo que lleva puesto): qué combina, qué se parece y qué más
    vende la misma tienda. La primera prenda manda para "similares" y "tienda"."""
    slugs = slugs[:12]
    given = list(await db.scalars(
        select(Product).join(Product.partner).where(Product.slug.in_(slugs), *_visible())
        .options(selectinload(Product.category))
    ))
    if not given:
        return Recommendations(complements=[], similar=[], store=[])
    given.sort(key=lambda p: slugs.index(p.slug))
    first = given[0]
    cats = {c.id: c for c in await db.scalars(select(Category).where(Category.is_active.is_(True)))}

    def root(c: Category) -> Category:
        while c.parent_id in cats:
            c = cats[c.parent_id]
        return c

    def others(*where) -> Select:
        return (select(Product).join(Product.partner)
                .where(*_visible(), Product.id.not_in([p.id for p in given]), *where).options(*CARD_LOAD))

    # Complementos: otras prendas de la misma sección (Mujer, Hombre…) + calzado y accesorios, sin chocar
    taken = {SLOT[p.category.garment_template] for p in given if p.category.garment_template}
    roots = {root(p.category).id for p in given if p.category} | {
        c.id for c in cats.values() if c.parent_id is None and c.slug in ("calzado", "accesorios")}
    leaves = [c.id for c in cats.values() if c.garment_template and root(c).id in roots
              and not any(_conflicts(SLOT[c.garment_template], t) for t in taken)]
    complements: list[Product] = []
    if leaves:
        complements = _interleave(await db.scalars(others(Product.category_id.in_(leaves)).order_by(
            (func.coalesce(Product.compare_at_price, Product.price) - Product.price).desc(),
            Product.created_at.desc(), Product.id).limit(limit * 6)), limit)
    closest = (func.abs(Product.price - first.price), Product.id)
    similar = list(await db.scalars(others(Product.category_id == first.category_id).order_by(*closest).limit(limit)))
    slot = SLOT.get(first.category.garment_template or "")
    if len(similar) < limit and slot:
        # Categoría con pocas prendas: se completa con el mismo tipo (polos ↔ camisas) de la misma sección
        same_slot = [c.id for c in cats.values() if c.garment_template and SLOT[c.garment_template] == slot
                     and root(c).id == root(first.category).id and c.id != first.category_id]
        if same_slot:
            similar += await db.scalars(others(Product.category_id.in_(same_slot)).order_by(*closest)
                                        .limit(limit - len(similar)))
    # De la tienda, lo que no salió arriba (si no, con una sola socia se repite todo)
    shown = [p.id for p in complements + similar]
    store = _interleave(await db.scalars(others(Product.partner_id == first.partner_id, Product.id.not_in(shown))
                                         .order_by(Product.created_at.desc(), Product.id.desc()).limit(limit * 6)),
                        limit)
    return Recommendations(complements=[to_card(p) for p in complements], similar=[to_card(p) for p in similar],
                           store=[to_card(p) for p in store])
