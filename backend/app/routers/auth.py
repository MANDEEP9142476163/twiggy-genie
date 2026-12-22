"""Authentication, user profile, and mandatory POST /api/eval/token endpoint."""

from __future__ import annotations

import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import city_default_coords, normalize_city
from app.db import get_db
from app.models import User
from app.schemas import (
    EvalTokenRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
from app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(tags=["auth"])


def _resolve_coords(city: str, lat: float | None, lng: float | None) -> tuple[float, float]:
    default_lat, default_lng = city_default_coords(city)
    return (
        float(lat) if lat is not None else default_lat,
        float(lng) if lng is not None else default_lng,
    )


@router.post("/api/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Annotated[Session, Depends(get_db)]):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    city = normalize_city(payload.city)
    lat, lng = _resolve_coords(city, payload.lat, payload.lng)
    address = (payload.address or f"City Center, {city}").strip()

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        name=payload.name.strip(),
        diet=payload.diet,
        allergens=payload.allergens,
        budget=payload.budget,
        city=city,
        address=address,
        lat=lat,
        lng=lng,
        is_eval=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email, is_eval=False)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Annotated[Session, Depends(get_db)]):
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = create_access_token(user.id, user.email, is_eval=user.is_eval)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/api/eval/token", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def create_eval_token(payload: EvalTokenRequest, db: Annotated[Session, Depends(get_db)]):
    """Create a fresh isolated user from the supplied profile and return a usable bearer token."""
    city = normalize_city(payload.city)
    lat, lng = _resolve_coords(city, payload.lat, payload.lng)
    unique_suffix = secrets.token_hex(6)
    email = f"eval-{unique_suffix}@twiggy.eval"
    address = (payload.address or f"Central Avenue, {city}").strip()
    display_name = (payload.name or f"Eval User ({city})").strip()

    user = User(
        email=email,
        password_hash=hash_password(secrets.token_urlsafe(24)),
        name=display_name,
        diet=payload.diet,
        allergens=payload.allergens,
        budget=payload.budget,
        city=city,
        address=address,
        lat=lat,
        lng=lng,
        is_eval=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email, is_eval=True)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/api/profile", response_model=UserResponse)
def get_profile(current_user: Annotated[User, Depends(get_current_user)]):
    return UserResponse.model_validate(current_user)


@router.put("/api/profile", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.diet is not None:
        current_user.diet = payload.diet
    if payload.allergens is not None:
        current_user.allergens = payload.allergens
    if payload.clear_budget:
        current_user.budget = None
    elif payload.budget is not None:
        current_user.budget = payload.budget
    if payload.city is not None:
        new_city = normalize_city(payload.city)
        city_changed = new_city != current_user.city
        current_user.city = new_city
        if city_changed and payload.lat is None and payload.lng is None:
            current_user.lat, current_user.lng = city_default_coords(new_city)
        if city_changed and payload.address is None:
            current_user.address = f"Central Avenue, {new_city}"
    if payload.address is not None:
        current_user.address = payload.address.strip()
    if payload.lat is not None:
        current_user.lat = payload.lat
    if payload.lng is not None:
        current_user.lng = payload.lng

    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)
