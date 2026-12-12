"""Centralized environment configuration and production security validation for SeatDesk."""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

DEV_JWT_SECRET_PLACEHOLDER = "seatdesk-dev-only-jwt-secret-key-2026-32chars"
DEFAULT_DEV_CORS_ORIGINS = (
    "http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501"
)

DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./seatdesk.db")
ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip().lower() or "development"
JWT_SECRET: str = os.getenv("JWT_SECRET", DEV_JWT_SECRET_PLACEHOLDER)
JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))

LLM_MODE: str = os.getenv("LLM_MODE", "mock").strip().lower() or "mock"
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
GEMINI_FALLBACK_TO_MOCK: bool = os.getenv("GEMINI_FALLBACK_TO_MOCK", "false").strip().lower() in ("1", "true", "yes")

# Optional Firebase integration settings
FIREBASE_PROJECT_ID: str = os.getenv("FIREBASE_PROJECT_ID", "").strip()
FIREBASE_WEB_API_KEY: str = os.getenv("FIREBASE_WEB_API_KEY", "").strip()
FIREBASE_AUTH_DOMAIN: str = os.getenv("FIREBASE_AUTH_DOMAIN", "").strip()
GOOGLE_APPLICATION_CREDENTIALS: str = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()

NOTIFICATIONS_LOG_PATH: Path = BASE_DIR / "notifications.log"


def get_environment() -> str:
    """Return the active runtime environment (development, test, or production)."""
    return (os.getenv("ENVIRONMENT", ENVIRONMENT) or "development").strip().lower()


def get_jwt_secret() -> str:
    """Return JWT signing key; reject missing, short, or placeholder secrets in production."""
    env = get_environment()
    raw = os.getenv("JWT_SECRET", "").strip()
    if env == "production":
        if (
            not raw
            or raw == DEV_JWT_SECRET_PLACEHOLDER
            or len(raw) < 32
            or "replace-with" in raw.lower()
            or "changeme" in raw.lower()
        ):
            raise RuntimeError(
                "Invalid JWT_SECRET for production: set a unique random secret of at least 32 characters."
            )
        return raw
    return raw or DEV_JWT_SECRET_PLACEHOLDER


def parse_cors_origins(raw_origins: str | None = None) -> list[str]:
    """Parse comma-separated CORS origins, defaulting safely to local dev origins."""
    raw = os.getenv("CORS_ORIGINS", DEFAULT_DEV_CORS_ORIGINS) if raw_origins is None else raw_origins
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    if "*" in origins:
        raise ValueError("Wildcard '*' is not allowed in CORS_ORIGINS; specify explicit origins.")
    return origins or ["http://localhost:5500"]


def validate_production_config() -> None:
    """Fail fast on unsafe production settings during server startup."""
    get_jwt_secret()
    parse_cors_origins()


CORS_ALLOWED_ORIGINS: list[str] = parse_cors_origins()
