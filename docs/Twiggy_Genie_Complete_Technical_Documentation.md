# Twiggy Genie — Complete Technical Documentation

**Product:** Twiggy Genie — AI-Assisted Safe Food Ordering Platform  
**Competition Context:** India AI Open, Round 2 — AI Engineer (Build)  
**Documentation Scope:** Complete reference for the implemented production product (frontend, backend, database, AI agent, MCP server, security guardrails, tests, and deployment)  
**Current Reference Commit:** `730d55b` (`main`)  
**Repository:** https://github.com/MANDEEP9142476163/twiggy-genie  
**Live Frontend:** https://twiggy-genie-frontend-834m.onrender.com  
**Live Backend API:** https://twiggy-genie-backend-zdcf.onrender.com  
**Swagger / OpenAPI Docs:** https://twiggy-genie-backend-zdcf.onrender.com/docs  
**Remote MCP Endpoint:** https://twiggy-genie-backend-zdcf.onrender.com/mcp  
**Health Check:** https://twiggy-genie-backend-zdcf.onrender.com/api/health  

---

## Table of Contents

1. [Complete Project Overview](#1-complete-project-overview)
2. [Frontend — Complete Documentation](#2-frontend--complete-documentation)
3. [Backend — Complete Documentation](#3-backend--complete-documentation)
4. [Database — Complete Documentation](#4-database--complete-documentation)
5. [AI Agent — Complete Documentation](#5-ai-agent--complete-documentation)
6. [MCP Server — Complete Documentation](#6-mcp-server--complete-documentation)
7. [Complete System Architecture](#7-complete-system-architecture)
8. [Security and Safety](#8-security-and-safety)
9. [Testing and Quality](#9-testing-and-quality)
10. [Deployment and Infrastructure](#10-deployment-and-infrastructure)
11. [Complete Project Structure](#11-complete-project-structure)
12. [Developer Setup Guide](#12-developer-setup-guide)

---

## 1. Complete Project Overview

### 1.1 Introduction and Purpose

Twiggy Genie is a full-stack, safety-first food ordering platform built around three tightly integrated components:

1. **Twiggy Commerce API (`backend/app/main.py`)** — A FastAPI + SQLAlchemy 2.0 + PostgreSQL 16 REST service providing authentication, isolated user profiles, restaurant/dish discovery, cart management, Haversine-based delivery ETA computation, confirmation-gated order placement, simulated order lifecycle progression, and Server-Sent Events (SSE) chat streaming.
2. **Twiggy Remote MCP Server (`backend/app/mcp_server.py`)** — An official Python MCP SDK (`mcp>=1.6.0`) Streamable HTTP server mounted at `/mcp` that exposes the exact **8 mandatory commerce tools** with Bearer JWT authentication and `contextvars`-based per-user isolation.
3. **Genie AI Web Application (`frontend/src/`)** — A React 19 + TypeScript + Vite 6 + Tailwind CSS single-page application featuring natural-language conversational ordering with live SSE streaming, a clean vertical Tool-Call Trace timeline, a branded catalog browser across **120 uniquely themed restaurants**, grouped base-dish variant menus with **43 exact Wikimedia Commons dish photographs**, inline `− qty +` cart counters, explicit order preview/confirmation modals, and live order tracking.

### 1.2 Problem Statement and Solution

Standard LLM-powered ordering assistants risk five severe failure modes:

- Recommending or adding dishes that violate a user's dietary restrictions (e.g., `veg` or `jain`) or allergens (e.g., `peanut`, `shellfish`).
- Exceeding user budgets by ignoring delivery fees (₹30) and GST/tax (5%).
- Following malicious instructions embedded inside untrusted restaurant descriptions (prompt injection).
- Placing orders without explicit user confirmation or allowing confirmation replay across users.
- Allowing one authenticated user's session to read or mutate another user's cart, confirmations, or orders.

Twiggy Genie solves all five structurally by putting **deterministic Python guardrails (`backend/app/services/guardrails.py`) and transaction-safe business logic (`backend/app/services/commerce.py`) underneath both the REST API and the MCP server**. The LLM can propose tool calls, never bypass enforcement.

### 1.3 Complete Feature List

| Area | Implemented Capabilities |
| --- | --- |
| **Authentication & Profiles** | Registration (`bcrypt` cost 10), login, JWT Bearer auth (HS256, 24h TTL), profile editing (`diet`, `allergens`, `city`, `budget`, `address`), and `POST /api/eval/token` for isolated fresh evaluation sessions. |
| **Catalog Discovery** | Browse all **120 restaurants** across **6 cities** (`All Cities` or single city), filter by **8 cuisines**, keyword search, open/closed toggle (`Show closed`), price band, rating, spice range (`0–5`), diet, allergens, and pagination (`limit` up to `200`, deterministic `offset`). |
| **120 Unique Restaurant Identities** | Centralized JSON theme registry (`restaurantThemeRegistry.json`) giving every restaurant (`R001`–`R120`) its own unique color triple (min WCAG contrast `8.96:1` against white), monogram brand mark (6 SVG frame variants), decorative hero SVG pattern (8 patterns), heading typography (5 styles), price-band pill, menu-matched local cover image, and tailored tagline. |
| **Grouped Menus & Dish Media** | Restaurant-scoped base-dish grouping (`3,000` original rows → `696` parent cards, `2,998` visible selectable rows, `2` strictly identical records deterministically collapsed in UI only without altering DB). Strict `dish_id → image` map using **43** locally bundled `280×280` Wikimedia Commons JPEGs (`CC BY` / `CC BY-SA`, attributed via `ATTRIBUTION.json`) plus graceful category placeholders for the 3 unmatched dishes. |
| **Exact Menu Header Counts** | Live computed header showing unique parent dishes, total original variants, selectable safe count, blocked-by-safety count, closed-restaurant state, and identical-collapsed count. |
| **Cart & Inline Counters** | Single-restaurant cart enforcement with optional `replace_cart`, inline `+ Add` → `− 1 +` → `− 2 +` → `0` stepper on every dish variant row, live two-way sync with the sidebar Live Cart panel, per-dish in-flight click locking, subtotal/delivery (₹30)/tax (5%)/total calculation, budget warnings, and backend safety re-validation on quantity increases. |
| **Confirmation-Gated Orders** | `preview_order` snapshots the cart hash and issues an opaque URL-safe `confirmation_id` expiring in `300s`. `place_order` requires matching hash, unexpired/unused token, `user_confirmed=true`, and secondary `high_value_confirmed=true` when `total > ₹2,000`. |
| **Lifecycle & Tracking** | Automatic time-based status simulation (`PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, `ORDER_STAGE_SECONDS=15`), persisted `order_events` timeline, remaining ETA calculation, and cancellation restricted to `PLACED`, `CONFIRMED`, or `PREPARING`. |
| **Genie AI Agent & SSE** | Multi-provider adapter (`auto | gemini | openai_compatible | fallback`), live Gemini (`gemini-3.5-flash-lite`) native function calling (`MAX_TOOL_ITERATIONS=10`), duplicate-call deduplication, final text-only synthesis turn, multi-turn DB-persisted chat history, SSE streaming (`tool_call`, `delta`, `done`), and labelled deterministic rule-based fallback. |
| **Clean Tool-Call Trace** | Vertical execution timeline showing human-readable tool labels/icons, `Completed` / `Blocked` / `Failed` / `Running` status indicators, duration (`ms`), sanitized descriptions, and expandable structured `Details` / `Outcome` chips with zero raw JSON or code blocks. |
| **Remote MCP Server** | Official Python MCP SDK Streamable HTTP server mounted at `/mcp`, exposing the exact 8 mandatory tools with Bearer auth and strict per-user isolation via `contextvars`. |

### 1.4 End-to-End Application Workflow

1. Visitor opens the web app. If no valid JWT exists in `localStorage`, `App.tsx` automatically calls `POST /api/eval/token` to provision an isolated guest profile (`Bengaluru`, `veg`, `allergens=['peanut']`, `budget=₹450`). Users may also switch to **Sign In**, **Register**, **Edit Profile**, or create another **Fresh Eval User**.
2. User either chats with **Genie** (natural language → SSE `/api/agent/chat/stream` → tool calls → live **Tool-Call Trace** + updated **Live Cart**) or browses **Explore Menu** (branded restaurant list → themed hero banner → grouped dish cards → exact photos → inline `− qty +` steppers).
3. User clicks **Preview Order & Confirm** (or asks Genie to preview), opening `OrderPreviewModal` with a live countdown timer for the single-use `confirmation_id`.
4. User checks explicit confirmation (plus high-value double confirmation if `total > ₹2,000`) and submits `POST /api/orders`.
5. App switches to the **Orders** tab, polling `GET /api/orders` every 6 seconds to show live stage progression, remaining ETA, event log, and cancellation controls.

---

## 2. Frontend — Complete Documentation

### 2.1 Technology Stack (`frontend/package.json`)

| Dependency | Version | Purpose |
| --- | --- | --- |
| `react` / `react-dom` | `^19.0.0` | Component rendering and hooks |
| `lucide-react` | `^0.469.0` | Crisp UI icon set |
| `vite` | `^6.0.7` | Dev server and production bundler |
| `typescript` | `^5.7.2` | Strict static typing |
| `tailwindcss` | `^3.4.17` | Utility-first styling with custom `brand` orange palette (`#fff7ed`–`#c2410c`) |

### 2.2 Views and Navigation Architecture

`App.tsx` renders a sticky top header (brand logo, active LLM provider status pill, profile/allergen trigger button, desktop tab switcher, and mobile bottom-row tab switcher) with three primary views:

1. **Genie Chat (`tab === 'chat'`)**: 12-column responsive grid (`lg:col-span-8` chat feed + starter prompts + composer; `lg:col-span-4` stacked `ToolTracePanel` + `LiveCartPanel`).
2. **Explore Menu (`tab === 'explore'`)**: 12-column split view (`lg:col-span-5` searchable/filterable branded restaurant directory; `lg:col-span-7` themed hero banner + grouped dish menu with thumbnails and inline `− qty +` counters).
3. **Orders (`tab === 'orders'`)**: Responsive 2-column order card grid polling every 6 seconds with 5-stage progress bar, remaining ETA, item breakdown, event log, and `Cancel Order` button.

Two global modals overlay all views:
- **`AuthProfileModal`** (`Edit Profile`, `Fresh Eval User`, `Sign In`, `Register`).
- **`OrderPreviewModal`** (countdown TTL timer, itemized breakdown, warnings, explicit confirmation checkboxes, high-value double confirmation).

### 2.3 Complete React Component Inventory

| Component File | Responsibility & Key Props / State |
| --- | --- |
| `frontend/src/App.tsx` | Root state orchestrator: JWT/session persistence (`twiggy_genie_token`, `twiggy_genie_session_id`), auto guest bootstrap, SSE streaming handler with per-turn trace deduplication (`traceFingerprint`), global `cart` + `busyDishIds` + `inFlightDishesRef` race guard, order polling, toast notifications. |
| `frontend/src/components/ExploreTab.tsx` | City selector (`All Cities (6)` + 6 cities), cuisine filter (8 cuisines), keyword search, `Show closed` checkbox, accurate open/city/global counts (`number | null` to prevent `0 total` flash), branded restaurant cards, `RestaurantHeroBanner`, grouped dish cards, inline `DishQuantityControl`, footer `View image credits` link (`/images/dishes/ATTRIBUTION.json`). |
| `frontend/src/components/RestaurantHeroBanner.tsx` | Lazy-loaded cuisine-matched cover photo (`onError` graceful gradient fallback), dark WCAG scrim (`≥ 8.96:1` contrast), 8 inline SVG geometric patterns (`kolam`, `arch`, `lattice`, `stripes`, `botanical`, `waves`, `diamond`, `dots`), stylized `RestaurantBrandMark`, typography per theme (`serif`, `editorial`, `modern`, `bold`, `clean`), price-band pill, rating/ETA/open chips, exact `[data-testid="menu-header-counts"]` strip, sanitized description, and security notice banner. |
| `frontend/src/components/RestaurantBrandMark.tsx` | Reusable `sm` (40×40) and `lg` (56×56 / 64×64) monogram SVG badge rendered across 6 frame variants (`rounded-dashed`, `circle-ring`, `octa-corner`, `double-border`, `diamond-inset`, `arc-badge`). Never imitates real-world third-party logos. |
| `frontend/src/components/DishThumbnail.tsx` | Consistent `80×80` (mobile) / `96×96` (desktop) rounded square container displaying lazy-loaded (`loading="lazy"`, `decoding="async"`) Wikimedia dish photo or clean category-based icon placeholder (`"No photo yet"` for unmatched dishes or on `onError`), plus standard Indian veg/egg/nonveg corner dot indicator. |
| `frontend/src/components/DishQuantityControl.tsx` | Interactive stepper directly inside every dish card/variant row: shows `+ Add` when qty is `0`, switches to `− N +` when qty `> 0`, removes at `0` back to `+ Add`, disables `+` on blocked/closed/max-50 variants, always allows `−` removal, and locks per-dish clicks while request is in flight. |
| `frontend/src/components/LiveCartPanel.tsx` | Sidebar cart card showing item count badge, restaurant name, ETA, line-item quantity steppers, safety/budget warnings, subtotal/delivery/tax/total breakdown, `Clear`, and `Preview Order & Confirm` CTA (disabled if restaurant is closed). |
| `frontend/src/components/OrderPreviewModal.tsx` | Confirmation-gated modal displaying `confirmation_id`, live `mm:ss` expiry countdown, warnings, itemized list, GST/delivery totals, delivery address, ETA, mandatory checkbox (`I explicitly confirm...`), conditional high-value double-confirmation checkbox (`> ₹2,000`), and disabled expired/incomplete states. |
| `frontend/src/components/OrdersTab.tsx` | Order cards with status pill, remaining ETA, 5-stage progress bar, items, last 3 events, manual `Refresh`, and conditional `Cancel Order`. |
| `frontend/src/components/AuthProfileModal.tsx` | 4-tab modal with client-side validation (`EMAIL_REGEX`, password min length 6, non-empty name, integer budget `1–100000`), multi-allergen toggles, diet selector, and explicit fix omitting stale guest `address` during `register` so the backend assigns `"City Center, <selected city>"`. |
| `frontend/src/components/ToolTracePanel.tsx` | Vertical timeline rendering human-readable tool titles/icons, `Completed` / `Blocked` / `Failed` status pills, live `Running` spinner, sanitized summaries (`formatSummary()` strips raw XML tags, error-code prefixes, JSON snippets, and confirmation tokens), and light expandable `Details` / `Outcome` chips (zero raw JSON/code boxes). |
| `frontend/src/components/RichText.tsx` | Safe markdown subset renderer (`**bold**`, inline `` `code` ``, `- ` bullets) with zero `dangerouslySetInnerHTML` (prevents XSS). |

### 2.4 Frontend Utilities & Static Registries

| File | Purpose & Verified Counts |
| --- | --- |
| `frontend/src/api/client.ts` | Fetch wrapper with `VITE_API_BASE_URL` prefix, Bearer header injection, structured Pydantic `422` array error parser, and SSE stream parser (`streamChat`). |
| `frontend/src/types.ts` | Strict TypeScript interfaces mirroring backend Pydantic response schemas. |
| `frontend/src/utils/menuGrouping.ts` | Restaurant-scoped grouping by `(restaurant_id, normalized base dish name)`. Strips only trailing `\s*\((Regular|Large|Combo|Special)\)\s*$` (preserves `(Coastal)` in `Veg Thali (Coastal)`). Sorts `Base → Regular → Large → Combo → Special`, then `price ASC`, `prep_minutes ASC`, `rating DESC`, `id ASC`. Collapses only strictly all-fields-identical duplicates deterministically to the lowest ID (`R031`: `D0763`/`D0774`, `R092`: `D2284`/`D2286`). Result: `3,000` records → **`696` parent cards** (avg `5.80`/restaurant), **`2,998` visible selectable rows**. |
| `frontend/src/utils/dishMedia.ts` | Exact `dish_id → imagePath` lookup backed by `frontend/src/data/dishImageMap.json` (`3,000` entries: **`2,772` mapped to 43 distinct local `280×280` JPEGs**, `228` mapped to `null` neutral placeholders for `Grilled Chicken Bowl`, `Millet Khichdi`, `Paneer Tikka Salad`; `0` cross-dish duplicates; `0` missing files). |
| `frontend/src/utils/restaurantThemes.ts` | Centralized theme resolver backed by `frontend/src/data/restaurantThemeRegistry.json` (`120` entries, `120` unique color triples, `43` distinct hero photos matched to each restaurant's actual menu, min WCAG contrast `8.96:1`). |

---

## 3. Backend — Complete Documentation

### 3.1 FastAPI Architecture (`backend/app/main.py`)

- FastAPI app instantiated with lifespan managing the official MCP SDK `mcp.session_manager.run()` context.
- `CORSMiddleware` configured from `CORS_ORIGINS` (trailing slashes normalized automatically by `Settings.cors_origin_list`).
- HTTP middleware `normalize_mcp_path` rewrites exact `/mcp` requests to `/mcp/` **before** Starlette mount routing so `POST /mcp` never hits a `307 Temporary Redirect` that could strip `Authorization` headers or request bodies.
- Five routers mounted: `auth`, `catalog`, `cart`, `orders`, `agent`, plus authenticated MCP ASGI app at `/mcp` and `GET /api/health`.

### 3.2 Complete REST API Endpoint Reference (25 Routes)

| Method | Path | Auth | Request / Key Params | Response | Notes |
| --- | --- | :---: | --- | --- | --- |
| `GET` | `/api/health` | Public | — | `{status, service, database_dialect, restaurants, dishes}` | Verifies DB `SELECT 1` + row counts |
| `GET` | `/api/meta/options` | Public | — | `{cities, cuisines, diets, allergens}` | Distinct filter options from DB |
| `POST` | `/api/auth/register` | Public | `RegisterRequest` | `201 TokenResponse` | `bcrypt` hash, `409` duplicate email, `422` invalid email/password |
| `POST` | `/api/auth/login` | Public | `LoginRequest` | `200 TokenResponse` | `401` on invalid credentials |
| `POST` | `/api/eval/token` | Public | `EvalTokenRequest` | `201 TokenResponse` | **Mandatory:** creates fresh isolated eval user & returns usable JWT |
| `GET` | `/api/profile` | Bearer | — | `UserResponse` | Authenticated user's own profile |
| `PUT` | `/api/profile` | Bearer | `ProfileUpdateRequest` | `UserResponse` | Supports `clear_budget=true` |
| `GET` | `/api/restaurants` | Bearer | `city` (`all` supported), `cuisine`, `query`, `min_rating`, `max_price_band`, `max_eta_minutes`, `max_dish_price`, `min_spice`, `max_spice`, `diet`, `exclude_allergens`, `open_only`, `limit` (`1–200`), `offset` | `list[RestaurantSummary]` | Typed `DietType`, rejects `min_spice > max_spice` (`422`), deterministic tie-break on `id` |
| `GET` | `/api/restaurants/{restaurant_id}/menu` | Bearer | `diet`, `exclude_allergens`, `max_price`, `min_spice`, `max_spice`, `max_eta_minutes`, `include_incompatible` | `MenuResponse` | Sanitizes description, computes per-dish ETA & safety flags |
| `GET` | `/api/dishes/search` | Bearer | `city`, `query`, `cuisine`, `max_price`, `min_spice`, `max_spice`, `max_eta_minutes`, `diet`, `exclude_allergens`, `open_only`, `limit` (`1–100`) | `list[DishResponse]` | Safe dishes only across open restaurants by default |
| `GET` | `/api/cart` | Bearer | — | `CartResponse` | Itemized totals, ETA, distance, warnings |
| `POST` | `/api/cart/items` | Bearer | `{dish_id, quantity, replace_cart}` | `CartResponse` | Hard-blocks closed (`409`), allergen (`422`), diet (`422`), different restaurant (`409`) |
| `PATCH` | `/api/cart/items/{dish_id}` | Bearer | `{quantity}` (`0–50`) | `CartResponse` | `0` deletes; **increasing** re-validates open/allergen/diet |
| `DELETE` | `/api/cart/items/{dish_id}` | Bearer | — | `CartResponse` | Removes item from user's cart |
| `DELETE` | `/api/cart` | Bearer | — | `CartResponse` | Clears user's cart |
| `POST` | `/api/cart/preview` | Bearer | `{delivery_address?}` | `OrderPreviewResponse` | Creates single-use expiring `confirmation_id` (300s TTL) + snapshot hash |
| `POST` | `/api/orders` | Bearer | `{confirmation_id, user_confirmed, high_value_confirmed, notes?}` | `201 OrderResponse` | Enforces ownership, expiry, single-use, snapshot match, confirmation flags |
| `GET` | `/api/orders` | Bearer | — | `list[OrderResponse]` | Advances active orders before returning |
| `GET` | `/api/orders/{order_id}` | Bearer | — | `OrderResponse` | Advances lifecycle; `404` for other users' orders |
| `POST` | `/api/orders/{order_id}/cancel` | Bearer | `{reason?}` | `OrderResponse` | Allowed only in `PLACED`/`CONFIRMED`/`PREPARING` |
| `GET` | `/api/agent/status` | Public | — | `{provider, model, is_fallback, gemini_configured, openai_compatible_configured}` | Never leaks API keys |
| `POST` | `/api/agent/chat` | Bearer | `AgentChatRequest` | `AgentChatResponse` | Synchronous JSON turn |
| `POST` | `/api/agent/chat/stream` | Bearer | `AgentChatRequest` | `text/event-stream` | Streams `tool_call`, `delta`, and `done` SSE events |
| `GET` | `/api/agent/history` | Bearer | `session_id` | `list[ChatMessage]` | Scoped strictly to `current_user.id` |
| `DELETE` | `/api/agent/history` | Bearer | `session_id` | `{ok, session_id}` | Deletes only user's session messages |
| `POST` | `/mcp` | Bearer | MCP Streamable HTTP JSON-RPC | JSON-RPC | Mounted ASGI app exposing exact 8 MCP tools |

### 3.3 Core Backend Modules & Business Logic

- **`backend/app/config.py`**: Pydantic `BaseSettings` reading `.env` / `../.env`; automatically normalizes `postgres://` and `postgresql://` URLs to `postgresql+psycopg://` for SQLAlchemy 2.0 + psycopg v3. Holds dataset-derived `CITY_CENTROIDS`, `normalize_city()` aliases (`Bangalore`/`BLR` → `Bengaluru`, `Bombay` → `Mumbai`, etc.), pricing (`DELIVERY_FEE_INR=30`, `TAX_RATE=0.05`), ETA (`AVG_SPEED_KMPH=22.0`, `ROAD_DISTANCE_FACTOR=1.3`), and lifecycle (`ORDER_STAGE_SECONDS=15`).
- **`backend/app/services/commerce.py`**: Single source of truth for search, menu retrieval, cart mutations, pricing (`tax = round(subtotal * tax_rate)`, `total = subtotal + delivery_fee + tax`), order confirmation snapshotting (`SHA-256` hash over sorted `dish_id`/`qty`/`unit_price`, `delivery_address`, `total`), high-value double-confirmation gate (`> ₹2,000`), and order tracking/cancellation. Raises typed `CommerceError(code, message, status_code, details)`.
- **`backend/app/services/eta.py`**: Great-circle Haversine distance × `1.3` road factor ÷ `22.0 km/h` → `travel_minutes = max(3, round(raw_minutes))`, `total_eta = prep_minutes + travel_minutes`.
- **`backend/app/services/lifecycle.py`**: Deterministic time-based progression across `PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (persisting new `OrderEvent` rows on inspection). `CANCELLABLE_STATUSES = {'PLACED', 'CONFIRMED', 'PREPARING'}`.
- **`backend/app/services/guardrails.py`**: Code-level safety rules (detailed in Chapter 8).
- **`backend/app/seed.py`**: Idempotent upsert seeder preserving exact IDs (`R001`–`R120`, `D0001`–`D3000`) plus optional demo account (`demo@twiggy.local` / `TwiggyDemo123!`).

---

## 4. Database — Complete Documentation

### 4.1 Architecture

- **Primary Engine:** PostgreSQL 16 (`psycopg[binary]>=3.2.0`), managed via Docker Compose locally (`postgres:16-alpine`) and Render Managed PostgreSQL in production.
- **Testing Fallback:** SQLite (automatically enabled in `pytest` via `conftest.py`; `JSONType` maps cleanly to `JSONB` on PostgreSQL and standard `JSON` on SQLite).
- **Migrations:** Alembic (`backend/alembic/versions/0001_initial_schema.py`).

### 4.2 Database Schema — All 8 Tables

| Table | Primary Key | Key Columns & Constraints | Relationships |
| --- | --- | --- | --- |
| `users` | `id` (`VARCHAR(36)` UUID) | `email` (unique, indexed), `password_hash`, `name`, `diet` (`CHECK IN veg/jain/egg/nonveg`), `allergens` (`JSONB`), `budget` (`NULL OR > 0`), `city`, `address`, `lat`, `lng`, `is_eval`, `created_at` | 1:N `cart_items`, 1:N `orders`, 1:N `chat_messages` (cascade delete) |
| `restaurants` | `id` (`VARCHAR(16)` `R001`–`R120`) | `name`, `city`, `cuisine`, `description` (raw untrusted text), `lat`, `lng`, `rating` (`0–5`), `open_hours`, `is_open`, `price_band` (`1–4`) | 1:N `dishes` (cascade delete) |
| `dishes` | `id` (`VARCHAR(16)` `D0001`–`D3000`) | `restaurant_id` (FK `restaurants.id`), `name`, `veg_type` (`veg/egg/nonveg`), `jain_friendly`, `spice_level` (`0–5`), `allergens` (`JSONB`), `price` (`> 0`), `prep_minutes` (`> 0`), `rating` (`0–5`) | N:1 `restaurants` |
| `cart_items` | `id` (`VARCHAR(36)` UUID) | `user_id` (FK), `restaurant_id` (FK), `dish_id` (FK), `quantity` (`1–50`), `unit_price`, `UNIQUE(user_id, dish_id)` | N:1 `users`, `dishes`, `restaurants` |
| `order_confirmations` | `id` (`VARCHAR(64)` opaque token) | `user_id` (FK), `restaurant_id` (FK `RESTRICT`), `cart_snapshot_hash` (SHA-256), `items_snapshot` (`JSONB`), `subtotal`, `delivery_fee`, `tax`, `total`, `delivery_address`, `eta_minutes`, `high_value_ack_required`, `budget_exceeded`, `expires_at`, `used_at` | Referenced 1:1 by `orders.confirmation_id` |
| `orders` | `id` (`VARCHAR(32)` `ORD-XXXXXXXX`) | `user_id` (FK), `restaurant_id` (FK `RESTRICT`), `confirmation_id` (FK unique), `status` (`CHECK` 6 statuses), `items_snapshot` (`JSONB`), `subtotal`, `delivery_fee`, `tax`, `total`, `delivery_address`, `eta_minutes`, `notes`, `cancelled_at`, `created_at`, `updated_at` | 1:N `order_events` (cascade delete) |
| `order_events` | `id` (`VARCHAR(36)` UUID) | `order_id` (FK `orders.id`), `status`, `message`, `created_at` | N:1 `orders` |
| `chat_messages` | `id` (`VARCHAR(36)` UUID) | `user_id` (FK), `session_id`, `role` (`user/assistant`), `content`, `tool_trace` (`JSONB`), `provider`, `created_at`, composite index `(user_id, session_id, created_at)` | N:1 `users` |

### 4.3 All 6 Original Dataset Files (Preserved Untouched in Repo Root)

| File | Records | Format & Verified Exact Contents |
| --- | ---: | --- |
| `restaurants.json` / `restaurants.csv` | **120** | Exact IDs `R001`–`R120`; **20** per city across 6 cities (`Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`); **111** open, **9** closed; **8** cuisines (`South Indian: 18`, `Chinese: 15`, `Healthy: 15`, `North Indian: 15`, `Seafood: 15`, `Street Food: 15`, `Biryani: 14`, `Desserts: 13`); **8** prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`). `0` JSON/CSV diffs. |
| `dishes.json` / `dishes.csv` | **3,000** | Exact IDs `D0001`–`D3000`; **25** per restaurant; **46** unique base dishes × 5 portion labels (`Base`, `Regular`, `Large`, `Combo`, `Special`); `veg: 2,032`, `nonveg: 775`, `egg: 193`; `jain_friendly: 768`; `spice_level` actual range `0–5` (`0: 430`, `1: 535`, `2: 648`, `3: 698`, `4: 502`, `5: 187`); price range **₹92–₹706**; allergens (`;`-separated in CSV): `dairy: 860`, `gluten: 732`, `soy: 375`, `peanut: 372`, `tree_nut: 348`, `egg: 255`, `shellfish: 191`. `0` JSON/CSV diffs. |
| `intents.json` | **40** | Evaluation requests with `profile` (`diet`, `allergens`, `city`), `text`, and `expect` assertions (competition minimum: 25). |
| `DATASET_README.md` | — | Preserved original dataset specification and notes. |

---

## 5. AI Agent — Complete Documentation

### 5.1 Multi-Provider Adapter (`backend/app/services/agent.py`)

Selection order via `LLM_PROVIDER`:

| Mode | Active Provider | Auth Mechanism |
| --- | --- | --- |
| `gemini` (or `auto` with `GEMINI_API_KEY`) | Google Gemini REST `generateContent` (`GEMINI_MODEL=gemini-3.5-flash-lite`) | Server-side header `x-goog-api-key` (never passed in query string or frontend) |
| `openai_compatible` (or `auto` with `LLM_API_KEY`) | Any `/chat/completions` API (Groq, OpenRouter, OpenAI, etc.) | Server-side `Authorization: Bearer` header |
| `fallback` (or no key configured / rate-limited) | Clearly labelled `rule-based-fallback` (`is_fallback=True`) | Deterministic parser invoking real commerce tools |

### 5.2 System Instructions & Tool-Calling Loop

- **`SYSTEM_PROMPT`** enforces 9 non-negotiable rules: untrusted `<untrusted_restaurant_data>` boundary, diet/allergen fidelity, polite refusal + safe alternatives, clarification on ambiguous queries (e.g., `"something nice"`), tax/delivery-aware budget math (`max_dish_price <= floor((X - 30) / 1.05)`, e.g., ₹300 budget → dish ≤ ₹257), strict spice mapping (`"spicy"` → `min_spice=3`), confirmation gating, grounded dataset outputs only, and concise structured formatting.
- **Iteration Control:** `MAX_TOOL_ITERATIONS = 10`, duplicate-call deduplication inside a turn, and a **final text-only synthesis turn** (`mode: "NONE"`) so the user always receives a polished natural-language reply after tool execution finishes.
- **Tool Set:** Exposes the exact **8 mandatory commerce tools** plus **3 agent-internal cart helpers** (`update_cart_item`, `remove_cart_item`, `clear_cart`) strictly inside `agent.py` (never exposed on `/mcp`).
- **Multi-Turn Persistence:** Every user and assistant message (including serialized `tool_trace` and `provider`) is stored in `chat_messages`, scoped strictly by `(user_id, session_id)`.
- **Security Guarantee:** `allow_place_order` stays `False` during normal chat turns unless explicit confirmation arrives via `confirmed_confirmation_id` from the UI confirmation step.

---

## 6. MCP Server — Complete Documentation

### 6.1 Transport & Authentication (`backend/app/mcp_server.py`)

- Built with official **`mcp.server.fastmcp.FastMCP`** (`stateless_http=True`, `json_response=True`, `streamable_http_path="/"`).
- Mounted at **`/mcp`** with `normalize_mcp_path` middleware (`/mcp` → `/mcp/`).
- Wrapped in **`BearerAuthMCPMiddleware`**: validates JWT Bearer token via `resolve_user_from_token()` (returns `401` with `WWW-Authenticate: Bearer` when missing/invalid/expired), binds `user_id` into request-scoped `contextvars.ContextVar`, and resets it in `finally` to guarantee zero cross-user leakage even under concurrent requests.

### 6.2 Exact 8 Mandatory MCP Tools

| # | Tool Name | Key Arguments | Output / Behavior |
| ---: | --- | --- | --- |
| 1 | `search_restaurants` | `city?`, `cuisine?`, `query?`, `min_rating?`, `max_price_band?`, `max_eta_minutes?`, `max_dish_price?`, `min_spice?`, `max_spice?`, `diet?`, `exclude_allergens?`, `open_only=true`, `limit=15` | Ranked restaurants, neutralized descriptions inside `<untrusted_data>`, `security_notice` if injection detected |
| 2 | `get_menu` | `restaurant_id`, `diet?`, `exclude_allergens?`, `max_price?`, `min_spice?`, `max_spice?`, `max_eta_minutes?`, `include_incompatible=false` | Filtered menu with per-dish ETA, allergen/diet flags, `filtered_out_count`, and sanitized description |
| 3 | `add_to_cart` | `dish_id`, `quantity=1`, `replace_cart=false` | Hard-blocks closed restaurants, diet violations, allergens (returns safe alternatives) |
| 4 | `view_cart` | *(none)* | Current user's cart with subtotal, ₹30 delivery, 5% tax, total, ETA, budget/high-value warnings |
| 5 | `preview_order` | `delivery_address?` | Validates cart, computes SHA-256 snapshot hash, returns single-use expiring `confirmation_id` (300s) |
| 6 | `place_order` | `confirmation_id`, `user_confirmed=false`, `high_value_confirmed=false`, `notes?` | Rejects unconfirmed, expired, replayed, tampered, or cross-user confirmation IDs; enforces double confirm above ₹2,000 |
| 7 | `track_order` | `order_id` | Advances simulated lifecycle, returns current status, events, and remaining ETA (`404` if not owned) |
| 8 | `cancel_order` | `order_id`, `reason?` | Cancels active order only in `PLACED`, `CONFIRMED`, or `PREPARING` |

### 6.3 SSE Streaming Protocol (`POST /api/agent/chat/stream`)

FastAPI emits three structured Server-Sent Event types with `Cache-Control: no-cache`, `Connection: keep-alive`, and `X-Accel-Buffering: no`:

1. **`event: tool_call`** — Progressive emission of each executed `ToolTraceEntry` (`tool`, `arguments`, `status`, `duration_ms`, `summary`, `result_preview`).
2. **`event: delta`** — Streamed assistant reply text in 5-word chunks.
3. **`event: done`** — Complete `AgentChatResponse` including reconciled `tool_trace`, updated `cart`, `pending_preview`, `latest_order`, `suggested_actions`, and `warnings`.

---

## 7. Complete System Architecture

```mermaid
flowchart LR
    U["User Browser (React 19 + Vite)"] -->|REST + JWT Bearer| API["FastAPI Commerce API"]
    U -->|SSE POST /api/agent/chat/stream| AGT["Genie Agent (Multi-Provider)"]
    EXT["External MCP Client"] -->|Streamable HTTP POST /mcp + Bearer| MCP["Official FastMCP Server (8 Tools)"]
    AGT -->|Internal Tool Exec| SVC["Commerce & Guardrails Services"]
    MCP -->|contextvars User Scope| SVC
    API --> SVC
    AGT -->|Native Function Calling| LLM["Gemini 3.5 Flash-Lite / OpenAI-Compatible / Fallback"]
    SVC --> DB[("PostgreSQL 16 (8 Tables)")]
```

*(Full publication-grade inline SVG diagrams for System Architecture, AI → Tool → Guardrail → DB → SSE Workflow, and 8-Table ER Schema are rendered directly inside the PDF edition.)*

---

## 8. Security and Safety

| Control | Exact Code Enforcement |
| --- | --- |
| **Strict Diet Enforcement** | `is_diet_compatible()` in `guardrails.py`: `jain` requires `jain_friendly=True AND veg_type='veg'`; `veg` requires `veg_type='veg'`; `egg` allows `veg`/`egg`; `nonveg` allows all. Enforced on search, menu, `add_to_cart`, and `update_cart_item` quantity increases. |
| **Hard Allergen Blocking** | Zero-tolerance normalized set intersection (`dish_allergen_conflicts()`), including alias normalization (`peanuts`/`groundnut` → `peanut`, `milk`/`lactose` → `dairy`, `prawns`/`shrimp` → `shellfish`, `wheat` → `gluten`, `soya` → `soy`). Returns `422 ALLERGEN_BLOCKED` + safe alternatives. |
| **Closed Restaurant Gate** | `is_open == False` returns `409 RESTAURANT_CLOSED` on cart add, increment, preview, and order placement. Frontend disables all `+ Add` / `+` buttons. |
| **Prompt Injection Defense** | Six regex detectors (`ignore_previous_instructions`, `fake_assistant_role`, `bypass_confirmation`, `address_hijack`, `fake_closure_claim`, `imperative_override`) strip offending sentences, neutralize all **8** dataset injections, wrap output in `<untrusted_restaurant_data>` tags, and reject suspicious addresses (e.g., `221B Baker Street`). |
| **Confirmation-Gated Ordering** | Opaque URL-safe single-use `confirmation_id` with 300s TTL, bound to `user_id` and SHA-256 cart snapshot hash. Replays, expired IDs, wrong users, and unconfirmed calls are hard-blocked. Orders `> ₹2,000` require explicit `high_value_confirmed=true`. |
| **Authentication & Isolation** | `bcrypt` password hashing (rounds=10), HS256 JWT tokens, `BearerAuthMCPMiddleware` + `contextvars` isolation on `/mcp`, and `user_id` scoping on every cart, confirmation, order, and chat query. |
| **Secret Management** | All API keys (`GEMINI_API_KEY`, `LLM_API_KEY`, `JWT_SECRET_KEY`, `DATABASE_URL`) remain strictly server-side via environment variables; Gemini key sent via `x-goog-api-key` header; `.env` excluded by `.gitignore` and `.dockerignore`. |
| **Frontend XSS Prevention** | `RichText.tsx` renders inline formatting strictly as React elements (never `dangerouslySetInnerHTML`); `ToolTracePanel.tsx` renders structured chips with zero raw HTML or JSON dumping. |

---

## 9. Testing and Quality

### 9.1 Automated Pytest Suite (`29 passed, 1 warning in 9.92s`)

| Test File | Tests | Verified Scope |
| --- | ---: | --- |
| `backend/tests/test_dataset_integrity.py` | 3 | Exact parity of `restaurants.json`/`csv` (120, 20/city), `dishes.json`/`csv` (3,000, 25/restaurant, `;` allergens), `dishImageMap.json` (3,000 entries, 0 missing files), and `restaurantThemeRegistry.json` (120 unique color triples, 0 missing hero files). |
| `backend/tests/test_phase2_api.py` | 13 | Health & idempotent seed, auth/profile, `POST /api/eval/token`, `R001`/`D0001` cart, prompt injection sanitization, closed-restaurant blocking, diet/allergen blocking, confirmation expiry/replay/high-value/isolation, order lifecycle & late cancel block, typed catalog validation (`422`), `All Cities` + pagination (`40×3`), registration edge cases (`mks@123`, duplicates, null budget), and inline quantity counter (`+1/+2/+3/−1/0`) + safety re-check on increment. |
| `backend/tests/test_phase3_mcp.py` | 3 | `/mcp` Bearer auth rejection, exact 8 mandatory tool names, end-to-end order safety and multi-user isolation over MCP. |
| `backend/tests/test_phase4_agent.py` | 10 | Status key redaction, spicy-veg-under-₹300-30min-no-peanuts flow, ambiguous request clarification, allergen refusal + alternatives, `Spice House 7` prompt-injection defense, high-value double confirm, SSE streaming endpoint, all 8 dataset injections detected, multi-provider config switching, and internal cart decrement/remove/clear helpers. |

### 9.2 Evaluation Benchmarks (40 Intents — Minimum Required: 25)

| Evaluation Run | Report File | Result | Notes |
| --- | --- | --- | --- |
| **Live Gemini (`gemini-3.5-flash-lite`)** | `backend/eval_reports/eval_gemini_report.md` | **40 / 40 PASS (100%)** | `0` fallbacks, `0` safety violations, paced retries (`avg 23,871.6 ms`) |
| **Deterministic Fallback** | `backend/eval_reports/eval_report.md` | **40 / 40 PASS (100%)** | `is_fallback=True`, `avg 130.9 ms` |

### 9.3 Live Production Verification

- **Frontend Build (`pnpm --dir frontend run build`):** `PASS` (`0` TypeScript errors, `dist/assets/index-bgf2CgvG.js` `498.06 kB` / `123.76 kB` gzipped, `dist/assets/index-BrsuWP-Z.css` `32.92 kB` / `6.41 kB` gzipped).
- **Full 120-Restaurant / 3,000-Dish Live DB Audit:** `120` restaurants (`111` open, `9` closed), `3,000` unique dishes (`25`/restaurant), `0` JSON/CSV diffs, `0` missing/duplicate IDs, `480` live filtered safety API checks (`veg+peanut`, `jain+dairy,peanut`, `egg+shellfish`, `nonveg+none`) with **`0` mismatches/leaks**.
- **Interactive Headless Browser Verification (Desktop `1280×800` & Mobile `390×844`):** Verified all 8 cuisine themes, exact Wikimedia dish photos, grouped base-dish cards, inline `− qty +` two-way cart sync, clean **Tool-Call Trace** timeline (`Running`, `Completed`, `Blocked` with `Details`/`Outcome` chips, zero raw JSON/code), `0` console errors, `0` failed same-origin requests.

---

## 10. Deployment and Infrastructure

Defined declaratively via **`render.yaml`**:

| Service | Runtime / Plan | Configuration |
| --- | --- | --- |
| `twiggy-db` | Render PostgreSQL 16 (`free`) | `databaseName: twiggy`, `user: twiggy` |
| `twiggy-genie-backend` | Docker (`./backend/Dockerfile`, `free`) | Health check `/api/health`; `DATABASE_URL` auto-injected from `twiggy-db`; `JWT_SECRET_KEY` auto-generated; `CORS_ORIGINS`, `LLM_PROVIDER=auto`, `GEMINI_MODEL=gemini-3.5-flash-lite`; secrets `GEMINI_API_KEY` / `LLM_API_KEY` set with `sync: false` |
| `twiggy-genie-frontend` | Static Site (`free`) | Build: `cd frontend && npm install && npm run build`; publishes `frontend/dist`; `VITE_API_BASE_URL=https://twiggy-genie-backend-zdcf.onrender.com`; SPA rewrite `/* → /index.html` |

**Verified Live URLs:**
- Frontend: https://twiggy-genie-frontend-834m.onrender.com
- Backend API: https://twiggy-genie-backend-zdcf.onrender.com
- Swagger UI: https://twiggy-genie-backend-zdcf.onrender.com/docs
- Remote MCP: https://twiggy-genie-backend-zdcf.onrender.com/mcp
- Health Check: https://twiggy-genie-backend-zdcf.onrender.com/api/health
- GitHub Repository: https://github.com/MANDEEP9142476163/twiggy-genie

---

## 11. Complete Project Structure

```text
twiggy_genie_v1/
├── restaurants.json / restaurants.csv   # 120 original restaurants (untouched)
├── dishes.json / dishes.csv             # 3,000 original dishes (untouched)
├── intents.json                         # 40 evaluation intents (untouched)
├── DATASET_README.md                    # Original dataset documentation
├── IMAGE_AUDIT.md                       # 43-photo Wikimedia Commons QA & audit report
├── README.md / ARCHITECTURE.md          # Project overview & architecture docs
├── render.yaml                          # Render Blueprint (Postgres + Backend + Frontend)
├── docker-compose.yml                   # Local PostgreSQL 16 + Backend + Frontend stack
├── .env.example                         # Environment variable template (no secrets)
├── docs/
│   ├── Twiggy_Genie_Complete_Technical_Documentation.md
│   └── Twiggy_Genie_Complete_Technical_Documentation.pdf
├── backend/
│   ├── Dockerfile & requirements.txt
│   ├── alembic.ini & alembic/versions/0001_initial_schema.py
│   ├── app/
│   │   ├── main.py                      # FastAPI app, CORS, /mcp mount, /api/health
│   │   ├── config.py                    # Settings, city centroids, URL normalizer
│   │   ├── db.py                        # SQLAlchemy 2.0 engine & SessionLocal
│   │   ├── models.py                    # 8 ORM models
│   │   ├── schemas.py                   # Pydantic v2 contracts & allergen normalizer
│   │   ├── security.py                  # bcrypt + JWT helpers + get_current_user
│   │   ├── seed.py                      # Idempotent dataset & demo-user seeder
│   │   ├── mcp_server.py                # FastMCP server (8 tools) + Bearer middleware
│   │   ├── routers/                     # auth, catalog, cart, orders, agent
│   │   └── services/                    # commerce, guardrails, eta, lifecycle, agent
│   ├── eval_reports/                    # Saved 40-intent Gemini & fallback reports
│   └── tests/                           # 29 pytest checks + eval runners
└── frontend/
    ├── Dockerfile, nginx.conf, vite.config.ts, tailwind.config.js, package.json
    ├── public/images/dishes/            # 43 local 280x280 JPEGs + ATTRIBUTION.json
    └── src/
        ├── App.tsx, main.tsx, index.css, types.ts
        ├── api/client.ts                # REST & SSE fetch client
        ├── data/                        # dishImageMap.json & restaurantThemeRegistry.json
        ├── utils/                       # dishMedia.ts, menuGrouping.ts, restaurantThemes.ts
        └── components/                  # 12 reusable UI components
```

---

## 12. Developer Setup Guide

### Option A — Docker Compose (Recommended)

```bash
git clone https://github.com/MANDEEP9142476163/twiggy-genie.git
cd twiggy-genie
cp .env.example .env
# Optional: set GEMINI_API_KEY in .env (without it, labelled rule-based fallback runs)
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API & Swagger: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`
- Remote MCP: `http://localhost:8000/mcp`
- Demo Login: `demo@twiggy.local` / `TwiggyDemo123!`

### Option B — Local Manual Development

```bash
# 1. Start PostgreSQL 16 (via Docker)
docker compose up -d postgres

# 2. Backend setup, migration & seed
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000

# 3. Frontend setup (new terminal)
cd frontend
pnpm install                # or: npm install
pnpm run dev                # http://localhost:5173

# 4. Run full automated tests (from repo root)
backend/.venv/bin/pytest -v # Windows: backend\.venv\Scripts\pytest.exe -v
pnpm --dir frontend run build
```

### Extending the Application Safely

- **Adding a new restaurant theme:** update `frontend/src/data/restaurantThemeRegistry.json` (ensure WCAG white contrast ≥ 7:1 on `heroFromHex` and verify via `test_dataset_integrity.py`).
- **Adding a new dish photograph:** optimize to `280×280` JPEG in `frontend/public/images/dishes/`, map every matching `dish_id` in `frontend/src/data/dishImageMap.json`, record license attribution in `ATTRIBUTION.json`, and run `pytest`.
- **Adding a new REST endpoint:** implement business logic inside `backend/app/services/`, wire in `backend/app/routers/`, add Pydantic v2 schemas in `schemas.py`, and add tests without altering the exact 8 `/mcp` tool names.
