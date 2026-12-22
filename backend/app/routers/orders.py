"""Order placement (confirmation-gated), tracking, and cancellation endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.schemas import CancelOrderRequest, OrderResponse, PlaceOrderRequest
from app.security import get_current_user
from app.services.commerce import (
    CommerceError,
    cancel_order_service,
    list_orders_service,
    place_order_service,
    track_order_service,
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message, **exc.details},
    ) from exc


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: PlaceOrderRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return place_order_service(
            db=db,
            user=current_user,
            confirmation_id=payload.confirmation_id,
            user_confirmed=payload.user_confirmed,
            high_value_confirmed=payload.high_value_confirmed,
            notes=payload.notes,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get("", response_model=list[OrderResponse])
def list_orders(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return list_orders_service(db, current_user)


@router.get("/{order_id}", response_model=OrderResponse)
def track_order(
    order_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return track_order_service(db, current_user, order_id=order_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.post("/{order_id}/cancel", response_model=OrderResponse)
def cancel_order(
    order_id: str,
    payload: CancelOrderRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return cancel_order_service(db, current_user, order_id=order_id, reason=payload.reason)
    except CommerceError as exc:
        _raise_http(exc)
