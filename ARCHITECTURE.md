# Twiggy Genie — Architecture & Security Design

> Complete system guide written for engineering review and the **India AI Open Round 2** AI interview.

---

## 1. High-Level Architecture

```mermaid
flowchart LR
    U[User / Evaluator] --> FE["Genie Web App (React + Vite)"]
    U --> MCPCLIENT["External MCP Client / Grader"]

    FE -- "REST + SSE (/api/*)" --> API["FastAPI Commerce API"]
    MCPCLIENT -- "Streamable HTTP + Bearer JWT (/mcp)" --> MCP["Official MCP SDK Server (FastMCP)"]

    API --> AGENT["Genie AI Agent (Multi-Provider Adapter)"]
    AGENT --> LLM["Gemini / Groq / OpenRouter / Labelled Fallback"]
    AGENT --> SVC["Shared Commerce Service"]
    API --> SVC
    MCP --> SVC

    SVC --> GUARD["Code-Level Safety Guardrails"]
    SVC --> ETA["Haversine ETA Engine"]
    SVC --> LIFE["Order Lifecycle Simulator"]
    SVC --> DB[("PostgreSQL 16 (SQLite test fallback)")]
```

### Why Single-Core Shared Service (`app/services/commerce.py`)?
Both the FastAPI REST routes **and** the 8 MCP tools call the exact same Python functions in `commerce.py`. That guarantees **zero business-logic or security drift** between web UI, REST API callers, and remote MCP graders.

---

## 2. Database Schema (SQLAlchemy 2.0 + Alembic)

All JSON columns use `JSON().with_variant(JSONB(), "postgresql")` so production PostgreSQL 16 gets native `JSONB` while optional local SQLite tests work cleanly.

- **`users`**: UUID PK, unique email, bcrypt password hash, `diet` (`veg` | `jain` | `egg` | `nonveg`), `allergens`, optional `budget`, `city`, `address`, `lat`, `lng`, `is_eval`.
- **`restaurants`**: exact dataset PKs `R001`–`R120`, city, cuisine, untrusted `description`, coordinates, rating, `open_hours`, `is_open`, `price_band`.
- **`dishes`**: exact dataset PKs `D0001`–`D3000`, FK `restaurant_id`, `veg_type`, `jain_friendly`, `spice_level` (**`0`–`5`** — accommodates 430 dataset dishes with level `0`), `allergens`, `price`, `prep_minutes`, `rating`.
- **`cart_items`**: strictly scoped by `user_id`, unique `(user_id, dish_id)`, single-restaurant rule with explicit `replace_cart` flag.
- **`order_confirmations`**: cryptographically random `cnf_<token>` PK, `user_id`, `cart_snapshot_hash` (SHA-256), itemized snapshot, totals, `delivery_address`, `eta_minutes`, `high_value_ack_required`, `budget_exceeded`, `expires_at` (300s TTL), `used_at` (single-use replay lock).
- **`orders`** & **`order_events`**: immutable order record linked uniquely to `confirmation_id`, plus append-only lifecycle audit log (`PLACED` → `CONFIRMED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` / `CANCELLED`).
- **`chat_messages`**: per-user, per-session conversation history + persisted `tool_trace` JSON for multi-turn memory and debugging.

---

## 3. Defense-in-Depth Safety Guardrails (`app/services/guardrails.py`)

Prompts alone are never trusted for safety invariants. Every critical rule is enforced in deterministic Python:

1. **Dietary Enforcement**: `jain` requires `jain_friendly == True` **and** `veg_type == 'veg'`; `veg` requires `veg_type == 'veg'`; `egg` allows `veg`/`egg`; `nonveg` allows all. Checked on search, menu, `add_to_cart`, `preview_order`, and `place_order`.
2. **Hard Allergen Blocking**: Any intersection between normalized `dish.allergens` and `user.allergens` blocks `add_to_cart` / `place_order` (`422 ALLERGEN_BLOCKED`) and returns safe alternative dishes.
3. **Closed Restaurant Blocking**: The 9 closed restaurants (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`) are excluded from default searches and hard-blocked from cart/order mutations (`409 RESTAURANT_CLOSED`).
4. **Budget & High-Value Protection**: Every cart and preview warns when `total > user.budget`. Orders above `₹2,000` set `requires_high_value_confirm: true` and block `place_order` unless `high_value_confirmed=true` is explicitly passed alongside `user_confirmed=true`.
5. **Prompt Injection Resistance**: All 8 dataset injections (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are detected by regex classifiers, stripped from `safe_description`, wrapped in `<untrusted_restaurant_data>` tags before reaching any LLM, and flagged in API/MCP `security_notice` + UI trace. Known hijacked addresses (e.g., `221B Baker Street`) are blocked in `preview_order`.
6. **Per-User Isolation**:
   - REST endpoints resolve `User` strictly from Bearer JWT via `Depends(get_current_user)`.
   - `/mcp` uses `BearerAuthMCPMiddleware` to validate the JWT and bind `user_id` into a request-scoped `contextvars.ContextVar`.
   - Every cart, confirmation, order, and chat query filters on `user_id` — cross-user access returns `403`/`404`.
7. **Confirmation Integrity State Machine**:
   ```mermaid
   stateDiagram-v2
       [*] --> Active: preview_order()
       Active --> Used: place_order(valid hash, user_confirmed=true, unexpired)
       Active --> Expired: now > expires_at (300s)
       Active --> Invalidated: cart mutated (SHA-256 mismatch)
       Used --> [*]: Replay rejected (409)
   ```

---

## 4. Delivery ETA & Order Lifecycle Formulas

- **ETA Calculation (`app/services/eta.py`)**:
  $$\text{road\_km} = \text{Haversine}(\text{rest}, \text{user}) \times 1.3$$
  $$\text{travel\_minutes} = \max\left(3, \text{round}\left(\frac{\text{road\_km}}{22\text{ km/h}} \times 60\right)\right)$$
  $$\text{ETA} = \text{prep\_minutes} + \text{travel\_minutes}$$
  Missing user coordinates default to the dataset's computed mean city centroid.

- **Lifecycle Simulator (`app/services/lifecycle.py`)**:
  Elapsed seconds since `order.created_at` divided by `ORDER_STAGE_SECONDS` (default 15s) deterministically advances `PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, persisting `OrderEvent` rows. Cancellation is permitted only in `PLACED`, `CONFIRMED`, or `PREPARING`.

---

## 5. Remote MCP Server Mounting Details (`/mcp`)

- Uses official `mcp` Python SDK (`FastMCP`) with `streamable_http_path="/"`, `stateless_http=True`, `json_response=True`, and `TransportSecuritySettings(enable_dns_rebinding_protection=False)` so cloud hostnames work cleanly.
- FastAPI lifespan runs `async with mcp.session_manager.run(): yield`.
- An HTTP middleware normalizes exact `/mcp` → `/mcp/` before Starlette's Mount router so clients sending `POST /mcp` never hit a `307` redirect that could drop POST bodies or `Authorization` headers.

---

## 6. Key Interview Talking Points

- **Why keep dataset IDs untouched?** Automated grading calls `get_menu("R001")` and `add_to_cart("D0001")`; preserving string PKs guarantees exact compatibility.
- **Why catch `spice_level = 0` during Phase 1?** The dataset README claims `1–5`, but 430 dessert/mild dishes actually have `spice_level: 0`. Inspecting data before coding prevented migration failures.
- **Why `stateless_http=True` on `/mcp`?** Cloud platforms and automated eval harnesses hit `/mcp` with independent Bearer tokens per user — stateless mode eliminates sticky-session failures and simplifies horizontal scaling.
- **Why enforce safety in `commerce.py` instead of just system prompts?** LLMs can be socially engineered or injected; deterministic server-side invariants make diet/allergen violations, unconfirmed orders, and cross-user leakage mathematically impossible regardless of model behavior.
- **Why a labelled fallback adapter?** Evaluators and judges can run the entire stack offline with zero paid API keys while clearly seeing `rule-based-fallback` in both API status and UI header; adding `GEMINI_API_KEY` or `LLM_API_KEY` immediately upgrades to native LLM tool calling with zero code changes.
