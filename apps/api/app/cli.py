"""Comandos de administración.

uv run python -m app.cli create-admin correo@dominio.com "Nombre"
uv run python -m app.cli seed-categories
uv run python -m app.cli seed-demo        # socio de prueba + catálogo con assets/seed/products
uv run python -m app.cli process-cutouts [--redo] # recorta la prenda de las fotos (probador)
uv run python -m app.cli purge-events [13] # borra la analítica propia de más de N meses (cron mensual)
uv run python -m app.cli stock-alerts     # avisa "volvió tu talla" a quien lo pidió (cron / tras reponer)
"""

import asyncio
import getpass
import sys

from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import Category, Role, User
from app.models import GarmentTemplate as G

# (nombre, slug, plantilla del probador, hijos)
CATEGORIES = [
    ("Mujer", "mujer", None, [
        ("Polos y blusas", "mujer-polos-blusas", G.tshirt), ("Camisas", "mujer-camisas", G.shirt),
        ("Vestidos", "mujer-vestidos", G.dress), ("Jeans y pantalones", "mujer-pantalones", G.pants),
        ("Shorts", "mujer-shorts", G.shorts), ("Faldas", "mujer-faldas", G.skirt),
        ("Casacas y abrigos", "mujer-casacas", G.jacket),
    ]),
    ("Hombre", "hombre", None, [
        ("Polos", "hombre-polos", G.tshirt), ("Camisas", "hombre-camisas", G.shirt),
        ("Jeans y pantalones", "hombre-pantalones", G.pants), ("Shorts y bermudas", "hombre-shorts", G.shorts),
        ("Casacas y polerones", "hombre-casacas", G.jacket),
    ]),
    ("Niños", "ninos", None, [
        ("Polos", "ninos-polos", G.tshirt), ("Pantalones", "ninos-pantalones", G.pants),
        ("Shorts", "ninos-shorts", G.shorts),
    ]),
    ("Calzado", "calzado", None, [
        ("Zapatillas", "calzado-zapatillas", G.shoes), ("Zapatos", "calzado-zapatos", G.shoes),
    ]),
    ("Accesorios", "accesorios", None, [
        ("Gorras", "accesorios-gorras", G.cap),
    ]),
]


async def create_admin(email: str, name: str) -> None:
    password = getpass.getpass("Contraseña del admin: ")
    if len(password) < 8:
        sys.exit("Mínimo 8 caracteres")
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(func.lower(User.email) == email.lower()))
        if user:
            user.role = Role.admin
            user.password_hash = hash_password(password)
        else:
            db.add(User(email=email.lower(), full_name=name, password_hash=hash_password(password),
                        role=Role.admin, email_verified=True))
        await db.commit()
    print(f"Admin listo: {email}")


async def seed_categories() -> None:
    async with SessionLocal() as db:
        for pos, (name, slug, tpl, children) in enumerate(CATEGORIES):
            parent = await db.scalar(select(Category).where(Category.slug == slug))
            if not parent:
                parent = Category(name=name, slug=slug, position=pos, garment_template=tpl)
                db.add(parent)
                await db.flush()
            for cpos, (cname, cslug, ctpl) in enumerate(children):
                if not await db.scalar(select(Category.id).where(Category.slug == cslug)):
                    db.add(Category(name=cname, slug=cslug, position=cpos, garment_template=ctpl,
                                    parent_id=parent.id))
        await db.commit()
    print("Categorías cargadas")


async def process_cutouts(redo: bool) -> None:
    """Recorta la prenda de cada foto de producto (textura limpia para el probador)."""
    from pathlib import Path

    from sqlalchemy.orm import selectinload

    from app.core.config import get_settings
    from app.models import Product, ProductImage
    from app.services.cutout import make_cutout

    s = get_settings()
    media = Path(s.media_dir)
    async with SessionLocal() as db:
        q = select(ProductImage).options(selectinload(ProductImage.product).selectinload(Product.category))
        if not redo:
            q = q.where(ProductImage.cutout_url.is_(None))
        images = (await db.scalars(q)).all()
        for n, im in enumerate(images, 1):
            rel = im.url.removeprefix(s.media_url).lstrip("/")
            src = media / rel
            if not src.exists():
                print(f"  falta {src}")
                continue
            dst_rel = f"products/cutouts/{Path(rel).stem}.webp"
            await asyncio.to_thread(make_cutout, src, media / dst_rel, im.product.category.garment_template)
            im.cutout_url = f"{s.media_url}/{dst_rel}"
            await db.commit()
            print(f"  {n}/{len(images)} {dst_rel}")
    print("Recortes listos")


async def purge_events(months: int) -> None:
    """Borra la analítica propia más antigua que `months` meses (retención limitada, Ley 29733)."""
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import delete

    from app.models import AnalyticsEvent

    limit = datetime.now(UTC) - timedelta(days=30 * months)
    async with SessionLocal() as db:
        result = await db.execute(delete(AnalyticsEvent).where(AnalyticsEvent.created_at < limit))
        await db.commit()
    print(f"Eventos borrados: {result.rowcount}")


async def stock_alerts() -> None:
    from app.services.stock_alerts import notify_restocked

    async with SessionLocal() as db:
        print(f"Avisos enviados: {await notify_restocked(db)}")


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["create-admin", email, name]:
            asyncio.run(create_admin(email, name))
        case ["seed-categories"]:
            asyncio.run(seed_categories())
        case ["seed-demo"]:
            from app.seed_demo import seed_demo

            asyncio.run(seed_demo())
        case ["process-cutouts", *rest]:
            asyncio.run(process_cutouts("--redo" in rest))
        case ["purge-events", *rest]:
            asyncio.run(purge_events(int(rest[0]) if rest else 13))
        case ["stock-alerts"]:
            asyncio.run(stock_alerts())
        case _:
            sys.exit(__doc__)
