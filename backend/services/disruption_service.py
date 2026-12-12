"""Journey disruption management, simulated advisories, and passenger recovery workflows."""
import json
import threading

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import (
    Booking,
    BookingMetadata,
    DisruptionEvent,
    Ledger,
    OperatorProfile,
    Route,
    SeatAllocation,
    Trip,
)
from seed_data import DESK_NOW
from services.boarding_service import sign_boarding_token
from services.trip_service import compute_seats_left

_REF_SEED_LOCK = threading.Lock()


def ensure_reference_data(db: Session) -> None:
    """Safely populate synthetic OperatorProfiles and simulated DisruptionEvents when empty."""
    with _REF_SEED_LOCK:
        existing_ops = db.execute(select(func.count(OperatorProfile.id))).scalar_one()
        if existing_ops == 0:
            db.add_all(
                [
                    OperatorProfile(
                        operator_name="Coastline Express",
                        fleet_size=18,
                        amenities_json=json.dumps(
                            ["USB-C Charging", "Reading Light", "CCTV", "Emergency Exit", "Water Bottle"]
                        ),
                        description="Coastal & southern intercity express fleet operating sleeper and seater coaches (synthetic operator).",
                        support_phone="+91-80-4000-1101",
                        is_synthetic_profile=True,
                    ),
                    OperatorProfile(
                        operator_name="Highway Kings",
                        fleet_size=22,
                        amenities_json=json.dumps(
                            ["Reclining Seats", "Charging Ports", "Blanket (AC)", "First-Aid Kit", "Luggage Tagging"]
                        ),
                        description="High-frequency trunk corridor operator focused on Bengaluru, Hyderabad, Pune, and Mumbai (synthetic operator).",
                        support_phone="+91-20-4000-2202",
                        is_synthetic_profile=True,
                    ),
                ]
            )
            try:
                db.commit()
            except IntegrityError:
                db.rollback()

        existing_disruptions = db.execute(select(func.count(DisruptionEvent.id))).scalar_one()
        if existing_disruptions == 0:
            # Place simulated advisories on future trips 14 & 44 (never used by W25 cancellations)
            t14 = db.get(Trip, 14)
            t44 = db.get(Trip, 44)
            if t14 is not None:
                db.add(
                    DisruptionEvent(
                        trip_id=14,
                        event_type="delay",
                        severity="high",
                        delay_minutes=135,
                        title="Simulated Advisory: 2h 15m Highway Congestion Delay",
                        description="Simulated traffic restriction near outer ring road delays departure by 135 minutes. Eligible for full refund under Delayed Departure policy (>2 hours).",
                        new_boarding_point=None,
                        status="active",
                        is_simulated=True,
                        created_at=DESK_NOW,
                    )
                )
            if t44 is not None:
                db.add(
                    DisruptionEvent(
                        trip_id=44,
                        event_type="boarding_change",
                        severity="medium",
                        delay_minutes=20,
                        title="Simulated Advisory: Boarding Bay Relocated",
                        description="Simulated terminal maintenance moves boarding from Swargate Bay 1 to Wakad Hinjewadi Bridge Bay 3.",
                        new_boarding_point="Wakad Hinjewadi Bridge Bay 3",
                        status="active",
                        is_simulated=True,
                        created_at=DESK_NOW,
                    )
                )
            try:
                db.commit()
            except IntegrityError:
                db.rollback()


def _alternative_trip_ids(db: Session, trip: Trip) -> list[int]:
    """Find alternative future trips on the same route with seats remaining."""
    candidates = list(
        db.execute(
            select(Trip)
            .where(
                Trip.route_id == trip.route_id,
                Trip.id != trip.id,
                Trip.departure_at >= DESK_NOW,
            )
            .order_by(Trip.departure_at.asc())
        ).scalars().all()
    )
    return [c.id for c in candidates if compute_seats_left(db, c) > 0]


def serialize_disruption(db: Session, event: DisruptionEvent) -> dict:
    """Serialize a DisruptionEvent enriched with route info and alternative trips."""
    trip = db.get(Trip, event.trip_id)
    route = db.get(Route, trip.route_id) if trip else None
    return {
        "id": event.id,
        "trip_id": event.trip_id,
        "route_label": f"{route.origin} to {route.destination}" if route else "Unknown corridor",
        "operator": trip.operator if trip else "Unknown",
        "departure_at": trip.departure_at if trip else "",
        "event_type": event.event_type,
        "severity": event.severity,
        "delay_minutes": event.delay_minutes,
        "title": event.title,
        "description": event.description,
        "new_boarding_point": event.new_boarding_point,
        "status": event.status,
        "is_simulated": event.is_simulated,
        "created_at": event.created_at,
        "full_refund_eligible": event.event_type == "cancellation" or event.delay_minutes > 120,
        "alternative_trip_ids": _alternative_trip_ids(db, trip) if trip else [],
    }


def list_disruptions(db: Session, include_resolved: bool = False) -> list[dict]:
    """List active (or all) simulated/operator disruptions."""
    ensure_reference_data(db)
    stmt = select(DisruptionEvent)
    if not include_resolved:
        stmt = stmt.where(DisruptionEvent.status == "active")
    stmt = stmt.order_by(DisruptionEvent.id.desc())
    events = list(db.execute(stmt).scalars().all())
    return [serialize_disruption(db, ev) for ev in events]


def create_disruption(db: Session, payload) -> dict:
    """Operator creates a simulated disruption event on an upcoming trip."""
    trip = db.get(Trip, payload.trip_id)
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    ev = DisruptionEvent(
        trip_id=payload.trip_id,
        event_type=payload.event_type,
        severity=payload.severity,
        delay_minutes=payload.delay_minutes,
        title=payload.title.strip(),
        description=payload.description.strip(),
        new_boarding_point=payload.new_boarding_point,
        status="active",
        is_simulated=True,
        created_at=DESK_NOW,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return serialize_disruption(db, ev)


def resolve_disruption(db: Session, disruption_id: int) -> dict:
    """Operator marks a disruption event resolved."""
    ev = db.get(DisruptionEvent, disruption_id)
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Disruption not found")
    ev.status = "resolved"
    db.commit()
    db.refresh(ev)
    return serialize_disruption(db, ev)


def recover_affected_booking(
    db: Session,
    booking_id: int,
    passenger_id: int,
    action: str,
    alternative_trip_id: int | None = None,
) -> dict:
    """Execute passenger recovery for a booking affected by an active disruption."""
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.passenger_id != passenger_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this booking")
    if booking.status not in ("held", "confirmed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Booking with status '{booking.status}' cannot be recovered",
        )

    disruptions = list(
        db.execute(
            select(DisruptionEvent).where(
                DisruptionEvent.trip_id == booking.trip_id,
                DisruptionEvent.status == "active",
            )
        ).scalars().all()
    )
    if not disruptions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active disruption affects this booking; use standard cancellation instead.",
        )

    if action == "full_refund":
        eligible = any(d.event_type == "cancellation" or d.delay_minutes > 120 for d in disruptions)
        if not eligible:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full disruption refund applies only to cancellations or delays exceeding 2 hours (120 min).",
            )
        refund_inr = booking.amount_inr if booking.status == "confirmed" else 0
        booking.status = "cancelled"
        if refund_inr > 0:
            db.add(Ledger(booking_id=booking.id, entry_type="refund", amount_inr=refund_inr))
        for alloc in db.execute(
            select(SeatAllocation).where(SeatAllocation.booking_id == booking.id, SeatAllocation.status != "cancelled")
        ).scalars().all():
            alloc.status = "cancelled"
        meta = db.get(BookingMetadata, booking.id)
        if meta is not None and refund_inr > 0:
            meta.payment_status = "refunded"
        db.commit()
        return {
            "action": "full_refund",
            "booking_id": booking.id,
            "status": "cancelled",
            "refund_inr": refund_inr,
            "message": "Full disruption refund processed per Delayed Departure policy.",
        }

    # action == "rebook"
    if alternative_trip_id is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="alternative_trip_id is required to rebook")
    old_trip = db.get(Trip, booking.trip_id)
    new_trip = db.get(Trip, alternative_trip_id)
    if new_trip is None or new_trip.route_id != old_trip.route_id or new_trip.departure_at < DESK_NOW:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid alternative trip on corridor")
    if booking.seats > compute_seats_left(db, new_trip):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Not enough seats on alternative trip")

    # Release old explicit seat locks and transfer booking onto the alternative trip at no extra penalty
    for alloc in db.execute(
        select(SeatAllocation).where(SeatAllocation.booking_id == booking.id, SeatAllocation.status != "cancelled")
    ).scalars().all():
        alloc.status = "cancelled"
    booking.trip_id = new_trip.id
    meta = db.get(BookingMetadata, booking.id)
    if meta is not None:
        meta.boarding_token = sign_boarding_token(booking.id, new_trip.id)
    db.commit()
    return {
        "action": "rebook",
        "booking_id": booking.id,
        "new_trip_id": new_trip.id,
        "status": booking.status,
        "message": f"Booking transferred to Trip #{new_trip.id} ({new_trip.operator} at {new_trip.departure_at}).",
    }
