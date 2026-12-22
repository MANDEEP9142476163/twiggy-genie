"""Per-user cart management and order preview endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.schemas import CartAddRequest, CartResponse, CartUpdateRequest, OrderPreviewResponse, PreviewOrderRequest
from app.security import get_current_user
from app.services.commerce import (
    CommerceError,
    add_to_cart_service,
    clear_cart_service,
    preview_order_service,
    remove_cart_item_service,
    update_cart_item_service,
    view_cart_service,
)

router = APIRouter(prefix="/api/cart", tags=["cart"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message, **exc.details},
    ) from exc


@router.get("", response_model=CartResponse)
def get_cart(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return view_cart_service(db, current_user)


@router.post("/items", response_model=CartResponse)
def add_item(
    payload: CartAddRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return add_to_cart_service(
            db,
            current_user,
            dish_id=payload.dish_id,
            quantity=payload.quantity,
            replace_cart=payload.replace_cart,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.patch("/items/{dish_id}", response_model=CartResponse)
def update_item(
    dish_id: str,
    payload: CartUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return update_cart_item_service(db, current_user, dish_id=dish_id, quantity=payload.quantity)
    except CommerceError as exc:
        _raise_http(exc)


@router.delete("/items/{dish_id}", response_model=CartResponse)
def remove_item(
    dish_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return remove_cart_item_service(db, current_user, dish_id=dish_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.delete("", response_model=CartResponse)
def clear_cart(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return clear_cart_service(db, current_user)


@router.post("/preview", response_model=OrderPreviewResponse)
def preview_order(
    payload: PreviewOrderRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    try:
        return preview_order_service(db, current_user, delivery_address=payload.delivery_address)
    except CommerceError as exc:
        _raise_http(exc)
