# Twiggy Genie — India AI Open Round 2

Production-ready food ordering platform built with **three integrated components**:

1. **Twiggy Commerce API** (`backend/app/main.py` + REST routers) — FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL 16 (with optional SQLite local fallback)
2. **Twiggy Remote MCP Server** (`backend/app/mcp_server.py`, mounted at **`/mcp`**) — Official Python MCP SDK (`mcp 1.30`) over **Streamable HTTP** with Bearer JWT auth & per-user isolation
3. **Genie AI Web Agent** (`frontend/`) — React + Vite + TypeScript + Tailwind CSS with SSE streaming, visible tool-call trace, live cart panel, expiring confirmation preview, high-value double confirmation, and live order tracking

> **Dataset Preservation**: All 6 original competition dataset files (`README.md`, `restaurants.json`, `restaurants.csv`, `dishes.json`, `dishes.csv`, `intents.json`) are kept **completely untouched** in the repository root.

---

## Mandatory Requirements Checklist (M1–M6)

| Milestone | Requirement | Status |
| :--- | :--- | :--- |
| **M1** | Dataset seeded preserving exact IDs (`R001`–`R120`, `D0001`–`D3000`) | ✅ Verified (`120` restaurants, `3,000` dishes, idempotent seed) |
| **M2** | Commerce API (auth, profile, search, menu, cart, ETA, lifecycle, cancel) + **`POST /api/eval/token`** | ✅ Verified (`backend/tests/test_phase2_api.py`) |
| **M3** | Remote MCP Server at **`/mcp`** (Streamable HTTP, Bearer auth, exact 8 tools) | ✅ Verified (`backend/tests/test_phase3_mcp.py`) |
| **M4** | Genie AI Web Agent (chat, tool calling, streaming, trace, live cart, preview, confirm, tracking) | ✅ Verified (`tsc -b && vite build` + `test_phase4_agent.py`) |
| **M5** | Code-level safety guardrails (diet, allergens, closed restaurants, budget, >₹2000 confirm, prompt injection, multi-user isolation) | ✅ Verified (all 8 dataset injections detected & neutralized) |
| **M6** | Automated tests + ≥25 end-to-end sample intents eval report | ✅ Verified (**21/21 pytest**, **40/40 intents** in `backend/eval_reports/eval_report.md`) |

---

## Quick Start (Recommended: Docker Compose + PostgreSQL 16)

1. **Copy environment template** (never commit `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
   Optional: add `GEMINI_API_KEY` or `LLM_API_KEY` (Groq/OpenRouter/OpenAI) inside `.env`. Without an API key, the backend runs transparently in **labelled `rule-based-fallback` mode**.

2. **Start PostgreSQL 16, FastAPI + `/mcp`, and React frontend**:
   ```powershell
   docker compose up --build
   ```
   - Frontend: `http://localhost:5173`
   - Commerce API + Swagger Docs: `http://localhost:8000/docs`
   - Remote MCP Endpoint: `http://localhost:8000/mcp`
   - Demo login: `demo@twiggy.local` / `TwiggyDemo123!`

---

## Local Development Without Docker (SQLite Fallback)

```powershell
# Backend (uses Python 3.13 venv)
cd backend
$env:DATABASE_URL="sqlite:///./twiggy_local.db"
$env:DATASET_DIR=".."
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

```powershell
# Frontend (new terminal)
cd frontend
pnpm install
pnpm run dev
```

---

## Exact MCP Server Contract (`/mcp`)

- **Transport**: Streamable HTTP (`stateless_http=True`, `json_response=True`)
- **Auth**: `Authorization: Bearer <jwt>` required on every request (`401` otherwise)
- **Exact 8 Tools**:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`

---

## Running Automated Tests & 40-Intent Evaluation

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\python.exe tests\eval_intents.py
```

Latest verified report: [eval_report.md](backend/eval_reports/eval_report.md).

---

## Multi-Provider LLM Configuration (Server-Side Only)

Set in `.env` (never exposed to frontend):

| Mode | Environment Variables |
| :--- | :--- |
| **Auto** *(default)* | `LLM_PROVIDER=auto` (uses Gemini if `GEMINI_API_KEY` set, else OpenAI-compatible if `LLM_API_KEY` set, else labelled fallback) |
| **Gemini** | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY=...`, `GEMINI_MODEL=gemini-2.5-flash` |
| **Groq / OpenRouter / OpenAI** | `LLM_PROVIDER=openai_compatible`, `LLM_API_KEY=...`, `LLM_BASE_URL=https://api.groq.com/openai/v1`, `LLM_MODEL=llama-3.3-70b-versatile` |
| **Offline Fallback** | `LLM_PROVIDER=fallback` |

---

## Deploying Publicly (GitHub + Render / Railway + Vercel)

1. **Create a public GitHub repo & push** (ensure `.env` is ignored by `.gitignore`):
   ```powershell
   git init
   git add .
   git commit -m "Initial Twiggy Genie implementation (India AI Open Round 2)"
   gh repo create twiggy-genie --public --source=. --push
   ```
2. **Deploy using [render.yaml](render.yaml)** (Render Blueprint):
   - Provisions **PostgreSQL**, **Twiggy Backend + `/mcp`**, and **React Static Site**
   - Automatically generates a secure `JWT_SECRET_KEY`
   - Optionally set `GEMINI_API_KEY` or `LLM_API_KEY` in the backend service dashboard
3. **Verify live deployment**:
   - `GET https://<backend-url>/api/health` → `{"status":"ok","restaurants":120,"dishes":3000}`
   - `POST https://<backend-url>/api/eval/token` → returns fresh bearer token
   - `POST https://<backend-url>/mcp` with Bearer token → `tools/list` returns the exact 8 tools

See [ARCHITECTURE.md](ARCHITECTURE.md) for deep technical details and interview-ready explanations.
