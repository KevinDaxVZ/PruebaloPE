"""Analítica propia: el navegador envía eventos en lote y el admin ve un resumen.

Ley 29733: sin consentimiento de cookies no se guarda nada que identifique al visitante
(ni identificador de visitante, ni sesión, ni usuario); solo el evento, la página y el origen.
"""

import re
from datetime import UTC, datetime, timedelta
from typing import Annotated
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import jwt
from fastapi import APIRouter, Cookie, Query, Request, Response, status
from sqlalchemy import Date, cast, distinct, func, select

from app.api.deps import DB, AdminUser
from app.api.routers.auth import limiter
from app.core.security import decode_access_token
from app.models import AnalyticsEvent, Partner, Product
from app.schemas.analytics import AnalyticsSummary, EventBatch

router = APIRouter(tags=["analytics"])

BOT = re.compile(r"bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse", re.I)


def _device(ua: str) -> str:
    if re.search(r"ipad|tablet", ua, re.I):
        return "tablet"
    if re.search(r"mobi|android|iphone", ua, re.I):
        return "mobile"
    return "desktop"


def _source(referrer: str | None, own_host: str | None) -> str | None:
    if not referrer:
        return None
    host = (urlparse(referrer).hostname or "").removeprefix("www.")
    if not host or (own_host and host == own_host.removeprefix("www.")):
        return None
    return host[:80]


@router.post("/events", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("120/minute")
async def collect(
    request: Request,
    batch: EventBatch,
    db: DB,
    access_token: Annotated[str | None, Cookie()] = None,
):
    ua = request.headers.get("user-agent", "")
    if not ua or BOT.search(ua):
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    user_id = None
    if batch.consent and access_token:
        try:
            user_id = int(decode_access_token(access_token)["sub"])
        except (jwt.PyJWTError, KeyError, ValueError):
            user_id = None

    slugs = {e.product for e in batch.events if e.product}
    products: dict[str, tuple[int, int]] = {}
    if slugs:
        rows = await db.execute(select(Product.slug, Product.id, Product.partner_id).where(Product.slug.in_(slugs)))
        products = {slug: (pid, partner) for slug, pid, partner in rows}

    source = batch.utm_source or _source(batch.referrer, request.headers.get("host", "").split(":")[0])
    device = _device(ua)
    for e in batch.events:
        product = products.get(e.product or "")
        db.add(AnalyticsEvent(
            name=e.name, path=e.path, label=e.label,
            product_id=product[0] if product else None,
            partner_id=product[1] if product else None,
            visitor_id=str(batch.visitor_id) if batch.consent and batch.visitor_id else None,
            session_id=str(batch.session_id) if batch.consent and batch.session_id else None,
            user_id=user_id,
            source=source, medium=batch.utm_medium, campaign=batch.utm_campaign, device=device,
        ))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/admin/analytics", response_model=AnalyticsSummary)
async def summary(_: AdminUser, db: DB, days: Annotated[int, Query(ge=1, le=365)] = 30):
    since = datetime.now(UTC) - timedelta(days=days)
    E = AnalyticsEvent
    recent = E.created_at >= since

    # Día en hora de Lima (Postgres); en SQLite (tests) basta la fecha UTC
    if db.bind.dialect.name == "postgresql":
        day = cast(func.timezone("America/Lima", E.created_at), Date)
        today = datetime.now(ZoneInfo("America/Lima")).date()
    else:
        day = func.date(E.created_at)
        today = datetime.now(UTC).date()

    async def count(name: str, col=None) -> int:
        expr = func.count(distinct(col)) if col is not None else func.count()
        return await db.scalar(select(expr).where(recent, E.name == name)) or 0

    page_views = await count("page_view")
    consented = await db.scalar(
        select(func.count()).where(recent, E.name == "page_view", E.visitor_id.is_not(None))
    ) or 0
    totals = {
        "page_views": page_views,
        "visitors": await count("page_view", E.visitor_id),
        "sessions": await count("page_view", E.session_id),
        "product_views": await count("product_view"),
        "searches": await count("search"),
        "tryon_opens": await count("tryon_open"),
        "tryon_adds": await count("tryon_add"),
        "signups": await count("signup"),
        "consent_rate": round(consented / page_views, 3) if page_views else 0,
    }

    rows = await db.execute(
        select(day.label("d"), func.count(), func.count(distinct(E.visitor_id)))
        .where(recent, E.name == "page_view").group_by("d").order_by("d")
    )
    by_day = {str(d): (pv, v) for d, pv, v in rows}
    daily = []
    for i in range(days - 1, -1, -1):
        d = str(today - timedelta(days=i))
        pv, v = by_day.get(d, (0, 0))
        daily.append({"date": d, "page_views": pv, "visitors": v})

    views = func.count().filter(E.name == "product_view")
    tryons = func.count().filter(E.name == "tryon_add")
    rows = await db.execute(
        select(Product.slug, Product.name, Partner.business_name, views.label("v"), tryons.label("t"))
        .join(Product, Product.id == E.product_id).join(Partner, Partner.id == Product.partner_id)
        .where(recent, E.name.in_(["product_view", "tryon_add"]))
        .group_by(Product.slug, Product.name, Partner.business_name).order_by(views.desc()).limit(10)
    )
    top_products = [{"slug": s, "name": n, "partner": p, "views": v, "tryons": t} for s, n, p, v, t in rows]

    async def ranking(col, name: str, limit: int = 10, null_label: str | None = None):
        q = (select(col, func.count().label("c")).where(recent, E.name == name)
             .group_by(col).order_by(func.count().desc()).limit(limit))
        if null_label is None:
            q = q.where(col.is_not(None))
        return [{"key": k if k is not None else null_label, "count": c} for k, c in await db.execute(q)]

    return {
        "days": days,
        "totals": totals,
        "daily": daily,
        "top_products": top_products,
        "top_searches": await ranking(func.lower(E.label), "search"),
        "sources": await ranking(E.source, "page_view", null_label="Directo"),
        "devices": await ranking(E.device, "page_view"),
        "top_pages": await ranking(E.path, "page_view"),
        "sizes_tried": await ranking(E.label, "tryon_add"),
    }
