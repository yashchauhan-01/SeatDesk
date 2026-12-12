"""Booking creation, payment simulation, lifecycle updates, cancellation, and conductor manifest."""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from db import get_db
from models import Trip, User
from schemas import (
    BoardingPassOut,
    BoardingVerifyOut,
    BoardingVerifyRequest,
    BookingCreate,
    BookingOut,
    BookingPage,
    BookingStatusUpdate,
    CancelResponse,
    DisruptionRecoveryRequest,
    FareQuoteOut,
    FareQuoteRequest,
    PaymentConfirmRequest,
    PaymentInitiateRequest,
    PaymentTransactionOut,
)
from security import get_current_user, require_roles
from services import (
    boarding_service,
    booking_service,
    disruption_service,
    intelligence_service,
    notification_service,
    payment_service,
    seat_service,
)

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
        seat_codes=payload.seat_codes,
        boarding_point=payload.boarding_point,
        dropping_point=payload.dropping_point,
        passengers=[p.model_dump() for p in payload.passengers] if payload.passengers else None,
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


@router.post("/bookings/quote", response_model=FareQuoteOut)
def quote_booking_fare(payload: FareQuoteRequest, db: Session = Depends(get_db)):
    """Calculate itemized transparent fare breakdown before reservation or payment."""
    trip = db.get(Trip, payload.trip_id)
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")

    cleaned_codes: list[str] = []
    seat_premium_inr = 0
    if payload.seat_codes:
        cleaned_codes = [c.strip().upper() for c in payload.seat_codes if c.strip()]
        if len(cleaned_codes) != payload.seats or len(set(cleaned_codes)) != payload.seats:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Expected {payload.seats} unique seat code(s)",
            )
        seat_map = seat_service.get_trip_seat_map(db, trip)
        by_code = {item["seat_code"]: item for item in seat_map["seats"]}
        unknown = [c for c in cleaned_codes if c not in by_code]
        if unknown:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown seat code(s) for {trip.bus_type}: {', '.join(unknown)}",
            )
        unavailable = [c for c in cleaned_codes if not by_code[c]["available"]]
        if unavailable:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Seat(s) already reserved: {', '.join(unavailable)}",
            )
        seat_premium_inr = sum(int(by_code[c]["premium_inr"]) for c in cleaned_codes)

    return {
        "trip_id": trip.id,
        "seats": payload.seats,
        "seat_codes": cleaned_codes,
        "fare_breakdown": seat_service.compute_fare_breakdown(
            trip.fare_inr, payload.seats, seat_premium_inr=seat_premium_inr
        ),
    }


@router.get("/bookings/enriched")
def list_bookings_enriched(
    current_user: User = Depends(require_roles("passenger", "operator")),
    db: Session = Depends(get_db),
):
    """List passenger's enriched bookings with route, seat codes, fare breakdown, and disruptions."""
    return {"items": intelligence_service.list_bookings_enriched(db, current_user)}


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


@router.get("/bookings/{booking_id}/boarding-pass", response_model=BoardingPassOut)
def get_boarding_pass(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return signed digital boarding pass for passenger owner, operator, or conductor."""
    return boarding_service.get_boarding_pass(db, booking_id, current_user)


@router.post("/bookings/{booking_id}/recover")
def recover_booking(
    booking_id: int,
    payload: DisruptionRecoveryRequest,
    current_user: User = Depends(require_roles("passenger")),
    db: Session = Depends(get_db),
):
    """Execute full disruption refund or free alternative-trip rebooking."""
    return disruption_service.recover_affected_booking(
        db=db,
        booking_id=booking_id,
        passenger_id=current_user.id,
        action=payload.action,
        alternative_trip_id=payload.alternative_trip_id,
    )


@router.get("/conductor/manifest")
def conductor_manifest(
    _current_user: User = Depends(require_roles("operator", "conductor")),
    db: Session = Depends(get_db),
):
    """Return enriched upcoming boarding manifest for the conductor interface."""
    return {"items": booking_service.list_conductor_manifest(db)}


@router.post("/conductor/verify-pass", response_model=BoardingVerifyOut)
def conductor_verify_pass(
    payload: BoardingVerifyRequest,
    _current_user: User = Depends(require_roles("operator", "conductor")),
    db: Session = Depends(get_db),
):
    """Validate signed boarding pass token and board confirmed booking once."""
    return boarding_service.verify_and_board_pass(db, payload.boarding_token)


@router.post("/payments/initiate", response_model=PaymentTransactionOut, status_code=status.HTTP_201_CREATED)
def initiate_payment(
    payload: PaymentInitiateRequest,
    current_user: User = Depends(require_roles("passenger")),
    db: Session = Depends(get_db),
):
    """Initiate a simulated payment transaction for a held booking."""
    return payment_service.initiate_payment(
        db=db,
        booking_id=payload.booking_id,
        passenger_id=current_user.id,
        payment_method=payload.payment_method,
    )


@router.post("/payments/{tx_id}/confirm")
def confirm_payment(
    tx_id: int,
    payload: PaymentConfirmRequest,
    current_user: User = Depends(require_roles("passenger")),
    db: Session = Depends(get_db),
):
    """Complete or simulate failure of an initiated mock payment transaction."""
    res = payment_service.confirm_payment(
        db=db,
        tx_id=tx_id,
        passenger_id=current_user.id,
        simulate_outcome=payload.simulate_outcome,
        failure_reason=payload.failure_reason,
    )
    return {
        "transaction": PaymentTransactionOut.model_validate(res["transaction"]),
        "booking_status": res["booking_status"],
    }


@router.get("/payments/history", response_model=list[PaymentTransactionOut])
def payment_history(
    current_user: User = Depends(require_roles("passenger")),
    db: Session = Depends(get_db),
):
    """Return mock payment history for the signed-in passenger."""
    return payment_service.list_payment_history(db, current_user.id)
