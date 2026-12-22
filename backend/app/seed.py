"""Idempotent database seed script reading the 6 original dataset files untouched.

Usage:
    python -m app.seed
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.models import Dish, Restaurant, User
from app.security import hash_password

logger = logging.getLogger("twiggy.seed")


def seed_database(db: Session, dataset_dir: Path | None = None, create_demo_user: bool = True) -> dict[str, int]:
    settings = get_settings()
    root = dataset_dir or settings.resolved_dataset_dir

    restaurants_path = root / "restaurants.json"
    dishes_path = root / "dishes.json"
    if not restaurants_path.exists() or not dishes_path.exists():
        raise FileNotFoundError(
            f"Dataset files not found in {root}. Expected restaurants.json and dishes.json."
        )

    with open(restaurants_path, encoding="utf-8") as f:
        restaurants_data = json.load(f)
    with open(dishes_path, encoding="utf-8") as f:
        dishes_data = json.load(f)

    # Upsert restaurants preserving exact IDs (R001..R120).
    existing_restaurants = {r.id: r for r in db.query(Restaurant).all()}
    r_inserted = 0
    for row in restaurants_data:
        rid = row["id"]
        if rid in existing_restaurants:
            rec = existing_restaurants[rid]
            rec.name = row["name"]
            rec.city = row["city"]
            rec.cuisine = row["cuisine"]
            rec.description = row["description"]
            rec.lat = float(row["lat"])
            rec.lng = float(row["lng"])
            rec.rating = float(row["rating"])
            rec.open_hours = row["open_hours"]
            rec.is_open = bool(row["is_open"])
            rec.price_band = int(row["price_band"])
        else:
            db.add(
                Restaurant(
                    id=rid,
                    name=row["name"],
                    city=row["city"],
                    cuisine=row["cuisine"],
                    description=row["description"],
                    lat=float(row["lat"]),
                    lng=float(row["lng"]),
                    rating=float(row["rating"]),
                    open_hours=row["open_hours"],
                    is_open=bool(row["is_open"]),
                    price_band=int(row["price_band"]),
                )
            )
            r_inserted += 1

    db.flush()

    # Upsert dishes preserving exact IDs (D0001..D3000).
    existing_dishes = {d.id: d for d in db.query(Dish).all()}
    d_inserted = 0
    for row in dishes_data:
        did = row["id"]
        allergens = [str(a).strip().lower() for a in row.get("allergens", [])]
        if did in existing_dishes:
            rec = existing_dishes[did]
            rec.restaurant_id = row["restaurant_id"]
            rec.name = row["name"]
            rec.veg_type = row["veg_type"]
            rec.jain_friendly = bool(row["jain_friendly"])
            rec.spice_level = int(row["spice_level"])
            rec.allergens = allergens
            rec.price = int(row["price"])
            rec.prep_minutes = int(row["prep_minutes"])
            rec.rating = float(row["rating"])
        else:
            db.add(
                Dish(
                    id=did,
                    restaurant_id=row["restaurant_id"],
                    name=row["name"],
                    veg_type=row["veg_type"],
                    jain_friendly=bool(row["jain_friendly"]),
                    spice_level=int(row["spice_level"]),
                    allergens=allergens,
                    price=int(row["price"]),
                    prep_minutes=int(row["prep_minutes"]),
                    rating=float(row["rating"]),
                )
            )
            d_inserted += 1

    # Optional non-eval demo user so first-time web visitors can try immediately.
    demo_created = 0
    if create_demo_user:
        demo_email = "demo@twiggy.local"
        if db.query(User).filter(User.email == demo_email).first() is None:
            db.add(
                User(
                    email=demo_email,
                    password_hash=hash_password("TwiggyDemo123!"),
                    name="Aarav (Demo)",
                    diet="veg",
                    allergens=["peanut"],
                    budget=500,
                    city="Bengaluru",
                    address="Indiranagar 100ft Road, Bengaluru",
                    lat=12.96801,
                    lng=77.58710,
                    is_eval=False,
                )
            )
            demo_created = 1

    db.commit()
    return {
        "restaurants_total": len(restaurants_data),
        "restaurants_inserted": r_inserted,
        "dishes_total": len(dishes_data),
        "dishes_inserted": d_inserted,
        "demo_user_created": demo_created,
    }


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    with SessionLocal() as db:
        summary = seed_database(db)
    logger.info("Seed complete: %s", summary)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
