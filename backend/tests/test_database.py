"""Tests for Part A database schema, repeatable seed loader, and SQL reports R1-R5."""
from pathlib import Path
import re
import sqlite3

from sqlalchemy import inspect

import load_seed
import seed_data
from db import Base, engine

BACKEND_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BACKEND_DIR / "seatdesk.db"
SQL_REPORTS_PATH = BACKEND_DIR / "sql" / "reports.sql"


def test_seed_loader_repeatable_and_no_plaintext_passwords():
    counts_first = load_seed.load()
    counts_second = load_seed.load()
    expected = {"users": 20, "routes": 10, "trips": 50, "bookings": 110, "ledger": 102}
    assert counts_first == expected
    assert counts_second == expected

    inspector = inspect(engine)
    assert set(inspector.get_table_names()) >= {"users", "routes", "trips", "bookings", "ledger"}

    conn = sqlite3.connect(DB_PATH)
    try:
        hashes = [row[0] for row in conn.execute("SELECT password_hash FROM users").fetchall()]
        assert len(hashes) == 20
        assert all(h.startswith("$2") and seed_data.DEMO_PASSWORD not in h for h in hashes)
    finally:
        conn.close()


def test_sql_reports_r1_to_r5_match_checkpoints():
    load_seed.load()
    sql_text = SQL_REPORTS_PATH.read_text(encoding="utf-8")
    parts = re.split(r"(?m)^-- (R\d+):.*$", sql_text)
    queries = {parts[i]: parts[i + 1].strip() for i in range(1, len(parts), 2)}
    assert set(queries) == {"R1", "R2", "R3", "R4", "R5"}

    conn = sqlite3.connect(DB_PATH)
    try:
        r1 = set(conn.execute(queries["R1"]).fetchall())
        assert r1 == {
            ("Bengaluru", "Chennai", 6, 24, 16440),
            ("Bengaluru", "Hyderabad", 11, 27, 33070),
            ("Chennai", "Bengaluru", 9, 21, 12230),
            ("Goa", "Mumbai", 16, 38, 37440),
            ("Hyderabad", "Bengaluru", 7, 21, 27900),
            ("Hyderabad", "Pune", 10, 18, 14220),
            ("Mumbai", "Goa", 7, 17, 15450),
            ("Mumbai", "Pune", 10, 29, 9730),
            ("Pune", "Goa", 8, 24, 22100),
            ("Pune", "Mumbai", 8, 21, 6620),
        }

        r2 = set(conn.execute(queries["R2"]).fetchall())
        assert r2 == {("AC Seater", 67750), ("AC Sleeper", 70000)}

        r3 = set(conn.execute(queries["R3"]).fetchall())
        assert r3 == {
            (13, "Bengaluru", "Hyderabad", 0),
            (17, "Hyderabad", "Bengaluru", 0),
            (20, "Hyderabad", "Bengaluru", 0),
            (50, "Hyderabad", "Pune", 0),
        }

        r4 = conn.execute(queries["R4"]).fetchall()
        assert [row[0] for row in r4] == [8, 11, 14, 25, 28, 58, 63, 78, 104, 105, 106, 107]

        r5 = set(conn.execute(queries["R5"]).fetchall())
        assert r5 == {("charge", 90, 195670), ("refund", 12, 12965)}
    finally:
        conn.close()
