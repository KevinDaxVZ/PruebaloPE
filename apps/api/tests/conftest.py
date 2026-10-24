import os

os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["SMTP_HOST"] = ""
os.environ["REQUIRE_EMAIL_VERIFICATION"] = "true"  # los tests no dependen del .env local

import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.api.routers.auth import limiter  # noqa: E402
from app.core.db import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.services import email as mail  # noqa: E402


@pytest.fixture
async def session_factory():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool,
                                 connect_args={"check_same_thread": False})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest.fixture
def outbox(monkeypatch):
    sent: list[dict] = []

    async def fake_send(to, subject, html, text):
        sent.append({"to": to, "subject": subject, "text": text})

    monkeypatch.setattr(mail, "send_email", fake_send)
    return sent


@pytest.fixture
async def client(session_factory, outbox):
    async def override_db():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_db] = override_db
    limiter.enabled = False
    # base_url con /api para que las cookies con path=/api/auth se envíen
    async with AsyncClient(transport=ASGITransport(app=app, root_path="/api"), base_url="http://test/api") as c:
        yield c
    app.dependency_overrides.clear()
