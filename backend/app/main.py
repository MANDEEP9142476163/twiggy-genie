"""FastAPI application entrypoint for Twiggy Genie Commerce API."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.mcp_server import build_mcp_asgi_app, mcp
from app.models import Dish, Restaurant
from app.routers import agent, auth, cart, catalog, orders

settings = get_settings()

# Build the Streamable HTTP MCP sub-app BEFORE entering lifespan so session_manager is initialized.
mcp_asgi_app = build_mcp_asgi_app()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="India AI Open Round 2 — Twiggy Commerce API, Remote MCP Server (/mcp), and Genie AI Agent.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(catalog.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(agent.router)

# Mount authenticated remote MCP server (Streamable HTTP) at /mcp
# Normalize exact "/mcp" -> "/mcp/" before routing so clients calling POST /mcp
# never hit a 307 redirect that could drop POST bodies or Authorization headers.
@app.middleware("http")
async def normalize_mcp_path(request, call_next):
    if request.scope.get("path") == "/mcp":
        request.scope["path"] = "/mcp/"
        if "raw_path" in request.scope:
            request.scope["raw_path"] = b"/mcp/"
    return await call_next(request)


app.mount("/mcp", mcp_asgi_app)


@app.get("/api/health", tags=["health"])
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    restaurant_count = db.query(Restaurant).count()
    dish_count = db.query(Dish).count()
    return {
        "status": "ok",
        "service": settings.app_name,
        "database_dialect": db.bind.dialect.name if db.bind else "unknown",
        "restaurants": restaurant_count,
        "dishes": dish_count,
    }
