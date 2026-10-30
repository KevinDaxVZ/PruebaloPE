from decimal import Decimal

import pytest

from app.models import (
    Category,
    Partner,
    PartnerStatus,
    Product,
    ProductImage,
    ProductStatus,
    ProductVariant,
    Role,
    User,
)


@pytest.fixture
async def catalog(session_factory):
    async with session_factory() as db:
        mujer = Category(name="Mujer", slug="mujer")
        db.add(mujer)
        await db.flush()
        faldas = Category(name="Faldas", slug="mujer-faldas", parent_id=mujer.id, garment_template="skirt")
        hombre = Category(name="Hombre", slug="hombre")
        db.add_all([faldas, hombre])
        partner = Partner(user=User(email="s@d.pe", full_name="S", role=Role.partner),
                          business_name="Tienda Demo", slug="tienda-demo")
        db.add(partner)
        await db.flush()

        def product(slug, cat, price, color, sizes, status=ProductStatus.approved, compare=None, adaptive=()):
            p = Product(partner=partner, category_id=cat.id, name=slug.replace("-", " "), slug=slug,
                        price=Decimal(price), compare_at_price=Decimal(compare) if compare else None, status=status)
            p.adaptive = list(adaptive)
            p.images.append(ProductImage(url=f"/m/{slug}.webp", width=10, height=10, alt=slug))
            for s in sizes:
                p.variants.append(ProductVariant(sku=f"{slug}-{s}", size=s, color_name=color, color_hex="#000000",
                                                 stock=5, measurements={"cintura": 70}))
            db.add(p)

        product("falda-negra", faldas, "89.90", "Negro", ["S", "M", "L"], compare="119.90")
        product("falda-roja", faldas, "69.90", "Rojo", ["M"], adaptive=["elastic_waist", "side_opening", "inventado"])
        product("falda-borrador", faldas, "50.00", "Negro", ["M"], status=ProductStatus.pending)
        product("polo-negro", hombre, "39.90", "Negro", ["M", "L"])
        await db.commit()


async def test_list_by_parent_category_includes_children_and_hides_unapproved(client, catalog):
    r = await client.get("/products", params={"category": "mujer"})
    d = r.json()
    assert r.status_code == 200
    assert d["total"] == 2
    assert {p["slug"] for p in d["items"]} == {"falda-negra", "falda-roja"}
    assert [s["slug"] for s in d["subcategories"]] == ["mujer-faldas"]


async def test_facets_count_products_not_variants(client, catalog):
    d = (await client.get("/products", params={"category": "mujer"})).json()
    colors = {c["value"]: c["count"] for c in d["colors"]}
    assert colors == {"Negro": 1, "Rojo": 1}  # falda negra tiene 3 tallas pero es 1 producto
    assert [s["value"] for s in d["sizes"]] == ["S", "M", "L"]
    assert {s["value"]: s["count"] for s in d["sizes"]}["M"] == 2


async def test_filters_and_sort(client, catalog):
    d = (await client.get("/products", params={"category": "mujer", "colors": "Rojo"})).json()
    assert [p["slug"] for p in d["items"]] == ["falda-roja"]
    d = (await client.get("/products", params={"sizes": ["S", "L"]})).json()
    assert {p["slug"] for p in d["items"]} == {"falda-negra", "polo-negro"}
    d = (await client.get("/products", params={"sort": "price_asc"})).json()
    assert [p["slug"] for p in d["items"]] == ["polo-negro", "falda-roja", "falda-negra"]
    d = (await client.get("/products", params={"max_price": "70"})).json()
    assert d["total"] == 2
    d = (await client.get("/products", params={"q": "roja"})).json()
    assert d["total"] == 1


async def test_discount_and_detail(client, catalog):
    d = (await client.get("/products/falda-negra")).json()
    assert d["discount_pct"] == 25
    assert [b["slug"] for b in d["breadcrumb"]] == ["mujer", "mujer-faldas"]
    assert d["category"]["garment_template"] == "skirt"
    assert d["variants"][0]["measurements"] == {"cintura": 70}


async def test_hidden_products_404(client, catalog, session_factory):
    assert (await client.get("/products/falda-borrador")).status_code == 404
    assert (await client.get("/products/no-existe")).status_code == 404
    assert (await client.get("/products", params={"category": "nada"})).status_code == 404
    # socio suspendido: sus productos desaparecen
    async with session_factory() as db:
        p = await db.get(Partner, 1)
        p.status = PartnerStatus.suspended
        await db.commit()
    assert (await client.get("/products")).json()["total"] == 0


async def test_adaptive_facets_filter_and_detail(client, catalog):
    d = (await client.get("/products", params={"category": "mujer"})).json()
    assert d["adaptive"] == [{"value": "side_opening", "label": "Apertura lateral", "count": 1, "hex": None},
                             {"value": "elastic_waist", "label": "Cintura elástica", "count": 1, "hex": None}]
    f = (await client.get("/products", params={"category": "mujer", "adaptive": ["side_opening", "magnetic"]})).json()
    assert [p["slug"] for p in f["items"]] == ["falda-roja"]
    assert f["items"][0]["adaptive"] == ["side_opening", "elastic_waist"]  # sin la clave inventada
    solo = (await client.get("/products", params={"adaptable": True})).json()
    assert [p["slug"] for p in solo["items"]] == ["falda-roja"]
    detail = (await client.get("/products/falda-roja")).json()
    assert detail["adaptive"] == ["side_opening", "elastic_waist"]
