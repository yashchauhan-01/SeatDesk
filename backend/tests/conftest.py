"""Ensure backend/ is on sys.path and isolate automated tests to local SQLite."""
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Protect any remote DATABASE_URL or production mode in .env during local pytest runs.
os.environ["ENVIRONMENT"] = "development"
os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'seatdesk.db').as_posix()}"
os.environ["JWT_SECRET"] = "seatdesk-dev-only-jwt-secret-key-2026-32chars"
os.environ["CORS_ORIGINS"] = "http://localhost:5500"
os.environ["LLM_MODE"] = "mock"
