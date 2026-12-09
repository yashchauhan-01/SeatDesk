"""Booking creation, payment simulation, lifecycle updates, cancellation, and conductor manifest."""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from db import get_db
from models import User
from schemas import (
    BookingCreate,
    BookingOut,
    BookingPage,
    BookingStatusUpdate,
    CancelResponse,
)
from security import get_current_user, require_roles
from services import booking_service, notification_service

router = APIRouter(tags=["bookings"])


@router.post("/bookings", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_roles("passenger")),
    db: Session = Depends(get_db),
):
    """Hold 1 to 6 seats on an upcoming trip; schedules post-response notification logging."""
    booking = booking_service.create_booking(
        db=db,
        passenger_id=current_user.id,
        trip_id=payload.trip_id,
        seats=payload.seats,
    )
    background_tasks.add_task(
        notification_service.append_booking_notification,
        booking.id,
        booking.trip_id,
        booking.passenger_id,
        booking.seats,
        booking.amount_inr,
    )
    return booking


@router.get("/bookings", response_model=BookingPage)
def list_bookings(
    status: str | None = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: User = Depends(require_roles("passenger", "operator")),
    db: Session = Depends(get_db),
):
    """List passenger's own bookings or all bookings for operators."""
    return booking_service.list_bookings(
        db=db,
        current_user=current_user,
        status_filter=status,
        page=page,
        limit=limit,
    )


@router.post("/bookings/{booking_id}/pay", response_model=BookingOut)
def pay_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Simulate dummy payment for a held booking owned by the signed-in passenger."""
    if current_user.role != "passenger":
        # Still verify existence so unknown bookings return 404 consistently before ownership checks.
        booking = booking_service.pay_booking(db, booking_id, -1)
        return booking
    return booking_service.pay_booking(db=db, booking_id=booking_id, passenger_id=current_user.id)


@router.patch("/bookings/{booking_id}/status", response_model=BookingOut)
def update_booking_status(
    booking_id: int,
    payload: BookingStatusUpdate,
    _current_user: User = Depends(require_roles("operator", "conductor")),
    db: Session = Depends(get_db),
):
    """Advance booking status along confirmed -> boarded -> completed."""
    return booking_service.update_booking_status(db=db, booking_id=booking_id, new_status=payload.status)


@router.post("/bookings/{booking_id}/cancel", response_model=CancelResponse)
def cancel_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a held or confirmed booking owned by the signed-in passenger."""
    if current_user.role != "passenger":
        return booking_service.cancel_booking(db=db, booking_id=booking_id, passenger_id=-1)
    return booking_service.cancel_booking(db=db, booking_id=booking_id, passenger_id=current_user.id)


@router.get("/conductor/manifest")
def conductor_manifest(
    _current_user: User = Depends(require_roles("operator", "conductor")),
    db: Session = Depends(get_db),
):
    """Return enriched upcoming boarding manifest for the conductor interface."""
    return {"items": booking_service.list_conductor_manifest(db)}
