from pydantic import BaseModel, ConfigDict

from app.models import GarmentTemplate


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    garment_template: GarmentTemplate | None
    children: list["CategoryOut"] = []
