"""Deterministic order lifecycle simulator.

Orders automatically progress through realistic stages based on elapsed time
since placement (controlled by ORDER_STAGE_SECONDS in config), persisting new
OrderEvent rows whenever inspected. Orders cannot be cancelled once
OUT_FOR_DELIVERY or DELIVERED.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Order, OrderEvent


PROGRESSION: list[tuple[str, str]] = [
    ("PLACED", "Order placed and sent to the restaurant."),
    ("CONFIRMED", "Restaurant accepted your order."),
    ("PREPARING", "Chef is freshly preparing your dishes."),
    ("OUT_FOR_DELIVERY", "Delivery partner picked up your order and is on the way."),
    ("DELIVERED", "Order delivered. Enjoy your meal!"),
]

CANCELLABLE_STATUSES = {"PLACED", "CONFIRMED", "PREPARING"}
TERMINAL_STATUSES = {"DELIVERED", "CANCELLED"}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def advance_order_lifecycle(order: Order, db: Session, now: datetime | None = None) -> Order:
    """Advance an active order along the simulated timeline based on elapsed seconds."""
    if order.status in TERMINAL_STATUSES:
        return order

    settings = get_settings()
    stage_sec = max(1, settings.order_stage_seconds)
    current_time = now or datetime.now(timezone.utc)
    elapsed = (current_time - _ensure_utc(order.created_at)).total_seconds()
    if elapsed < 0:
        elapsed = 0

    target_idx = min(int(elapsed // stage_sec), len(PROGRESSION) - 1)
    status_order = [s for s, _ in PROGRESSION]
    try:
        current_idx = status_order.index(order.status)
    except ValueError:
        current_idx = 0

    if target_idx <= current_idx:
        return order

    for idx in range(current_idx + 1, target_idx + 1):
        new_status, msg = PROGRESSION[idx]
        order.status = new_status
        order.updated_at = current_time
        db.add(OrderEvent(order_id=order.id, status=new_status, message=msg, created_at=current_time))

    db.commit()
    db.refresh(order)
    return order


def remaining_eta_minutes(order: Order, now: datetime | None = None) -> int | None:
    if order.status == "CANCELLED":
        return None
    if order.status == "DELIVERED":
        return 0
    settings = get_settings()
    stage_sec = max(1, settings.order_stage_seconds)
    current_time = now or datetime.now(timezone.utc)
    elapsed_sec = max(0.0, (current_time - _ensure_utc(order.created_at)).total_seconds())
    total_sim_sec = stage_sec * (len(PROGRESSION) - 1)
    fraction_left = max(0.0, 1.0 - (elapsed_sec / max(total_sim_sec, 1)))
    return max(1, int(round(order.eta_minutes * fraction_left)))
