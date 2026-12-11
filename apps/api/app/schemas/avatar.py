from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import BodySex

HEX = r"^#[0-9a-fA-F]{6}$"


class AvatarIn(BaseModel):
    name: str = Field("Yo", min_length=1, max_length=40)  # nombre del perfil
    sex: BodySex
    height: float = Field(ge=100, le=230)
    weight: float | None = Field(None, ge=25, le=250)
    chest: float = Field(ge=50, le=180)
    waist: float = Field(ge=40, le=180)
    belly: float | None = Field(None, ge=40, le=200)  # abdomen: parte más saliente de la barriga
    hip: float = Field(ge=50, le=190)
    shoulder: float = Field(ge=25, le=65)
    inseam: float = Field(ge=40, le=110)
    head: float = Field(ge=45, le=66)
    foot: float = Field(ge=15, le=34)
    skin: str = Field(pattern=HEX)
    hair_color: str = Field(pattern=HEX)
    hair_style: str = Field(pattern=r"^(short|long|bun|none)$")
    seated: bool = False  # usa silla de ruedas
    # Preferencia de calce: mueve la talla recomendada, no las medidas
    fit_pref: str = Field("regular", pattern=r"^(ajustado|regular|holgado)$")

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v


class AvatarOut(AvatarIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    has_face: bool = False
