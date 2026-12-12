"""Smart Journey Intelligence, Operator Trust Analytics, Travel Companion, and Help Centre."""
from datetime import datetime, timedelta
import json

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from advisories import ADVISORIES
from llm_client import LLMExtractionError, cosine_similarity, extract_trip_query
from mock_llm import mock_embed
from models import (
    Booking,
    BookingMetadata,
    DisruptionEvent,
    Ledger,
    OperatorProfile,
    PassengerPreference,
    Route,
    SeatAllocation,
    SupportTicket,
    Trip,
    User,
)
from seed_data import DESK_NOW, FMT
from services.boarding_service import ensure_booking_metadata
from services.disruption_service import ensure_reference_data, serialize_disruption
from services.seat_service import compute_fare_breakdown, get_corridor_points, get_trip_seat_map
from services.trip_service import compute_seats_left_map, search_trips, serialize_trip


def _estimate_duration_and_arrival(distance_km: int, bus_type: str, departure_at: str) -> tuple[int, str]:
    """Estimate travel duration deterministically from route distance and coach speed."""
    avg_speed_kmh = 48.0 if bus_type == "AC Sleeper" else 52.0
    duration_mins = max(90, int(round((distance_km / avg_speed_kmh) * 60)))
    if distance_km > 500:
        duration_mins += 20  # Matches advisory #6 rest stop
    dep_dt = datetime.strptime(departure_at, FMT)
    arr_str = (dep_dt + timedelta(minutes=duration_mins)).strftime(FMT)
    return duration_mins, arr_str


def _departure_window(departure_at: str) -> str:
    hour = int(departure_at[11:13])
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 17:
        return "afternoon"
    if 17 <= hour < 21:
        return "evening"
    return "night"


def _compute_operator_reliability(db: Session) -> dict[str, float]:
    """Compute completion/active ratio per operator directly from DB bookings."""
    rows = db.execute(
        select(Trip.operator, Booking.status, func.count(Booking.id))
        .join(Booking, Booking.trip_id == Trip.id)
        .group_by(Trip.operator, Booking.status)
    ).all()
    totals: dict[str, dict[str, int]] = {}
    for op, st, cnt in rows:
        bucket = totals.setdefault(op, {"good": 0, "cancelled": 0})
        if st in ("confirmed", "boarded", "completed"):
            bucket["good"] += int(cnt)
        elif st == "cancelled":
            bucket["cancelled"] += int(cnt)

    reliability = {}
    for op, counts in totals.items():
        denom = counts["good"] + counts["cancelled"]
        reliability[op] = round((counts["good"] / denom) * 100, 1) if denom > 0 else 85.0
    return reliability


def _count_matching_seats(seat_map: dict, seat_pref: str) -> int:
    if seat_pref == "any":
        return seat_map["seats_left"]
    count = 0
    for s in seat_map["seats"]:
        if not s["available"]:
            continue
        if seat_pref in ("window", "aisle") and s["seat_type"] == seat_pref:
            count += 1
        elif seat_pref in ("lower", "upper") and s["deck"] == seat_pref:
            count += 1
        elif seat_pref == "front" and s["zone"] == "front":
            count += 1
    return count


def recommend_journeys(db: Session, payload) -> list[dict]:
    """Score and explain future trips using transparent multi-factor journey intelligence."""
    ensure_reference_data(db)
    stmt = (
        select(Trip, Route)
        .join(Route, Route.id == Trip.route_id)
        .where(Trip.departure_at >= DESK_NOW)
    )
    if payload.origin and payload.origin.strip():
        stmt = stmt.where(func.lower(Route.origin) == payload.origin.strip().lower())
    if payload.destination and payload.destination.strip():
        stmt = stmt.where(func.lower(Route.destination) == payload.destination.strip().lower())
    if payload.travel_date and payload.travel_date.strip():
        stmt = stmt.where(Trip.departure_at.startswith(payload.travel_date.strip()))
    if payload.budget is not None:
        stmt = stmt.where(Trip.fare_inr <= payload.budget)

    rows = db.execute(stmt.order_by(Trip.id.asc())).all()
    if not rows:
        return []

    seats_map = compute_seats_left_map(db, [t.id for t, _ in rows])
    reliability_map = _compute_operator_reliability(db)
    op_profiles = {
        p.operator_name: json.loads(p.amenities_json)
        for p in db.execute(select(OperatorProfile)).scalars().all()
    }
    active_disruptions = {
        row[0]: int(row[1])
        for row in db.execute(
            select(DisruptionEvent.trip_id, func.count(DisruptionEvent.id))
            .where(DisruptionEvent.status == "active")
            .group_by(DisruptionEvent.trip_id)
        ).all()
    }

    fares = [t.fare_inr for t, _ in rows]
    min_fare, max_fare = min(fares), max(fares)
    fare_span = max(1, max_fare - min_fare)

    weights_by_priority = {
        "balanced": {"fare": 0.30, "speed": 0.20, "time": 0.15, "reliability": 0.20, "comfort": 0.15},
        "cheapest": {"fare": 0.50, "speed": 0.10, "time": 0.10, "reliability": 0.15, "comfort": 0.15},
        "fastest": {"fare": 0.15, "speed": 0.45, "time": 0.15, "reliability": 0.15, "comfort": 0.10},
        "reliability": {"fare": 0.15, "speed": 0.15, "time": 0.10, "reliability": 0.45, "comfort": 0.15},
        "comfort": {"fare": 0.15, "speed": 0.15, "time": 0.15, "reliability": 0.20, "comfort": 0.35},
    }
    w = weights_by_priority[payload.priority]

    scored = []
    for trip, route in rows:
        seats_left = seats_map[trip.id]
        if seats_left <= 0:
            continue
        seat_layout = get_trip_seat_map(db, trip)
        matching_seats = _count_matching_seats(seat_layout, payload.seat_preference)
        duration_mins, arr_at = _estimate_duration_and_arrival(route.distance_km, trip.bus_type, trip.departure_at)
        disruption_cnt = active_disruptions.get(trip.id, 0)
        rel_pct = max(40.0, reliability_map.get(trip.operator, 85.0) - (15.0 * disruption_cnt))

        fare_score = 100.0 if fare_span == 1 else (1.0 - (trip.fare_inr - min_fare) / fare_span) * 100.0
        speed_score = 100.0 if trip.bus_type != "AC Sleeper" else 84.0
        time_match = (
            100.0
            if payload.preferred_time == "any" or _departure_window(trip.departure_at) == payload.preferred_time
            else 55.0
        )
        comfort_bonus = 10.0 if "AC" in trip.bus_type else 0.0
        pref_ratio = min(1.0, matching_seats / 8.0) * 90.0
        comfort_score = min(100.0, pref_ratio + comfort_bonus)

        total_score = round(
            fare_score * w["fare"]
            + speed_score * w["speed"]
            + time_match * w["time"]
            + rel_pct * w["reliability"]
            + comfort_score * w["comfort"],
            1,
        )

        reasons = []
        if trip.fare_inr == min_fare:
            reasons.append("lowest fare on matching trips")
        elif payload.budget and trip.fare_inr <= payload.budget:
            reasons.append(f"within your INR {payload.budget} budget")
        if payload.preferred_time != "any" and _departure_window(trip.departure_at) == payload.preferred_time:
            reasons.append(f"matches {payload.preferred_time} departure")
        if payload.seat_preference != "any" and matching_seats > 0:
            reasons.append(f"{matching_seats} matching {payload.seat_preference} seat(s)")
        reasons.append(f"{rel_pct}% historical DB fulfillment")
        if disruption_cnt > 0:
            reasons.append("note: active simulated disruption advisory")

        scored.append(
            {
                "trip": serialize_trip(trip, route, seats_left),
                "score": total_score,
                "estimated_duration_minutes": duration_mins,
                "estimated_arrival_at": arr_at,
                "amenities": op_profiles.get(trip.operator, ["Charging Ports", "Reading Light"]),
                "reliability_pct": rel_pct,
                "matching_preferred_seats": matching_seats,
                "active_disruption_count": disruption_cnt,
                "fare_breakdown": compute_fare_breakdown(trip.fare_inr, 1),
                "recommendation_reason": "Recommended because it offers " + ", ".join(reasons) + " (synthetic metrics).",
                "is_synthetic_metrics": True,
            }
        )

    scored.sort(key=lambda item: (-item["score"], item["trip"]["fare_inr"], item["trip"]["id"]))
    return scored[:10]


def get_trip_details(db: Session, trip_id: int) -> dict | None:
    """Return full bus details, amenities, boarding/dropping points, and active disruptions."""
    ensure_reference_data(db)
    row = db.execute(
        select(Trip, Route).join(Route, Route.id == Trip.route_id).where(Trip.id == trip_id)
    ).first()
    if row is None:
        return None
    trip, route = row
    seats_map = compute_seats_left_map(db, [trip.id])
    boarding_pts, dropping_pts = get_corridor_points(route.origin, route.destination)
    duration_mins, arr_at = _estimate_duration_and_arrival(route.distance_km, trip.bus_type, trip.departure_at)
    op_prof = db.execute(
        select(OperatorProfile).where(OperatorProfile.operator_name == trip.operator)
    ).scalar_one_or_none()
    amenities = json.loads(op_prof.amenities_json) if op_prof else ["Charging Ports", "Reading Light"]
    rel_pct = _compute_operator_reliability(db).get(trip.operator, 85.0)

    disruptions = [
        serialize_disruption(db, d)
        for d in db.execute(
            select(DisruptionEvent).where(
                DisruptionEvent.trip_id == trip.id,
                DisruptionEvent.status == "active",
            )
        ).scalars().all()
    ]

    return {
        "trip": serialize_trip(trip, route, seats_map[trip.id]),
        "distance_km": route.distance_km,
        "estimated_duration_minutes": duration_mins,
        "estimated_arrival_at": arr_at,
        "boarding_points": boarding_pts,
        "dropping_points": dropping_pts,
        "amenities": amenities,
        "reliability_pct": rel_pct,
        "cancellation_policy": ADVISORIES[0]["text"],
        "active_disruptions": disruptions,
        "is_synthetic_metrics": True,
    }


def list_operator_profiles(db: Session) -> list[dict]:
    """Return operator trust profiles combining DB performance stats with fleet metadata."""
    ensure_reference_data(db)
    profiles = list(db.execute(select(OperatorProfile).order_by(OperatorProfile.id.asc())).scalars().all())
    rel_map = _compute_operator_reliability(db)

    trip_counts = {
        op: int(cnt)
        for op, cnt in db.execute(select(Trip.operator, func.count(Trip.id)).group_by(Trip.operator)).all()
    }
    disruption_counts = {
        op: int(cnt)
        for op, cnt in db.execute(
            select(Trip.operator, func.count(DisruptionEvent.id))
            .join(DisruptionEvent, DisruptionEvent.trip_id == Trip.id)
            .where(DisruptionEvent.status == "active")
            .group_by(Trip.operator)
        ).all()
    }

    return [
        {
            "id": p.id,
            "operator_name": p.operator_name,
            "fleet_size": p.fleet_size,
            "amenities": json.loads(p.amenities_json),
            "description": p.description,
            "support_phone": p.support_phone,
            "scheduled_trips": trip_counts.get(p.operator_name, 0),
            "fulfillment_rate_pct": rel_map.get(p.operator_name, 85.0),
            "active_disruptions": disruption_counts.get(p.operator_name, 0),
            "is_synthetic_profile": p.is_synthetic_profile,
        }
        for p in profiles
    ]


def get_operator_analytics(db: Session) -> dict:
    """Compute real database operational analytics for Operator charts & reports."""
    ensure_reference_data(db)
    total_trips = int(db.execute(select(func.count(Trip.id))).scalar_one())
    total_capacity = int(db.execute(select(func.coalesce(func.sum(Trip.total_seats), 0))).scalar_one())
    active_seats = int(
        db.execute(
            select(func.coalesce(func.sum(Booking.seats), 0)).where(Booking.status != "cancelled")
        ).scalar_one()
    )
    occupancy_pct = round((active_seats / total_capacity) * 100, 1) if total_capacity > 0 else 0.0

    total_bookings = int(db.execute(select(func.count(Booking.id))).scalar_one())
    cancelled_bookings = int(
        db.execute(select(func.count(Booking.id)).where(Booking.status == "cancelled")).scalar_one()
    )
    cancellation_rate_pct = round((cancelled_bookings / total_bookings) * 100, 1) if total_bookings > 0 else 0.0

    charges = int(
        db.execute(select(func.coalesce(func.sum(Ledger.amount_inr), 0)).where(Ledger.entry_type == "charge")).scalar_one()
    )
    refunds = int(
        db.execute(select(func.coalesce(func.sum(Ledger.amount_inr), 0)).where(Ledger.entry_type == "refund")).scalar_one()
    )

    route_stats = [
        {
            "route": f"{origin} to {dest}",
            "bookings": int(cnt),
            "seats": int(seats),
            "revenue_inr": int(amt),
        }
        for origin, dest, cnt, seats, amt in db.execute(
            select(
                Route.origin,
                Route.destination,
                func.count(Booking.id),
                func.coalesce(func.sum(Booking.seats), 0),
                func.coalesce(func.sum(Booking.amount_inr), 0),
            )
            .join(Trip, Trip.route_id == Route.id)
            .join(Booking, Booking.trip_id == Trip.id)
            .where(Booking.status != "cancelled")
            .group_by(Route.id, Route.origin, Route.destination)
            .order_by(func.sum(Booking.amount_inr).desc())
        ).all()
    ]

    bus_type_stats = [
        {
            "bus_type": btype,
            "bookings": int(cnt),
            "revenue_inr": int(amt),
        }
        for btype, cnt, amt in db.execute(
            select(
                Trip.bus_type,
                func.count(Booking.id),
                func.coalesce(func.sum(Booking.amount_inr), 0),
            )
            .join(Booking, Booking.trip_id == Trip.id)
            .where(Booking.status != "cancelled")
            .group_by(Trip.bus_type)
            .order_by(func.sum(Booking.amount_inr).desc())
        ).all()
    ]

    return {
        "total_trips": total_trips,
        "active_bookings": total_bookings - cancelled_bookings,
        "total_bookings": total_bookings,
        "occupancy_pct": occupancy_pct,
        "revenue_inr": charges - refunds,
        "cancellation_rate_pct": cancellation_rate_pct,
        "route_stats": route_stats,
        "bus_type_stats": bus_type_stats,
        "is_synthetic_metrics": True,
    }


def ask_travel_companion(db: Session, question: str, current_user: User | None) -> dict:
    """Personalized travel companion combining user bookings, advisories, and trip search."""
    ensure_reference_data(db)
    q_vec = mock_embed(question)
    ranked_adv = []
    for adv in ADVISORIES:
        score = round(cosine_similarity(q_vec, mock_embed(f"{adv['title']} {adv['text']}")), 4)
        ranked_adv.append({"id": adv["id"], "title": adv["title"], "score": score, "text": adv["text"]})
    ranked_adv.sort(key=lambda item: (-item["score"], item["id"]))
    top_adv = ranked_adv[:3]

    suggested_trips = []
    try:
        parsed = extract_trip_query(question)
        search_res = search_trips(
            db,
            origin=parsed.origin,
            destination=parsed.destination,
            bus_type=parsed.bus_type,
            max_fare=parsed.max_fare_inr,
            page=1,
            limit=3,
        )
        suggested_trips = search_res["items"]
    except LLMExtractionError:
        suggested_trips = []

    affected_bookings = []
    if current_user is not None:
        rows = db.execute(
            select(Booking, Trip, Route)
            .join(Trip, Trip.id == Booking.trip_id)
            .join(Route, Route.id == Trip.route_id)
            .where(Booking.passenger_id == current_user.id, Booking.status.in_(["held", "confirmed"]))
            .order_by(Booking.id.desc())
        ).all()
        for b, t, r in rows:
            disr = db.execute(
                select(DisruptionEvent).where(
                    DisruptionEvent.trip_id == t.id,
                    DisruptionEvent.status == "active",
                )
            ).scalars().all()
            if disr or len(affected_bookings) < 2:
                affected_bookings.append(
                    {
                        "booking_id": b.id,
                        "route": f"{r.origin} to {r.destination}",
                        "departure_at": t.departure_at,
                        "status": b.status,
                        "disruptions": [d.title for d in disr],
                    }
                )

    lines = []
    if top_adv and top_adv[0]["score"] > 0:
        lines.append(f"{top_adv[0]['title']}: {top_adv[0]['text']}")
    if suggested_trips:
        lines.append(
            f"Found {len(suggested_trips)} matching upcoming trip(s) starting from INR {suggested_trips[0]['fare_inr']}."
        )
    if affected_bookings:
        active_alerts = [b for b in affected_bookings if b["disruptions"]]
        if active_alerts:
            lines.append(
                f"Alert for Booking #{active_alerts[0]['booking_id']} ({active_alerts[0]['route']}): "
                + active_alerts[0]["disruptions"][0]
            )
        else:
            b0 = affected_bookings[0]
            lines.append(
                f"Your latest active booking #{b0['booking_id']} ({b0['route']}) departs {b0['departure_at']} ({b0['status']})."
            )
    if not lines:
        lines.append(
            "Reach your boarding point 15 minutes before departure. Use AI Trip Search or Help Centre for specific route or refund policies."
        )

    return {
        "answer": " ".join(lines),
        "mode": "deterministic-companion",
        "matched_advisories": [{"id": a["id"], "title": a["title"], "score": a["score"]} for a in top_adv],
        "suggested_trips": suggested_trips,
        "affected_bookings": affected_bookings,
    }


def get_or_create_profile(db: Session, user: User) -> dict:
    """Return user's profile and saved preferences."""
    pref = db.get(PassengerPreference, user.id)
    if pref is None:
        pref = PassengerPreference(user_id=user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    try:
        saved_routes = json.loads(pref.saved_routes_json) if pref.saved_routes_json else []
    except ValueError:
        saved_routes = []

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "phone": pref.phone,
        "preferred_seat_type": pref.preferred_seat_type,
        "coach_zone": pref.coach_zone,
        "berth_preference": pref.berth_preference,
        "budget_cap_inr": pref.budget_cap_inr,
        "departure_window": pref.departure_window,
        "accessibility_notes": pref.accessibility_notes,
        "emergency_contact": pref.emergency_contact,
        "saved_routes": saved_routes,
    }


def update_profile(db: Session, user: User, payload) -> dict:
    """Update user's name and passenger travel preferences."""
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    pref = db.get(PassengerPreference, user.id)
    if pref is None:
        pref = PassengerPreference(user_id=user.id)
        db.add(pref)

    for field in (
        "phone",
        "preferred_seat_type",
        "coach_zone",
        "berth_preference",
        "budget_cap_inr",
        "departure_window",
        "accessibility_notes",
        "emergency_contact",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(pref, field, val)
    if payload.saved_routes is not None:
        pref.saved_routes_json = json.dumps(payload.saved_routes)

    db.commit()
    db.refresh(user)
    db.refresh(pref)
    return get_or_create_profile(db, user)


def create_support_ticket(db: Session, user: User, payload) -> SupportTicket:
    """Store a help-centre ticket or passenger feedback item."""
    if payload.booking_id is not None:
        b = db.get(Booking, payload.booking_id)
        if b is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Referenced booking not found")
        if user.role == "passenger" and b.passenger_id != user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot reference another user's booking")

    ticket = SupportTicket(
        user_id=user.id,
        booking_id=payload.booking_id,
        category=payload.category,
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        rating=payload.rating,
        status="open",
        created_at=DESK_NOW,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return ticket


def list_support_tickets(db: Session, user: User) -> list[SupportTicket]:
    """Return user's own support tickets, or all tickets for operators."""
    stmt = select(SupportTicket)
    if user.role != "operator":
        stmt = stmt.where(SupportTicket.user_id == user.id)
    stmt = stmt.order_by(SupportTicket.id.desc())
    return list(db.execute(stmt).scalars().all())


def create_operator_trip(db: Session, payload) -> dict:
    """Operator creates a new scheduled trip on an existing corridor."""
    route = db.get(Route, payload.route_id)
    if route is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    total_seats_map = {"AC Sleeper": 30, "AC Seater": 40, "Non-AC Seater": 44}
    trip = Trip(
        route_id=route.id,
        operator=payload.operator.strip(),
        departure_at=payload.departure_at.strip(),
        bus_type=payload.bus_type,
        fare_inr=payload.fare_inr,
        total_seats=total_seats_map[payload.bus_type],
    )
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return serialize_trip(trip, route, trip.total_seats)


def list_bookings_enriched(db: Session, current_user: User) -> list[dict]:
    """Return enriched bookings with route, seat codes, fare breakdown, boarding token, and disruptions."""
    ensure_reference_data(db)
    stmt = (
        select(Booking, Trip, Route)
        .join(Trip, Trip.id == Booking.trip_id)
        .join(Route, Route.id == Trip.route_id)
    )
    if current_user.role == "passenger":
        stmt = stmt.where(Booking.passenger_id == current_user.id)
    stmt = stmt.order_by(Booking.id.desc())
    rows = db.execute(stmt).all()

    active_disruptions_by_trip: dict[int, list[dict]] = {}
    for ev in db.execute(select(DisruptionEvent).where(DisruptionEvent.status == "active")).scalars().all():
        active_disruptions_by_trip.setdefault(ev.trip_id, []).append(serialize_disruption(db, ev))

    alloc_map: dict[int, list[str]] = {}
    for bid, code in db.execute(
        select(SeatAllocation.booking_id, SeatAllocation.seat_code).where(SeatAllocation.status != "cancelled")
    ).all():
        alloc_map.setdefault(bid, []).append(code)

    result = []
    for booking, trip, route in rows:
        meta = ensure_booking_metadata(db, booking, trip, route)
        disr_list = active_disruptions_by_trip.get(trip.id, [])
        result.append(
            {
                "id": booking.id,
                "trip_id": trip.id,
                "passenger_id": booking.passenger_id,
                "route": f"{route.origin} to {route.destination}",
                "origin": route.origin,
                "destination": route.destination,
                "operator": trip.operator,
                "departure_at": trip.departure_at,
                "bus_type": trip.bus_type,
                "seats": booking.seats,
                "seat_codes": alloc_map.get(booking.id, []),
                "amount_inr": booking.amount_inr,
                "status": booking.status,
                "created_at": booking.created_at,
                "boarding_point": meta.boarding_point,
                "dropping_point": meta.dropping_point,
                "boarding_token": meta.boarding_token,
                "payment_status": meta.payment_status,
                "fare_breakdown": compute_fare_breakdown(
                    trip.fare_inr, booking.seats, seat_premium_inr=meta.seat_premium_inr
                ),
                "active_disruptions": disr_list,
                "is_upcoming": trip.departure_at >= DESK_NOW,
            }
        )
    return result
