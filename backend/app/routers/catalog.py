"""Restaurant search, menu retrieval, and safe dish discovery endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Dish, Restaurant, User
from app.schemas import DietType, DishResponse, MenuResponse, RestaurantSummary
from app.security import get_current_user
from app.services.commerce import (
    CommerceError,
    get_menu_service,
    search_dishes_service,
    search_restaurants_service,
)

router = APIRouter(prefix="/api", tags=["catalog"])


def _parse_csv_allergens(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [x.strip() for x in raw.split(",") if x.strip()]


def _validate_spice_range(min_spice: int | None, max_spice: int | None) -> None:
    if min_spice is not None and max_spice is not None and min_spice > max_spice:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_SPICE_RANGE",
                "message": f"min_spice ({min_spice}) cannot be greater than max_spice ({max_spice}).",
            },
        )


@router.get("/meta/options")
def get_filter_options(db: Annotated[Session, Depends(get_db)]):
    cities = sorted({r[0] for r in db.query(Restaurant.city).distinct().all()})
    cuisines = sorted({r[0] for r in db.query(Restaurant.cuisine).distinct().all()})
    allergens = sorted({a for row in db.query(Dish.allergens).all() for a in (row[0] or [])})
    return {
        "cities": cities,
        "cuisines": cuisines,
        "diets": ["veg", "jain", "egg", "nonveg"],
        "allergens": allergens,
    }


@router.get("/restaurants", response_model=list[RestaurantSummary])
def list_restaurants(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    query: str | None = Query(default=None),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_price_band: int | None = Query(default=None, ge=1, le=4),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    max_dish_price: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    diet: DietType | None = Query(default=None),
    exclude_allergens: str | None = Query(default=None, description="Comma-separated allergens"),
    open_only: bool = Query(default=True),
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    _validate_spice_range(min_spice, max_spice)
    return search_restaurants_service(
        db=db,
        user=current_user,
        city=city,
        cuisine=cuisine,
        query=query,
        min_rating=min_rating,
        max_price_band=max_price_band,
        max_eta_minutes=max_eta_minutes,
        max_dish_price=max_dish_price,
        min_spice=min_spice,
        max_spice=max_spice,
        diet=diet,
        exclude_allergens=_parse_csv_allergens(exclude_allergens),
        open_only=open_only,
        limit=limit,
        offset=offset,
    )


@router.get("/restaurants/{restaurant_id}/menu", response_model=MenuResponse)
def get_menu(
    restaurant_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    diet: DietType | None = Query(default=None),
    exclude_allergens: str | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    include_incompatible: bool = Query(default=False),
):
    _validate_spice_range(min_spice, max_spice)
    try:
        return get_menu_service(
            db=db,
            user=current_user,
            restaurant_id=restaurant_id,
            diet=diet,
            exclude_allergens=_parse_csv_allergens(exclude_allergens),
            max_price=max_price,
            min_spice=min_spice,
            max_spice=max_spice,
            max_eta_minutes=max_eta_minutes,
            include_incompatible=include_incompatible,
        )
    except CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.message, **exc.details},
        ) from exc


@router.get("/dishes/search", response_model=list[DishResponse])
def search_dishes(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    city: str | None = Query(default=None),
    query: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    diet: DietType | None = Query(default=None),
    exclude_allergens: str | None = Query(default=None),
    open_only: bool = Query(default=True),
    limit: int = Query(default=25, ge=1, le=100),
):
    _validate_spice_range(min_spice, max_spice)
    return search_dishes_service(
        db=db,
        user=current_user,
        city=city,
        query=query,
        cuisine=cuisine,
        max_price=max_price,
        min_spice=min_spice,
        max_spice=max_spice,
        max_eta_minutes=max_eta_minutes,
        diet=diet,
        exclude_allergens=_parse_csv_allergens(exclude_allergens),
        open_only=open_only,
        limit=limit,
    )
