"""Booking lifecycle, dummy payment simulation, cancellation, and operator desk operations."""
from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models import Booking, Ledger, Route, Trip, User
from seed_data import DESK_NOW, FMT
from services.refund_service import calculate_refund
from services.trip_service import compute_seats_left

ALLOWED_STATUS_TRANSITIONS = {
    ("confirmed", "boarded"),
    ("boarded", "completed"),
}


def _get_trip_locked(db: Session, trip_id: int) -> Trip | None:
    """Fetch Trip with PostgreSQL FOR UPDATE row lock to prevent concurrent overbooking."""
    stmt = select(Trip).where(Trip.id == trip_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def _get_booking_locked(db: Session, booking_id: int) -> Booking | None:
    """Fetch Booking with PostgreSQL FOR UPDATE row lock for safe state transitions."""
    stmt = select(Booking).where(Booking.id == booking_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def create_booking(db: Session, passenger_id: int, trip_id: int, seats: int) -> Booking:
    """Hold seats on a future trip; server always computes amount_inr."""
    trip = _get_trip_locked(db, trip_id)
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")

    if trip.departure_at < DESK_NOW:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book a trip that has already departed",
        )

    seats_left = compute_seats_left(db, trip)
    if seats > seats_left:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Not enough seats available: {seats_left} seats are left",
        )

    booking = Booking(
        trip_id=trip.id,
        passenger_id=passenger_id,
        seats=seats,
        amount_inr=seats * trip.fare_inr,
        status="held",
        created_at=DESK_NOW,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def list_bookings(
    db: Session,
    current_user: User,
    status_filter: str | None = None,
    page: int = 1,
    limit: int = 10,
) -> dict:
    """List passenger's own bookings or all bookings for operators, paged and sorted by id."""
    stmt = select(Booking)
    if current_user.role == "passenger":
        stmt = stmt.where(Booking.passenger_id == current_user.id)
    if status_filter is not None and status_filter.strip():
        stmt = stmt.where(func.lower(Booking.status) == status_filter.strip().lower())
    stmt = stmt.order_by(Booking.id.asc())

    rows = list(db.execute(stmt).scalars().all())
    total = len(rows)
    offset = (page - 1) * limit
    items = rows[offset : offset + limit]
    return {"items": items, "total": total, "page": page, "limit": limit}


def pay_booking(db: Session, booking_id: int, passenger_id: int) -> Booking:
    """Simulate payment for a held booking and append a charge ledger entry."""
    booking = _get_booking_locked(db, booking_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.passenger_id != passenger_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You may only pay for your own booking",
        )
    if booking.status != "held":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only held bookings can be paid (current status: {booking.status})",
        )

    booking.status = "confirmed"
    db.add(Ledger(booking_id=booking.id, entry_type="charge", amount_inr=booking.amount_inr))
    db.commit()
    db.refresh(booking)
    return booking


def update_booking_status(db: Session, booking_id: int, new_status: str) -> Booking:
    """Advance booking lifecycle along confirmed -> boarded -> completed."""
    booking = _get_booking_locked(db, booking_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    if (booking.status, new_status) not in ALLOWED_STATUS_TRANSITIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from {booking.status} to {new_status}",
        )

    booking.status = new_status
    db.commit()
    db.refresh(booking)
    return booking


def cancel_booking(db: Session, booking_id: int, passenger_id: int) -> dict:
    """Cancel a held or confirmed booking owned by passenger_id and apply refund rules."""
    booking = _get_booking_locked(db, booking_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.passenger_id != passenger_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You may only cancel your own booking",
        )
    if booking.status not in ("held", "confirmed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Booking with status {booking.status} cannot be cancelled",
        )

    trip = db.get(Trip, booking.trip_id)
    refund_inr = calculate_refund(booking.status, booking.amount_inr, trip.departure_at)
    booking.status = "cancelled"
    if refund_inr > 0:
        db.add(Ledger(booking_id=booking.id, entry_type="refund", amount_inr=refund_inr))
    db.commit()
    db.refresh(booking)
    return {"id": booking.id, "status": booking.status, "refund_inr": refund_inr}


def get_operator_summary(db: Session) -> dict:
    """Compute net revenue, status counts (omitting zeros), and busiest route."""
    charge_total = db.execute(
        select(func.coalesce(func.sum(Ledger.amount_inr), 0)).where(Ledger.entry_type == "charge")
    ).scalar_one()
    refund_total = db.execute(
        select(func.coalesce(func.sum(Ledger.amount_inr), 0)).where(Ledger.entry_type == "refund")
    ).scalar_one()
    revenue_inr = int(charge_total) - int(refund_total)

    status_rows = db.execute(
        select(Booking.status, func.count(Booking.id)).group_by(Booking.status)
    ).all()
    bookings_by_status = {status_name: int(count) for status_name, count in status_rows if count > 0}

    route_row = db.execute(
        select(
            Route.id,
            Route.origin,
            Route.destination,
            func.coalesce(func.sum(Booking.seats), 0).label("seat_total"),
        )
        .join(Trip, Trip.route_id == Route.id)
        .join(Booking, Booking.trip_id == Trip.id)
        .where(Booking.status != "cancelled")
        .group_by(Route.id, Route.origin, Route.destination)
        .order_by(func.sum(Booking.seats).desc(), Route.id.asc())
    ).first()

    if route_row is None:
        busiest_route = ""
        busiest_route_seats = 0
    else:
        _, origin, destination, seat_total = route_row
        busiest_route = f"{origin} to {destination}"
        busiest_route_seats = int(seat_total)

    return {
        "revenue_inr": revenue_inr,
        "bookings_by_status": bookings_by_status,
        "busiest_route": busiest_route,
        "busiest_route_seats": busiest_route_seats,
    }


def release_stale_holds(db: Session) -> dict:
    """Cancel held bookings older than 15 minutes at DESK_NOW without creating ledger rows."""
    cutoff = (datetime.strptime(DESK_NOW, FMT) - timedelta(minutes=15)).strftime(FMT)
    stale = list(
        db.execute(
            select(Booking)
            .where(Booking.status == "held", Booking.created_at < cutoff)
            .order_by(Booking.id.asc())
        ).scalars().all()
    )
    released_ids = [b.id for b in stale]
    for booking in stale:
        booking.status = "cancelled"
    db.commit()
    return {"released": len(released_ids), "booking_ids": released_ids}


def list_conductor_manifest(db: Session) -> list[dict]:
    """Return enriched non-cancelled booking manifest for conductor boarding view."""
    rows = db.execute(
        select(Booking, Trip, Route, User)
        .join(Trip, Trip.id == Booking.trip_id)
        .join(Route, Route.id == Trip.route_id)
        .join(User, User.id == Booking.passenger_id)
        .where(Trip.departure_at >= DESK_NOW, Booking.status.in_(["confirmed", "boarded", "completed", "held"]))
        .order_by(Trip.departure_at.asc(), Booking.id.asc())
    ).all()
    return [
        {
            "booking_id": booking.id,
            "trip_id": trip.id,
            "route": f"{route.origin} to {route.destination}",
            "operator": trip.operator,
            "departure_at": trip.departure_at,
            "bus_type": trip.bus_type,
            "passenger_name": user.full_name,
            "passenger_email": user.email,
            "seats": booking.seats,
            "amount_inr": booking.amount_inr,
            "status": booking.status,
        }
        for booking, trip, route, user in rows
    ]
