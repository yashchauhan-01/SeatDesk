"""Trip search, seat-inventory calculation, and combined timetable service."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

import algo
from models import Booking, Route, Trip
from seed_data import DESK_NOW


def compute_seats_left_map(db: Session, trip_ids: list[int]) -> dict[int, int]:
    """Compute remaining seats for each trip_id in one grouped query."""
    if not trip_ids:
        return {}
    rows = db.execute(
        select(
            Booking.trip_id,
            func.coalesce(func.sum(Booking.seats), 0),
        )
        .where(Booking.trip_id.in_(trip_ids), Booking.status != "cancelled")
        .group_by(Booking.trip_id)
    ).all()
    booked_map = {trip_id: int(booked) for trip_id, booked in rows}
    trips = db.execute(select(Trip.id, Trip.total_seats).where(Trip.id.in_(trip_ids))).all()
    return {tid: total - booked_map.get(tid, 0) for tid, total in trips}


def compute_seats_left(db: Session, trip: Trip) -> int:
    """Return total_seats minus active (non-cancelled) seats booked for a single trip."""
    booked = db.execute(
        select(func.coalesce(func.sum(Booking.seats), 0)).where(
            Booking.trip_id == trip.id,
            Booking.status != "cancelled",
        )
    ).scalar_one()
    return trip.total_seats - int(booked)


def serialize_trip(trip: Trip, route: Route, seats_left: int) -> dict:
    """Serialize a Trip + Route pair into the API trip item dictionary."""
    return {
        "id": trip.id,
        "origin": route.origin,
        "destination": route.destination,
        "operator": trip.operator,
        "departure_at": trip.departure_at,
        "bus_type": trip.bus_type,
        "fare_inr": trip.fare_inr,
        "seats_left": seats_left,
    }


def search_trips(
    db: Session,
    origin: str | None = None,
    destination: str | None = None,
    bus_type: str | None = None,
    max_fare: int | None = None,
    page: int = 1,
    limit: int = 10,
) -> dict:
    """Query future trips relative to DESK_NOW with case-insensitive exact filters and paging."""
    stmt = (
        select(Trip, Route)
        .join(Route, Route.id == Trip.route_id)
        .where(Trip.departure_at >= DESK_NOW)
    )
    if origin is not None and origin.strip():
        stmt = stmt.where(func.lower(Route.origin) == origin.strip().lower())
    if destination is not None and destination.strip():
        stmt = stmt.where(func.lower(Route.destination) == destination.strip().lower())
    if bus_type is not None and bus_type.strip():
        stmt = stmt.where(func.lower(Trip.bus_type) == bus_type.strip().lower())
    if max_fare is not None:
        stmt = stmt.where(Trip.fare_inr <= max_fare)

    stmt = stmt.order_by(Trip.id.asc())
    all_rows = db.execute(stmt).all()
    total = len(all_rows)

    offset = (page - 1) * limit
    paged_rows = all_rows[offset : offset + limit]
    seats_map = compute_seats_left_map(db, [trip.id for trip, _ in paged_rows])

    items = [serialize_trip(trip, route, seats_map[trip.id]) for trip, route in paged_rows]
    return {"items": items, "total": total, "page": page, "limit": limit}


def get_trip_by_id(db: Session, trip_id: int) -> dict | None:
    """Return a single trip item (including already-departed trips) or None."""
    row = db.execute(
        select(Trip, Route).join(Route, Route.id == Trip.route_id).where(Trip.id == trip_id)
    ).first()
    if row is None:
        return None
    trip, route = row
    return serialize_trip(trip, route, compute_seats_left(db, trip))


def get_combined_timetable(db: Session, route_id: int, operator_a: str, operator_b: str) -> list[dict] | None:
    """Return merged future trips on route_id for operator_a and operator_b using merge_sorted."""
    route = db.get(Route, route_id)
    if route is None:
        return None

    def _trips_for_operator(operator_name: str) -> list[dict]:
        rows = db.execute(
            select(Trip)
            .where(
                Trip.route_id == route_id,
                Trip.departure_at >= DESK_NOW,
                func.lower(Trip.operator) == operator_name.strip().lower(),
            )
            .order_by(Trip.departure_at.asc(), Trip.id.asc())
        ).scalars().all()
        return [
            {
                "trip_id": t.id,
                "operator": t.operator,
                "departure_at": t.departure_at,
            }
            for t in rows
        ]

    list_a = _trips_for_operator(operator_a)
    list_b = _trips_for_operator(operator_b)
    return algo.merge_sorted(list_a, list_b, key=lambda item: item["departure_at"])


def list_routes(db: Session) -> list[Route]:
    """List all corridors ordered by id."""
    return list(db.execute(select(Route).order_by(Route.id.asc())).scalars().all())
