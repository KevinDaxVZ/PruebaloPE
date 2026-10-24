from fastapi import APIRouter, HTTPException, status

from app.core.config import get_settings
from app.services.email import DEV_OUTBOX

router = APIRouter(prefix="/dev", tags=["dev"])


@router.get("/outbox")
async def outbox():
    """Correos que se habrían enviado. Solo existe en desarrollo y sin SMTP configurado."""
    settings = get_settings()
    if settings.is_production or settings.smtp_host:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
    return list(DEV_OUTBOX)
