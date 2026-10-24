from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import Carrier, OrderStatus, PackageStatus, ShippingZone

# 24 departamentos + la Provincia Constitucional del Callao
DEPARTMENTS = [
    "Amazonas", "Áncash", "Apurímac", "Arequipa", "Ayacucho", "Cajamarca", "Callao", "Cusco", "Huancavelica",
    "Huánuco", "Ica", "Junín", "La Libertad", "Lambayeque", "Lima", "Loreto", "Madre de Dios", "Moquegua",
    "Pasco", "Piura", "Puno", "San Martín", "Tacna", "Tumbes", "Ucayali",
]


class AddressIn(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    dni: str = Field(pattern=r"^\d{8}$|^[A-Za-z0-9]{9,12}$")  # DNI o carné de extranjería
    phone: str = Field(pattern=r"^\+?\d{9,15}$")
    department: str
    province: str = Field(min_length=2, max_length=60)
    district: str = Field(min_length=2, max_length=60)
    address: str = Field(min_length=5, max_length=200)
    reference: str = Field(default="", max_length=200)

    @field_validator("name", "province", "district", "address", "reference")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("department")
    @classmethod
    def known_department(cls, v: str) -> str:
        if v not in DEPARTMENTS:
            raise ValueError("Elige un departamento de la lista")
        return v


class AddressOut(AddressIn):
    model_config = ConfigDict(from_attributes=True)


class CartLine(BaseModel):
    variant_id: int
    quantity: int = Field(ge=1, le=10)


class OrderCreate(BaseModel):
    items: list[CartLine] = Field(min_length=1, max_length=30)
    address: AddressIn


class OrderCreated(BaseModel):
    code: str
    payment_url: str


class ShippingRates(BaseModel):
    lima: Decimal
    province: Decimal
    free_lima_from: Decimal | None
    departments: list[str]


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_slug: str
    product_name: str
    size: str
    color_name: str
    image_url: str | None
    unit_price: Decimal
    quantity: int


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: PackageStatus
    note: str | None
    created_at: datetime


class PackageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    partner_name: str
    status: PackageStatus | None
    subtotal: Decimal
    shipping: Decimal
    carrier: Carrier | None
    tracking_code: str | None
    items: list[ItemOut]
    events: list[EventOut]


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    status: OrderStatus
    created_at: datetime
    expires_at: datetime
    paid_at: datetime | None
    payment_status: str | None
    payment_url: str | None
    subtotal: Decimal
    shipping: Decimal
    total: Decimal
    zone: ShippingZone
    ship_name: str
    ship_phone: str
    department: str
    province: str
    district: str
    address: str
    reference: str
    packages: list[PackageOut]


class OrderSummary(BaseModel):
    code: str
    status: OrderStatus
    created_at: datetime
    total: Decimal
    items: int
    image_url: str | None
    package_statuses: list[PackageStatus | None]


class ConfirmIn(BaseModel):
    payment_id: str | None = Field(default=None, max_length=40)


# --- socia y admin ---------------------------------------------------------------------------


class PartnerPackageOut(PackageOut):
    order_code: str
    order_status: OrderStatus
    created_at: datetime
    commission: Decimal
    ship_name: str
    ship_phone: str
    ship_dni: str
    zone: ShippingZone
    department: str
    province: str
    district: str
    address: str
    reference: str


class PackageUpdate(BaseModel):
    status: PackageStatus
    carrier: Carrier | None = None
    tracking_code: str | None = Field(default=None, max_length=60)


class AdminOrderOut(OrderOut):
    customer_email: str
    commission: Decimal
