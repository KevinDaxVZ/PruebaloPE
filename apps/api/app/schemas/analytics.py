from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

EventName = Literal[
    "page_view", "product_view", "search", "tryon_open", "tryon_add", "size_advice",
    "add_to_cart", "begin_checkout", "purchase", "signup", "login", "closet_add", "share_outfit", "stock_alert",
]


class EventIn(BaseModel):
    name: EventName
    path: str = Field(max_length=300)
    label: str | None = Field(default=None, max_length=120)
    product: str | None = Field(default=None, max_length=200)  # slug del producto


class EventBatch(BaseModel):
    events: list[EventIn] = Field(min_length=1, max_length=25)
    consent: bool = False
    visitor_id: UUID | None = None
    session_id: UUID | None = None
    referrer: str | None = Field(default=None, max_length=500)
    utm_source: str | None = Field(default=None, max_length=80)
    utm_medium: str | None = Field(default=None, max_length=40)
    utm_campaign: str | None = Field(default=None, max_length=80)


class Totals(BaseModel):
    page_views: int
    visitors: int
    sessions: int
    product_views: int
    searches: int
    tryon_opens: int
    tryon_adds: int
    signups: int
    consent_rate: float  # proporción de páginas vistas con consentimiento (las únicas con visitante)


class DayCount(BaseModel):
    date: str
    page_views: int
    visitors: int


class ProductStat(BaseModel):
    slug: str
    name: str
    partner: str
    views: int
    tryons: int


class Ranked(BaseModel):
    key: str
    count: int


class AnalyticsSummary(BaseModel):
    days: int
    totals: Totals
    daily: list[DayCount]
    top_products: list[ProductStat]
    top_searches: list[Ranked]
    sources: list[Ranked]
    devices: list[Ranked]
    top_pages: list[Ranked]
    sizes_tried: list[Ranked]
