"""Mock payment gateway workflow: initiate, confirm/fail simulation, duplicate prevention, history."""
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from models import Booking, BookingMetadata, Ledger, PaymentTransaction, SeatAllocation
from seed_data import DESK_NOW
from services.booking_service import _get_booking_locked


def initiate_payment(db: Session, booking_id: int, passenger_id: int, payment_method: str) -> PaymentTransaction:
    """Initiate a mock payment transaction for a held booking."""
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
            detail=f"Duplicate or invalid payment blocked: booking is currently '{booking.status}'",
        )

    existing_success = db.execute(
        select(PaymentTransaction).where(
            PaymentTransaction.booking_id == booking.id,
            PaymentTransaction.status == "succeeded",
        )
    ).scalar_one_or_none()
    if existing_success is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate payment blocked: booking already has a succeeded transaction",
        )

    tx = PaymentTransaction(
        booking_id=booking.id,
        passenger_id=passenger_id,
        payment_method=payment_method,
        amount_inr=booking.amount_inr,
        status="initiated",
        reference_code=f"MOCK-TX-{booking.id}-{booking.passenger_id}-{payment_method[:3].upper()}",
        created_at=DESK_NOW,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


def confirm_payment(
    db: Session,
    tx_id: int,
    passenger_id: int,
    simulate_outcome: str = "success",
    failure_reason: str | None = None,
) -> dict:
    """Complete or simulate failure of an initiated mock payment transaction."""
    tx = db.get(PaymentTransaction, tx_id)
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment transaction not found")
    if tx.passenger_id != passenger_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this transaction")
    if tx.status != "initiated":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Transaction already finalized with status '{tx.status}'",
        )

    booking = _get_booking_locked(db, tx.booking_id)
    if booking is None or booking.status != "held":
        tx.status = "failed"
        tx.failure_reason = "Booking is no longer in held state"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Booking is no longer held and cannot be confirmed",
        )

    if simulate_outcome == "failure":
        tx.status = "failed"
        tx.failure_reason = failure_reason or "Simulated payment gateway decline (mock mode)"
        db.commit()
        db.refresh(tx)
        return {"transaction": tx, "booking_status": booking.status}

    tx.status = "succeeded"
    booking.status = "confirmed"
    db.add(Ledger(booking_id=booking.id, entry_type="charge", amount_inr=booking.amount_inr))

    for alloc in db.execute(
        select(SeatAllocation).where(SeatAllocation.booking_id == booking.id, SeatAllocation.status == "held")
    ).scalars().all():
        alloc.status = "confirmed"

    meta = db.get(BookingMetadata, booking.id)
    if meta is not None:
        meta.payment_status = "paid"
        meta.payment_reference = tx.reference_code

    db.commit()
    db.refresh(tx)
    return {"transaction": tx, "booking_status": booking.status}


def list_payment_history(db: Session, passenger_id: int) -> list[PaymentTransaction]:
    """Return mock payment history for the authenticated passenger."""
    return list(
        db.execute(
            select(PaymentTransaction)
            .where(PaymentTransaction.passenger_id == passenger_id)
            .order_by(PaymentTransaction.id.desc())
        ).scalars().all()
    )
