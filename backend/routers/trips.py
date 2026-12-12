"""Trips, routes, and combined timetable endpoints."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from db import get_db
from models import Trip
from schemas import (
    DisruptionOut,
    RecommendationRequest,
    RecommendedTripOut,
    RouteOut,
    TimetableItem,
    TripDetailsOut,
    TripOut,
    TripPage,
    TripSeatMapOut,
)
from services import disruption_service, intelligence_service, seat_service, trip_service

router = APIRouter(tags=["trips"])


@router.get("/trips", response_model=TripPage)
def list_trips(
    origin: str | None = None,
    destination: str | None = None,
    bus_type: str | None = None,
    max_fare: int | None = Query(default=None, gt=0),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Search upcoming trips departing at or after DESK_NOW."""
    return trip_service.search_trips(
        db=db,
        origin=origin,
        destination=destination,
        bus_type=bus_type,
        max_fare=max_fare,
        page=page,
        limit=limit,
    )


@router.post("/trips/recommend", response_model=list[RecommendedTripOut])
def recommend_trips(payload: RecommendationRequest, db: Session = Depends(get_db)):
    """Return scored and explained trip recommendations using Smart Journey Intelligence."""
    return intelligence_service.recommend_journeys(db, payload)


@router.get("/trips/{trip_id}", response_model=TripOut)
def get_trip(trip_id: int, db: Session = Depends(get_db)):
    """Retrieve a single trip by id (including already-departed trips)."""
    trip = trip_service.get_trip_by_id(db, trip_id)
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    return trip


@router.get("/trips/{trip_id}/details", response_model=TripDetailsOut)
def get_trip_details(trip_id: int, db: Session = Depends(get_db)):
    """Retrieve rich bus details, boarding/dropping points, amenities, and active disruptions."""
    details = intelligence_service.get_trip_details(db, trip_id)
    if details is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    return details


@router.get("/trips/{trip_id}/seats", response_model=TripSeatMapOut)
def get_trip_seats(trip_id: int, db: Session = Depends(get_db)):
    """Retrieve interactive bus seat map, deck layout, and seat-level availability."""
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    return seat_service.get_trip_seat_map(db, trip)


@router.get("/operators")
def list_operators(db: Session = Depends(get_db)):
    """Return operator fleet and fulfillment profiles (explicitly marked synthetic)."""
    return {"items": intelligence_service.list_operator_profiles(db)}


@router.get("/disruptions", response_model=list[DisruptionOut])
def list_public_disruptions(
    include_resolved: bool = False,
    db: Session = Depends(get_db),
):
    """List active (or all) simulated journey disruption advisories."""
    return disruption_service.list_disruptions(db, include_resolved=include_resolved)


@router.get("/routes", response_model=list[RouteOut])
def get_routes(db: Session = Depends(get_db)):
    """Return all bus routes served by SeatDesk."""
    return trip_service.list_routes(db)


@router.get("/routes/{route_id}/timetable", response_model=list[TimetableItem])
def get_route_timetable(
    route_id: int,
    operator_a: str = Query(..., min_length=1),
    operator_b: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    """Return a merged future timetable across two operators using merge_sorted."""
    merged = trip_service.get_combined_timetable(db, route_id, operator_a, operator_b)
    if merged is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    return merged
