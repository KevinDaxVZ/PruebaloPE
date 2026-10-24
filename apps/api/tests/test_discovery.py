"""Tarjetas con tallas, página de tienda, recomendaciones y avisos de stock."""

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import (
    Category,
    Partner,
    PartnerStatus,
    Product,
    ProductImage,
    ProductStatus,
    ProductVariant,
    Role,
    StockAlert,
    User,
)
from app.services.stock_alerts import notify_restocked


@pytest.fixture
async def shop(session_factory):
    async with session_factory() as db:
        mujer, calzado = Category(name="Mujer", slug="mujer"), Category(name="Calzado", slug="calzado")
        db.add_all([mujer, calzado])
        await db.flush()
        cats = {
            "dress": Category(name="Vestidos", slug="mujer-vestidos", parent_id=mujer.id, garment_template="dress"),
            "tshirt": Category(name="Polos", slug="mujer-polos", parent_id=mujer.id, garment_template="tshirt"),
            "pants": Category(name="Pantalones", slug="mujer-pantalones", parent_id=mujer.id, garment_template="pants"),
            "jacket": Category(name="Casacas", slug="mujer-casacas", parent_id=mujer.id, garment_template="jacket"),
            "shoes": Category(name="Zapatillas", slug="calzado-zapatillas", parent_id=calzado.id,
                              garment_template="shoes"),
        }
        db.add_all(cats.values())
        demo = Partner(user=User(email="s@d.pe", full_name="S", role=Role.partner), business_name="Tienda Demo",
                       slug="tienda-demo")
        otra = Partner(user=User(email="o@d.pe", full_name="O", role=Role.partner), business_name="Otra",
                       slug="otra")
        db.add_all([demo, otra])
        await db.flush()

        def product(slug, kind, partner, price, stock=5, colors=("Negro",)):
            p = Product(partner=partner, category_id=cats[kind].id, name=slug.replace("-", " "), slug=slug,
                        price=Decimal(price), status=ProductStatus.approved)
            p.images.append(ProductImage(url=f"/m/{slug}.webp", width=10, height=10, alt=slug))
            for c in colors:
                for s in ("S", "M"):
                    p.variants.append(ProductVariant(sku=f"{slug}-{c}-{s}", size=s, color_name=c, color_hex="#000000",
                                                     stock=stock, measurements={"busto": 90}))
            db.add(p)

        product("vestido-rojo", "dress", demo, "100.00", colors=("Rojo", "Negro"))
        product("vestido-azul", "dress", demo, "120.00")
        product("vestido-caro", "dress", otra, "300.00")
        product("polo-blanco", "tshirt", demo, "39.90")
        product("jean-azul", "pants", otra, "99.90")
        product("casaca-beige", "jacket", demo, "219.90")
        product("zapatilla-roja", "shoes", otra, "199.90", stock=0)
        await db.commit()


async def test_cards_have_store_template_and_sizes(client, shop):
    d = (await client.get("/products", params={"category": "mujer-vestidos"})).json()
    card = next(p for p in d["items"] if p["slug"] == "vestido-rojo")
    assert card["brand_slug"] == "tienda-demo"
    assert card["template"] == "dress"
    assert [(s["size"], s["stock"]) for s in card["sizes"]] == [("S", 10), ("M", 10)]  # suma los 2 colores
    assert card["sizes"][0]["measurements"] == {"busto": 90}


async def test_store_page_is_public_but_hides_suspended(client, shop, session_factory):
    d = (await client.get("/partners/tienda-demo")).json()
    assert d["business_name"] == "Tienda Demo"
    assert d["product_count"] == 4
    assert "ruc" not in d and "commission_rate" not in d
    d = (await client.get("/products", params={"store": "otra"})).json()
    assert d["total"] == 3
    assert [b["value"] for b in d["brands"]] == ["otra"]  # facetas solo de esa tienda

    async with session_factory() as db:
        p = await db.scalar(select(Partner).where(Partner.slug == "otra"))
        p.status = PartnerStatus.suspended
        await db.commit()
    assert (await client.get("/partners/otra")).status_code == 404
    assert (await client.get("/partners/no-existe")).status_code == 404


async def test_recommendations_for_a_dress(client, shop):
    d = (await client.get("/recommendations", params={"slugs": ["vestido-rojo"]})).json()
    comp = {p["slug"] for p in d["complements"]}
    assert comp == {"casaca-beige", "zapatilla-roja"}  # ni polos ni pantalones con vestido
    assert [p["slug"] for p in d["similar"]] == ["vestido-azul", "vestido-caro"]  # por cercanía de precio
    assert {p["slug"] for p in d["store"]} == {"polo-blanco"}  # sin repetir lo de las otras filas


async def test_recommendations_for_an_outfit_skip_taken_slots(client, shop):
    d = (await client.get("/recommendations", params={"slugs": ["polo-blanco", "zapatilla-roja"]})).json()
    comp = {p["slug"] for p in d["complements"]}
    assert comp == {"jean-azul", "casaca-beige"}  # ya tiene polo y zapatillas; vestido choca con el polo
    assert all(p["slug"] not in ("polo-blanco", "zapatilla-roja") for lst in d.values() for p in lst)
    assert d["similar"] == []  # único polo y no hay camisas: no se rellena con otra cosa
    assert (await client.get("/recommendations", params={"slugs": ["no-existe"]})).json()["similar"] == []


async def test_stock_alert_flow(client, shop, session_factory, outbox):
    async with session_factory() as db:
        sold_out = await db.scalar(select(ProductVariant).where(ProductVariant.sku == "zapatilla-roja-Negro-M"))
        in_stock = await db.scalar(select(ProductVariant).where(ProductVariant.sku == "polo-blanco-Negro-M"))

    r = await client.post("/stock-alerts", json={"variant_id": in_stock.id, "email": "ana@correo.pe"})
    assert r.status_code == 409
    for _ in range(2):  # repetir no duplica
        r = await client.post("/stock-alerts", json={"variant_id": sold_out.id, "email": "Ana@Correo.pe"})
        assert r.status_code == 201
    assert (await client.post("/stock-alerts", json={"variant_id": 99999, "email": "a@b.pe"})).status_code == 404

    async with session_factory() as db:
        assert len((await db.scalars(select(StockAlert))).all()) == 1
        assert await notify_restocked(db) == 0  # sigue agotada
        v = await db.get(ProductVariant, sold_out.id)
        v.stock = 3
        await db.commit()
        assert await notify_restocked(db) == 1
        assert (await db.scalars(select(StockAlert))).all() == []  # el correo se borra al avisar
    assert outbox[-1]["to"] == "ana@correo.pe"
    assert "talla M" in outbox[-1]["subject"]
    assert "/p/zapatilla-roja" in outbox[-1]["text"]
