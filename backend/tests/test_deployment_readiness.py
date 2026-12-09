"""Deployment readiness tests: Supabase Postgres URLs, CORS, production secrets, frontend config."""
import json
from pathlib import Path
import re

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import NullPool

import config
import db
import load_seed
from main import app

BACKEND_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BACKEND_DIR.parent / "frontend"


def test_postgres_url_normalization_and_engine_selection():
    assert db.normalize_database_url("postgres://user:pass@db.supabase.co:5432/postgres") == (
        "postgresql+psycopg://user:pass@db.supabase.co:5432/postgres"
    )
    assert db.normalize_database_url("postgresql://user:pass@db.supabase.co:5432/postgres") == (
        "postgresql+psycopg://user:pass@db.supabase.co:5432/postgres"
    )
    assert db.normalize_database_url("postgresql+psycopg://user:pass@localhost:5432/seatdesk") == (
        "postgresql+psycopg://user:pass@localhost:5432/seatdesk"
    )
    assert db.normalize_database_url("") == db.DEFAULT_SQLITE_URL

    tx_url = db.normalize_database_url("postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres")
    tx_kwargs = db.build_engine_kwargs(tx_url)
    assert tx_kwargs["poolclass"] is NullPool
    assert tx_kwargs["connect_args"]["sslmode"] == "require"
    assert tx_kwargs["connect_args"]["prepare_threshold"] is None

    session_url = db.normalize_database_url("postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres")
    session_kwargs = db.build_engine_kwargs(session_url)
    assert session_kwargs["pool_pre_ping"] is True
    assert session_kwargs["pool_recycle"] == 300
    assert session_kwargs["connect_args"]["sslmode"] == "require"
    assert session_kwargs["connect_args"]["prepare_threshold"] is None

    sqlite_kwargs = db.build_engine_kwargs(db.DEFAULT_SQLITE_URL)
    assert sqlite_kwargs == {"connect_args": {"check_same_thread": False}}

    pg_engine = db.build_engine("postgresql://postgres:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres")
    assert pg_engine.dialect.name == "postgresql"
    assert pg_engine.dialect.driver == "psycopg"
    pg_engine.dispose()


def test_cors_origins_env_parsing_and_wildcard_rejection():
    assert config.parse_cors_origins("http://localhost:5500, https://seatdesk.vercel.app/") == [
        "http://localhost:5500",
        "https://seatdesk.vercel.app",
    ]
    assert config.parse_cors_origins("") == ["http://localhost:5500"]
    with pytest.raises(ValueError):
        config.parse_cors_origins("*")


def test_production_jwt_secret_validation(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", config.DEV_JWT_SECRET_PLACEHOLDER)
    with pytest.raises(RuntimeError):
        config.validate_production_config()

    monkeypatch.setenv("JWT_SECRET", "short")
    with pytest.raises(RuntimeError):
        config.validate_production_config()

    monkeypatch.setenv("JWT_SECRET", "replace-with-a-real-random-secret-value-at-least-32-chars")
    with pytest.raises(RuntimeError):
        config.validate_production_config()

    monkeypatch.setenv("JWT_SECRET", "super-unique-render-production-jwt-secret-99887766")
    config.validate_production_config()


def test_safe_non_destructive_provisioning_if_empty():
    db.Base.metadata.drop_all(bind=db.engine)
    db.init_schema()
    counts = load_seed.load_if_empty()
    assert counts == {"users": 20, "routes": 10, "trips": 50, "bookings": 110, "ledger": 102}
    # Second invocation skips rather than destroying existing rows
    assert load_seed.load_if_empty() is None


def test_health_docs_redoc_and_configurable_cors_app():
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    assert client.get("/openapi.json").status_code == 200

    # Verify CORSMiddleware allows configured Vercel origin when instantiated with CORS_ORIGINS
    from fastapi import FastAPI

    probe_app = FastAPI()
    probe_app.add_middleware(
        CORSMiddleware,
        allow_origins=config.parse_cors_origins("http://localhost:5500,https://seatdesk-demo.vercel.app"),
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @probe_app.get("/ping")
    def _ping():
        return {"ok": True}

    probe_client = TestClient(probe_app)
    resp = probe_client.options(
        "/ping",
        headers={"Origin": "https://seatdesk-demo.vercel.app", "Access-Control-Request-Method": "GET"},
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "https://seatdesk-demo.vercel.app"


def test_database_error_handler_hides_internal_details():
    def _broken_db():
        raise SQLAlchemyError("postgresql://secret:password@host:5432/db")
        yield  # pragma: no cover

    app.dependency_overrides[db.get_db] = _broken_db
    try:
        client = TestClient(app, raise_server_exceptions=False)
        res = client.get("/trips")
        assert res.status_code == 503
        assert res.json() == {"detail": "Database service temporarily unavailable"}
        assert "password" not in res.text
    finally:
        app.dependency_overrides.clear()


def test_frontend_deployment_config_and_assets_exist():
    html = (FRONTEND_DIR / "index.html").read_text(encoding="utf-8")
    assert '<script src="js/config.js"></script>' in html
    assert 'id="footer-api-url"' in html
    assert "http://127.0.0.1:8000" not in html

    config_js = (FRONTEND_DIR / "js" / "config.js").read_text(encoding="utf-8")
    assert "window.SEATDESK_CONFIG" in config_js
    assert "API_BASE" in config_js

    api_js = (FRONTEND_DIR / "js" / "api.js").read_text(encoding="utf-8")
    assert "window.SEATDESK_CONFIG" in api_js

    vercel_cfg = json.loads((FRONTEND_DIR / "vercel.json").read_text(encoding="utf-8"))
    assert "headers" in vercel_cfg

    # Verify every CSS, JS, and icon asset referenced by index.html exists inside frontend/
    refs = re.findall(r'(?:src|href)="([^"#]+)"', html)
    for rel_path in refs:
        assert (FRONTEND_DIR / rel_path).is_file(), f"Missing frontend asset: {rel_path}"
