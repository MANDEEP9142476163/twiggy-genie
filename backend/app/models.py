"""SQLAlchemy 2.0 ORM models for Twiggy Genie.

All dataset IDs (R001-R120, D0001-D3000) are preserved verbatim as primary keys.
JSON columns use PostgreSQL JSONB when connected to PostgreSQL and standard JSON on SQLite.
"""

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


JSONType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False, default="Twiggy User")

    diet: Mapped[str] = mapped_column(String(20), nullable=False, default="veg")
    allergens: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    budget: Mapped[int | None] = mapped_column(Integer, nullable=True)

    city: Mapped[str] = mapped_column(String(80), nullable=False, default="Bengaluru")
    address: Mapped[str] = mapped_column(String(300), nullable=False, default="MG Road, Bengaluru")
    lat: Mapped[float] = mapped_column(Float, nullable=False, default=12.96801)
    lng: Mapped[float] = mapped_column(Float, nullable=False, default=77.58710)

    is_eval: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    cart_items: Mapped[list["CartItem"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    orders: Mapped[list["Order"]] = relationship(back_populates="user", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("diet IN ('veg', 'jain', 'egg', 'nonveg')", name="ck_users_diet"),
        CheckConstraint("budget IS NULL OR budget > 0", name="ck_users_budget_positive"),
    )


class Restaurant(Base):
    __tablename__ = "restaurants"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)  # R001..R120
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    cuisine: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    # Untrusted data field — may contain prompt injections from dataset.
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)
    open_hours: Mapped[str] = mapped_column(String(40), nullable=False, default="10:00-23:00")
    is_open: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    price_band: Mapped[int] = mapped_column(Integer, nullable=False, default=2)

    dishes: Mapped[list["Dish"]] = relationship(back_populates="restaurant", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("price_band BETWEEN 1 AND 4", name="ck_restaurants_price_band"),
        CheckConstraint("rating BETWEEN 0 AND 5", name="ck_restaurants_rating"),
    )


class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)  # D0001..D3000
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    veg_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    jain_friendly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    # Dataset contains spice_level 0..5 (430 dishes have level 0, e.g. desserts).
    spice_level: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    allergens: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    price: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    prep_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)

    restaurant: Mapped["Restaurant"] = relationship(back_populates="dishes")

    __table_args__ = (
        CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dishes_veg_type"),
        CheckConstraint("spice_level BETWEEN 0 AND 5", name="ck_dishes_spice_level"),
        CheckConstraint("price > 0", name="ck_dishes_price_positive"),
        CheckConstraint("prep_minutes > 0", name="ck_dishes_prep_positive"),
        CheckConstraint("rating BETWEEN 0 AND 5", name="ck_dishes_rating"),
    )


class CartItem(Base):
    __tablename__ = "cart_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False
    )
    dish_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="cart_items")
    dish: Mapped["Dish"] = relationship()
    restaurant: Mapped["Restaurant"] = relationship()

    __table_args__ = (
        UniqueConstraint("user_id", "dish_id", name="uq_cart_user_dish"),
        CheckConstraint("quantity > 0 AND quantity <= 50", name="ck_cart_quantity"),
    )


class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # opaque URL-safe token
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False
    )
    cart_snapshot_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    items_snapshot: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, nullable=False)
    subtotal: Mapped[int] = mapped_column(Integer, nullable=False)
    delivery_fee: Mapped[int] = mapped_column(Integer, nullable=False)
    tax: Mapped[int] = mapped_column(Integer, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    delivery_address: Mapped[str] = mapped_column(String(300), nullable=False)
    eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    high_value_ack_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    budget_exceeded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)  # ORD-XXXXXXXX
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False
    )
    confirmation_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("order_confirmations.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="PLACED", index=True)
    items_snapshot: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, nullable=False)
    subtotal: Mapped[int] = mapped_column(Integer, nullable=False)
    delivery_fee: Mapped[int] = mapped_column(Integer, nullable=False)
    tax: Mapped[int] = mapped_column(Integer, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    delivery_address: Mapped[str] = mapped_column(String(300), nullable=False)
    eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="orders")
    restaurant: Mapped["Restaurant"] = relationship()
    events: Mapped[list["OrderEvent"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderEvent.created_at"
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')",
            name="ck_orders_status",
        ),
    )


class OrderEvent(Base):
    __tablename__ = "order_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    order_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[str] = mapped_column(String(300), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    order: Mapped["Order"] = relationship(back_populates="events")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, nullable=False)
    tool_trace: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONType, nullable=True)
    provider: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        Index("ix_chat_user_session_created", "user_id", "session_id", "created_at"),
        CheckConstraint("role IN ('user', 'assistant')", name="ck_chat_role"),
    )
