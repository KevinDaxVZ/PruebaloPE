from fastapi import APIRouter, BackgroundTasks, HTTPException, status

from app.api.deps import DB, CurrentUser
from app.api.routers.orders import _load, _notify_paid, _order_out
from app.core.config import get_settings
from app.services import payments
from app.services.email import DEV_OUTBOX
from app.services.orders import apply_payment

router = APIRouter(prefix="/dev", tags=["dev"])


@router.get("/outbox")
async def outbox():
    """Correos que se habrían enviado. Solo existe en desarrollo y sin SMTP configurado."""
    settings = get_settings()
    if settings.is_production or settings.smtp_host:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
    return list(DEV_OUTBOX)


@router.post("/orders/{code}/pay")
async def simulate_payment(code: str, user: CurrentUser, db: DB, tasks: BackgroundTasks):
    """Pago aprobado de mentira, para probar la compra sin credenciales de Mercado Pago."""
    if get_settings().is_production or payments.enabled():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
    order = await _load(db, code, user.id)
    fake = {"id": f"SIM-{code}", "status": "approved", "external_reference": code,
            "transaction_amount": str(order.total), "currency_id": "PEN"}
    if await apply_payment(db, order, fake):
        _notify_paid(tasks, order)
    await db.commit()
    return _order_out(await _load(db, code, user.id))
