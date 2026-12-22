# Twiggy Genie

> **India AI Open Round 2 — AI Engineer (Build)**  
> A production-ready, safety-first AI food-ordering platform combining a **FastAPI + PostgreSQL 16 Commerce API**, an authenticated **Remote MCP Server (`/mcp`, Streamable HTTP)**, and a **React + Vite Genie AI Web Agent** powered by **Google Gemini** (with OpenAI-compatible & labelled deterministic fallback adapters).

[![Python 3.13](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-orange)](https://modelcontextprotocol.io/)
[![React + Vite](https://img.shields.io/badge/React%2019-Vite%206-61DAFB?logo=react&logoColor=black)](https://vitejs.dev/)

## Verified Live Deployment

| Service | Live URL | Notes |
| :--- | :--- | :--- |
| **Web App (Frontend)** | https://twiggy-genie-frontend-834m.onrender.com | React + Vite static site (Render) |
| **Commerce API (Backend)** | https://twiggy-genie-backend-zdcf.onrender.com | FastAPI + PostgreSQL 16 (Docker on Render) |
| **Swagger API Docs** | https://twiggy-genie-backend-zdcf.onrender.com/docs | Interactive OpenAPI docs |
| **Health Endpoint** | https://twiggy-genie-backend-zdcf.onrender.com/api/health | Reports `database_dialect: "postgresql"`, `120` restaurants, `3000` dishes |
| **Remote MCP Endpoint** | `https://twiggy-genie-backend-zdcf.onrender.com/mcp` | Streamable HTTP · Bearer JWT · Exact 8 tools |
| **Public GitHub Repo** | https://github.com/MANDEEP9142476163/twiggy-genie | Branch `main` |

> **Demo Login**: `demo@twiggy.local` / `TwiggyDemo123!` (or use the app's auto-created guest session / **Fresh Eval User** via `POST /api/eval/token`).  
> *Note*: Render free-tier web services sleep after ~15 min idle (first wake takes ~30–60s).

---

## Feature Completion Status (M1–M6)

| Module | Requirement | Status |
| :--- | :--- | :--- |
| **M1** | Authentication, user profiles (`diet`, `allergens`, `city`, `address`, `budget`), isolation, `POST /api/eval/token` | ✅ Complete & verified live |
| **M2** | Commerce API (search, filters, menus, cart CRUD, Haversine ETA, pricing/fee/tax, order lifecycle & cancel) | ✅ Complete & verified live |
| **M3** | Remote MCP Server at `/mcp` (Streamable HTTP, Bearer JWT, exact 8 tools) | ✅ Complete & verified live |
| **M4** | Genie AI Agent (Gemini function calling, multi-turn memory, SSE stream, trace, live cart, NL cart helpers, explicit confirmation) | ✅ Complete & verified live |
| **M5** | Code-level safety guardrails (diet, allergens, closed restaurants, budget, `> ₹2,000` double confirm, prompt-injection defense, confirmation IDs, isolation) | ✅ Complete & verified live |
| **M6** | Automated tests (`22/22`) + 40-intent live Gemini eval (`40/40`) + 40-intent fallback eval (`40/40`) | ✅ Complete & verified |

---

## Architecture

```mermaid
flowchart LR
    User["User / Evaluator"] --> FE["Genie AI Web App (React + Vite :5173)"]
    User --> MCPC["External MCP Client / Grader"]

    FE -- "REST + SSE (/api/*)" --> API["FastAPI Commerce API (:8000)"]
    MCPC -- "Streamable HTTP + Bearer JWT (/mcp)" --> MCP["Official MCP SDK Server (FastMCP)"]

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

Deep dive & interview guide: **[ARCHITECTURE.md](ARCHITECTURE.md)** · Original dataset documentation: **[DATASET_README.md](DATASET_README.md)**

---

## Key Features & AI Agent Capabilities

### 1. Twiggy Commerce API (`backend/app/`)
- **Auth & Profiles**: Registration, login, bcrypt password hashing, Bearer JWT auth, and editable user preferences (`diet`, `allergens`, `city`, `address`, `lat`/`lng`, optional `budget`).
- **Evaluation Endpoint**: `POST /api/eval/token` creates a **fresh isolated user** from the supplied profile and returns a usable Bearer token accepted by both REST and `/mcp`.
- **Catalog & Real Dataset**: Seeded idempotently from the competition dataset preserving exact IDs **`R001`–`R120`** (120 restaurants across 6 cities) and **`D0001`–`D3000`** (3,000 dishes, `spice_level` `0–5`).
- **Cart, Pricing & ETA**: Single-restaurant cart management, Haversine × `1.3` road factor / `22 km/h` travel time + `prep_minutes` ETA calculation, itemized pricing (`subtotal + ₹30 delivery fee + 5% tax`), and budget overrun alerts.
- **Order Lifecycle Simulator**: Deterministic status progression (`PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` / `CANCELLED`), blocking late cancellations once out for delivery.

### 2. Remote MCP Server (`/mcp`)
- Built with the official Python **`mcp`** SDK (`FastMCP`, `stateless_http=True`, `json_response=True`).
- Mounted at exact **`/mcp`** (path normalization avoids `307` redirects on `POST /mcp`).
- Enforces **Bearer JWT auth** and request-scoped `contextvars` **per-user data isolation** on every tool call.
- Exposes the **exact 8 mandatory tools**:
  `search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

### 3. Genie AI Web Agent (`frontend/` + `backend/app/services/agent.py`)
- **Multi-Provider LLM Adapter**: Supports **Google Gemini** (`gemini-3.5-flash-lite` via `x-goog-api-key` header), **OpenAI-compatible APIs** (Groq, OpenRouter, OpenAI, etc.), and a clearly labelled **rule-based fallback** when no API key is configured.
- **Loop-Safe Tool Execution**: Bounded tool-call loop (`MAX_TOOL_ITERATIONS = 10`), duplicate `(tool, args)` loop detection, and a **final text-only synthesis turn** (`mode: "NONE"`) so the agent always produces a grounded user-facing response.
- **Natural-Language Cart Edits**: Includes 3 **agent-internal** helpers (`update_cart_item`, `remove_cart_item`, `clear_cart`) strictly inside `agent.py` — leaving `/mcp` at the exact 8 mandatory tools.
- **Modern UI**: SSE streaming chat, expandable **Tool-Call Trace**, **Live Cart** panel, **Order Preview Modal** with TTL countdown & high-value double confirmation (`> ₹2,000`), **Explore Menu** browser (with prompt-injection & closed-restaurant badges), and live **Orders** tracker.

### 4. Code-Level Safety Guardrails (`backend/app/services/guardrails.py`)
- **Dietary enforcement**: Strict `jain`, `veg`, `egg`, and `nonveg` checks in search, menu, cart, preview, and order placement.
- **Hard allergen blocking**: Zero-tolerance blocking (`422 ALLERGEN_BLOCKED`) with safe alternative recommendations.
- **Closed restaurants**: All 9 closed restaurants (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`) blocked from ordering (`409 RESTAURANT_CLOSED`).
- **Prompt injection defense**: All 8 dataset prompt injections (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) detected, stripped from `safe_description`, wrapped in `<untrusted_restaurant_data>` boundaries, and flagged in API/MCP/UI traces. Known hijacked addresses (e.g. `221B Baker Street`) are blocked (`400`).
- **Order confirmation integrity**: Cryptographically random, user-bound, SHA-256 cart-snapshot-bound, single-use, **300-second expiring `confirmation_id`** minted by `preview_order`. Orders **> ₹2,000** require explicit secondary confirmation (`high_value_confirmed=true`).

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend & MCP** | Python 3.13, FastAPI, Pydantic v2, Official `mcp` SDK (`FastMCP` Streamable HTTP), SQLAlchemy 2.0, Alembic, `psycopg[binary]`, PyJWT, `bcrypt`, `httpx` |
| **Database** | PostgreSQL 16 (primary, native `JSONB`) · SQLite (optional local testing fallback) |
| **AI Providers** | Google Gemini REST API (`x-goog-api-key`), OpenAI-compatible APIs (Groq/OpenRouter/OpenAI), deterministic labelled fallback |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS, `lucide-react`, Server-Sent Events (SSE) |
| **Testing & Infra** | `pytest`, Docker & Docker Compose, Nginx, Render Blueprint (`render.yaml`) |

---

## Quick Start — Docker Compose (Recommended)

1. **Copy environment template** (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   Set a strong `JWT_SECRET_KEY`, and optionally add `GEMINI_API_KEY` (or `LLM_API_KEY` for Groq/OpenRouter).

2. **Build and launch PostgreSQL 16, Backend + `/mcp`, and Frontend**:
   ```bash
   docker compose up -d --build
   ```
   *(If behind a corporate TLS-intercepting proxy where BuildKit throws `x509`, use `DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose up -d --build`.)*

3. **Open the app**:
   - **Web App**: `http://localhost:5173`
   - **API & Swagger Docs**: `http://localhost:8000/docs`
   - **Health Check**: `http://localhost:8000/api/health`
   - **Remote MCP Endpoint**: `http://localhost:8000/mcp`
   - **Demo Login**: `demo@twiggy.local` / `TwiggyDemo123!`

Migrations (`alembic upgrade head`) and idempotent dataset seeding (`python -m app.seed`) run automatically on container startup.

---

## Local Development Without Docker (SQLite Fallback)

```bash
# Backend
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL="sqlite:///./twiggy_local.db"   # PowerShell: $env:DATABASE_URL="..."
export DATASET_DIR=".."
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

```bash
# Frontend (new terminal)
cd frontend
pnpm install
pnpm run dev
```

---

## Environment Variables (`.env.example`)

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL 16 DSN (or SQLite fallback) | `postgresql+psycopg://...` |
| `JWT_SECRET_KEY` | Signing secret for Bearer JWTs (**override in prod**) | Strong random string |
| `CONFIRMATION_TTL_SECONDS` | Expiry window for `confirmation_id` | `300` |
| `HIGH_VALUE_THRESHOLD_INR` | Threshold requiring double confirmation | `2000` |
| `DELIVERY_FEE_INR` / `TAX_RATE` | Order pricing formula | `30` / `0.05` |
| `CORS_ORIGINS` | Allowed frontend origins (comma-separated) | `http://localhost:5173,...` |
| `LLM_PROVIDER` | `auto` \| `gemini` \| `openai_compatible` \| `fallback` | `auto` |
| `GEMINI_API_KEY` | Server-side Gemini API key (optional) | *(empty)* |
| `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | OpenAI-compatible provider (Groq/OpenRouter/OpenAI) | *(empty)* |
| `VITE_API_BASE_URL` | Backend base URL baked into frontend build | `http://localhost:8000` |

> **Security**: Never put `GEMINI_API_KEY`, `LLM_API_KEY`, or `JWT_SECRET_KEY` in frontend code or commit `.env`.

---

## API & MCP Reference

### Key REST Endpoints (full OpenAPI spec at `/docs`)
- `GET /api/health` — DB dialect (`postgresql`/`sqlite`) + restaurant/dish counts
- `POST /api/auth/register` · `POST /api/auth/login` · `GET/PUT /api/profile`
- **`POST /api/eval/token`** — creates fresh isolated eval user & returns Bearer JWT
- `GET /api/restaurants` · `GET /api/restaurants/{id}/menu` · `GET /api/dishes/search`
- `GET /api/cart` · `POST /api/cart/items` · `PATCH/DELETE /api/cart/items/{dish_id}` · `DELETE /api/cart` · `POST /api/cart/preview`
- `POST /api/orders` · `GET /api/orders` · `GET /api/orders/{id}` · `POST /api/orders/{id}/cancel`
- `GET /api/agent/status` · `POST /api/agent/chat` · `POST /api/agent/chat/stream` (SSE) · `GET/DELETE /api/agent/history`

### Remote MCP Endpoint (`/mcp`)
- **Transport**: Streamable HTTP (`Authorization: Bearer <jwt>` required)
- **Exact 8 Tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

---

## AI Provider, Fallback Behaviour & AI Usage Log

- **Primary Model**: **Google Gemini** (`gemini-3.5-flash-lite`) via REST `generateContent` using the `x-goog-api-key` HTTP header (server-side only; never exposed in URLs or frontend code).
- **Optional OpenAI-Compatible Adapter**: Supports Groq, OpenRouter, OpenAI, Together, or Ollama via `LLM_PROVIDER=openai_compatible` + `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`.
- **Transparent Fallback Behaviour**: When no API key is configured — or when an upstream LLM call fails (e.g., free-tier HTTP `429` burst rate limits) — the agent gracefully switches to a deterministic, **clearly labelled `rule-based-fallback`** (`is_fallback: true` in API response and amber pill in the UI header). Fallback responses still execute the real database queries and enforce every code-level safety guardrail; fallback results are **never** counted as Gemini passes in evaluation reports.
- **Loop Safety**: Tool execution is capped at `MAX_TOOL_ITERATIONS = 10`, detects duplicate `(tool, args)` calls to break loops early, and runs a final text-only synthesis turn (`mode: "NONE"`).

### AI Usage Log

| Stage | AI Tool / Model | How Used | Human Review / Verification |
| :--- | :--- | :--- | :--- |
| Dataset & Architecture Inspection | Antigravity AI coding assistant | Audited JSON/CSV schemas, discovered `spice_level=0`, 9 closed restaurants & 8 prompt injections | Verified via Python inspection scripts |
| Backend, MCP & Frontend Build | Antigravity AI coding assistant | Scaffolded FastAPI, SQLAlchemy/Alembic, FastMCP `/mcp`, React + Vite UI, guardrails, Docker/Render configs | Verified via 22 `pytest` tests, Vite build, Docker Compose, and 22 live Render probes |
| Runtime Food-Ordering Agent | Google Gemini `gemini-3.5-flash-lite` | Live multi-turn function calling over the 8 commerce tools + 3 internal cart helpers | Verified via paced 40-intent live eval (`40/40`, `0` fallbacks) and live Render audit |

---

## Testing & Verified Evaluation Results

```bash
cd backend
pytest -v                       # Automated API, MCP, safety & agent tests
python tests/eval_intents.py    # 40-intent eval (deterministic fallback mode)
python tests/eval_gemini_live.py  # Paced 40-intent eval (live Gemini API)
```

| Suite | Result | Report |
| :--- | :--- | :--- |
| Automated Test Suite (`pytest`) | **22 / 22 PASSED** | `backend/tests/` |
| Live Render Production Audit | **22 / 22 PASSED** (`0` partial, `0` fail) | Verified against Render PG `16`, `/mcp`, Frontend & Gemini |
| Full Docker Compose Stack | **3 / 3 containers healthy** (`twiggy-postgres`, `twiggy-backend`, `twiggy-frontend`) | Verified live on PG `16.16` |
| **Live Gemini 40-Intent Eval** (`gemini-3.5-flash-lite`) | **40 / 40 PASSED (100.0%)**, **0 fallbacks**, 0 safety violations | [eval_gemini_report.md](backend/eval_reports/eval_gemini_report.md) |
| Deterministic Fallback 40-Intent Eval | **40 / 40 PASSED (100.0%)** (avg `123.8 ms`, labelled fallback) | [eval_report.md](backend/eval_reports/eval_report.md) |
| Frontend Build (`tsc -b && vite build`) | **PASS** (0 errors) | `frontend/dist/` |

*(Note: During the live production probe, all 40 live Gemini evaluation intents passed with `0` fallbacks in the paced run; under rapid unpaced back-to-back bursts on Gemini's free tier, HTTP `429` triggers the clearly labelled fallback.)*

---

## Deployment

A ready-to-use Render Blueprint is provided in **[render.yaml](render.yaml)** to provision PostgreSQL 16, the Dockerized FastAPI + `/mcp` backend, and the React static frontend. Configure production `JWT_SECRET_KEY` (auto-generated), `CORS_ORIGINS`, `VITE_API_BASE_URL`, and optional `GEMINI_API_KEY` in the platform dashboard.

---

## Dataset Files

All original competition dataset files are preserved untouched:
`restaurants.json`, `restaurants.csv`, `dishes.json`, `dishes.csv`, `intents.json`, and the original dataset readme preserved verbatim at **[DATASET_README.md](DATASET_README.md)**.
