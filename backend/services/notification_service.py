"""Asynchronous background notification log writer."""
import config


def append_booking_notification(
    booking_id: int,
    trip_id: int,
    passenger_id: int,
    seats: int,
    amount_inr: int,
) -> None:
    """Append one notification line to notifications.log after the HTTP response returns."""
    line = (
        f"booking {booking_id}: passenger_id={passenger_id} "
        f"trip_id={trip_id} seats={seats} amount_inr={amount_inr}\n"
    )
    with open(config.NOTIFICATIONS_LOG_PATH, "a", encoding="utf-8") as handle:
        handle.write(line)
