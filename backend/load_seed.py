"""Repeatable deterministic seed data loader and safe provisioning CLI for SeatDesk.

WARNING: Calling load() drops and recreates all tables, destroying existing rows.
For safe non-destructive schema creation or empty-DB initialization, pass --schema-only or --if-empty.
"""
import argparse
import bcrypt
from sqlalchemy import func, select, text

import seed_data
from db import Base, SessionLocal, engine, init_schema
from models import Booking, Ledger, Route, Trip, User


def _seed_records(db, data: dict) -> None:
    """Insert deterministic seed records in parent-child order and sync Postgres sequences."""
    demo_password_bytes = data["demo_password"].encode("utf-8")

    for u in data["users"]:
        password_hash = bcrypt.hashpw(demo_password_bytes, bcrypt.gensalt()).decode("utf-8")
        db.add(
            User(
                id=u["id"],
                email=u["email"],
                password_hash=password_hash,
                full_name=u["full_name"],
                role=u["role"],
            )
        )
    db.flush()

    for r in data["routes"]:
        db.add(
            Route(
                id=r["id"],
                origin=r["origin"],
                destination=r["destination"],
                distance_km=r["distance_km"],
            )
        )
    db.flush()

    for t in data["trips"]:
        db.add(
            Trip(
                id=t["id"],
                route_id=t["route_id"],
                operator=t["operator"],
                departure_at=t["departure_at"],
                bus_type=t["bus_type"],
                fare_inr=t["fare_inr"],
                total_seats=t["total_seats"],
            )
        )
    db.flush()

    for b in data["bookings"]:
        db.add(
            Booking(
                id=b["id"],
                trip_id=b["trip_id"],
                passenger_id=b["passenger_id"],
                seats=b["seats"],
                amount_inr=b["amount_inr"],
                status=b["status"],
                created_at=b["created_at"],
            )
        )
    db.flush()

    for idx, entry in enumerate(data["ledger"], start=1):
        db.add(
            Ledger(
                id=idx,
                booking_id=entry["booking_id"],
                entry_type=entry["entry_type"],
                amount_inr=entry["amount_inr"],
            )
        )

    db.commit()

    if engine.dialect.name == "postgresql":
        for table in ("users", "routes", "trips", "bookings", "ledger"):
            db.execute(
                text(
                    f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                    f"COALESCE((SELECT MAX(id) FROM {table}), 1), true)"
                )
            )
        db.commit()


def load() -> dict[str, int]:
    """Drop and recreate all tables, then load deterministic seed data in parent-child order."""
    data = seed_data.build()

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        _seed_records(db, data)
    finally:
        db.close()

    counts = {
        "users": len(data["users"]),
        "routes": len(data["routes"]),
        "trips": len(data["trips"]),
        "bookings": len(data["bookings"]),
        "ledger": len(data["ledger"]),
    }
    print(
        f"loaded: users={counts['users']} routes={counts['routes']} "
        f"trips={counts['trips']} bookings={counts['bookings']} ledger={counts['ledger']}"
    )
    return counts


def load_if_empty() -> dict[str, int] | None:
    """Create schema safely and insert seed data only when the users table is empty."""
    init_schema()
    db = SessionLocal()
    try:
        existing_users = db.execute(select(func.count(User.id))).scalar_one()
        if existing_users > 0:
            print(f"skipped: database already contains {existing_users} user(s); no existing rows altered.")
            return None
        data = seed_data.build()
        _seed_records(db, data)
    finally:
        db.close()

    counts = {
        "users": len(data["users"]),
        "routes": len(data["routes"]),
        "trips": len(data["trips"]),
        "bookings": len(data["bookings"]),
        "ledger": len(data["ledger"]),
    }
    print(
        f"loaded: users={counts['users']} routes={counts['routes']} "
        f"trips={counts['trips']} bookings={counts['bookings']} ledger={counts['ledger']}"
    )
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SeatDesk database schema and seed provisioning.")
    parser.add_argument(
        "--schema-only",
        action="store_true",
        help="Create missing tables safely without dropping or inserting data.",
    )
    parser.add_argument(
        "--if-empty",
        action="store_true",
        help="Create missing tables and load demo seed data only if users table is empty.",
    )
    args = parser.parse_args()
    if args.schema_only:
        init_schema()
        print("schema initialized (non-destructive).")
    elif args.if_empty:
        load_if_empty()
    else:
        load()
