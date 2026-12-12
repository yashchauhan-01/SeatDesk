"""Pydantic v2 request and response schemas for SeatDesk API."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class RegisterRequest(BaseModel):
    """Payload for POST /auth/register."""

    email: str = Field(..., min_length=1, max_length=255)
    password: str
    full_name: str = Field(..., min_length=1, max_length=100)
    confirm_password: str | None = None
    phone: str | None = Field(default=None, max_length=20)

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

    @model_validator(mode="after")
    def _validate_confirmation(self):
        if self.confirm_password is not None and self.confirm_password != self.password:
            raise ValueError("Password confirmation does not match")
        return self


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


class GroupPassengerItem(BaseModel):
    """Passenger details attached to a seat in a group booking."""

    full_name: str = Field(..., min_length=1, max_length=100)
    age: int = Field(default=25, ge=5, le=110)
    seat_code: str | None = Field(default=None, max_length=8)


class BookingCreate(BaseModel):
    """Payload for POST /bookings (server calculates amount_inr)."""

    trip_id: int = Field(..., ge=1)
    seats: int = Field(..., ge=1, le=6)
    seat_codes: list[str] | None = Field(default=None, max_length=6)
    boarding_point: str | None = Field(default=None, max_length=100)
    dropping_point: str | None = Field(default=None, max_length=100)
    passengers: list[GroupPassengerItem] | None = Field(default=None, max_length=6)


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


# ==================== EXTENDED INTELLIGENCE & MOBILITY SCHEMAS ====================


class FareBreakdownOut(BaseModel):
    """Itemized fare transparency breakdown before payment."""

    base_fare_inr: int
    seat_premium_inr: int
    tax_inr: int
    platform_fee_inr: int
    discount_inr: int
    total_payable_inr: int
    explanations: dict[str, str]


class SeatItemOut(BaseModel):
    """Single seat or sleeper berth inside a bus layout."""

    seat_code: str
    row: int
    column: str
    deck: Literal["lower", "upper"]
    seat_type: Literal["window", "aisle", "single_berth", "double_berth"]
    zone: Literal["front", "middle", "rear"]
    extra_legroom: bool
    premium_inr: int
    available: bool


class TripSeatMapOut(BaseModel):
    """Interactive seat layout for a trip."""

    trip_id: int
    bus_type: str
    total_seats: int
    seats_left: int
    layout_note: str
    seats: list[SeatItemOut]


class FareQuoteRequest(BaseModel):
    """Quote calculation payload for seat selection and group bookings."""

    trip_id: int = Field(..., ge=1)
    seats: int = Field(default=1, ge=1, le=6)
    seat_codes: list[str] | None = Field(default=None, max_length=6)


class FareQuoteOut(BaseModel):
    """Transparent fare quote response."""

    trip_id: int
    seats: int
    seat_codes: list[str]
    fare_breakdown: FareBreakdownOut


class RecommendationRequest(BaseModel):
    """Smart Journey Intelligence recommendation parameters."""

    origin: str | None = None
    destination: str | None = None
    travel_date: str | None = None
    budget: int | None = Field(default=None, gt=0)
    preferred_time: Literal["any", "morning", "afternoon", "evening", "night"] = "any"
    seat_preference: Literal["any", "window", "aisle", "lower", "upper", "front"] = "any"
    priority: Literal["balanced", "cheapest", "fastest", "reliability", "comfort"] = "balanced"


class RecommendedTripOut(BaseModel):
    """Scored and explained trip recommendation."""

    trip: TripOut
    score: float
    estimated_duration_minutes: int
    estimated_arrival_at: str
    amenities: list[str]
    reliability_pct: float
    matching_preferred_seats: int
    active_disruption_count: int
    fare_breakdown: FareBreakdownOut
    recommendation_reason: str
    is_synthetic_metrics: bool = True


class TripDetailsOut(BaseModel):
    """Rich trip details including amenities, points, disruptions, and cancellation policy."""

    trip: TripOut
    distance_km: int
    estimated_duration_minutes: int
    estimated_arrival_at: str
    boarding_points: list[str]
    dropping_points: list[str]
    amenities: list[str]
    reliability_pct: float
    cancellation_policy: str
    active_disruptions: list["DisruptionOut"]
    is_synthetic_metrics: bool = True


class DisruptionOut(BaseModel):
    """Journey disruption advisory record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    trip_id: int
    route_label: str
    operator: str
    departure_at: str
    event_type: str
    severity: str
    delay_minutes: int
    title: str
    description: str
    new_boarding_point: str | None = None
    status: str
    is_simulated: bool
    created_at: str
    full_refund_eligible: bool
    alternative_trip_ids: list[int]


class DisruptionCreate(BaseModel):
    """Operator payload to publish a simulated journey disruption."""

    trip_id: int = Field(..., ge=1)
    event_type: Literal["delay", "cancellation", "route_diversion", "boarding_change"]
    severity: Literal["low", "medium", "high"] = "medium"
    delay_minutes: int = Field(default=0, ge=0, le=720)
    title: str = Field(..., min_length=3, max_length=120)
    description: str = Field(..., min_length=5, max_length=300)
    new_boarding_point: str | None = Field(default=None, max_length=100)


class DisruptionRecoveryRequest(BaseModel):
    """Passenger recovery choice on an affected booking."""

    action: Literal["full_refund", "rebook"]
    alternative_trip_id: int | None = Field(default=None, ge=1)


class PaymentInitiateRequest(BaseModel):
    """Mock payment initiation payload."""

    booking_id: int = Field(..., ge=1)
    payment_method: Literal["upi_mock", "card_mock", "wallet_mock"] = "upi_mock"


class PaymentConfirmRequest(BaseModel):
    """Mock payment confirmation payload (supports simulated failure testing)."""

    simulate_outcome: Literal["success", "failure"] = "success"
    failure_reason: str | None = Field(default=None, max_length=200)


class PaymentTransactionOut(BaseModel):
    """Serialized mock payment transaction record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_id: int
    passenger_id: int
    payment_method: str
    amount_inr: int
    status: str
    reference_code: str
    failure_reason: str | None = None
    created_at: str


class BoardingPassOut(BaseModel):
    """Digital boarding pass with HMAC verification token."""

    booking_id: int
    trip_id: int
    passenger_name: str
    passenger_email: str
    route: str
    operator: str
    bus_type: str
    departure_at: str
    boarding_point: str
    dropping_point: str
    seats: int
    seat_codes: list[str]
    passengers: list[dict]
    status: str
    boarding_token: str
    verification_note: str


class BoardingVerifyRequest(BaseModel):
    """Conductor boarding token verification payload."""

    boarding_token: str = Field(..., min_length=6, max_length=80)


class BoardingVerifyOut(BaseModel):
    """Conductor verification outcome."""

    valid: bool
    booking_id: int
    passenger_name: str
    route: str
    seat_codes: list[str]
    previous_status: str
    new_status: str
    message: str


class ProfileOut(BaseModel):
    """Authenticated passenger profile and travel preferences."""

    id: int
    email: str
    full_name: str
    role: str
    phone: str | None = None
    preferred_seat_type: str = "any"
    coach_zone: str = "any"
    berth_preference: str = "any"
    budget_cap_inr: int | None = None
    departure_window: str = "any"
    accessibility_notes: str | None = None
    emergency_contact: str | None = None
    saved_routes: list[str] = []


class ProfileUpdateRequest(BaseModel):
    """Update passenger profile and saved preferences."""

    full_name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    preferred_seat_type: Literal["any", "window", "aisle"] | None = None
    coach_zone: Literal["any", "front", "middle", "rear"] | None = None
    berth_preference: Literal["any", "lower", "upper"] | None = None
    budget_cap_inr: int | None = Field(default=None, gt=0)
    departure_window: Literal["any", "morning", "afternoon", "evening", "night"] | None = None
    accessibility_notes: str | None = Field(default=None, max_length=255)
    emergency_contact: str | None = Field(default=None, max_length=120)
    saved_routes: list[str] | None = None


class PasswordChangeRequest(BaseModel):
    """Password change request requiring current password verification."""

    current_password: str = Field(..., min_length=1)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _validate_new_pw(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters long")
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 bytes")
        return value


class CompanionAskRequest(BaseModel):
    """Smart Travel Companion prompt."""

    question: str = Field(..., min_length=2, max_length=400)


class CompanionAskResponse(BaseModel):
    """Smart Travel Companion response combining advisories, bookings, and trips."""

    answer: str
    mode: str
    matched_advisories: list[AdvisoryResult]
    suggested_trips: list[TripOut]
    affected_bookings: list[dict]


class SupportTicketCreate(BaseModel):
    """Create a help-centre ticket or journey feedback record."""

    booking_id: int | None = Field(default=None, ge=1)
    category: Literal["booking", "refund", "disruption", "feedback", "accessibility"] = "booking"
    subject: str = Field(..., min_length=3, max_length=120)
    message: str = Field(..., min_length=5, max_length=500)
    rating: int | None = Field(default=None, ge=1, le=5)


class SupportTicketOut(BaseModel):
    """Serialized support ticket."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    booking_id: int | None
    category: str
    subject: str
    message: str
    rating: int | None
    status: str
    created_at: str


class TripCreateRequest(BaseModel):
    """Operator payload to schedule a new trip on an existing corridor."""

    route_id: int = Field(..., ge=1)
    operator: str = Field(..., min_length=2, max_length=50)
    departure_at: str = Field(..., min_length=19, max_length=19)
    bus_type: Literal["AC Sleeper", "AC Seater", "Non-AC Seater"]
    fare_inr: int = Field(..., gt=0, le=50000)


TripDetailsOut.model_rebuild()
