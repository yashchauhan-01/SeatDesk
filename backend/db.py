"""Database engine, Supabase PostgreSQL/SQLite normalization, pooling, and session lifecycle."""
import os
from urllib.parse import urlparse

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

import config

DEFAULT_SQLITE_URL = f"sqlite:///{(config.BASE_DIR / 'seatdesk.db').as_posix()}"


def normalize_database_url(raw_url: str | None) -> str:
    """Normalize PostgreSQL/Supabase URL schemes to SQLAlchemy psycopg v3 format."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return DEFAULT_SQLITE_URL
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


def resolve_database_url() -> str:
    """Read DATABASE_URL from env, anchoring default relative SQLite file to backend/."""
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw or raw == "sqlite:///./seatdesk.db":
        return DEFAULT_SQLITE_URL
    return normalize_database_url(raw)


def build_engine_kwargs(normalized_url: str) -> dict:
    """Select dialect-safe connection and pooling settings for SQLite vs Supabase Postgres."""
    parsed = make_url(normalized_url)
    if parsed.drivername.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}}

    connect_args: dict[str, object] = {}
    host = (parsed.host or "").lower()
    if "sslmode" not in parsed.query and host not in {"", "localhost", "127.0.0.1", "::1"}:
        connect_args["sslmode"] = "require"

    is_pooler_host = "pooler.supabase.com" in host
    if parsed.port == 6543 or is_pooler_host:
        # Disable psycopg3 automatic server-side prepared statements on PgBouncer poolers.
        connect_args["prepare_threshold"] = None

    if parsed.port == 6543:
        # Supabase transaction pooler handles pooling externally.
        return {
            "poolclass": NullPool,
            "connect_args": connect_args,
        }

    return {
        "pool_pre_ping": True,
        "pool_recycle": 300,
        "pool_size": 5,
        "max_overflow": 10,
        "connect_args": connect_args,
    }


def build_engine(raw_url: str | None = None):
    """Construct a SQLAlchemy engine from raw_url or environment configuration."""
    normalized = normalize_database_url(raw_url) if raw_url is not None else resolve_database_url()
    eng = create_engine(normalized, **build_engine_kwargs(normalized))
    if normalized.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return eng


DATABASE_URL = resolve_database_url()
engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Declarative base class for all SeatDesk ORM models."""
    pass


def init_schema(target_engine=None) -> None:
    """Safely create missing database tables without dropping existing data."""
    import models  # noqa: F401  # Ensure all ORM models are registered on Base.metadata.

    Base.metadata.create_all(bind=target_engine or engine)


def get_db():
    """Yield a SQLAlchemy database session and always close it cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Keep urlparse imported only if external callers inspect URL components cleanly
_ = urlparse
