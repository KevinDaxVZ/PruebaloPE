from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select, update

from app.core.config import get_settings
from app.core.security import hash_password
from app.models import (
    Category,
    Order,
    Partner,
    Product,
    ProductImage,
    ProductStatus,
    ProductVariant,
    Role,
    User,
)
from app.services import orders as svc
from app.services import payments
from tests.test_auth import PASSWORD
from tests.test_avatar import login

ADDRESS = {"name": "Ana Pérez", "dni": "45678912", "phone": "987654321", "department": "Lima",
           "province": "Lima", "district": "Miraflores", "address": "Av. Larco 123", "reference": "Frente al parque"}


@pytest.fixture
async def shop(session_factory):
    """Dos socias: Tienda Demo (polo y falda) y Otra Tienda (casaca)."""
    async with session_factory() as db:
        cat = Category(name="Ropa", slug="ropa")
        db.add(cat)
        await db.flush()
        demo = Partner(user=User(email="socia@demo.pe", full_name="Rosa", role=Role.partner,
                                 password_hash=hash_password(PASSWORD), email_verified=True),
                       business_name="Tienda Demo", slug="tienda-demo", commission_rate=Decimal("15"))
        other = Partner(user=User(email="otra@demo.pe", full_name="Luz", role=Role.partner,
                                  password_hash=hash_password(PASSWORD), email_verified=True),
                        business_name="Otra Tienda", slug="otra", commission_rate=Decimal("10"))
        ids = {}

        def product(partner, slug, price, stock=5, status=ProductStatus.approved):
            p = Product(partner=partner, category_id=cat.id, name=slug.capitalize(), slug=slug,
                        price=Decimal(price), status=status)
            p.images.append(ProductImage(url=f"/m/{slug}.webp", width=10, height=10, alt=slug))
            p.variants.append(ProductVariant(sku=f"{slug}-M", size="M", color_name="Negro", color_hex="#000000",
                                             stock=stock))
            db.add(p)
            return p

        made = [product(demo, "polo", "40.00"), product(demo, "falda", "90.00", stock=1),
                product(other, "casaca", "150.00"), product(demo, "borrador", "10.00", status=ProductStatus.pending)]
        await db.commit()
        for p in made:
            ids[p.slug] = p.variants[0].id
        return ids


async def buy(client, items, address=ADDRESS):
    return await client.post("/orders", json={"items": items, "address": address})


async def stock(session_factory, variant_id):
    async with session_factory() as db:
        return (await db.get(ProductVariant, variant_id)).stock


async def test_zone_and_shipping_rules():
    assert svc.zone_for("Lima", "Lima") == "lima"
    assert svc.zone_for("Callao", "Callao") == "lima"
    assert svc.zone_for("Lima", "Huaral") == "province"
    assert svc.zone_for("Arequipa", "Arequipa") == "province"
    s = get_settings()
    assert svc.package_shipping("lima", Decimal("50")) == s.shipping_lima
    assert svc.package_shipping("lima", s.free_shipping_lima_from) == 0
    assert svc.package_shipping("province", Decimal("500")) == s.shipping_province  # gratis solo en Lima


async def test_order_requires_login(client, shop):
    assert (await buy(client, [{"variant_id": shop["polo"], "quantity": 1}])).status_code == 401


async def test_order_uses_db_prices_splits_by_partner_and_reserves_stock(client, outbox, shop, session_factory):
    await login(client, outbox)
    r = await buy(client, [{"variant_id": shop["polo"], "quantity": 2}, {"variant_id": shop["casaca"], "quantity": 1},
                           {"variant_id": shop["polo"], "quantity": 1}])
    assert r.status_code == 201
    code = r.json()["code"]
    assert "simulado=1" in r.json()["payment_url"]  # sin credenciales de MP en desarrollo

    o = (await client.get(f"/orders/{code}")).json()
    assert o["status"] == "pending_payment"
    assert Decimal(o["subtotal"]) == Decimal("270.00")  # 3 polos de 40 + casaca de 150
    pkgs = {p["partner_name"]: p for p in o["packages"]}
    assert set(pkgs) == {"Tienda Demo", "Otra Tienda"}
    assert pkgs["Tienda Demo"]["items"][0]["quantity"] == 3
    # cada socia envía su paquete: el de 120 paga envío y el de 150 ya es gratis en Lima (desde 149)
    assert Decimal(o["shipping"]) == get_settings().shipping_lima
    assert Decimal(o["total"]) == Decimal(o["subtotal"]) + Decimal(o["shipping"])
    assert await stock(session_factory, shop["polo"]) == 2

    # la dirección queda guardada para la próxima compra
    assert (await client.get("/orders/address")).json()["district"] == "Miraflores"


async def test_cannot_buy_more_than_stock_or_unapproved(client, outbox, shop):
    await login(client, outbox)
    r = await buy(client, [{"variant_id": shop["falda"], "quantity": 2}])
    assert r.status_code == 409 and "solo quedan 1" in r.json()["detail"]
    assert (await buy(client, [{"variant_id": shop["borrador"], "quantity": 1}])).status_code == 409
    bad = {**ADDRESS, "department": "Narnia"}
    assert (await buy(client, [{"variant_id": shop["polo"], "quantity": 1}], bad)).status_code == 422


async def test_simulated_payment_marks_paid_once_and_notifies(client, outbox, shop):
    await login(client, outbox)
    code = (await buy(client, [{"variant_id": shop["polo"], "quantity": 1}])).json()["code"]
    r = await client.post(f"/dev/orders/{code}/pay")
    assert r.status_code == 200 and r.json()["status"] == "paid"
    pkg = r.json()["packages"][0]
    assert pkg["status"] == "paid" and [e["status"] for e in pkg["events"]] == ["paid"]
    assert {m["to"] for m in outbox[-2:]} == {"ana@mail.com", "socia@demo.pe"}

    sent = len(outbox)
    r = await client.post(f"/dev/orders/{code}/pay")  # repetido (webhook + retorno): no duplica nada
    assert len(r.json()["packages"][0]["events"]) == 1 and len(outbox) == sent


async def test_expired_order_releases_stock(client, outbox, shop, session_factory):
    await login(client, outbox)
    code = (await buy(client, [{"variant_id": shop["falda"], "quantity": 1}])).json()["code"]
    assert await stock(session_factory, shop["falda"]) == 0
    async with session_factory() as db:
        await db.execute(update(Order).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
        await db.commit()
    assert (await client.get(f"/orders/{code}")).json()["status"] == "expired"
    assert await stock(session_factory, shop["falda"]) == 1


async def test_confirm_with_mercadopago_checks_amount(client, outbox, shop, monkeypatch):
    await login(client, outbox)
    code = (await buy(client, [{"variant_id": shop["polo"], "quantity": 1}])).json()["code"]
    monkeypatch.setattr(payments, "enabled", lambda: True)
    total = (await client.get(f"/orders/{code}")).json()["total"]

    async def fake_fetch(pid):
        amount = "1.00" if pid == "barato" else total
        return {"id": pid, "status": "approved", "external_reference": code, "transaction_amount": amount,
                "currency_id": "PEN"}

    monkeypatch.setattr(payments, "fetch_payment", fake_fetch)
    r = await client.post(f"/orders/{code}/confirm", json={"payment_id": "barato"})
    assert r.json()["status"] == "pending_payment" and r.json()["payment_status"] == "amount_mismatch"
    r = await client.post(f"/orders/{code}/confirm", json={"payment_id": "123"})
    assert r.json()["status"] == "paid"


async def test_webhook_rejects_bad_signature(client, shop, monkeypatch):
    monkeypatch.setattr(payments, "enabled", lambda: True)
    monkeypatch.setattr(get_settings(), "mp_webhook_secret", "secreto")
    r = await client.post("/payments/webhook?data.id=123&type=payment", json={"type": "payment", "data": {"id": "123"}},
                          headers={"x-signature": "ts=1,v1=malo", "x-request-id": "abc"})
    assert r.status_code == 401


def test_signature_matches_mercadopago_manifest(monkeypatch):
    import hashlib
    import hmac

    monkeypatch.setattr(get_settings(), "mp_webhook_secret", "secreto")
    v1 = hmac.new(b"secreto", b"id:123;request-id:abc;ts:1700;", hashlib.sha256).hexdigest()
    assert payments.valid_signature(f"ts=1700,v1={v1}", "abc", "123")
    assert not payments.valid_signature(f"ts=1701,v1={v1}", "abc", "123")


async def partner_login(client, email="socia@demo.pe"):
    await client.post("/auth/logout")
    r = await client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200


async def test_partner_tracking_flow(client, outbox, shop):
    await login(client, outbox)
    code = (await buy(client, [{"variant_id": shop["polo"], "quantity": 1},
                               {"variant_id": shop["casaca"], "quantity": 1}])).json()["code"]
    await client.post(f"/dev/orders/{code}/pay")

    await partner_login(client)
    pkgs = (await client.get("/partner/orders")).json()
    assert len(pkgs) == 1 and pkgs[0]["partner_name"] == "Tienda Demo"  # no ve el paquete de la otra socia
    assert pkgs[0]["ship_dni"] == "45678912" and Decimal(pkgs[0]["commission"]) == Decimal("6.00")
    pid = pkgs[0]["id"]

    assert (await client.post(f"/partner/orders/{pid}/status", json={"status": "delivered"})).status_code == 409
    r = await client.post(f"/partner/orders/{pid}/status", json={"status": "shipped", "carrier": "shalom"})
    assert r.status_code == 422  # Shalom necesita código
    assert (await client.post(f"/partner/orders/{pid}/status", json={"status": "preparing"})).status_code == 200
    r = await client.post(f"/partner/orders/{pid}/status",
                          json={"status": "shipped", "carrier": "shalom", "tracking_code": "SH-0001"})
    assert r.status_code == 200
    assert outbox[-1]["to"] == "ana@mail.com" and "SH-0001" in outbox[-1]["text"]

    await partner_login(client, "otra@demo.pe")
    other = (await client.get("/partner/orders")).json()[0]["id"]
    assert (await client.post(f"/partner/orders/{pid}/status", json={"status": "delivered"})).status_code == 404
    assert other != pid

    await client.post("/auth/logout")
    await client.post("/auth/login", json={"email": "ana@mail.com", "password": PASSWORD})
    o = (await client.get(f"/orders/{code}")).json()
    demo = next(p for p in o["packages"] if p["partner_name"] == "Tienda Demo")
    assert [e["status"] for e in demo["events"]] == ["paid", "preparing", "shipped"]
    assert demo["tracking_code"] == "SH-0001"


async def test_customer_cannot_see_others_orders(client, outbox, shop, session_factory):
    await login(client, outbox)
    code = (await buy(client, [{"variant_id": shop["polo"], "quantity": 1}])).json()["code"]
    await client.post("/auth/logout")
    await login(client, outbox, "beto@mail.com")
    assert (await client.get(f"/orders/{code}")).status_code == 404
    assert (await client.get("/orders")).json() == []
    async with session_factory() as db:
        assert await db.scalar(select(Order.code)) == code
