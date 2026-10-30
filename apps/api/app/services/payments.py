"""Mercado Pago, Checkout Pro (REST directo con httpx).

El estado de un pago siempre se consulta a Mercado Pago: nunca se le cree a lo que llega por el navegador.
"""

import hashlib
import hmac
from datetime import UTC, datetime

import httpx

from app.core.config import get_settings
from app.models import Order

API = "https://api.mercadopago.com"


class PaymentsError(Exception):
    pass


def enabled() -> bool:
    return bool(get_settings().mp_access_token)


def _headers(idempotency_key: str | None = None) -> dict:
    h = {"Authorization": f"Bearer {get_settings().mp_access_token}"}
    if idempotency_key:
        h["X-Idempotency-Key"] = idempotency_key
    return h


def result_url(code: str) -> str:
    return f"{get_settings().frontend_url}/pedido/resultado?pedido={code}"


async def create_preference(order: Order, email: str) -> tuple[str, str]:
    """Crea la preferencia de pago. Devuelve (id, url a la que se redirige al cliente)."""
    s = get_settings()
    public = s.frontend_url.startswith("https://")
    items = [
        {"id": it.product_slug, "title": f"{it.product_name} ({it.size}, {it.color_name})",
         "quantity": it.quantity, "unit_price": float(it.unit_price), "currency_id": "PEN"}
        for pkg in order.packages for it in pkg.items
    ]
    if order.shipping > 0:
        items.append({"id": "envio", "title": "Envío", "quantity": 1, "unit_price": float(order.shipping),
                      "currency_id": "PEN"})
    body = {
        "items": items,
        "payer": {"email": email},
        "external_reference": order.code,
        "back_urls": {k: result_url(order.code) for k in ("success", "failure", "pending")},
        "statement_descriptor": "PRUEBATELOPE",
        # Sin pagos en efectivo/agente: se aprueban días después, cuando el stock reservado ya se liberó
        "payment_methods": {"excluded_payment_types": [{"id": "ticket"}, {"id": "atm"}]},
        "expires": True,
        "expiration_date_from": datetime.now(UTC).isoformat(timespec="milliseconds"),
        "expiration_date_to": order.expires_at.astimezone(UTC).isoformat(timespec="milliseconds"),
    }
    if public:  # MP solo acepta volver solo y avisar por webhook a URLs públicas con HTTPS
        body["auto_return"] = "approved"
        body["notification_url"] = f"{s.frontend_url}/api/payments/webhook"
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.post(f"{API}/checkout/preferences", json=body, headers=_headers(order.code))
    if r.status_code >= 300:
        raise PaymentsError(f"Mercado Pago respondió {r.status_code}: {r.text[:300]}")
    d = r.json()
    return d["id"], d["init_point"]


async def fetch_payment(payment_id: str) -> dict | None:
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get(f"{API}/v1/payments/{payment_id}", headers=_headers())
    if r.status_code == 404:
        return None
    if r.status_code >= 300:
        raise PaymentsError(f"Mercado Pago respondió {r.status_code}")
    return r.json()


async def latest_payment(code: str) -> dict | None:
    """El pago más reciente de un pedido (por si el cliente vuelve sin payment_id)."""
    params = {"external_reference": code, "sort": "date_created", "criteria": "desc", "limit": 1}
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get(f"{API}/v1/payments/search", params=params, headers=_headers())
    if r.status_code >= 300:
        raise PaymentsError(f"Mercado Pago respondió {r.status_code}")
    results = r.json().get("results") or []
    return results[0] if results else None


def valid_signature(x_signature: str | None, x_request_id: str | None, data_id: str) -> bool:
    """Firma de los webhooks de MP: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"."""
    secret = get_settings().mp_webhook_secret
    if not secret or not x_signature:
        return False
    parts = dict(p.strip().split("=", 1) for p in x_signature.split(",") if "=" in p)
    ts, v1 = parts.get("ts"), parts.get("v1")
    if not ts or not v1:
        return False
    manifest = f"id:{data_id.lower() if data_id.isalnum() else data_id};"
    if x_request_id:
        manifest += f"request-id:{x_request_id};"
    manifest += f"ts:{ts};"
    expected = hmac.new(secret.encode(), manifest.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)
