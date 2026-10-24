import uuid

from sqlalchemy import select

from app.models import AnalyticsEvent
from tests.test_auth import PASSWORD, make_admin
from tests.test_catalog import catalog  # noqa: F401  (fixture)

VISITOR, SESSION = str(uuid.uuid4()), str(uuid.uuid4())


def batch(consent: bool, *events, **extra):
    return {"consent": consent, "visitor_id": VISITOR, "session_id": SESSION, "events": list(events), **extra}


async def stored(session_factory):
    async with session_factory() as db:
        return (await db.scalars(select(AnalyticsEvent).order_by(AnalyticsEvent.id))).all()


async def test_without_consent_nothing_identifies_the_visitor(client, session_factory, catalog):  # noqa: F811
    r = await client.post("/events", json=batch(
        False,
        {"name": "page_view", "path": "/p/falda-negra"},
        {"name": "product_view", "path": "/p/falda-negra", "product": "falda-negra"},
        referrer="https://www.instagram.com/p/abc",
    ))
    assert r.status_code == 204
    events = await stored(session_factory)
    assert [e.name for e in events] == ["page_view", "product_view"]
    assert all(e.visitor_id is None and e.session_id is None and e.user_id is None for e in events)
    assert events[1].product_id is not None and events[1].partner_id is not None
    assert events[0].source == "instagram.com"


async def test_with_consent_keeps_visitor_and_ignores_bots(client, session_factory):
    await client.post("/events", json=batch(True, {"name": "page_view", "path": "/"}, utm_source="newsletter"))
    await client.post("/events", json=batch(True, {"name": "page_view", "path": "/"}),
                      headers={"user-agent": "Googlebot/2.1"})
    events = await stored(session_factory)
    assert len(events) == 1
    assert events[0].visitor_id == VISITOR and events[0].session_id == SESSION
    assert events[0].source == "newsletter"


async def test_rejects_unknown_events(client):
    r = await client.post("/events", json=batch(False, {"name": "hack", "path": "/"}))
    assert r.status_code == 422


async def test_admin_summary(client, session_factory, catalog):  # noqa: F811
    await client.post("/events", json=batch(
        True,
        {"name": "page_view", "path": "/"},
        {"name": "page_view", "path": "/p/falda-negra"},
        {"name": "product_view", "path": "/p/falda-negra", "product": "falda-negra"},
        {"name": "search", "path": "/buscar", "label": "Falda"},
        {"name": "tryon_add", "path": "/probador", "product": "falda-negra", "label": "M"},
    ))
    await client.post("/events", json=batch(False, {"name": "page_view", "path": "/"}))
    assert (await client.get("/admin/analytics")).status_code == 401

    await make_admin(session_factory)
    await client.post("/auth/login", json={"email": "admin@tienda.pe", "password": PASSWORD})
    d = (await client.get("/admin/analytics", params={"days": 7})).json()
    t = d["totals"]
    assert t["page_views"] == 3 and t["visitors"] == 1 and t["product_views"] == 1
    assert t["consent_rate"] == round(2 / 3, 3)
    assert d["top_products"][0] == {"slug": "falda-negra", "name": "falda negra", "partner": "Tienda Demo",
                                    "views": 1, "tryons": 1}
    assert d["top_searches"] == [{"key": "falda", "count": 1}]
    assert d["sizes_tried"] == [{"key": "M", "count": 1}]
    assert {"key": "Directo", "count": 3} in d["sources"]
    assert len(d["daily"]) == 7 and d["daily"][-1]["page_views"] == 3
