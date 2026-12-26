"""Read-only dataset, image-map, and theme-registry integrity checks.

Verifies the original competition dataset files and frontend static registries
without modifying any data or application behavior.
"""

from __future__ import annotations

import collections
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IMG_DIR = ROOT / "frontend" / "public" / "images" / "dishes"


def test_restaurants_json_and_csv_integrity():
    rj = json.loads((ROOT / "restaurants.json").read_text(encoding="utf-8"))
    with open(ROOT / "restaurants.csv", encoding="utf-8", newline="") as f:
        rc = list(csv.DictReader(f))

    assert len(rj) == 120
    assert len(rc) == 120

    expected_ids = {f"R{i:03d}" for i in range(1, 121)}
    assert {r["id"] for r in rj} == expected_ids
    assert {r["id"] for r in rc} == expected_ids

    city_counts = collections.Counter(r["city"] for r in rj)
    assert len(city_counts) == 6
    assert all(count == 20 for count in city_counts.values())

    rj_map = {r["id"]: r for r in rj}
    for row in rc:
        src = rj_map[row["id"]]
        assert row["name"] == src["name"]
        assert row["city"] == src["city"]
        assert row["cuisine"] == src["cuisine"]
        assert (row["is_open"].strip().lower() == "true") == bool(src["is_open"])
        assert int(row["price_band"]) == src["price_band"]
        assert round(float(row["rating"]), 3) == round(float(src["rating"]), 3)


def test_dishes_json_and_csv_integrity():
    dj = json.loads((ROOT / "dishes.json").read_text(encoding="utf-8"))
    with open(ROOT / "dishes.csv", encoding="utf-8", newline="") as f:
        dc = list(csv.DictReader(f))

    assert len(dj) == 3000
    assert len(dc) == 3000

    expected_dish_ids = {f"D{i:04d}" for i in range(1, 3001)}
    expected_rest_ids = {f"R{i:03d}" for i in range(1, 121)}
    assert {d["id"] for d in dj} == expected_dish_ids
    assert {d["id"] for d in dc} == expected_dish_ids

    per_rest = collections.Counter(d["restaurant_id"] for d in dj)
    assert set(per_rest.keys()) == expected_rest_ids
    assert all(count == 25 for count in per_rest.values())

    dj_map = {d["id"]: d for d in dj}
    for row in dc:
        src = dj_map[row["id"]]
        csv_allergens = [a.strip() for a in row["allergens"].split(";") if a.strip()]
        assert row["restaurant_id"] == src["restaurant_id"]
        assert row["name"] == src["name"]
        assert row["veg_type"] == src["veg_type"]
        assert (row["jain_friendly"].strip().lower() == "true") == bool(src["jain_friendly"])
        assert int(row["spice_level"]) == src["spice_level"]
        assert int(row["price"]) == src["price"]
        assert int(row["prep_minutes"]) == src["prep_minutes"]
        assert round(float(row["rating"]), 3) == round(float(src["rating"]), 3)
        assert sorted(csv_allergens) == sorted(src["allergens"])


def test_frontend_image_and_theme_registries_integrity():
    dish_img_map = json.loads(
        (ROOT / "frontend" / "src" / "data" / "dishImageMap.json").read_text(encoding="utf-8")
    )
    theme_registry = json.loads(
        (ROOT / "frontend" / "src" / "data" / "restaurantThemeRegistry.json").read_text(encoding="utf-8")
    )

    assert len(dish_img_map) == 3000
    assert set(dish_img_map.keys()) == {f"D{i:04d}" for i in range(1, 3001)}
    for did, path in dish_img_map.items():
        if path is not None:
            assert (IMG_DIR / Path(path).name).is_file(), f"Missing dish image for {did}: {path}"

    assert len(theme_registry) == 120
    assert set(theme_registry.keys()) == {f"R{i:03d}" for i in range(1, 121)}
    triples = {(v["heroFromHex"], v["heroToHex"], v["accentHex"]) for v in theme_registry.values()}
    assert len(triples) == 120
    for rid, theme in theme_registry.items():
        hero = theme.get("heroImage")
        if hero is not None:
            assert (IMG_DIR / Path(hero).name).is_file(), f"Missing hero image for {rid}: {hero}"
