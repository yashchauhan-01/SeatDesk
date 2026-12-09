"""Pydantic v2 request and response schemas for SeatDesk API."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class RegisterRequest(BaseModel):
    """Payload for POST /auth/register."""

    email: str = Field(..., min_length=1, max_length=255)
    password: str
    full_name: str = Field(..., min_length=1, max_length=100)

    @field_validator("email", "full_name")
    @classmethod
    def _must_not_be_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be empty")
        return stripped

    @field_validator("password")
    @classmethod
    def _validate_password_length(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters long")
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 bytes")
        return value


class LoginRequest(BaseModel):
    """Payload for POST /auth/login (allows >72 byte passwords to return 401)."""

    email: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class FirebaseAuthRequest(BaseModel):
    """Payload for optional Firebase ID token exchange."""

    id_token: str = Field(..., min_length=1)
    provider: Literal["google", "apple", "phone"] = "google"


class AuthProvidersOut(BaseModel):
    """Status of configured authentication providers."""

    jwt_email_password: bool = True
    firebase_configured: bool
    supported_providers: list[str]
    missing_configuration: list[str]


class TokenResponse(BaseModel):
    """Bearer JWT token response."""

    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    """Public representation of a user without password_hash."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str


class TripOut(BaseModel):
    """Serialized trip item with computed seat availability."""

    id: int
    origin: str
    destination: str
    operator: str
    departure_at: str
    bus_type: str
    fare_inr: int
    seats_left: int


class TripPage(BaseModel):
    """Paginated trip search response."""

    items: list[TripOut]
    total: int
    page: int
    limit: int


class BookingCreate(BaseModel):
    """Payload for POST /bookings (server calculates amount_inr)."""

    trip_id: int = Field(..., ge=1)
    seats: int = Field(..., ge=1, le=6)


class BookingOut(BaseModel):
    """Serialized booking response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    trip_id: int
    passenger_id: int
    seats: int
    amount_inr: int
    status: str
    created_at: str


class BookingPage(BaseModel):
    """Paginated booking list response."""

    items: list[BookingOut]
    total: int
    page: int
    limit: int


class BookingStatusUpdate(BaseModel):
    """Payload for PATCH /bookings/{booking_id}/status."""

    status: Literal["boarded", "completed"]


class CancelResponse(BaseModel):
    """Response for POST /bookings/{booking_id}/cancel."""

    id: int
    status: str
    refund_inr: int


class OperatorSummaryOut(BaseModel):
    """Operational metrics returned by GET /operator/summary."""

    revenue_inr: int
    bookings_by_status: dict[str, int]
    busiest_route: str
    busiest_route_seats: int


class ReleaseStaleHoldsOut(BaseModel):
    """Result returned by POST /operator/release-stale-holds."""

    released: int
    booking_ids: list[int]


class RouteOut(BaseModel):
    """Serialized route information for timetable and corridor views."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    origin: str
    destination: str
    distance_km: int


class TimetableItem(BaseModel):
    """Merged operator timetable item."""

    trip_id: int
    operator: str
    departure_at: str


class TripQuery(BaseModel):
    """Validated structured trip query produced by mock or Gemini LLM."""

    origin: str | None = None
    destination: str | None = None
    max_fare_inr: int | None = None
    bus_type: str | None = None


class AISearchRequest(BaseModel):
    """Payload for POST /ai/search."""

    query: str = Field(..., min_length=1)


class AISearchResponse(BaseModel):
    """Response for POST /ai/search."""

    parsed: TripQuery
    total: int
    trips: list[TripOut]


class AdvisoryResult(BaseModel):
    """Ranked advisory search match."""

    id: int
    title: str
    score: float
