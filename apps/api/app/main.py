import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.routers import (
    admin,
    analytics,
    auth,
    avatar,
    catalog,
    categories,
    chat,
    dev,
    orders,
    stock_alerts,
    users,
)
from app.core.config import get_settings

logging.basicConfig(level=logging.INFO)
settings = get_settings()

app = FastAPI(
    title=f"{settings.app_name} API",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
)
app.state.limiter = auth.limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

for r in (auth.router, users.router, admin.router, categories.router, catalog.router, avatar.router, analytics.router,
          orders.router, orders.payments_router, orders.partner_router, orders.admin_router, chat.router,
          stock_alerts.router, dev.router):
    app.include_router(r)


media = Path(settings.media_dir)
media.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=media), name="media")


@app.get("/health", tags=["system"])
async def health():
    return {"status": "ok"}
