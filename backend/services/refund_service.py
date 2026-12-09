"""Refund computation helpers anchored to DESK_NOW."""
from datetime import datetime

from seed_data import DESK_NOW, FMT


def hours_until(departure_at: str, now: str) -> float:
    """Return signed hours between `now` and `departure_at`."""
    return (datetime.strptime(departure_at, FMT) - datetime.strptime(now, FMT)).total_seconds() / 3600


def calculate_refund(booking_status: str, amount_inr: int, departure_at: str) -> int:
    """Calculate INR refund for cancelling a held or confirmed booking."""
    if booking_status == "held":
        return 0
    hours = hours_until(departure_at, DESK_NOW)
    if hours >= 24:
        pct = 90
    elif hours >= 12:
        pct = 50
    else:
        pct = 0
    return amount_inr * pct // 100
