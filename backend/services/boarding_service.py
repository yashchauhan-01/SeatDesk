"""Digital boarding pass generation and HMAC-SHA256 conductor verification."""
import hashlib
import hmac
import json

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

import config
from models import Booking, BookingMetadata, Route, SeatAllocation, Trip, User
from services.seat_service import compute_fare_breakdown, get_corridor_points, get_trip_seat_map


def sign_boarding_token(booking_id: int, trip_id: int) -> str:
    """Create a tamper-evident HMAC-SHA256 boarding token for offline/quick inspection."""
    secret = config.get_jwt_secret().encode("utf-8")
    msg = f"{booking_id}:{trip_id}".encode("utf-8")
    digest = hmac.new(secret, msg, hashlib.sha256).hexdigest()[:12].upper()
    return f"SD-{booking_id}-{trip_id}-{digest}"


def verify_boarding_token_signature(token: str) -> tuple[int, int]:
    """Validate token format and HMAC signature, returning (booking_id, trip_id)."""
    parts = (token or "").strip().split("-")
    if len(parts) != 4 or parts[0] != "SD":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid boarding pass token format",
        )
    try:
        booking_id = int(parts[1])
        trip_id = int(parts[2])
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed boarding pass identifiers",
        )
    expected = sign_boarding_token(booking_id, trip_id)
    if not hmac.compare_digest(expected, token.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Boarding pass token signature verification failed",
        )
    return booking_id, trip_id


def ensure_booking_metadata(db: Session, booking: Booking, trip: Trip, route: Route) -> BookingMetadata:
    """Ensure a booking (including legacy seeded bookings) has BookingMetadata and boarding token."""
    meta = db.get(BookingMetadata, booking.id)
    if meta is not None:
        return meta

    boarding_pts, dropping_pts = get_corridor_points(route.origin, route.destination)
    breakdown = compute_fare_breakdown(trip.fare_inr, booking.seats)
    meta = BookingMetadata(
        booking_id=booking.id,
        base_fare_inr=breakdown["base_fare_inr"],
        seat_premium_inr=max(0, booking.amount_inr - trip.fare_inr * booking.seats),
        tax_inr=breakdown["tax_inr"],
        platform_fee_inr=breakdown["platform_fee_inr"],
        discount_inr=0,
        boarding_point=boarding_pts[0],
        dropping_point=dropping_pts[0],
        passengers_json="[]",
        boarding_token=sign_boarding_token(booking.id, trip.id),
        payment_status="paid" if booking.status in ("confirmed", "boarded", "completed") else "unpaid",
    )
    db.add(meta)
    db.commit()
    db.refresh(meta)
    return meta


def get_boarding_pass(db: Session, booking_id: int, current_user: User) -> dict:
    """Return digital boarding pass for passenger owner, operator, or conductor."""
    row = db.execute(
        select(Booking, Trip, Route, User)
        .join(Trip, Trip.id == Booking.trip_id)
        .join(Route, Route.id == Trip.route_id)
        .join(User, User.id == Booking.passenger_id)
        .where(Booking.id == booking_id)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    booking, trip, route, passenger = row
    if current_user.role == "passenger" and booking.passenger_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this boarding pass")

    meta = ensure_booking_metadata(db, booking, trip, route)
    alloc_codes = [
        r[0]
        for r in db.execute(
            select(SeatAllocation.seat_code).where(
                SeatAllocation.booking_id == booking.id,
                SeatAllocation.status != "cancelled",
            )
        ).all()
    ]
    if not alloc_codes and booking.status != "cancelled":
        # Deterministic display seat numbers for seeded bookings without explicit seat rows
        seat_map = get_trip_seat_map(db, trip)
        alloc_codes = [s["seat_code"] for s in seat_map["seats"][: booking.seats]]

    try:
        passengers = json.loads(meta.passengers_json) if meta.passengers_json else []
    except ValueError:
        passengers = []
    if not passengers:
        passengers = [{"full_name": passenger.full_name, "seat_code": alloc_codes[0] if alloc_codes else "Auto"}]

    return {
        "booking_id": booking.id,
        "trip_id": trip.id,
        "passenger_name": passenger.full_name,
        "passenger_email": passenger.email,
        "route": f"{route.origin} to {route.destination}",
        "operator": trip.operator,
        "bus_type": trip.bus_type,
        "departure_at": trip.departure_at,
        "boarding_point": meta.boarding_point,
        "dropping_point": meta.dropping_point,
        "seats": booking.seats,
        "seat_codes": alloc_codes,
        "passengers": passengers,
        "status": booking.status,
        "boarding_token": meta.boarding_token,
        "verification_note": "Present this HMAC-signed boarding token to the SeatDesk conductor at the boarding gate.",
    }


def verify_and_board_pass(db: Session, token: str) -> dict:
    """Validate boarding token, prevent duplicate boarding, and mark confirmed -> boarded."""
    booking_id, trip_id = verify_boarding_token_signature(token)

    stmt = select(Booking).where(Booking.id == booking_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    booking = db.execute(stmt).scalar_one_or_none()
    if booking is None or booking.trip_id != trip_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found for this pass")

    if booking.status == "boarded":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate scan blocked: passenger has already boarded",
        )
    if booking.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Journey is already completed; pass cannot be reused",
        )
    if booking.status != "confirmed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Boarding requires confirmed payment status (current status: {booking.status})",
        )

    trip = db.get(Trip, booking.trip_id)
    route = db.get(Route, trip.route_id)
    passenger = db.get(User, booking.passenger_id)
    alloc_codes = [
        r[0]
        for r in db.execute(
            select(SeatAllocation.seat_code).where(
                SeatAllocation.booking_id == booking.id,
                SeatAllocation.status != "cancelled",
            )
        ).all()
    ]

    previous_status = booking.status
    booking.status = "boarded"
    db.commit()
    db.refresh(booking)

    return {
        "valid": True,
        "booking_id": booking.id,
        "passenger_name": passenger.full_name,
        "route": f"{route.origin} to {route.destination}",
        "seat_codes": alloc_codes or [f"{booking.seats} seat(s)"],
        "previous_status": previous_status,
        "new_status": booking.status,
        "message": f"Verified boarding pass for {passenger.full_name} ({booking.seats} seat(s)).",
    }
