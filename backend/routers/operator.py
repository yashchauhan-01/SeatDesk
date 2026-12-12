"""Operator desk summary, stale hold release, and management views."""
from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db import get_db
from models import Booking, Route, Trip, User
from schemas import (
    DisruptionCreate,
    DisruptionOut,
    OperatorSummaryOut,
    ReleaseStaleHoldsOut,
    TripCreateRequest,
    TripOut,
)
from security import require_roles
from services import booking_service, disruption_service, intelligence_service

router = APIRouter(prefix="/operator", tags=["operator"])


@router.get("/summary", response_model=OperatorSummaryOut)
def operator_summary(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Return net revenue, booking counts by status, and busiest route."""
    return booking_service.get_operator_summary(db)


@router.post("/release-stale-holds", response_model=ReleaseStaleHoldsOut)
def release_stale_holds(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Release held bookings older than 15 minutes at DESK_NOW."""
    return booking_service.release_stale_holds(db)


@router.get("/bookings-enriched")
def operator_bookings_enriched(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Return all bookings enriched with passenger and route metadata for the operator UI."""
    rows = db.execute(
        select(Booking, Trip, Route, User)
        .join(Trip, Trip.id == Booking.trip_id)
        .join(Route, Route.id == Trip.route_id)
        .join(User, User.id == Booking.passenger_id)
        .order_by(Booking.id.desc())
    ).all()
    return {
        "items": [
            {
                "id": b.id,
                "trip_id": t.id,
                "passenger_id": u.id,
                "passenger_name": u.full_name,
                "passenger_email": u.email,
                "route": f"{r.origin} to {r.destination}",
                "operator": t.operator,
                "departure_at": t.departure_at,
                "bus_type": t.bus_type,
                "seats": b.seats,
                "amount_inr": b.amount_inr,
                "status": b.status,
                "created_at": b.created_at,
            }
            for b, t, r, u in rows
        ]
    }


@router.get("/customers")
def operator_customers(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Return passenger accounts and booking aggregates for the operator customer view."""
    rows = db.execute(
        select(
            User.id,
            User.full_name,
            User.email,
            func.count(Booking.id).label("bookings_count"),
            func.coalesce(func.sum(Booking.amount_inr), 0).label("total_spent_inr"),
        )
        .outerjoin(Booking, Booking.passenger_id == User.id)
        .where(User.role == "passenger")
        .group_by(User.id, User.full_name, User.email)
        .order_by(User.id.asc())
    ).all()
    return {
        "items": [
            {
                "id": uid,
                "full_name": full_name,
                "email": email,
                "bookings_count": int(cnt),
                "total_spent_inr": int(spent),
            }
            for uid, full_name, email, cnt, spent in rows
        ]
    }


@router.get("/analytics")
def operator_analytics(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Return real database occupancy, cancellation rate, route, and bus-type breakdowns."""
    return intelligence_service.get_operator_analytics(db)


@router.post("/trips", response_model=TripOut, status_code=status.HTTP_201_CREATED)
def operator_create_trip(
    payload: TripCreateRequest,
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Schedule a new trip on an existing corridor."""
    return intelligence_service.create_operator_trip(db, payload)


@router.get("/disruptions", response_model=list[DisruptionOut])
def operator_list_disruptions(
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """List all active and resolved disruption advisories for the operator desk."""
    return disruption_service.list_disruptions(db, include_resolved=True)


@router.post("/disruptions", response_model=DisruptionOut, status_code=status.HTTP_201_CREATED)
def operator_create_disruption(
    payload: DisruptionCreate,
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Publish a simulated disruption advisory for a scheduled trip."""
    return disruption_service.create_disruption(db, payload)


@router.patch("/disruptions/{disruption_id}/resolve", response_model=DisruptionOut)
def operator_resolve_disruption(
    disruption_id: int,
    _current_user: User = Depends(require_roles("operator")),
    db: Session = Depends(get_db),
):
    """Resolve an active simulated disruption advisory."""
    return disruption_service.resolve_disruption(db, disruption_id)
