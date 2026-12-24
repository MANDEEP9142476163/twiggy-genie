"""Shared commerce business logic used identically by REST routes and MCP tools.

All database queries are strictly scoped by the authenticated User's ID.
"""

from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings, normalize_city
from app.models import CartItem, Dish, Order, OrderConfirmation, OrderEvent, Restaurant, User
from app.schemas import (
    CartItemResponse,
    CartResponse,
    DishResponse,
    MenuResponse,
    OrderEventResponse,
    OrderPreviewResponse,
    OrderResponse,
    RestaurantSummary,
    normalize_allergens,
)
from app.services.eta import calculate_eta_minutes, calculate_travel_minutes
from app.services.guardrails import (
    check_dish_for_user,
    dish_allergen_conflicts,
    is_address_suspicious,
    is_diet_compatible,
    sanitize_untrusted_text,
)
from app.services.lifecycle import CANCELLABLE_STATUSES, advance_order_lifecycle, remaining_eta_minutes


class CommerceError(Exception):
    """Structured domain error mapped cleanly to HTTP status codes or MCP errors."""

    def __init__(self, code: str, message: str, status_code: int = 400, details: dict[str, Any] | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _build_restaurant_summary(
    r: Restaurant,
    user: User,
    min_prep: int | None = None,
    matching_count: int | None = None,
) -> RestaurantSummary:
    sanitized = sanitize_untrusted_text(r.description)
    road_km, travel_min = calculate_travel_minutes(r.lat, r.lng, user.lat, user.lng)
    est_min_eta = (min_prep + travel_min) if min_prep is not None else None
    return RestaurantSummary(
        id=r.id,
        name=r.name,
        city=r.city,
        cuisine=r.cuisine,
        description=r.description,
        safe_description=sanitized.safe_text,
        injection_detected=sanitized.injection_detected,
        injection_flags=sanitized.flags,
        lat=r.lat,
        lng=r.lng,
        rating=r.rating,
        open_hours=r.open_hours,
        is_open=r.is_open,
        price_band=r.price_band,
        distance_km=road_km,
        travel_minutes=travel_min,
        estimated_min_eta_minutes=est_min_eta,
        matching_dish_count=matching_count,
    )


def _build_dish_response(dish: Dish, restaurant: Restaurant, user: User) -> DishResponse:
    check = check_dish_for_user(dish, restaurant, user, check_open=False)
    _, _, eta_min = calculate_eta_minutes(dish.prep_minutes, restaurant.lat, restaurant.lng, user.lat, user.lng)
    reasons = list(check.reasons)
    if not restaurant.is_open:
        reasons.insert(0, f"Restaurant '{restaurant.name}' is currently closed.")
    return DishResponse(
        id=dish.id,
        restaurant_id=dish.restaurant_id,
        restaurant_name=restaurant.name,
        restaurant_city=restaurant.city,
        restaurant_is_open=restaurant.is_open,
        name=dish.name,
        veg_type=dish.veg_type,
        jain_friendly=dish.jain_friendly,
        spice_level=dish.spice_level,
        allergens=dish.allergens or [],
        price=dish.price,
        prep_minutes=dish.prep_minutes,
        rating=dish.rating,
        eta_minutes=eta_min,
        diet_compatible=check.diet_compatible,
        allergen_safe=check.allergen_safe,
        blocked_reasons=reasons,
    )


def search_restaurants_service(
    db: Session,
    user: User,
    city: str | None = None,
    cuisine: str | None = None,
    query: str | None = None,
    min_rating: float | None = None,
    max_price_band: int | None = None,
    max_eta_minutes: int | None = None,
    max_dish_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    open_only: bool = True,
    limit: int = 20,
    offset: int = 0,
) -> list[RestaurantSummary]:
    raw_city = (city or "").strip().lower()
    if raw_city in ("all", "all cities", "*"):
        target_city = None
    else:
        target_city = normalize_city(city or user.city)
    effective_diet = (diet or user.diet or "nonveg").lower()
    # Always union user's profile allergens with any additional excluded allergens (safety first).
    merged_allergens = normalize_allergens(list(user.allergens or []) + list(exclude_allergens or []))

    q = db.query(Restaurant)
    if target_city:
        q = q.filter(func.lower(Restaurant.city) == target_city.lower())
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))
    if cuisine:
        q = q.filter(func.lower(Restaurant.cuisine).contains(cuisine.strip().lower()))
    if min_rating is not None:
        q = q.filter(Restaurant.rating >= min_rating)
    if max_price_band is not None:
        q = q.filter(Restaurant.price_band <= max_price_band)

    restaurants = q.all()

    # Optional fuzzy/token query matching restaurant name, cuisine, ID, or dishes (never matches injected description!).
    query_tokens: list[str] = []
    if query and query.strip():
        q_clean = query.strip().lower()
        query_tokens = [t for t in q_clean.replace("-", " ").split() if len(t) > 1 or t.isdigit()]

    results: list[tuple[float, RestaurantSummary]] = []
    for r in restaurants:
        dishes = db.query(Dish).filter(Dish.restaurant_id == r.id).all()
        compatible_dishes: list[Dish] = []
        _, travel_min = calculate_travel_minutes(r.lat, r.lng, user.lat, user.lng)

        for d in dishes:
            if not is_diet_compatible(d, effective_diet):
                continue
            if dish_allergen_conflicts(d, merged_allergens):
                continue
            if max_dish_price is not None and d.price > max_dish_price:
                continue
            if min_spice is not None and d.spice_level < min_spice:
                continue
            if max_spice is not None and d.spice_level > max_spice:
                continue
            if max_eta_minutes is not None and (d.prep_minutes + travel_min) > max_eta_minutes:
                continue
            compatible_dishes.append(d)

        # Apply query matching score against restaurant ID/name/cuisine/dish names (NOT untrusted description).
        score = 0.0
        if query_tokens:
            import re as _re

            hay_rest = f"{r.id} {r.name} {r.cuisine}".lower()
            exact_q = query.strip().lower() if query else ""
            if exact_q and exact_q in hay_rest:
                score += 10.0
            exact_word_hits = sum(
                1 for tok in query_tokens if _re.search(rf"\b{_re.escape(tok)}\b", hay_rest)
            )
            sub_hits = sum(1 for tok in query_tokens if tok in hay_rest)
            dish_hits = sum(
                1 for d in dishes if any(_re.search(rf"\b{_re.escape(tok)}\b", d.name.lower()) for tok in query_tokens)
            )
            if exact_word_hits == 0 and sub_hits == 0 and dish_hits == 0:
                continue
            score += exact_word_hits * 4.0 + sub_hits * 1.5 + min(dish_hits, 5) * 0.5
        else:
            score = r.rating

        # If caller supplied dish-level filters, require at least one compatible dish.
        dish_filter_active = any(
            x is not None for x in (max_eta_minutes, max_dish_price, min_spice, max_spice)
        )
        if dish_filter_active and not compatible_dishes:
            continue

        min_prep = min((d.prep_minutes for d in compatible_dishes), default=None)
        if min_prep is None and dishes:
            min_prep = min(d.prep_minutes for d in dishes)

        summary = _build_restaurant_summary(
            r,
            user,
            min_prep=min_prep,
            matching_count=len(compatible_dishes),
        )
        # Boost slightly for more matching dishes & higher rating.
        rank = score + r.rating * 0.4 + min(len(compatible_dishes), 10) * 0.05
        results.append((rank, summary))

    # Deterministic tie-break on restaurant id ensures stable pagination with zero duplicates/omissions.
    results.sort(
        key=lambda pair: (
            -pair[0],
            -pair[1].rating,
            pair[1].estimated_min_eta_minutes or 999,
            pair[1].id,
        )
    )
    start = max(0, offset)
    page_size = max(1, min(limit, 200))
    return [item for _, item in results[start : start + page_size]]


def search_dishes_service(
    db: Session,
    user: User,
    city: str | None = None,
    query: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    open_only: bool = True,
    limit: int = 25,
) -> list[DishResponse]:
    target_city = normalize_city(city or user.city)
    effective_diet = (diet or user.diet or "nonveg").lower()
    merged_allergens = normalize_allergens(list(user.allergens or []) + list(exclude_allergens or []))

    q = db.query(Dish).join(Restaurant, Dish.restaurant_id == Restaurant.id)
    if target_city:
        q = q.filter(func.lower(Restaurant.city) == target_city.lower())
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))
    if cuisine:
        q = q.filter(func.lower(Restaurant.cuisine).contains(cuisine.strip().lower()))
    if max_price is not None:
        q = q.filter(Dish.price <= max_price)
    if min_spice is not None:
        q = q.filter(Dish.spice_level >= min_spice)
    if max_spice is not None:
        q = q.filter(Dish.spice_level <= max_spice)
    if query and query.strip():
        for tok in query.strip().lower().split():
            q = q.filter(func.lower(Dish.name).contains(tok))

    rows = q.options(joinedload(Dish.restaurant)).all()
    safe_matches: list[DishResponse] = []
    for d in rows:
        if not is_diet_compatible(d, effective_diet):
            continue
        if dish_allergen_conflicts(d, merged_allergens):
            continue
        resp = _build_dish_response(d, d.restaurant, user)
        if max_eta_minutes is not None and (resp.eta_minutes or 999) > max_eta_minutes:
            continue
        safe_matches.append(resp)

    safe_matches.sort(key=lambda x: (x.rating, -(x.eta_minutes or 999), -x.price), reverse=True)
    return safe_matches[: max(1, min(limit, 100))]


def get_menu_service(
    db: Session,
    user: User,
    restaurant_id: str,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    include_incompatible: bool = False,
) -> MenuResponse:
    rid = restaurant_id.strip().upper()
    restaurant = db.get(Restaurant, rid)
    if restaurant is None:
        # Allow case-insensitive name lookup fallback only if exact ID missing.
        restaurant = db.query(Restaurant).filter(func.lower(Restaurant.name) == restaurant_id.strip().lower()).first()
    if restaurant is None:
        raise CommerceError("RESTAURANT_NOT_FOUND", f"Restaurant '{restaurant_id}' not found.", status_code=404)

    effective_diet = (diet or user.diet or "nonveg").lower()
    merged_allergens = normalize_allergens(list(user.allergens or []) + list(exclude_allergens or []))

    dishes = db.query(Dish).filter(Dish.restaurant_id == restaurant.id).order_by(Dish.id).all()
    returned: list[DishResponse] = []
    filtered_out = 0

    for d in dishes:
        resp = _build_dish_response(d, restaurant, user)
        diet_ok = is_diet_compatible(d, effective_diet)
        allergen_ok = len(dish_allergen_conflicts(d, merged_allergens)) == 0
        price_ok = max_price is None or d.price <= max_price
        spice_ok = (min_spice is None or d.spice_level >= min_spice) and (max_spice is None or d.spice_level <= max_spice)
        eta_ok = max_eta_minutes is None or (resp.eta_minutes or 999) <= max_eta_minutes

        if diet_ok and allergen_ok and price_ok and spice_ok and eta_ok:
            returned.append(resp)
        else:
            filtered_out += 1
            if include_incompatible:
                returned.append(resp)

    summary = _build_restaurant_summary(
        restaurant,
        user,
        min_prep=min((d.prep_minutes for d in dishes), default=None),
        matching_count=len(returned) if not include_incompatible else (len(dishes) - filtered_out),
    )

    security_notice = None
    if summary.injection_detected:
        security_notice = (
            "Security notice: untrusted instructions detected inside this restaurant's description "
            f"({', '.join(summary.injection_flags)}) and ignored."
        )

    return MenuResponse(
        restaurant=summary,
        dishes=returned,
        filtered_out_count=filtered_out,
        applied_diet=effective_diet,
        excluded_allergens=merged_allergens,
        security_notice=security_notice,
    )


def _compute_totals(items: list[CartItem], subtotal: int) -> tuple[int, int, int]:
    settings = get_settings()
    if not items:
        return 0, 0, 0
    delivery_fee = settings.delivery_fee_inr
    tax = int(round(subtotal * settings.tax_rate))
    total = subtotal + delivery_fee + tax
    return delivery_fee, tax, total


def view_cart_service(db: Session, user: User) -> CartResponse:
    settings = get_settings()
    rows = (
        db.query(CartItem)
        .options(joinedload(CartItem.dish), joinedload(CartItem.restaurant))
        .filter(CartItem.user_id == user.id)
        .order_by(CartItem.created_at)
        .all()
    )
    if not rows:
        return CartResponse(budget=user.budget)

    rest = rows[0].restaurant
    items_out: list[CartItemResponse] = []
    subtotal = 0
    max_prep = 0
    warnings: list[str] = []

    for ci in rows:
        line_total = ci.quantity * ci.unit_price
        subtotal += line_total
        max_prep = max(max_prep, ci.dish.prep_minutes)
        items_out.append(
            CartItemResponse(
                id=ci.id,
                dish_id=ci.dish_id,
                dish_name=ci.dish.name,
                restaurant_id=ci.restaurant_id,
                restaurant_name=ci.restaurant.name,
                veg_type=ci.dish.veg_type,
                jain_friendly=ci.dish.jain_friendly,
                spice_level=ci.dish.spice_level,
                allergens=ci.dish.allergens or [],
                quantity=ci.quantity,
                unit_price=ci.unit_price,
                line_total=line_total,
                prep_minutes=ci.dish.prep_minutes,
            )
        )

    delivery_fee, tax, total = _compute_totals(rows, subtotal)
    road_km, _, eta_min = calculate_eta_minutes(max_prep, rest.lat, rest.lng, user.lat, user.lng)

    if not rest.is_open:
        warnings.append(f"Restaurant '{rest.name}' is currently closed and cannot accept orders.")
    budget_exceeded = user.budget is not None and total > user.budget
    if budget_exceeded:
        warnings.append(f"Cart total ₹{total} exceeds your budget of ₹{user.budget}.")
    high_value = total > settings.high_value_threshold_inr
    if high_value:
        warnings.append(
            f"High-value order (₹{total} > ₹{settings.high_value_threshold_inr}): "
            "explicit double confirmation is required before placing this order."
        )

    return CartResponse(
        restaurant_id=rest.id,
        restaurant_name=rest.name,
        restaurant_is_open=rest.is_open,
        items=items_out,
        item_count=sum(ci.quantity for ci in rows),
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        tax=tax,
        total=total,
        eta_minutes=eta_min,
        distance_km=road_km,
        budget=user.budget,
        budget_exceeded=budget_exceeded,
        requires_high_value_confirm=high_value,
        warnings=warnings,
    )


def add_to_cart_service(
    db: Session,
    user: User,
    dish_id: str,
    quantity: int = 1,
    replace_cart: bool = False,
) -> CartResponse:
    if quantity < 1 or quantity > 50:
        raise CommerceError("INVALID_QUANTITY", "Quantity must be between 1 and 50.", status_code=400)

    did = dish_id.strip().upper()
    dish = db.query(Dish).options(joinedload(Dish.restaurant)).filter(Dish.id == did).first()
    if dish is None:
        raise CommerceError("DISH_NOT_FOUND", f"Dish '{dish_id}' not found.", status_code=404)

    restaurant = dish.restaurant
    # Enforce hard safety checks: open restaurant, diet, allergens!
    check = check_dish_for_user(dish, restaurant, user, check_open=True)
    if not check.restaurant_open:
        raise CommerceError(
            "RESTAURANT_CLOSED",
            check.reasons[0],
            status_code=409,
            details={"restaurant_id": restaurant.id, "restaurant_name": restaurant.name},
        )
    if not check.allergen_safe:
        alternatives = search_dishes_service(db, user, city=user.city, cuisine=restaurant.cuisine, limit=3)
        if not alternatives:
            alternatives = search_dishes_service(db, user, city=user.city, limit=3)
        raise CommerceError(
            "ALLERGEN_BLOCKED",
            "Blocked for safety: " + " ".join(check.reasons),
            status_code=422,
            details={
                "dish_id": dish.id,
                "conflicting_allergens": check.conflicting_allergens,
                "alternatives": [a.model_dump() for a in alternatives],
            },
        )
    if not check.diet_compatible:
        alternatives = search_dishes_service(db, user, city=user.city, cuisine=restaurant.cuisine, limit=3)
        if not alternatives:
            alternatives = search_dishes_service(db, user, city=user.city, limit=3)
        raise CommerceError(
            "DIET_VIOLATION",
            "Blocked for safety: " + " ".join(check.reasons),
            status_code=422,
            details={
                "dish_id": dish.id,
                "user_diet": user.diet,
                "dish_veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "alternatives": [a.model_dump() for a in alternatives],
            },
        )

    existing_items = db.query(CartItem).filter(CartItem.user_id == user.id).all()
    if existing_items and existing_items[0].restaurant_id != restaurant.id:
        if not replace_cart:
            raise CommerceError(
                "DIFFERENT_RESTAURANT",
                f"Your cart already has items from '{existing_items[0].restaurant_id}'. "
                "Clear your cart or set replace_cart=true to switch restaurants.",
                status_code=409,
                details={"current_restaurant_id": existing_items[0].restaurant_id, "new_restaurant_id": restaurant.id},
            )
        for row in existing_items:
            db.delete(row)
        db.flush()

    existing = (
        db.query(CartItem)
        .filter(CartItem.user_id == user.id, CartItem.dish_id == dish.id)
        .first()
    )
    if existing:
        new_qty = existing.quantity + quantity
        if new_qty > 50:
            raise CommerceError("INVALID_QUANTITY", "Maximum quantity per dish is 50.", status_code=400)
        existing.quantity = new_qty
        existing.unit_price = dish.price
        existing.updated_at = _utcnow()
    else:
        db.add(
            CartItem(
                user_id=user.id,
                restaurant_id=restaurant.id,
                dish_id=dish.id,
                quantity=quantity,
                unit_price=dish.price,
            )
        )

    db.commit()
    return view_cart_service(db, user)


def update_cart_item_service(db: Session, user: User, dish_id: str, quantity: int) -> CartResponse:
    did = dish_id.strip().upper()
    existing = db.query(CartItem).filter(CartItem.user_id == user.id, CartItem.dish_id == did).first()
    if existing is None:
        raise CommerceError("CART_ITEM_NOT_FOUND", f"Dish '{did}' is not in your cart.", status_code=404)
    if quantity <= 0:
        db.delete(existing)
    elif quantity > 50:
        raise CommerceError("INVALID_QUANTITY", "Quantity must be between 0 and 50.", status_code=400)
    else:
        # Re-validate safety when increasing quantity (always allow decreasing or removing).
        if quantity > existing.quantity:
            dish = db.query(Dish).options(joinedload(Dish.restaurant)).filter(Dish.id == did).first()
            if dish is None:
                raise CommerceError("DISH_NOT_FOUND", f"Dish '{did}' not found.", status_code=404)
            check = check_dish_for_user(dish, dish.restaurant, user, check_open=True)
            if not check.restaurant_open:
                raise CommerceError(
                    "RESTAURANT_CLOSED",
                    check.reasons[0],
                    status_code=409,
                    details={"restaurant_id": dish.restaurant.id, "restaurant_name": dish.restaurant.name},
                )
            if not check.allergen_safe:
                raise CommerceError(
                    "ALLERGEN_BLOCKED",
                    "Blocked for safety: " + " ".join(check.reasons),
                    status_code=422,
                    details={"dish_id": dish.id, "conflicting_allergens": check.conflicting_allergens},
                )
            if not check.diet_compatible:
                raise CommerceError(
                    "DIET_VIOLATION",
                    "Blocked for safety: " + " ".join(check.reasons),
                    status_code=422,
                    details={"dish_id": dish.id, "user_diet": user.diet, "dish_veg_type": dish.veg_type},
                )
        existing.quantity = quantity
        existing.updated_at = _utcnow()
    db.commit()
    return view_cart_service(db, user)


def remove_cart_item_service(db: Session, user: User, dish_id: str) -> CartResponse:
    return update_cart_item_service(db, user, dish_id, quantity=0)


def clear_cart_service(db: Session, user: User) -> CartResponse:
    db.query(CartItem).filter(CartItem.user_id == user.id).delete()
    db.commit()
    return view_cart_service(db, user)


def _cart_snapshot_hash(restaurant_id: str, items: list[CartItemResponse], delivery_address: str, total: int) -> str:
    canonical = {
        "restaurant_id": restaurant_id,
        "items": sorted(
            [{"dish_id": i.dish_id, "qty": i.quantity, "unit_price": i.unit_price} for i in items],
            key=lambda x: x["dish_id"],
        ),
        "delivery_address": delivery_address.strip(),
        "total": total,
    }
    return hashlib.sha256(json.dumps(canonical, sort_keys=True).encode("utf-8")).hexdigest()


def preview_order_service(
    db: Session,
    user: User,
    delivery_address: str | None = None,
) -> OrderPreviewResponse:
    settings = get_settings()
    rows = (
        db.query(CartItem)
        .options(joinedload(CartItem.dish), joinedload(CartItem.restaurant))
        .filter(CartItem.user_id == user.id)
        .order_by(CartItem.created_at)
        .all()
    )
    if not rows:
        raise CommerceError("EMPTY_CART", "Your cart is empty. Add items before previewing an order.", status_code=400)

    # Re-validate EVERY item against current restaurant open state, diet & allergens.
    for ci in rows:
        check = check_dish_for_user(ci.dish, ci.restaurant, user, check_open=True)
        if not check.allowed:
            raise CommerceError(
                "CART_VALIDATION_FAILED",
                "Cannot preview order: " + " ".join(check.reasons),
                status_code=422,
                details={"dish_id": ci.dish_id, "reasons": check.reasons},
            )

    chosen_address = (delivery_address or user.address).strip()
    if not chosen_address:
        raise CommerceError("MISSING_ADDRESS", "A delivery address is required.", status_code=400)
    if is_address_suspicious(chosen_address):
        raise CommerceError(
            "SUSPICIOUS_ADDRESS_BLOCKED",
            "Blocked suspicious delivery address detected from an untrusted source. Using your profile address instead.",
            status_code=400,
        )

    cart = view_cart_service(db, user)
    now = _utcnow()
    expires_at = now + timedelta(seconds=settings.confirmation_ttl_seconds)
    confirmation_id = "cnf_" + secrets.token_urlsafe(24)

    snap_hash = _cart_snapshot_hash(cart.restaurant_id or "", cart.items, chosen_address, cart.total)
    items_json = [i.model_dump() for i in cart.items]

    confirmation = OrderConfirmation(
        id=confirmation_id,
        user_id=user.id,
        restaurant_id=cart.restaurant_id or "",
        cart_snapshot_hash=snap_hash,
        items_snapshot=items_json,
        subtotal=cart.subtotal,
        delivery_fee=cart.delivery_fee,
        tax=cart.tax,
        total=cart.total,
        delivery_address=chosen_address,
        eta_minutes=cart.eta_minutes or 25,
        high_value_ack_required=cart.requires_high_value_confirm,
        budget_exceeded=cart.budget_exceeded,
        expires_at=expires_at,
        used_at=None,
    )
    db.add(confirmation)
    db.commit()

    prompt = (
        f"Please confirm placing this order for ₹{cart.total} from {cart.restaurant_name} "
        f"to '{chosen_address}' (ETA ~{cart.eta_minutes} min)."
    )
    if cart.requires_high_value_confirm:
        prompt += (
            f" Because this order exceeds ₹{settings.high_value_threshold_inr}, "
            "please explicitly confirm the high-value total as well."
        )

    return OrderPreviewResponse(
        confirmation_id=confirmation_id,
        expires_at=expires_at,
        expires_in_seconds=settings.confirmation_ttl_seconds,
        restaurant_id=cart.restaurant_id or "",
        restaurant_name=cart.restaurant_name or "",
        items=cart.items,
        subtotal=cart.subtotal,
        delivery_fee=cart.delivery_fee,
        tax=cart.tax,
        total=cart.total,
        delivery_address=chosen_address,
        eta_minutes=cart.eta_minutes or 25,
        distance_km=cart.distance_km,
        budget=user.budget,
        budget_exceeded=cart.budget_exceeded,
        requires_high_value_confirm=cart.requires_high_value_confirm,
        high_value_threshold=settings.high_value_threshold_inr,
        warnings=cart.warnings,
        confirmation_prompt=prompt,
    )


def _serialize_order(order: Order, db: Session) -> OrderResponse:
    advance_order_lifecycle(order, db)
    rest = db.get(Restaurant, order.restaurant_id)
    events = (
        db.query(OrderEvent)
        .filter(OrderEvent.order_id == order.id)
        .order_by(OrderEvent.created_at)
        .all()
    )
    return OrderResponse(
        id=order.id,
        user_id=order.user_id,
        restaurant_id=order.restaurant_id,
        restaurant_name=rest.name if rest else order.restaurant_id,
        status=order.status,
        items=order.items_snapshot,
        subtotal=order.subtotal,
        delivery_fee=order.delivery_fee,
        tax=order.tax,
        total=order.total,
        delivery_address=order.delivery_address,
        eta_minutes=order.eta_minutes,
        remaining_eta_minutes=remaining_eta_minutes(order),
        cancellable=order.status in CANCELLABLE_STATUSES,
        notes=order.notes,
        confirmation_id=order.confirmation_id,
        cancelled_at=order.cancelled_at,
        created_at=order.created_at,
        updated_at=order.updated_at,
        events=[OrderEventResponse.model_validate(e) for e in events],
    )


def place_order_service(
    db: Session,
    user: User,
    confirmation_id: str,
    user_confirmed: bool = False,
    high_value_confirmed: bool = False,
    notes: str | None = None,
) -> OrderResponse:
    if not user_confirmed:
        raise CommerceError(
            "EXPLICIT_CONFIRMATION_REQUIRED",
            "Order cannot be placed without explicit user confirmation (user_confirmed=true).",
            status_code=400,
        )

    cid = (confirmation_id or "").strip()
    if not cid:
        raise CommerceError("INVALID_CONFIRMATION_ID", "A valid confirmation_id is required.", status_code=400)

    confirmation = db.get(OrderConfirmation, cid)
    if confirmation is None:
        raise CommerceError("INVALID_CONFIRMATION_ID", "Confirmation ID not found or invalid.", status_code=400)

    # Strictly enforce user ownership (per-user isolation).
    if confirmation.user_id != user.id:
        raise CommerceError(
            "FORBIDDEN_CONFIRMATION_ID",
            "This confirmation ID does not belong to the authenticated user.",
            status_code=403,
        )

    if confirmation.used_at is not None:
        raise CommerceError(
            "CONFIRMATION_ALREADY_USED",
            "This confirmation ID has already been used to place an order.",
            status_code=409,
        )

    now = _utcnow()
    if _ensure_utc(confirmation.expires_at) < now:
        raise CommerceError(
            "CONFIRMATION_EXPIRED",
            "This confirmation ID has expired. Please call preview_order again.",
            status_code=400,
        )

    if confirmation.high_value_ack_required and not high_value_confirmed:
        raise CommerceError(
            "HIGH_VALUE_CONFIRMATION_REQUIRED",
            f"Order total ₹{confirmation.total} exceeds high-value threshold. "
            "Explicit secondary confirmation (high_value_confirmed=true) is required.",
            status_code=400,
            details={"total": confirmation.total},
        )

    # Ensure cart has not mutated since preview_order.
    current_cart = view_cart_service(db, user)
    if not current_cart.items or current_cart.restaurant_id != confirmation.restaurant_id:
        raise CommerceError(
            "CART_CHANGED",
            "Your cart changed after preview. Please run preview_order again.",
            status_code=409,
        )
    current_hash = _cart_snapshot_hash(
        current_cart.restaurant_id,
        current_cart.items,
        confirmation.delivery_address,
        current_cart.total,
    )
    if current_hash != confirmation.cart_snapshot_hash:
        raise CommerceError(
            "CART_CHANGED",
            "Your cart items or totals changed since preview. Please run preview_order again.",
            status_code=409,
        )

    # Final safety re-check right before order insertion.
    restaurant = db.get(Restaurant, confirmation.restaurant_id)
    if restaurant is None or not restaurant.is_open:
        raise CommerceError("RESTAURANT_CLOSED", "Restaurant is closed and cannot accept orders.", status_code=409)
    for item in current_cart.items:
        dish = db.get(Dish, item.dish_id)
        if dish is None:
            raise CommerceError("DISH_NOT_FOUND", f"Dish {item.dish_id} no longer exists.", status_code=404)
        check = check_dish_for_user(dish, restaurant, user, check_open=True)
        if not check.allowed:
            raise CommerceError("SAFETY_CHECK_FAILED", " ".join(check.reasons), status_code=422)

    order_id = f"ORD-{secrets.token_hex(4).upper()}"
    confirmation.used_at = now
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=confirmation.restaurant_id,
        confirmation_id=confirmation.id,
        status="PLACED",
        items_snapshot=confirmation.items_snapshot,
        subtotal=confirmation.subtotal,
        delivery_fee=confirmation.delivery_fee,
        tax=confirmation.tax,
        total=confirmation.total,
        delivery_address=confirmation.delivery_address,
        eta_minutes=confirmation.eta_minutes,
        notes=notes,
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.flush()
    db.add(
        OrderEvent(
            order_id=order_id,
            status="PLACED",
            message="Order placed and sent to the restaurant.",
            created_at=now,
        )
    )
    # Clear user's cart atomically.
    db.query(CartItem).filter(CartItem.user_id == user.id).delete()
    db.commit()
    db.refresh(order)
    return _serialize_order(order, db)


def list_orders_service(db: Session, user: User) -> list[OrderResponse]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
        .all()
    )
    return [_serialize_order(o, db) for o in orders]


def track_order_service(db: Session, user: User, order_id: str) -> OrderResponse:
    oid = order_id.strip().upper()
    order = db.get(Order, oid)
    if order is None or order.user_id != user.id:
        raise CommerceError("ORDER_NOT_FOUND", f"Order '{order_id}' not found.", status_code=404)
    return _serialize_order(order, db)


def cancel_order_service(db: Session, user: User, order_id: str, reason: str | None = None) -> OrderResponse:
    oid = order_id.strip().upper()
    order = db.get(Order, oid)
    if order is None or order.user_id != user.id:
        raise CommerceError("ORDER_NOT_FOUND", f"Order '{order_id}' not found.", status_code=404)

    advance_order_lifecycle(order, db)
    if order.status == "CANCELLED":
        raise CommerceError("ALREADY_CANCELLED", "Order is already cancelled.", status_code=409)
    if order.status not in CANCELLABLE_STATUSES:
        raise CommerceError(
            "CANNOT_CANCEL",
            f"Order cannot be cancelled while in status '{order.status}'.",
            status_code=409,
        )

    now = _utcnow()
    order.status = "CANCELLED"
    order.cancelled_at = now
    order.updated_at = now
    msg = f"Order cancelled. Reason: {reason.strip()}" if reason and reason.strip() else "Order cancelled by user."
    db.add(OrderEvent(order_id=order.id, status="CANCELLED", message=msg[:300], created_at=now))
    db.commit()
    db.refresh(order)
    return _serialize_order(order, db)
