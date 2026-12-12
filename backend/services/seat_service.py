"""Bus seating layout generation, comfort tagging, and fare transparency engine."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from models import Booking, Route, SeatAllocation, Trip

CITY_BOARDING_POINTS = {
    "Bengaluru": ["Majestic Kempegowda Terminal", "Madiwala Silk Board", "Electronic City Phase 1"],
    "Chennai": ["Koyambedu CMBT Bay 4", "Guindy Kathipara", "Sriperumbudur Bypass"],
    "Hyderabad": ["MGBS Imlibun Platform 12", "Gachibowli ORR Junction", "Miyapur Metro Hub"],
    "Pune": ["Swargate Bus Stand", "Wakad Hinjewadi Bridge", "Shivajinagar Stand"],
    "Mumbai": ["Dadar East TT Circle", "Sion Highway Point", "Vashi Plaza"],
    "Goa": ["Panaji Kadamba Terminus", "Mapusa Circle", "Margao Bus Stand"],
}


def get_corridor_points(origin: str, destination: str) -> tuple[list[str], list[str]]:
    """Return boarding and dropping points for an origin-destination pair."""
    boarding = CITY_BOARDING_POINTS.get(origin, [f"{origin} Central Bus Stand", f"{origin} Highway Gate"])
    dropping = CITY_BOARDING_POINTS.get(destination, [f"{destination} Central Terminal", f"{destination} City Bypass"])
    return boarding, dropping


def generate_bus_layout(bus_type: str, total_seats: int) -> list[dict]:
    """Generate deterministic physical seat/berth metadata for a coach."""
    seats = []
    if bus_type == "AC Sleeper":
        # 30 berths: 15 Lower (L1..L15), 15 Upper (U1..U15) in 1+2 sleeper layout (5 rows x 3 cols)
        cols = ["A", "B", "C"]
        for deck, prefix in (("lower", "L"), ("upper", "U")):
            idx = 1
            for row in range(1, 6):
                zone = "front" if row <= 2 else ("middle" if row <= 4 else "rear")
                for col in cols:
                    if len(seats) >= total_seats:
                        break
                    is_single = col == "A"
                    seats.append(
                        {
                            "seat_code": f"{prefix}{idx}",
                            "row": row,
                            "column": col,
                            "deck": deck,
                            "seat_type": "single_berth" if is_single else "double_berth",
                            "zone": zone,
                            "extra_legroom": row == 1,
                            "premium_inr": 50 if (is_single and deck == "lower") else 0,
                        }
                    )
                    idx += 1
        return seats[:total_seats]

    # AC Seater (40 = 10 rows x 4) or Non-AC Seater (44 = 11 rows x 4)
    rows = (total_seats + 3) // 4
    cols = ["A", "B", "C", "D"]
    for row in range(1, rows + 1):
        zone = "front" if row <= 3 else ("middle" if row <= rows - 3 else "rear")
        for col in cols:
            if len(seats) >= total_seats:
                break
            is_window = col in ("A", "D")
            is_front = row == 1
            seats.append(
                {
                    "seat_code": f"{row}{col}",
                    "row": row,
                    "column": col,
                    "deck": "lower",
                    "seat_type": "window" if is_window else "aisle",
                    "zone": zone,
                    "extra_legroom": is_front,
                    "premium_inr": 40 if is_front else 0,
                }
            )
    return seats


def get_trip_seat_map(db: Session, trip: Trip) -> dict:
    """Return interactive seat layout reconciled with both SeatAllocation and seed bookings."""
    layout = generate_bus_layout(trip.bus_type, trip.total_seats)

    # Explicit seat locks in seat_allocations
    explicit_taken = {
        row[0]
        for row in db.execute(
            select(SeatAllocation.seat_code).where(
                SeatAllocation.trip_id == trip.id,
                SeatAllocation.status != "cancelled",
            )
        ).all()
    }

    # Total active booked seats from bookings table (includes deterministic seed bookings)
    active_bookings = db.execute(
        select(Booking.seats).where(
            Booking.trip_id == trip.id,
            Booking.status != "cancelled",
        )
    ).scalars().all()
    total_booked = sum(int(s) for s in active_bookings)
    seats_left = max(0, trip.total_seats - total_booked)

    # Reconcile legacy/seed bookings that do not have explicit SeatAllocation rows
    needed_implicit = max(0, total_booked - len(explicit_taken))
    taken = set(explicit_taken)
    for item in layout:
        if needed_implicit <= 0:
            break
        if item["seat_code"] not in taken:
            taken.add(item["seat_code"])
            needed_implicit -= 1

    seat_items = []
    for item in layout:
        seat_items.append(
            {
                **item,
                "available": item["seat_code"] not in taken,
            }
        )

    layout_note = (
        "1+2 Sleeper Coach (Lower & Upper decks; single berths on left)."
        if trip.bus_type == "AC Sleeper"
        else f"2+2 Coach ({trip.total_seats} seats; columns A & D are window seats)."
    )
    return {
        "trip_id": trip.id,
        "bus_type": trip.bus_type,
        "total_seats": trip.total_seats,
        "seats_left": seats_left,
        "layout_note": layout_note,
        "seats": seat_items,
    }


def compute_fare_breakdown(
    unit_fare_inr: int,
    seats_count: int,
    seat_premium_inr: int = 0,
    discount_inr: int = 0,
) -> dict:
    """Build transparent fare breakdown keeping base+tax+fee equal to seats*unit_fare when premium=0."""
    published_subtotal = unit_fare_inr * seats_count
    tax_inr = (published_subtotal * 5) // 105
    platform_fee_inr = 20 if published_subtotal >= 200 else 0
    base_fare_inr = published_subtotal - tax_inr - platform_fee_inr
    total_payable_inr = max(0, published_subtotal + seat_premium_inr - discount_inr)

    return {
        "base_fare_inr": base_fare_inr,
        "seat_premium_inr": seat_premium_inr,
        "tax_inr": tax_inr,
        "platform_fee_inr": platform_fee_inr,
        "discount_inr": discount_inr,
        "total_payable_inr": total_payable_inr,
        "explanations": {
            "base_fare": f"{seats_count} seat(s) base corridor fare",
            "seat_premium": "Front extra-legroom or single lower berth selection fee" if seat_premium_inr else "Standard seat included at zero extra charge",
            "tax": "5% GST included within published corridor fare",
            "platform_fee": "Fixed SeatDesk booking & digital pass maintenance fee" if platform_fee_inr else "Waived on low-fare tickets",
            "discount": "Applied promotional discount" if discount_inr else "No active promo applied (no artificial markups)",
        },
    }
