from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import DB
from app.models import Category
from app.schemas.category import CategoryOut

router = APIRouter(prefix="/categories", tags=["catalog"])


@router.get("", response_model=list[CategoryOut])
async def category_tree(db: DB):
    rows = (await db.scalars(
        select(Category).where(Category.is_active.is_(True)).order_by(Category.position)
    )).all()
    # Arma el árbol en memoria (una sola consulta)
    nodes = {c.id: CategoryOut(id=c.id, name=c.name, slug=c.slug,
                               garment_template=c.garment_template, children=[]) for c in rows}
    roots: list[CategoryOut] = []
    for c in rows:
        if c.parent_id and c.parent_id in nodes:
            nodes[c.parent_id].children.append(nodes[c.id])
        elif not c.parent_id:
            roots.append(nodes[c.id])
    return roots
