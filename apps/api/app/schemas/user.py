from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import PartnerStatus, Role


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    phone: str | None
    role: Role
    email_verified: bool
    marketing_opt_in: bool


class UserUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=150)
    phone: str | None = Field(None, max_length=30)
    marketing_opt_in: bool | None = None


class PartnerCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=150)
    business_name: str = Field(min_length=2, max_length=200)
    ruc: str | None = Field(None, pattern=r"^(10|15|17|20)\d{9}$")
    commission_rate: Decimal = Field(Decimal("15.00"), ge=0, le=100)


class PartnerUpdate(BaseModel):
    business_name: str | None = Field(None, min_length=2, max_length=200)
    commission_rate: Decimal | None = Field(None, ge=0, le=100)
    status: PartnerStatus | None = None


class PartnerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    business_name: str
    ruc: str | None
    slug: str
    commission_rate: Decimal
    status: PartnerStatus
    user: UserOut
