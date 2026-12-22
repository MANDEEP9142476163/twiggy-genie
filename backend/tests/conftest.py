"""Shared pytest fixtures using an isolated SQLite database seeded from the real dataset."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use isolated temp DB path before importing app modules.
TEST_DB_PATH = BACKEND_DIR / "tests" / "_test_twiggy.db"
os.environ.setdefault("DATABASE_URL", f"sqlite:///{TEST_DB_PATH.as_posix()}")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-automated-tests-only-1234567890")
os.environ.setdefault("ORDER_STAGE_SECONDS", "5")
os.environ.setdefault("LLM_PROVIDER", "fallback")

from app.config import get_settings  # noqa: E402
from app.db import Base, get_db  # noqa: E402
from app.seed import seed_database  # noqa: E402
import app.db as db_module  # noqa: E402
import app.main as main_module  # noqa: E402


@pytest.fixture(scope="session")
def test_engine(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("db") / "twiggy_test.sqlite"
    url = f"sqlite:///{db_file.as_posix()}"
    eng = create_engine(url, connect_args={"check_same_thread": False}, future=True)

    @event.listens_for(eng, "connect")
    def _fk_pragma(dbapi_connection, _record):
        cur = dbapi_connection.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(bind=eng)
    testing_session = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)

    # Point global SessionLocal to test DB so MCP / background callers also use the isolated DB.
    db_module.engine = eng
    db_module.SessionLocal = testing_session

    with testing_session() as db:
        summary = seed_database(db, dataset_dir=get_settings().resolved_dataset_dir, create_demo_user=True)
        assert summary["restaurants_total"] == 120
        assert summary["dishes_total"] == 3000

    yield eng
    eng.dispose()
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


@pytest.fixture()
def db_session(test_engine):
    session_factory = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="session")
def client(test_engine):
    session_factory = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    def _override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = _override_get_db
    with TestClient(main_module.app) as c:
        yield c
    main_module.app.dependency_overrides.clear()


@pytest.fixture()
def make_eval_user(client):
    def _create(**profile):
        payload = {"diet": "veg", "allergens": [], "city": "Bengaluru", **profile}
        resp = client.post("/api/eval/token", json=payload)
        assert resp.status_code == 201, resp.text
        data = resp.json()
        return data["access_token"], data["user"], {"Authorization": f"Bearer {data['access_token']}"}

    return _create
