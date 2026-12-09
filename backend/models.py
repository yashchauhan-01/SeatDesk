"""SQLAlchemy 2.x ORM models for SeatDesk's seat-inventory database."""
from sqlalchemy import CheckConstraint, ForeignKey, Integer, String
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
