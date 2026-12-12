"""SQLAlchemy 2.x ORM models for SeatDesk core inventory and intelligent mobility extensions."""
from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db import Base


class User(Base):
    """Platform user: passenger, operator, or conductor."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('passenger', 'operator', 'conductor')", name="ck_users_role"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="passenger")

    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="passenger")
    preferences: Mapped["PassengerPreference | None"] = relationship(
        "PassengerPreference", back_populates="user", uselist=False
    )


class Route(Base):
    """Intercity corridor connecting origin and destination cities."""

    __tablename__ = "routes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    origin: Mapped[str] = mapped_column(String(50), nullable=False)
    destination: Mapped[str] = mapped_column(String(50), nullable=False)
    distance_km: Mapped[int] = mapped_column(Integer, nullable=False)

    trips: Mapped[list["Trip"]] = relationship("Trip", back_populates="route")


class Trip(Base):
    """Scheduled bus trip operating on a route."""

    __tablename__ = "trips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    route_id: Mapped[int] = mapped_column(Integer, ForeignKey("routes.id"), nullable=False)
    operator: Mapped[str] = mapped_column(String(50), nullable=False)
    departure_at: Mapped[str] = mapped_column(String(19), nullable=False)
    bus_type: Mapped[str] = mapped_column(String(20), nullable=False)
    fare_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, nullable=False)

    route: Mapped["Route"] = relationship("Route", back_populates="trips")
    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="trip")
    seat_allocations: Mapped[list["SeatAllocation"]] = relationship("SeatAllocation", back_populates="trip")
    disruptions: Mapped[list["DisruptionEvent"]] = relationship("DisruptionEvent", back_populates="trip")


class Booking(Base):
    """Seat reservation made by a passenger for a trip."""

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint(
            "status IN ('held', 'confirmed', 'boarded', 'completed', 'cancelled')",
            name="ck_bookings_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(Integer, ForeignKey("trips.id"), nullable=False)
    passenger_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    seats: Mapped[int] = mapped_column(Integer, nullable=False)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="held")
    created_at: Mapped[str] = mapped_column(String(19), nullable=False)

    trip: Mapped["Trip"] = relationship("Trip", back_populates="bookings")
    passenger: Mapped["User"] = relationship("User", back_populates="bookings")
    ledger_entries: Mapped[list["Ledger"]] = relationship("Ledger", back_populates="booking")
    seat_allocations: Mapped[list["SeatAllocation"]] = relationship("SeatAllocation", back_populates="booking")
    metadata_record: Mapped["BookingMetadata | None"] = relationship(
        "BookingMetadata", back_populates="booking", uselist=False
    )


class Ledger(Base):
    """Financial charge or refund entry associated with a booking."""

    __tablename__ = "ledger"
    __table_args__ = (
        CheckConstraint("entry_type IN ('charge', 'refund')", name="ck_ledger_entry_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    booking_id: Mapped[int] = mapped_column(Integer, ForeignKey("bookings.id"), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(10), nullable=False)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="ledger_entries")


class PassengerPreference(Base):
    """Saved passenger travel profile, contact details, and comfort preferences."""

    __tablename__ = "passenger_preferences"

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), primary_key=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    preferred_seat_type: Mapped[str] = mapped_column(String(20), nullable=False, default="any")
    coach_zone: Mapped[str] = mapped_column(String(20), nullable=False, default="any")
    berth_preference: Mapped[str] = mapped_column(String(20), nullable=False, default="any")
    budget_cap_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    departure_window: Mapped[str] = mapped_column(String(20), nullable=False, default="any")
    accessibility_notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    emergency_contact: Mapped[str | None] = mapped_column(String(120), nullable=True)
    saved_routes_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    user: Mapped["User"] = relationship("User", back_populates="preferences")


class OperatorProfile(Base):
    """Bus operator fleet description and amenity profile (clearly marked synthetic)."""

    __tablename__ = "operator_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    operator_name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    fleet_size: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    amenities_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    support_phone: Mapped[str] = mapped_column(String(30), nullable=False, default="+91-0000-000000")
    is_synthetic_profile: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class SeatAllocation(Base):
    """Individual seat lock associated with a trip booking."""

    __tablename__ = "seat_allocations"
    __table_args__ = (
        CheckConstraint("status IN ('held', 'confirmed', 'cancelled')", name="ck_seat_alloc_status"),
        Index("ix_seat_alloc_trip_code_status", "trip_id", "seat_code", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(Integer, ForeignKey("trips.id"), nullable=False)
    booking_id: Mapped[int] = mapped_column(Integer, ForeignKey("bookings.id"), nullable=False)
    seat_code: Mapped[str] = mapped_column(String(8), nullable=False)
    seat_type: Mapped[str] = mapped_column(String(20), nullable=False)
    deck: Mapped[str] = mapped_column(String(10), nullable=False, default="lower")
    premium_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="held")

    trip: Mapped["Trip"] = relationship("Trip", back_populates="seat_allocations")
    booking: Mapped["Booking"] = relationship("Booking", back_populates="seat_allocations")


class BookingMetadata(Base):
    """Extended booking transparency breakdown, group passengers, and digital boarding token."""

    __tablename__ = "booking_metadata"

    booking_id: Mapped[int] = mapped_column(Integer, ForeignKey("bookings.id"), primary_key=True)
    base_fare_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    seat_premium_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tax_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    platform_fee_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    boarding_point: Mapped[str] = mapped_column(String(100), nullable=False)
    dropping_point: Mapped[str] = mapped_column(String(100), nullable=False)
    passengers_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    boarding_token: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    payment_status: Mapped[str] = mapped_column(String(20), nullable=False, default="unpaid")
    payment_reference: Mapped[str | None] = mapped_column(String(64), nullable=True)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="metadata_record")


class DisruptionEvent(Base):
    """Simulated or operator-issued journey disruption and recovery options."""

    __tablename__ = "disruption_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('delay', 'cancellation', 'route_diversion', 'boarding_change')",
            name="ck_disruption_type",
        ),
        CheckConstraint("severity IN ('low', 'medium', 'high')", name="ck_disruption_severity"),
        CheckConstraint("status IN ('active', 'resolved')", name="ck_disruption_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(Integer, ForeignKey("trips.id"), nullable=False)
    event_type: Mapped[str] = mapped_column(String(30), nullable=False)
    severity: Mapped[str] = mapped_column(String(15), nullable=False, default="medium")
    delay_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    new_boarding_point: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[str] = mapped_column(String(19), nullable=False)

    trip: Mapped["Trip"] = relationship("Trip", back_populates="disruptions")


class PaymentTransaction(Base):
    """Mock payment gateway transaction audit trail."""

    __tablename__ = "payment_transactions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('initiated', 'succeeded', 'failed', 'refunded')",
            name="ck_payment_tx_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    booking_id: Mapped[int] = mapped_column(Integer, ForeignKey("bookings.id"), nullable=False)
    passenger_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="upi_mock")
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="initiated")
    reference_code: Mapped[str] = mapped_column(String(64), nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[str] = mapped_column(String(19), nullable=False)


class SupportTicket(Base):
    """Help centre support inquiry or passenger journey feedback."""

    __tablename__ = "support_tickets"
    __table_args__ = (
        CheckConstraint("status IN ('open', 'resolved')", name="ck_ticket_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    booking_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    category: Mapped[str] = mapped_column(String(30), nullable=False, default="booking")
    subject: Mapped[str] = mapped_column(String(120), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="open")
    created_at: Mapped[str] = mapped_column(String(19), nullable=False)
