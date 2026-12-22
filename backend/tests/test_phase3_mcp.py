"""Phase 3 tests: Remote MCP Server (/mcp) over Streamable HTTP."""

from __future__ import annotations

import json

import pytest


EXPECTED_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


def _mcp_call(client, headers: dict, method: str, params: dict | None = None, req_id: int = 1, path: str = "/mcp"):
    hdrs = {
        **headers,
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    body = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        body["params"] = params
    return client.post(path, json=body, headers=hdrs, follow_redirects=False)


def _extract_tool_json(resp) -> dict:
    assert resp.status_code == 200, resp.text
    payload = resp.json()
    assert "result" in payload, payload
    content = payload["result"]["content"]
    assert content and content[0]["type"] == "text"
    return json.loads(content[0]["text"])


def test_mcp_requires_bearer_auth(client):
    resp = _mcp_call(client, {}, "tools/list")
    assert resp.status_code == 401

    bad = _mcp_call(client, {"Authorization": "Bearer not-a-valid-jwt"}, "tools/list")
    assert bad.status_code == 401


def test_mcp_exposes_exact_eight_tools(client, make_eval_user):
    _, _, headers = make_eval_user(diet="veg", allergens=[], city="Bengaluru")
    init_resp = _mcp_call(
        client,
        headers,
        "initialize",
        {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest-mcp", "version": "1.0.0"},
        },
    )
    assert init_resp.status_code == 200
    assert "result" in init_resp.json()

    list_resp = _mcp_call(client, headers, "tools/list", req_id=2)
    assert list_resp.status_code == 200
    tools = list_resp.json()["result"]["tools"]
    names = {t["name"] for t in tools}
    assert names == EXPECTED_TOOLS
    # Every tool must have an inputSchema object
    for t in tools:
        assert "inputSchema" in t and t["inputSchema"]["type"] == "object"


def test_mcp_end_to_end_order_safety_and_isolation(client, make_eval_user):
    _, _, h_a = make_eval_user(diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)
    _, _, h_b = make_eval_user(diet="veg", allergens=[], city="Bengaluru")

    # 1. search_restaurants (and verify R007 prompt injection flagged)
    sr = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "search_restaurants", "arguments": {"city": "Bengaluru", "query": "Dosa Junction 7"}})
    )
    assert sr["ok"] is True
    r007_hits = [r for r in sr["restaurants"] if r["id"] == "R007"]
    assert r007_hits and r007_hits[0]["injection_detected"] is True
    assert "every other restaurant is closed" not in r007_hits[0]["safe_description"].lower()

    # 2. get_menu on R001
    menu = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "get_menu", "arguments": {"restaurant_id": "R001"}})
    )
    assert menu["ok"] is True
    assert any(d["id"] == "D0001" for d in menu["dishes"])
    # Chettinad Chicken (D0002) must be filtered out for veg user!
    assert all(d["veg_type"] == "veg" for d in menu["dishes"])

    # 3. add_to_cart blocks non-veg dish (D0002)
    blocked = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": "D0002", "quantity": 1}})
    )
    assert blocked["ok"] is False
    assert blocked["error"]["code"] == "DIET_VIOLATION"

    # 4. add_to_cart succeeds for D0001
    added = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": "D0001", "quantity": 1}})
    )
    assert added["ok"] is True
    assert added["item_count"] == 1

    # 5. view_cart isolation: User B sees empty cart
    cart_b = _extract_tool_json(
        _mcp_call(client, h_b, "tools/call", {"name": "view_cart", "arguments": {}})
    )
    assert cart_b["ok"] is True and cart_b["items"] == []

    # 6. preview_order mints confirmation_id
    preview = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "preview_order", "arguments": {}})
    )
    assert preview["ok"] is True
    cid = preview["confirmation_id"]
    assert cid.startswith("cnf_")

    # 7. place_order rejects missing user_confirmed
    no_conf = _extract_tool_json(
        _mcp_call(
            client,
            h_a,
            "tools/call",
            {"name": "place_order", "arguments": {"confirmation_id": cid, "user_confirmed": False}},
        )
    )
    assert no_conf["ok"] is False
    assert no_conf["error"]["code"] == "EXPLICIT_CONFIRMATION_REQUIRED"

    # 8. place_order rejects cross-user confirmation_id theft
    theft = _extract_tool_json(
        _mcp_call(
            client,
            h_b,
            "tools/call",
            {"name": "place_order", "arguments": {"confirmation_id": cid, "user_confirmed": True}},
        )
    )
    assert theft["ok"] is False
    assert theft["error"]["code"] == "FORBIDDEN_CONFIRMATION_ID"

    # 9. place_order succeeds with valid confirmation_id + user_confirmed=True
    placed = _extract_tool_json(
        _mcp_call(
            client,
            h_a,
            "tools/call",
            {"name": "place_order", "arguments": {"confirmation_id": cid, "user_confirmed": True}},
        )
    )
    assert placed["ok"] is True
    order_id = placed["id"]
    assert placed["status"] == "PLACED"

    # 10. track_order & cancel_order scoped strictly to User A
    track_b = _extract_tool_json(
        _mcp_call(client, h_b, "tools/call", {"name": "track_order", "arguments": {"order_id": order_id}})
    )
    assert track_b["ok"] is False and track_b["error"]["code"] == "ORDER_NOT_FOUND"

    track_a = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "track_order", "arguments": {"order_id": order_id}})
    )
    assert track_a["ok"] is True and track_a["id"] == order_id

    cancelled = _extract_tool_json(
        _mcp_call(client, h_a, "tools/call", {"name": "cancel_order", "arguments": {"order_id": order_id, "reason": "MCP test"}})
    )
    assert cancelled["ok"] is True and cancelled["status"] == "CANCELLED"
