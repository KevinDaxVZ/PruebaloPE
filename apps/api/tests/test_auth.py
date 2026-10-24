import re

from sqlalchemy import select

from app.core.security import hash_password
from app.models import Role, User

PASSWORD = "Secreta123"


def token_from(outbox) -> str:
    return re.search(r"token=([\w-]+)", outbox[-1]["text"]).group(1)


async def register(client, email="ana@mail.com"):
    return await client.post("/auth/register", json={
        "email": email, "password": PASSWORD, "full_name": "Ana Pérez", "accept_terms": True,
        "marketing_opt_in": True,
    })


async def test_register_verify_login_me_logout(client, outbox):
    r = await register(client)
    assert r.status_code == 201
    assert outbox[-1]["to"] == "ana@mail.com"

    # sin verificar no puede entrar
    r = await client.post("/auth/login", json={"email": "ana@mail.com", "password": PASSWORD})
    assert r.status_code == 403

    r = await client.post("/auth/verify-email", json={"token": token_from(outbox)})
    assert r.status_code == 200

    r = await client.post("/auth/login", json={"email": "ANA@mail.com", "password": PASSWORD})
    assert r.status_code == 200
    assert r.json()["role"] == "customer"
    assert "access_token" in client.cookies

    r = await client.get("/auth/me")
    assert r.status_code == 200 and r.json()["marketing_opt_in"] is True

    r = await client.post("/auth/refresh")
    assert r.status_code == 200

    r = await client.post("/auth/logout")
    assert r.status_code == 200
    client.cookies.clear()
    assert (await client.get("/auth/me")).status_code == 401


async def test_register_validation_and_duplicates(client):
    r = await client.post("/auth/register", json={
        "email": "x@mail.com", "password": "sololetras", "full_name": "X", "accept_terms": True})
    assert r.status_code == 422
    r = await client.post("/auth/register", json={
        "email": "x@mail.com", "password": PASSWORD, "full_name": "Xavi", "accept_terms": False})
    assert r.status_code == 422
    assert (await register(client)).status_code == 201
    assert (await register(client)).status_code == 409


async def test_wrong_password(client, outbox):
    await register(client)
    await client.post("/auth/verify-email", json={"token": token_from(outbox)})
    r = await client.post("/auth/login", json={"email": "ana@mail.com", "password": "Otra12345"})
    assert r.status_code == 401
    r = await client.post("/auth/login", json={"email": "nadie@mail.com", "password": PASSWORD})
    assert r.status_code == 401


async def test_token_single_use(client, outbox):
    await register(client)
    token = token_from(outbox)
    assert (await client.post("/auth/verify-email", json={"token": token})).status_code == 200
    assert (await client.post("/auth/verify-email", json={"token": token})).status_code == 400


async def test_forgot_and_reset_password(client, outbox):
    await register(client)
    await client.post("/auth/verify-email", json={"token": token_from(outbox)})
    r = await client.post("/auth/forgot-password", json={"email": "ana@mail.com"})
    assert r.status_code == 200
    r = await client.post("/auth/reset-password", json={"token": token_from(outbox), "password": "Nueva1234"})
    assert r.status_code == 200
    r = await client.post("/auth/login", json={"email": "ana@mail.com", "password": "Nueva1234"})
    assert r.status_code == 200
    # correo inexistente: misma respuesta, sin enviar nada
    n = len(outbox)
    r = await client.post("/auth/forgot-password", json={"email": "nadie@mail.com"})
    assert r.status_code == 200 and len(outbox) == n


async def make_admin(session_factory):
    async with session_factory() as db:
        db.add(User(email="admin@tienda.pe", full_name="Admin", password_hash=hash_password(PASSWORD),
                    role=Role.admin, email_verified=True))
        await db.commit()


async def test_admin_creates_partner_who_sets_password(client, session_factory, outbox):
    await make_admin(session_factory)
    payload = {"email": "socio@marca.pe", "full_name": "Luis", "business_name": "Marca Ñandú SAC",
               "ruc": "20123456789", "commission_rate": "12.5"}

    # un cliente no puede crear socios
    await register(client, "cli@mail.com")
    await client.post("/auth/verify-email", json={"token": token_from(outbox)})
    await client.post("/auth/login", json={"email": "cli@mail.com", "password": PASSWORD})
    assert (await client.post("/admin/partners", json=payload)).status_code == 403

    await client.post("/auth/login", json={"email": "admin@tienda.pe", "password": PASSWORD})
    r = await client.post("/admin/partners", json=payload)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["slug"] == "marca-nandu-sac" and body["user"]["role"] == "partner"
    assert (await client.post("/admin/partners", json=payload)).status_code == 409

    r = await client.post("/auth/reset-password", json={"token": token_from(outbox), "password": "Socio1234"})
    assert r.status_code == 200
    r = await client.post("/auth/login", json={"email": "socio@marca.pe", "password": "Socio1234"})
    assert r.status_code == 200 and r.json()["role"] == "partner"

    # suspender socio desactiva su usuario
    await client.post("/auth/login", json={"email": "admin@tienda.pe", "password": PASSWORD})
    r = await client.patch(f"/admin/partners/{body['id']}", json={"status": "suspended"})
    assert r.status_code == 200
    async with session_factory() as db:
        u = await db.scalar(select(User).where(User.email == "socio@marca.pe"))
        assert u.is_active is False


async def test_categories_tree(client, session_factory):
    from app.models import Category
    async with session_factory() as db:
        root = Category(name="Hombre", slug="hombre")
        db.add(root)
        await db.flush()
        db.add(Category(name="Polos", slug="hombre-polos", parent_id=root.id, garment_template="tshirt"))
        await db.commit()
    r = await client.get("/categories")
    assert r.status_code == 200
    assert r.json()[0]["children"][0]["garment_template"] == "tshirt"



async def test_send_email_without_smtp_goes_to_dev_outbox():
    from app.services import email as mail_module

    mail_module.DEV_OUTBOX.clear()
    await mail_module.send_verification_email("x@mail.com", "X", "tok123")
    item = mail_module.DEV_OUTBOX[0]
    assert item["to"] == "x@mail.com"
    assert item["link"].endswith("/verificar-correo?token=tok123")


async def test_dev_outbox_endpoint(client, monkeypatch):
    from app.core.config import get_settings
    from app.services import email as mail_module

    mail_module.DEV_OUTBOX.clear()
    mail_module.DEV_OUTBOX.append({"to": "a@b.pe", "subject": "Hola", "text": "", "link": None, "sent_at": ""})
    r = await client.get("/dev/outbox")
    assert r.status_code == 200 and r.json()[0]["to"] == "a@b.pe"
    # en producción no existe
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert (await client.get("/dev/outbox")).status_code == 404


async def test_login_without_verification_when_disabled(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "require_email_verification", False)
    r = await register(client, "sin@mail.com")
    assert r.json()["detail"] == "Cuenta creada. Ya puedes ingresar."
    r = await client.post("/auth/login", json={"email": "sin@mail.com", "password": PASSWORD})
    assert r.status_code == 200
