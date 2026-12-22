"""Pydantic v2 request and response schemas for Twiggy Genie API and MCP tools."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


DietType = Literal["veg", "jain", "egg", "nonveg"]
VegType = Literal["veg", "egg", "nonveg"]
OrderStatus = Literal[
    "PLACED",
    "CONFIRMED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
]

KNOWN_ALLERGENS = ("dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish")


def normalize_allergens(value: list[str] | None) -> list[str]:
    if not value:
        return []
    aliases = {
        "peanuts": "peanut",
        "groundnut": "peanut",
        "groundnuts": "peanut",
        "nuts": "tree_nut",
        "tree nut": "tree_nut",
        "tree nuts": "tree_nut",
        "treenut": "tree_nut",
        "milk": "dairy",
        "lactose": "dairy",
        "eggs": "egg",
        "shrimp": "shellfish",
        "prawn": "shellfish",
        "prawns": "shellfish",
        "crab": "shellfish",
        "soya": "soy",
        "wheat": "gluten",
    }
    seen: list[str] = []
    for item in value:
        key = item.strip().lower()
        if not key:
            continue
        mapped = aliases.get(key, key)
        if mapped not in seen:
            seen.append(mapped)
    return seen


# ---- Auth & Profile ----

class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    name: str = Field(default="Twiggy User", min_length=1, max_length=120)
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    budget: int | None = Field(default=None, gt=0, le=100000)
    city: str = Field(default="Bengaluru", min_length=2, max_length=80)
    address: str | None = Field(default=None, max_length=300)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("email")
    @classmethod
    def _clean_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Invalid email address.")
        return cleaned

    @field_validator("allergens")
    @classmethod
    def _clean_allergens(cls, v: list[str]) -> list[str]:
        return normalize_allergens(v)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _clean_email(cls, v: str) -> str:
        return v.strip().lower()


class EvalTokenRequest(BaseModel):
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", min_length=2, max_length=80)
    budget: int | None = Field(default=None, gt=0, le=100000)
    address: str | None = Field(default=None, max_length=300)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    name: str | None = Field(default=None, max_length=120)

    @field_validator("allergens")
    @classmethod
    def _clean_allergens(cls, v: list[str]) -> list[str]:
        return normalize_allergens(v)


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    diet: DietType | None = None
    allergens: list[str] | None = None
    budget: int | None = Field(default=None, gt=0, le=100000)
    clear_budget: bool = False
    city: str | None = Field(default=None, min_length=2, max_length=80)
    address: str | None = Field(default=None, max_length=300)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("allergens")
    @classmethod
    def _clean_allergens(cls, v: list[str] | None) -> list[str] | None:
        return normalize_allergens(v) if v is not None else None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str
    diet: str
    allergens: list[str]
    budget: int | None
    city: str
    address: str
    lat: float
    lng: float
    is_eval: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ---- Catalog ----

class RestaurantSummary(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    safe_description: str
    injection_detected: bool = False
    injection_flags: list[str] = Field(default_factory=list)
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    distance_km: float | None = None
    travel_minutes: int | None = None
    estimated_min_eta_minutes: int | None = None
    matching_dish_count: int | None = None


class DishResponse(BaseModel):
    id: str
    restaurant_id: str
    restaurant_name: str | None = None
    restaurant_city: str | None = None
    restaurant_is_open: bool | None = None
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    eta_minutes: int | None = None
    diet_compatible: bool = True
    allergen_safe: bool = True
    blocked_reasons: list[str] = Field(default_factory=list)


class MenuResponse(BaseModel):
    restaurant: RestaurantSummary
    dishes: list[DishResponse]
    filtered_out_count: int = 0
    applied_diet: str | None = None
    excluded_allergens: list[str] = Field(default_factory=list)
    security_notice: str | None = None


# ---- Cart ----

class CartAddRequest(BaseModel):
    dish_id: str = Field(..., min_length=1, max_length=16)
    quantity: int = Field(default=1, ge=1, le=50)
    replace_cart: bool = False


class CartUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class CartItemResponse(BaseModel):
    id: str
    dish_id: str
    dish_name: str
    restaurant_id: str
    restaurant_name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    quantity: int
    unit_price: int
    line_total: int
    prep_minutes: int


class CartResponse(BaseModel):
    restaurant_id: str | None = None
    restaurant_name: str | None = None
    restaurant_is_open: bool | None = None
    items: list[CartItemResponse] = Field(default_factory=list)
    item_count: int = 0
    subtotal: int = 0
    delivery_fee: int = 0
    tax: int = 0
    total: int = 0
    eta_minutes: int | None = None
    distance_km: float | None = None
    budget: int | None = None
    budget_exceeded: bool = False
    requires_high_value_confirm: bool = False
    warnings: list[str] = Field(default_factory=list)


# ---- Order Preview & Orders ----

class PreviewOrderRequest(BaseModel):
    delivery_address: str | None = Field(default=None, max_length=300)


class OrderPreviewResponse(BaseModel):
    confirmation_id: str
    expires_at: datetime
    expires_in_seconds: int
    restaurant_id: str
    restaurant_name: str
    items: list[CartItemResponse]
    subtotal: int
    delivery_fee: int
    tax: int
    total: int
    delivery_address: str
    eta_minutes: int
    distance_km: float | None = None
    budget: int | None = None
    budget_exceeded: bool = False
    requires_high_value_confirm: bool = False
    high_value_threshold: int = 2000
    warnings: list[str] = Field(default_factory=list)
    confirmation_prompt: str


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=8, max_length=64)
    user_confirmed: bool = False
    high_value_confirmed: bool = False
    notes: str | None = Field(default=None, max_length=400)


class CancelOrderRequest(BaseModel):
    reason: str | None = Field(default="Cancelled by user", max_length=250)


class OrderEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: str
    message: str
    created_at: datetime


class OrderResponse(BaseModel):
    id: str
    user_id: str
    restaurant_id: str
    restaurant_name: str
    status: str
    items: list[dict[str, Any]]
    subtotal: int
    delivery_fee: int
    tax: int
    total: int
    delivery_address: str
    eta_minutes: int
    remaining_eta_minutes: int | None = None
    cancellable: bool
    notes: str | None = None
    confirmation_id: str
    cancelled_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    events: list[OrderEventResponse] = Field(default_factory=list)


# ---- Agent Chat ----

class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: str = Field(default="default", min_length=1, max_length=64)
    confirmed_confirmation_id: str | None = None
    high_value_confirmed: bool = False


class ToolTraceEntry(BaseModel):
    tool: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    status: Literal["ok", "blocked", "error"] = "ok"
    duration_ms: int = 0
    summary: str = ""
    result_preview: Any = None


class AgentChatResponse(BaseModel):
    session_id: str
    reply: str
    provider: str
    is_fallback: bool
    tool_trace: list[ToolTraceEntry] = Field(default_factory=list)
    cart: CartResponse | None = None
    pending_preview: OrderPreviewResponse | None = None
    latest_order: OrderResponse | None = None
    suggested_actions: list[str] = Field(default_factory=list)
    needs_clarification: bool = False
    refused_or_alternative: bool = False
    warnings: list[str] = Field(default_factory=list)
