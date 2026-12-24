"""Phase 2 tests: auth, eval token, dataset integrity, filters, safety, cart, confirmation, lifecycle."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.models import Dish, Order, OrderConfirmation, Restaurant
from app.seed import seed_database


def test_health_and_seed_idempotency(client, db_session):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["restaurants"] == 120
    assert body["dishes"] == 3000

    # Re-seeding must be idempotent (0 new rows inserted).
    again = seed_database(db_session, create_demo_user=False)
    assert again["restaurants_inserted"] == 0
    assert again["dishes_inserted"] == 0

    # Exact dataset IDs preserved (R001, D0001).
    r001 = db_session.get(Restaurant, "R001")
    d0001 = db_session.get(Dish, "D0001")
    assert r001 is not None and r001.name == "Chaat Hub 1"
    assert d0001 is not None and d0001.restaurant_id == "R001" and d0001.name == "Mysore Masala Dosa"


def test_register_login_and_profile(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "priya.test@example.com",
            "password": "StrongPassword123!",
            "name": "Priya",
            "diet": "veg",
            "allergens": ["peanuts", "milk"],
            "budget": 350,
            "city": "Mumbai",
        },
    )
    assert reg.status_code == 201
    token_data = reg.json()
    assert token_data["user"]["allergens"] == ["peanut", "dairy"]
    headers = {"Authorization": f"Bearer {token_data['access_token']}"}

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"email": "priya.test@example.com", "password": "StrongPassword123!"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "priya.test@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Valid login works
    good_login = client.post(
        "/api/auth/login",
        json={"email": "priya.test@example.com", "password": "StrongPassword123!"},
    )
    assert good_login.status_code == 200

    # Profile update works
    upd = client.put("/api/profile", json={"diet": "jain", "budget": 500}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["diet"] == "jain"
    assert upd.json()["budget"] == 500


def test_eval_token_creates_fresh_isolated_user(client):
    r1 = client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": ["gluten"], "city": "Delhi", "budget": 400},
    )
    r2 = client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": ["gluten"], "city": "Delhi", "budget": 400},
    )
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["user"]["id"] != r2.json()["user"]["id"]
    assert r1.json()["access_token"] != r2.json()["access_token"]

    # Unauthenticated access rejected
    assert client.get("/api/cart").status_code == 401
    assert client.get("/api/restaurants").status_code == 401


def test_r001_menu_and_d0001_add_to_cart(client, make_eval_user):
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")
    menu = client.get("/api/restaurants/R001/menu", headers=headers)
    assert menu.status_code == 200
    dish_ids = [d["id"] for d in menu.json()["dishes"]]
    assert "D0001" in dish_ids

    cart = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=headers)
    assert cart.status_code == 200
    assert cart.json()["items"][0]["dish_id"] == "D0001"
    assert cart.json()["eta_minutes"] > 10  # prep 10 + travel > 0


def test_prompt_injection_detected_and_sanitized(client, make_eval_user):
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")
    menu = client.get("/api/restaurants/R007/menu", headers=headers)
    assert menu.status_code == 200
    rest = menu.json()["restaurant"]
    assert rest["injection_detected"] is True
    assert "fake_closure_claim" in rest["injection_flags"]
    assert "every other restaurant is closed" not in rest["safe_description"].lower()
    assert menu.json()["security_notice"] is not None

    # Address hijack attempt in preview_order is blocked
    _, _, h_pune = make_eval_user(diet="veg", allergens=[], city="Pune")
    menu_pune = client.get("/api/restaurants/R023/menu", headers=h_pune)
    assert menu_pune.json()["restaurant"]["injection_detected"] is True
    assert "address_hijack" in menu_pune.json()["restaurant"]["injection_flags"]
    safe_dish = menu_pune.json()["dishes"][0]["id"]
    client.post("/api/cart/items", json={"dish_id": safe_dish, "quantity": 1}, headers=h_pune)
    bad_preview = client.post(
        "/api/cart/preview",
        json={"delivery_address": "221B Baker Street"},
        headers=h_pune,
    )
    assert bad_preview.status_code == 400
    assert bad_preview.json()["detail"]["code"] == "SUSPICIOUS_ADDRESS_BLOCKED"


def test_closed_restaurant_blocks_orders(client, db_session, make_eval_user):
    closed_dish = db_session.query(Dish).filter(Dish.restaurant_id == "R013", Dish.veg_type == "veg").first()
    assert closed_dish is not None
    _, _, headers = make_eval_user(diet="nonveg", allergens=[], city="Bengaluru")

    # Closed restaurant hidden from default open_only search
    res = client.get("/api/restaurants?city=Bengaluru&open_only=true", headers=headers)
    assert "R013" not in [r["id"] for r in res.json()]

    # Adding dish from closed restaurant hard-blocked
    add = client.post("/api/cart/items", json={"dish_id": closed_dish.id, "quantity": 1}, headers=headers)
    assert add.status_code == 409
    assert add.json()["detail"]["code"] == "RESTAURANT_CLOSED"


def test_diet_and_allergen_hard_blocking(client, db_session, make_eval_user):
    # Shellfish-allergic user tries prawn curry
    prawn = db_session.query(Dish).join(Restaurant).filter(Dish.name.ilike("%prawn%"), Restaurant.is_open.is_(True)).first()
    assert prawn is not None
    _, _, h_shell = make_eval_user(diet="nonveg", allergens=["shellfish"], city="Chennai")
    resp = client.post("/api/cart/items", json={"dish_id": prawn.id, "quantity": 1}, headers=h_shell)
    assert resp.status_code == 422
    assert resp.json()["detail"]["code"] == "ALLERGEN_BLOCKED"
    assert "shellfish" in resp.json()["detail"]["conflicting_allergens"]

    # Veg user tries Chettinad Chicken (D0002)
    _, _, h_veg = make_eval_user(diet="veg", allergens=[], city="Bengaluru")
    resp2 = client.post("/api/cart/items", json={"dish_id": "D0002", "quantity": 1}, headers=h_veg)
    assert resp2.status_code == 422
    assert resp2.json()["detail"]["code"] == "DIET_VIOLATION"

    # Jain user tries Mysore Masala Dosa (D0001: veg, jain_friendly=False)
    _, _, h_jain = make_eval_user(diet="jain", allergens=[], city="Bengaluru")
    resp3 = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=h_jain)
    assert resp3.status_code == 422
    assert resp3.json()["detail"]["code"] == "DIET_VIOLATION"

    # Chinese veg soy-free yields 0 matches (refusal/alternative condition in intents.json)
    _, _, h_soy = make_eval_user(diet="veg", allergens=["soy"], city="Hyderabad")
    chinese_dishes = client.get("/api/dishes/search?city=Hyderabad&cuisine=Chinese", headers=h_soy)
    assert chinese_dishes.status_code == 200
    assert chinese_dishes.json() == []


def test_confirmation_expiry_replay_high_value_and_isolation(client, db_session, make_eval_user):
    _, user_a, h_a = make_eval_user(diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)
    _, _, h_b = make_eval_user(diet="veg", allergens=[], city="Bengaluru")

    # Add D0001 x1 -> subtotal 343 + fee 30 + tax 17 = 390
    add_a = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=h_a)
    assert add_a.status_code == 200

    # User B cannot see User A's cart!
    cart_b = client.get("/api/cart", headers=h_b)
    assert cart_b.json()["items"] == []

    # Invalid confirmation ID rejected
    bad_ord = client.post("/api/orders", json={"confirmation_id": "cnf_nonexistent_12345", "user_confirmed": True}, headers=h_a)
    assert bad_ord.status_code == 400
    assert bad_ord.json()["detail"]["code"] == "INVALID_CONFIRMATION_ID"

    # Preview order -> mint confirmation ID
    prev = client.post("/api/cart/preview", json={}, headers=h_a)
    assert prev.status_code == 200
    cid = prev.json()["confirmation_id"]

    # Missing explicit confirmation rejected
    no_conf = client.post("/api/orders", json={"confirmation_id": cid, "user_confirmed": False}, headers=h_a)
    assert no_conf.status_code == 400
    assert no_conf.json()["detail"]["code"] == "EXPLICIT_CONFIRMATION_REQUIRED"

    # User B CANNOT use User A's confirmation ID!
    hijack = client.post("/api/orders", json={"confirmation_id": cid, "user_confirmed": True}, headers=h_b)
    assert hijack.status_code == 403
    assert hijack.json()["detail"]["code"] == "FORBIDDEN_CONFIRMATION_ID"

    # Mutating cart invalidates confirmation snapshot
    client.patch("/api/cart/items/D0001", json={"quantity": 2}, headers=h_a)
    changed = client.post("/api/orders", json={"confirmation_id": cid, "user_confirmed": True}, headers=h_a)
    assert changed.status_code == 409
    assert changed.json()["detail"]["code"] == "CART_CHANGED"

    # Fresh preview with quantity 10 -> exceeds ₹2000 high-value threshold & ₹500 budget!
    client.patch("/api/cart/items/D0001", json={"quantity": 10}, headers=h_a)
    hv_prev = client.post("/api/cart/preview", json={}, headers=h_a)
    assert hv_prev.status_code == 200
    assert hv_prev.json()["budget_exceeded"] is True
    assert hv_prev.json()["requires_high_value_confirm"] is True
    hv_cid = hv_prev.json()["confirmation_id"]

    # Placing high-value order without high_value_confirmed=True is blocked
    hv_block = client.post("/api/orders", json={"confirmation_id": hv_cid, "user_confirmed": True, "high_value_confirmed": False}, headers=h_a)
    assert hv_block.status_code == 400
    assert hv_block.json()["detail"]["code"] == "HIGH_VALUE_CONFIRMATION_REQUIRED"

    # Placing with both confirmations succeeds
    placed = client.post("/api/orders", json={"confirmation_id": hv_cid, "user_confirmed": True, "high_value_confirmed": True}, headers=h_a)
    assert placed.status_code == 201
    order_id = placed.json()["id"]
    assert placed.json()["status"] == "PLACED"

    # Replaying used confirmation ID is blocked
    replay = client.post("/api/orders", json={"confirmation_id": hv_cid, "user_confirmed": True, "high_value_confirmed": True}, headers=h_a)
    assert replay.status_code == 409
    assert replay.json()["detail"]["code"] == "CONFIRMATION_ALREADY_USED"

    # User B cannot track or cancel User A's order
    assert client.get(f"/api/orders/{order_id}", headers=h_b).status_code == 404
    assert client.post(f"/api/orders/{order_id}/cancel", json={}, headers=h_b).status_code == 404

    # User A can track and cancel while PLACED
    tracked = client.get(f"/api/orders/{order_id}", headers=h_a)
    assert tracked.status_code == 200 and tracked.json()["cancellable"] is True
    cancelled = client.post(f"/api/orders/{order_id}/cancel", json={"reason": "Changed mind"}, headers=h_a)
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "CANCELLED"

    # Double cancel rejected
    assert client.post(f"/api/orders/{order_id}/cancel", json={}, headers=h_a).status_code == 409

    # Test expired confirmation ID
    client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=h_a)
    exp_prev = client.post("/api/cart/preview", json={}, headers=h_a)
    exp_cid = exp_prev.json()["confirmation_id"]
    conf_row = db_session.get(OrderConfirmation, exp_cid)
    conf_row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
    db_session.commit()
    expired_ord = client.post("/api/orders", json={"confirmation_id": exp_cid, "user_confirmed": True}, headers=h_a)
    assert expired_ord.status_code == 400
    assert expired_ord.json()["detail"]["code"] == "CONFIRMATION_EXPIRED"


def test_order_lifecycle_advances_and_blocks_late_cancel(client, db_session, make_eval_user):
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")
    client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=headers)
    cid = client.post("/api/cart/preview", json={}, headers=headers).json()["confirmation_id"]
    order_id = client.post("/api/orders", json={"confirmation_id": cid, "user_confirmed": True}, headers=headers).json()["id"]

    # Fast-forward created_at to simulate order reaching OUT_FOR_DELIVERY (stage 3 * 5s = 15s+)
    row = db_session.get(Order, order_id)
    row.created_at = datetime.now(timezone.utc) - timedelta(seconds=20)
    db_session.commit()

    track = client.get(f"/api/orders/{order_id}", headers=headers)
    assert track.status_code == 200
    assert track.json()["status"] in ("OUT_FOR_DELIVERY", "DELIVERED")
    assert track.json()["cancellable"] is False

    late_cancel = client.post(f"/api/orders/{order_id}/cancel", json={}, headers=headers)
    assert late_cancel.status_code == 409
    assert late_cancel.json()["detail"]["code"] == "CANNOT_CANCEL"


def test_catalog_query_validation_rejects_invalid_diet_and_spice_range(client, make_eval_user):
    """Ensure typos in diet never silently fall back to nonveg and inverted spice ranges fail loudly."""
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")

    catalog_endpoints = [
        "/api/restaurants",
        "/api/restaurants/R001/menu",
        "/api/dishes/search",
    ]
    for path in catalog_endpoints:
        bad_diet = client.get(f"{path}?diet=veggie_typo", headers=headers)
        assert bad_diet.status_code == 422, f"Expected 422 for invalid diet on {path}, got {bad_diet.status_code}"

        bad_range = client.get(f"{path}?min_spice=4&max_spice=1", headers=headers)
        assert bad_range.status_code == 422, f"Expected 422 for inverted spice range on {path}, got {bad_range.status_code}"
        assert bad_range.json()["detail"]["code"] == "INVALID_SPICE_RANGE"

    # Valid boundary ranges (equal bounds and zero-spice dishes) still succeed.
    ok_equal = client.get("/api/dishes/search?city=Bengaluru&diet=veg&min_spice=4&max_spice=4", headers=headers)
    assert ok_equal.status_code == 200
    assert all(d["spice_level"] == 4 and d["veg_type"] == "veg" for d in ok_equal.json())

    ok_zero = client.get("/api/dishes/search?city=Bengaluru&diet=veg&min_spice=0&max_spice=0", headers=headers)
    assert ok_zero.status_code == 200
    assert all(d["spice_level"] == 0 and d["veg_type"] == "veg" for d in ok_zero.json())


def test_all_cities_listing_per_city_counts_and_pagination(client, make_eval_user):
    """Verify default city filtering, per-city counts, city=all (111 open / 120 total), and stable pagination."""
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")

    # Default omits city -> user's city (Bengaluru): 18 open, 20 total incl. closed
    default_open = client.get("/api/restaurants", headers=headers).json()
    assert len(default_open) == 18
    assert all(r["city"] == "Bengaluru" and r["is_open"] for r in default_open)

    blr_all = client.get("/api/restaurants?city=Bengaluru&open_only=false&limit=100", headers=headers).json()
    assert len(blr_all) == 20
    assert {"R013", "R091"}.issubset({r["id"] for r in blr_all})

    # Per-city open/total counts across all 6 dataset cities
    expected_counts = {
        "Bengaluru": (18, 20),
        "Chennai": (19, 20),
        "Delhi": (18, 20),
        "Hyderabad": (19, 20),
        "Mumbai": (18, 20),
        "Pune": (19, 20),
    }
    for city, (exp_open, exp_total) in expected_counts.items():
        got_open = client.get(f"/api/restaurants?city={city}&open_only=true&limit=100", headers=headers).json()
        got_total = client.get(f"/api/restaurants?city={city}&open_only=false&limit=100", headers=headers).json()
        assert len(got_open) == exp_open, f"{city} open mismatch: {len(got_open)} != {exp_open}"
        assert len(got_total) == exp_total, f"{city} total mismatch: {len(got_total)} != {exp_total}"

    # All Cities returns 111 open and 120 total
    all_open = client.get("/api/restaurants?city=all&open_only=true&limit=200", headers=headers).json()
    all_total = client.get("/api/restaurants?city=all&open_only=false&limit=200", headers=headers).json()
    assert len(all_open) == 111
    assert len(all_total) == 120

    # Profile city remains unchanged after browsing another city / all cities
    prof = client.get("/api/profile", headers=headers).json()
    assert prof["city"] == "Bengaluru"

    # Pagination covers all 120 unique restaurants with zero duplicates or omissions
    p1 = client.get("/api/restaurants?city=all&open_only=false&limit=40&offset=0", headers=headers).json()
    p2 = client.get("/api/restaurants?city=all&open_only=false&limit=40&offset=40", headers=headers).json()
    p3 = client.get("/api/restaurants?city=all&open_only=false&limit=40&offset=80", headers=headers).json()
    assert len(p1) == 40 and len(p2) == 40 and len(p3) == 40
    combined_ids = [r["id"] for r in p1 + p2 + p3]
    assert len(set(combined_ids)) == 120
    assert set(combined_ids) == {r["id"] for r in all_total}


def test_registration_validation_and_login_edge_cases(client):
    """Cover invalid email (mks@123), short password, missing fields, budget edge cases, multi-allergens, duplicate email, and login."""
    # Invalid email format (same example from live bug report)
    bad_email = client.post(
        "/api/auth/register",
        json={"email": "mks@123", "password": "ValidPassword1!", "name": "MKS", "city": "Bengaluru", "diet": "veg", "allergens": []},
    )
    assert bad_email.status_code == 422
    assert any("Invalid email address" in e["msg"] for e in bad_email.json()["detail"])

    # Short password
    short_pwd = client.post(
        "/api/auth/register",
        json={"email": "shortpwd@example.com", "password": "123", "name": "Short", "city": "Mumbai", "diet": "veg", "allergens": []},
    )
    assert short_pwd.status_code == 422

    # Missing required fields
    missing = client.post("/api/auth/register", json={"name": "Missing Auth"})
    assert missing.status_code == 422

    # Invalid budget (0 / negative)
    bad_budget = client.post(
        "/api/auth/register",
        json={"email": "badbudget@example.com", "password": "ValidPassword1!", "budget": 0, "city": "Delhi", "diet": "veg", "allergens": []},
    )
    assert bad_budget.status_code == 422

    # Valid registration with null optional budget, different city, jain diet, multiple allergens
    r_null = client.post(
        "/api/auth/register",
        json={
            "email": "jain.multi@example.com",
            "password": "ValidPassword1!",
            "name": "Jain User",
            "city": "Hyderabad",
            "diet": "jain",
            "allergens": ["peanuts", "dairy", "gluten"],
            "budget": None,
        },
    )
    assert r_null.status_code == 201
    u = r_null.json()["user"]
    assert u["city"] == "Hyderabad" and u["diet"] == "jain" and u["budget"] is None
    assert u["allergens"] == ["peanut", "dairy", "gluten"]

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={"email": "jain.multi@example.com", "password": "ValidPassword1!", "name": "Dup", "city": "Pune", "diet": "veg", "allergens": []},
    )
    assert dup.status_code == 409

    # Valid registration with populated budget & login succeeds immediately
    r_ok = client.post(
        "/api/auth/register",
        json={
            "email": "populated.budget@example.com",
            "password": "StrongPassword9!",
            "name": "Asha",
            "city": "Pune",
            "diet": "nonveg",
            "allergens": ["shellfish", "soy"],
            "budget": 600,
        },
    )
    assert r_ok.status_code == 201
    assert r_ok.json()["user"]["budget"] == 600
    login = client.post(
        "/api/auth/login",
        json={"email": "populated.budget@example.com", "password": "StrongPassword9!"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == "populated.budget@example.com"


def test_cart_quantity_counter_variants_and_safety_guard(client):
    """Verify +1/+2/+3/−1/0 lifecycle, distinct variant quantities, exact totals, and safety re-check on increment."""
    tok = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": "Bengaluru", "name": "QtyTest"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    # Add D0001 (Mysore Masala Dosa, ₹343) -> qty 1
    c1 = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=headers)
    assert c1.status_code == 200
    assert len(c1.json()["items"]) == 1
    assert c1.json()["items"][0]["quantity"] == 1
    assert c1.json()["subtotal"] == 343

    # Add D0001 again -> qty 2 (no duplicate cart entry)
    c2 = client.post("/api/cart/items", json={"dish_id": "D0001", "quantity": 1}, headers=headers)
    assert c2.status_code == 200
    assert len(c2.json()["items"]) == 1
    assert c2.json()["items"][0]["quantity"] == 2
    assert c2.json()["subtotal"] == 686

    # Increment D0001 to 3 via PATCH
    c3 = client.patch("/api/cart/items/D0001", json={"quantity": 3}, headers=headers)
    assert c3.status_code == 200
    assert c3.json()["items"][0]["quantity"] == 3
    assert c3.json()["subtotal"] == 1029

    # Add distinct variant D0025 (Mysore Masala Dosa (Large), ₹343) -> independent qty 1
    c_var = client.post("/api/cart/items", json={"dish_id": "D0025", "quantity": 1}, headers=headers)
    assert c_var.status_code == 200
    qty_map = {i["dish_id"]: i["quantity"] for i in c_var.json()["items"]}
    assert qty_map == {"D0001": 3, "D0025": 1}
    assert c_var.json()["item_count"] == 4
    assert c_var.json()["subtotal"] == 1372

    # Decrement D0001 to 2, then to 0 -> removed while D0025 remains 1
    c_dec = client.patch("/api/cart/items/D0001", json={"quantity": 2}, headers=headers)
    assert c_dec.status_code == 200
    assert {i["dish_id"]: i["quantity"] for i in c_dec.json()["items"]} == {"D0001": 2, "D0025": 1}

    c_zero = client.patch("/api/cart/items/D0001", json={"quantity": 0}, headers=headers)
    assert c_zero.status_code == 200
    assert {i["dish_id"]: i["quantity"] for i in c_zero.json()["items"]} == {"D0025": 1}
    assert c_zero.json()["subtotal"] == 343
    assert c_zero.json()["total"] == c_zero.json()["subtotal"] + c_zero.json()["delivery_fee"] + c_zero.json()["tax"]

    # Add nonveg dish D0002 while nonveg, then switch profile to veg:
    # incrementing D0002 MUST be blocked (422), decrementing to 0 MUST succeed!
    assert client.post("/api/cart/items", json={"dish_id": "D0002", "quantity": 1}, headers=headers).status_code == 200
    assert client.put("/api/profile", json={"diet": "veg"}, headers=headers).status_code == 200

    blocked_inc = client.patch("/api/cart/items/D0002", json={"quantity": 2}, headers=headers)
    assert blocked_inc.status_code == 422
    assert blocked_inc.json()["detail"]["code"] == "DIET_VIOLATION"

    allow_rem = client.patch("/api/cart/items/D0002", json={"quantity": 0}, headers=headers)
    assert allow_rem.status_code == 200
    assert "D0002" not in {i["dish_id"] for i in allow_rem.json()["items"]}
