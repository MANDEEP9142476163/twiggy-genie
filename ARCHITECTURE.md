# Twiggy Genie — Architecture & Security Design

> Complete system guide for engineering review and the **India AI Open Round 2** AI interview.

---

## 1. System Architecture

```mermaid
flowchart LR
    U["User / Evaluator"] --> FE["Genie Web App (React 19 + Vite 6)"]
    U --> MCPCLIENT["External MCP Client / Grader"]

    FE -- "HTTPS REST + SSE (/api/*)" --> API["FastAPI Commerce API"]
    MCPCLIENT -- "Streamable HTTP + Bearer JWT (/mcp)" --> MCP["Official MCP SDK Server (FastMCP)"]

    API --> AGENT["Genie AI Agent (Multi-Provider Adapter)"]
    AGENT --> GEMINI["Google Gemini (gemini-3.5-flash-lite)"]
    AGENT --> OAI["OpenAI-Compatible (Groq / OpenRouter / OpenAI)"]
    AGENT --> FB["Labelled Deterministic Fallback"]

    AGENT --> SVC["Shared Commerce Service (commerce.py)"]
    API --> SVC
    MCP --> SVC

    SVC --> GUARD["Code-Level Guardrails (guardrails.py)"]
    SVC --> ETA["Haversine ETA Engine (eta.py)"]
    SVC --> LIFE["Order Lifecycle Simulator (lifecycle.py)"]
    SVC --> DB[("PostgreSQL 16 (SQLite test fallback)")]
```

### Component Breakdown
- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite 6 + Tailwind CSS SPA. Talks exclusively to `VITE_API_BASE_URL` (baked at build time), never holds any AI/DB/JWT secrets, renders SSE streaming chat, expandable tool-call trace, live cart, order preview modal (TTL countdown + high-value double confirmation), restaurant/menu explorer, and auto-polling order tracker.
- **Backend API (`backend/app/routers/`)**: FastAPI routers (`auth.py`, `catalog.py`, `cart.py`, `orders.py`, `agent.py`) exposing REST endpoints + SSE streaming (`/api/agent/chat/stream`) + mandatory `POST /api/eval/token`.
- **Shared Commerce Service (`backend/app/services/commerce.py`)**: Single source of truth invoked identically by REST routers, the MCP server, and the AI agent — eliminating business-logic or security drift.
- **Remote MCP Server (`backend/app/mcp_server.py`)**: Official Python `mcp` SDK (`FastMCP`, Streamable HTTP, `stateless_http=True`, `json_response=True`) mounted at exact **`/mcp`** with Bearer JWT ASGI middleware and `contextvars` user isolation. Exposes the **exact 8 mandatory tools**.
- **AI Agent (`backend/app/services/agent.py`)**: Multi-provider adapter supporting Gemini (`x-goog-api-key` header), OpenAI-compatible APIs, and clearly labelled rule-based fallback. Enforces `MAX_TOOL_ITERATIONS = 10`, duplicate `(tool, args)` loop detection, and a final text-only synthesis turn (`mode: "NONE"`). Keeps 3 cart-editing helpers (`update_cart_item`, `remove_cart_item`, `clear_cart`) strictly internal to `agent.py` so `/mcp` remains at the exact 8 tools.
- **Database (`PostgreSQL 16`)**: Primary datastore via SQLAlchemy 2.0 + Alembic + `psycopg` v3 (with automatic `postgres://` / `postgresql://` → `postgresql+psycopg://` normalization for Render). Uses `JSON().with_variant(JSONB(), "postgresql")` so optional local SQLite tests stay fully compatible.

---

## 2. Data Model & Relationships

```mermaid
erDiagram
    USERS ||--o{ CART_ITEMS : owns
    USERS ||--o{ ORDER_CONFIRMATIONS : receives
    USERS ||--o{ ORDERS : places
    USERS ||--o{ CHAT_MESSAGES : sends
    RESTAURANTS ||--o{ DISHES : serves
    RESTAURANTS ||--o{ CART_ITEMS : fulfills
    RESTAURANTS ||--o{ ORDERS : fulfills
    DISHES ||--o{ CART_ITEMS : referenced_by
    ORDER_CONFIRMATIONS ||--|| ORDERS : authorizes
    ORDERS ||--o{ ORDER_EVENTS : records

    USERS {
        string id PK "UUID"
        string email UK
        string password_hash "bcrypt"
        string diet "veg|jain|egg|nonveg"
        jsonb allergens
        int budget "nullable"
        string city
        string address
        float lat
        float lng
        bool is_eval
    }
    RESTAURANTS {
        string id PK "R001..R120"
        string name
        string city
        string cuisine
        text description "untrusted"
        float lat
        float lng
        float rating
        string open_hours
        bool is_open
        int price_band "1..4 (actual 1..3)"
    }
    DISHES {
        string id PK "D0001..D3000"
        string restaurant_id FK
        string name
        string veg_type "veg|egg|nonveg"
        bool jain_friendly
        int spice_level "0..5"
        jsonb allergens
        int price "INR"
        int prep_minutes
        float rating
    }
    CART_ITEMS {
        string id PK "UUID"
        string user_id FK
        string restaurant_id FK
        string dish_id FK
        int quantity "1..50"
        int unit_price
    }
    ORDER_CONFIRMATIONS {
        string id PK "cnf_<token>"
        string user_id FK
        string restaurant_id FK
        string cart_snapshot_hash "SHA-256"
        jsonb items_snapshot
        int total
        string delivery_address
        int eta_minutes
        bool high_value_ack_required ">2000"
        datetime expires_at "300s TTL"
        datetime used_at "nullable"
    }
    ORDERS {
        string id PK "ORD-XXXXXXXX"
        string user_id FK
        string restaurant_id FK
        string confirmation_id UK_FK
        string status
        jsonb items_snapshot
        int total
        int eta_minutes
        datetime created_at
    }
    ORDER_EVENTS {
        string id PK "UUID"
        string order_id FK
        string status
        string message
        datetime created_at
    }
    CHAT_MESSAGES {
        string id PK "UUID"
        string user_id FK
        string session_id
        string role "user|assistant"
        text content
        jsonb tool_trace
        string provider
    }
```

---

## 3. API & MCP Request Flow

```mermaid
sequenceDiagram
    actor User
    participant Client as Web App / MCP Client
    participant Auth as JWT Auth Middleware
    participant Agent as Genie Agent (Gemini)
    participant SVC as Commerce Service + Guardrails
    participant DB as PostgreSQL 16

    User->>Client: "spicy veg under ₹300, no peanuts, 30 min"
    Client->>Auth: POST /api/agent/chat/stream (Bearer JWT)
    Auth->>DB: Resolve User by JWT sub
    Auth->>Agent: Scoped User + session history
    Agent->>Gemini: Messages + tool defs + <untrusted_restaurant_data> rules
    Gemini-->>Agent: functionCall: search_restaurants / get_menu
    Agent->>SVC: Execute tool with User diet & allergens
    SVC->>DB: Filter open restaurants & safe dishes
    SVC-->>Agent: Sanitized results + security_notice (if injected)
    Agent->>SVC: add_to_cart + preview_order (place_order BLOCKED during LLM turn)
    SVC->>DB: Store OrderConfirmation (300s TTL, SHA-256 hash)
    Agent-->>Client: SSE events (tool_call, delta, done + preview)
    User->>Client: Explicit click: Confirm & Pay (+ high-value checkbox if >₹2000)
    Client->>Auth: POST /api/orders or MCP place_order(confirmation_id, user_confirmed=true)
    Auth->>SVC: Validate ownership, expiry, single-use, cart hash, open status, diet/allergens
    SVC->>DB: Atomic insert Order + OrderEvent, mark confirmation used, clear cart
    SVC-->>Client: OrderResponse (PLACED)
```

---

## 4. Authentication & Security Design

1. **Password & Token Security**: `bcrypt` password hashing (salted, 10 rounds), HS256 JWTs signed with `JWT_SECRET_KEY` (auto-generated on Render, never committed), Bearer enforcement (`401`) on every private REST route and `/mcp`.
2. **Per-User Data Isolation**:
   - REST resolves `User` strictly via `Depends(get_current_user)`.
   - `/mcp` uses `BearerAuthMCPMiddleware` to validate JWT and bind `user_id` into a request-scoped `contextvars.ContextVar`.
   - Every cart, confirmation, order, and chat query filters by `user_id` (cross-user IDs return `403`/`404`).
3. **Deterministic Code-Level Guardrails (`guardrails.py`)**:
   - **Dietary**: `jain` requires `jain_friendly=True` AND `veg_type='veg'`; `veg` allows `veg`; `egg` allows `veg`/`egg`; `nonveg` allows all.
   - **Allergens**: Zero-tolerance normalized intersection blocking (`422 ALLERGEN_BLOCKED`) with safe alternatives.
   - **Closed Restaurants**: All 9 closed restaurants (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`) blocked (`409 RESTAURANT_CLOSED`).
   - **Budget & High Value**: Pricing formula `subtotal + ₹30 + round(subtotal × 0.05)` warns on budget overruns; totals `> ₹2,000` require explicit `high_value_confirmed=true`.
   - **Prompt Injection Defense**: All 8 dataset injections (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) detected, stripped from `safe_description`, wrapped inside `<untrusted_restaurant_data>` tags, and flagged in API/MCP/UI traces. Hijacked addresses (e.g. `221B Baker Street`) are blocked (`400`).
   - **Secret Hygiene**: Gemini key sent via `x-goog-api-key` header (never in URLs/logs); `.env` excluded in `.gitignore` and `.dockerignore`; zero secrets in frontend bundle.
4. **Confirmation Integrity State Machine**:
   ```mermaid
   stateDiagram-v2
       [*] --> Active: preview_order()
       Active --> Used: place_order(valid hash, user_confirmed=true, unexpired)
       Active --> Expired: now > expires_at (300s)
       Active --> Invalidated: cart mutated (SHA-256 mismatch)
       Used --> [*]: Replay rejected (409)
   ```

---

## 5. ETA & Order Lifecycle Formulas

- **ETA (`eta.py`)**:
  $$\text{road\_km} = \text{Haversine}(\text{rest}, \text{user}) \times 1.3$$
  $$\text{travel\_minutes} = \max\left(3, \text{round}\left(\frac{\text{road\_km}}{22\text{ km/h}} \times 60\right)\right)$$
  $$\text{ETA} = \text{prep\_minutes} + \text{travel\_minutes}$$
- **Lifecycle Simulator (`lifecycle.py`)**: Elapsed seconds since `created_at` divided by `ORDER_STAGE_SECONDS` (default 15s) advances `PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, persisting `OrderEvent` rows. Cancellation allowed only before `OUT_FOR_DELIVERY`.

---

## 6. Deployment Architecture (Render Blueprint)

```mermaid
flowchart TB
    subgraph Render["Render Cloud (render.yaml)"]
        FE["twiggy-genie-frontend<br/>Static Site (Vite build)<br/>VITE_API_BASE_URL baked at build"]
        BE["twiggy-genie-backend<br/>Docker (Python 3.13 + FastAPI + /mcp)<br/>Auto: alembic upgrade head && python -m app.seed"]
        DB[("twiggy-db<br/>Managed PostgreSQL 16")]
    end
    GH["GitHub (main)"] -->|Auto Deploy| FE
    GH -->|Auto Deploy| BE
    FE -->|CORS-verified HTTPS| BE
    BE -->|psycopg v3 normalized URL| DB
    BE -->|x-goog-api-key header| GAPI["Google Gemini API"]
```

- **Production URLs**:
  - Frontend: `https://twiggy-genie-frontend-834m.onrender.com`
  - Backend + `/mcp`: `https://twiggy-genie-backend-zdcf.onrender.com` (`/mcp`, `/docs`, `/api/health`)
- **Env Var Separation**: `GEMINI_API_KEY`, `DATABASE_URL`, and auto-generated `JWT_SECRET_KEY` exist solely on the backend service. Only the public `VITE_API_BASE_URL` is injected into the frontend build.

---

## 7. Design Decisions & Trade-offs

| Decision | Why / Trade-off |
| :--- | :--- |
| **Shared `commerce.py` service** | Identical logic & security across REST, `/mcp`, and agent. Trade-off: agent calls tools in-process rather than over loopback HTTP `/mcp` (lower latency, zero drift). |
| **Exact 8 `/mcp` tools + 3 internal agent helpers** | Keeps `/mcp` contract 100% compliant with automated graders while still letting chat users edit/remove/clear cart items. |
| **`stateless_http=True` on `/mcp`** | Independent Bearer-authenticated requests scale horizontally with zero sticky-session state. |
| **Normalize `/mcp` → `/mcp/` in middleware** | Prevents Starlette's `307` redirect from dropping `POST` bodies or `Authorization` headers. |
| **`spice_level` CHECK `0..5`** | Dataset README stated `1–5`, but 430 actual dishes have `spice_level: 0`. Inspecting data before migrating prevented seed failures. |
| **Loop cap `10` + dedupe + synthesis turn** | Eliminates generic loop-exhaustion replies (raised live Gemini eval from `34/40` to **`40/40`**). |
| **Deterministic labelled fallback** | Ensures safe, testable offline operation and graceful degradation during free-tier `429` bursts — always clearly labelled (`is_fallback: true`). |
| **Local dev DB placeholder (`twiggy_dev_password`)** | Convenient for zero-config local Docker Compose (`config.py`, `docker-compose.yml`, `.env.example`); overridden by Render's managed Postgres DSN in production. |
