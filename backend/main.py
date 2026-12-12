"""SeatDesk FastAPI application entrypoint."""
from contextlib import asynccontextmanager
import logging
import time

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

import config
from db import init_schema
from routers import assistant, auth, bookings, operator, profile, trips

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("seatdesk.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Validate production security settings on startup without dropping database state."""
    config.validate_production_config()
    try:
        init_schema()
    except SQLAlchemyError as exc:
        logger.warning("Startup schema check skipped: %s", type(exc).__name__)
    yield


app = FastAPI(
    title="SeatDesk API",
    description="Secured intercity bus seat-inventory, booking, and assistant platform.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(_request: Request, exc: SQLAlchemyError):
    """Return a clean 503 response on database failures without exposing credentials."""
    logger.exception("Database error encountered during request processing: %s", type(exc).__name__)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database service temporarily unavailable"},
    )


@app.middleware("http")
async def timing_and_logging_middleware(request: Request, call_next):
    """Measure request latency, set X-Process-Time header, and log one line per request."""
    started = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - started
    response.headers["X-Process-Time"] = f"{elapsed:.6f}"
    logger.info(
        "%s %s status=%s time=%.6fs",
        request.method,
        request.url.path,
        response.status_code,
        elapsed,
    )
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=config.parse_cors_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health():
    """Service liveness probe."""
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(trips.router)
app.include_router(bookings.router)
app.include_router(operator.router)
app.include_router(assistant.router)
