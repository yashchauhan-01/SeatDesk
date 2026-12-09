"""End-to-end Part B walkthrough tests W01-W28, CORS, and security checks."""
from pathlib import Path
import sqlite3
from fastapi.testclient import TestClient

import config
import load_seed
from main import app
from seed_data import DEMO_PASSWORD

DB_PATH = Path(__file__).resolve().parent.parent / "seatdesk.db"


def _login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> str:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_walkthrough_w01_to_w28_and_security():
    load_seed.load()
    if config.NOTIFICATIONS_LOG_PATH.exists():
        config.NOTIFICATIONS_LOG_PATH.unlink()

    client = TestClient(app)

    # W01
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}

    # W02 + >72-byte password check
    r = client.post("/auth/login", json={"email": "aarav@mail.test", "password": "wrong"})
    assert r.status_code == 401
    assert r.json()["detail"] == "Wrong email or password"

    r_long = client.post("/auth/login", json={"email": "aarav@mail.test", "password": "x" * 100})
    assert r_long.status_code == 401
    assert r_long.json()["detail"] == "Wrong email or password"

    # W03
    aarav_token = _login(client, "aarav@mail.test")
    r = client.get("/auth/me", headers=_auth_header(aarav_token))
    assert r.status_code == 200
    assert r.json() == {"id": 5, "email": "aarav@mail.test", "full_name": "Aarav Rao", "role": "passenger"}
    assert "password_hash" not in r.text

    # Altered token rejected with 401
    parts = aarav_token.split(".")
    tampered = f"{parts[0]}.{parts[1]}.tamperedSignature"
    assert client.get("/auth/me", headers=_auth_header(tampered)).status_code == 401

    # W04
    assert client.get("/auth/me").status_code == 401

    # W05
    r = client.post(
        "/auth/register",
        json={"email": "new.user@mail.test", "password": "Passw0rd!", "full_name": "New User"},
    )
    assert r.status_code == 201
    assert "access_token" in r.json() and r.json()["token_type"] == "bearer"

    # W06
    r = client.post(
        "/auth/register",
        json={"email": "new.user@mail.test", "password": "Passw0rd!", "full_name": "New User"},
    )
    assert r.status_code == 400

    # W07 + >72-byte password registration rejected with 422
    assert client.post(
        "/auth/register",
        json={"email": "s@mail.test", "password": "short", "full_name": "S"},
    ).status_code == 422
    assert client.post(
        "/auth/register",
        json={"email": "s2@mail.test", "password": "a" * 73, "full_name": "S"},
    ).status_code == 422

    # W08
    r = client.get("/trips")
    assert r.status_code == 200
    assert "X-Process-Time" in r.headers
    data = r.json()
    assert data["total"] == 40 and data["page"] == 1 and data["limit"] == 10
    assert [t["id"] for t in data["items"]] == [2, 3, 4, 5, 7, 8, 9, 10, 12, 13]
    assert data["items"][0] == {
        "id": 2,
        "origin": "Bengaluru",
        "destination": "Chennai",
        "operator": "Highway Kings",
        "departure_at": "2026-12-01 18:00:00",
        "bus_type": "AC Sleeper",
        "fare_inr": 920,
        "seats_left": 26,
    }

    # W09
    r = client.get("/trips?origin=Pune&destination=Goa")
    assert r.status_code == 200
    assert r.json()["total"] == 4
    assert [t["id"] for t in r.json()["items"]] == [42, 43, 44, 45]

    # W10
    r = client.get("/trips?max_fare=600")
    assert r.status_code == 200
    assert r.json()["total"] == 12
    assert [t["id"] for t in r.json()["items"]] == [5, 8, 9, 10, 22, 23, 24, 25, 27, 28]

    # W11
    r = client.get("/trips?origin=pune&destination=goa&max_fare=800")
    assert r.status_code == 200
    assert r.json()["total"] == 2
    assert [t["id"] for t in r.json()["items"]] == [42, 43]

    # W12
    r = client.get("/trips?page=2&limit=15")
    assert r.status_code == 200
    assert r.json()["total"] == 40 and r.json()["page"] == 2 and r.json()["limit"] == 15
    assert [t["id"] for t in r.json()["items"]] == [20, 22, 23, 24, 25, 27, 28, 29, 30, 32, 33, 34, 35, 37, 38]

    # W13
    assert client.get("/trips?max_fare=0").status_code == 422
    assert client.get("/trips?limit=51").status_code == 422

    # W14
    r = client.get("/trips/22")
    assert r.status_code == 200
    assert r.json()["origin"] == "Pune" and r.json()["destination"] == "Mumbai"
    assert r.json()["departure_at"] == "2026-12-01 18:00:00"
    assert r.json()["bus_type"] == "AC Seater"
    assert r.json()["fare_inr"] == 280 and r.json()["seats_left"] == 35
    assert client.get("/trips/999").status_code == 404

    # W15
    assert client.get("/operator/summary", headers=_auth_header(aarav_token)).status_code == 403

    # W16
    ops_token = _login(client, "ops.manager@seatdesk.test")
    r = client.get("/operator/summary", headers=_auth_header(ops_token))
    assert r.status_code == 200
    assert r.json() == {
        "revenue_inr": 182705,
        "bookings_by_status": {"cancelled": 18, "completed": 16, "confirmed": 62, "held": 14},
        "busiest_route": "Goa to Mumbai",
        "busiest_route_seats": 38,
    }

    # W17
    r = client.post("/operator/release-stale-holds", headers=_auth_header(ops_token))
    assert r.status_code == 200
    assert r.json() == {"released": 12, "booking_ids": [8, 11, 14, 25, 28, 58, 63, 78, 104, 105, 106, 107]}
    r2 = client.post("/operator/release-stale-holds", headers=_auth_header(ops_token))
    assert r2.status_code == 200 and r2.json() == {"released": 0, "booking_ids": []}

    # W18
    r = client.get("/operator/summary", headers=_auth_header(ops_token))
    assert r.json()["revenue_inr"] == 182705
    assert r.json()["bookings_by_status"] == {"cancelled": 30, "completed": 16, "confirmed": 62, "held": 2}
    assert r.json()["busiest_route"] == "Goa to Mumbai" and r.json()["busiest_route_seats"] == 34

    # W19
    r = client.post("/bookings", json={"trip_id": 22, "seats": 3}, headers=_auth_header(aarav_token))
    assert r.status_code == 201
    assert r.json() == {
        "id": 111,
        "trip_id": 22,
        "passenger_id": 5,
        "seats": 3,
        "amount_inr": 840,
        "status": "held",
        "created_at": "2026-12-01 09:00:00",
    }
    log_text = config.NOTIFICATIONS_LOG_PATH.read_text(encoding="utf-8")
    assert "booking 111:" in log_text
    assert client.get("/trips/22").json()["seats_left"] == 32

    # W20
    assert client.post("/bookings", json={"trip_id": 22, "seats": 0}, headers=_auth_header(aarav_token)).status_code == 422
    assert client.post("/bookings", json={"trip_id": 22, "seats": 7}, headers=_auth_header(aarav_token)).status_code == 422
    assert client.post("/bookings", json={"trip_id": 999, "seats": 1}, headers=_auth_header(aarav_token)).status_code == 404
    assert client.post("/bookings", json={"trip_id": 1, "seats": 1}, headers=_auth_header(aarav_token)).status_code == 400
    assert client.post("/bookings", json={"trip_id": 22, "seats": 1}, headers=_auth_header(ops_token)).status_code == 403
    assert client.post("/bookings", json={"trip_id": 22, "seats": 1}).status_code == 401

    # W21
    for expected_id in (112, 113, 114, 115):
        r = client.post("/bookings", json={"trip_id": 15, "seats": 6}, headers=_auth_header(aarav_token))
        assert r.status_code == 201
        assert r.json()["id"] == expected_id and r.json()["amount_inr"] == 8940
    assert client.get("/trips/15").json()["seats_left"] == 0
    r_full = client.post("/bookings", json={"trip_id": 15, "seats": 1}, headers=_auth_header(aarav_token))
    assert r_full.status_code == 400 and "0 seats are left" in r_full.json()["detail"]

    # W22
    diya_token = _login(client, "diya@mail.test")
    assert client.post("/bookings/111/pay", headers=_auth_header(diya_token)).status_code == 403
    r_pay = client.post("/bookings/111/pay", headers=_auth_header(aarav_token))
    assert r_pay.status_code == 200 and r_pay.json()["status"] == "confirmed"
    assert client.post("/bookings/111/pay", headers=_auth_header(aarav_token)).status_code == 400

    # W23
    r = client.get("/operator/summary", headers=_auth_header(ops_token))
    assert r.json() == {
        "revenue_inr": 183545,
        "bookings_by_status": {"cancelled": 30, "completed": 16, "confirmed": 63, "held": 6},
        "busiest_route": "Bengaluru to Hyderabad",
        "busiest_route_seats": 47,
    }

    # W24
    cond_token = _login(client, "conductor.one@seatdesk.test")
    assert client.patch("/bookings/111/status", json={"status": "boarded"}, headers=_auth_header(aarav_token)).status_code == 403
    assert client.patch("/bookings/111/status", json={"status": "completed"}, headers=_auth_header(cond_token)).status_code == 400
    assert client.patch("/bookings/111/status", json={"status": "held"}, headers=_auth_header(cond_token)).status_code == 422
    r_b = client.patch("/bookings/111/status", json={"status": "boarded"}, headers=_auth_header(cond_token))
    assert r_b.status_code == 200 and r_b.json()["status"] == "boarded"
    assert client.patch("/bookings/111/status", json={"status": "boarded"}, headers=_auth_header(cond_token)).status_code == 400
    r_c = client.patch("/bookings/111/status", json={"status": "completed"}, headers=_auth_header(cond_token))
    assert r_c.status_code == 200 and r_c.json()["status"] == "completed"
    assert client.post("/bookings/111/cancel", headers=_auth_header(aarav_token)).status_code == 400

    # W25
    dev_token = _login(client, "dev@mail.test")
    ishaan_token = _login(client, "ishaan@mail.test")
    rohan_token = _login(client, "rohan@mail.test")
    kabir_token = _login(client, "kabir@mail.test")

    r = client.post("/bookings/3/cancel", headers=_auth_header(dev_token))
    assert r.status_code == 200 and r.json()["refund_inr"] == 740
    r = client.post("/bookings/18/cancel", headers=_auth_header(ishaan_token))
    assert r.status_code == 200 and r.json()["refund_inr"] == 2034
    r = client.post("/bookings/1/cancel", headers=_auth_header(rohan_token))
    assert r.status_code == 200 and r.json()["refund_inr"] == 0
    assert client.post("/bookings/1/cancel", headers=_auth_header(rohan_token)).status_code == 400
    r = client.post("/bookings/6/cancel", headers=_auth_header(kabir_token))
    assert r.status_code == 200 and r.json()["refund_inr"] == 0
    assert client.post("/bookings/2/cancel", headers=_auth_header(rohan_token)).status_code == 403

    # W26
    r = client.get("/bookings?status=held", headers=_auth_header(ops_token))
    assert r.status_code == 200 and r.json()["total"] == 5
    assert [b["id"] for b in r.json()["items"]] == [38, 112, 113, 114, 115]

    # W27
    r_a = client.get("/bookings", headers=_auth_header(aarav_token))
    assert r_a.status_code == 200 and r_a.json()["total"] == 15
    assert [b["id"] for b in r_a.json()["items"]] == [22, 27, 28, 35, 41, 62, 72, 82, 91, 106]
    assert client.get("/bookings", headers=_auth_header(cond_token)).status_code == 403
    r_o = client.get("/bookings", headers=_auth_header(ops_token))
    assert r_o.status_code == 200 and r_o.json()["total"] == 115

    # W28
    r = client.get("/operator/summary", headers=_auth_header(ops_token))
    assert r.status_code == 200
    assert r.json() == {
        "revenue_inr": 180771,
        "bookings_by_status": {"cancelled": 34, "completed": 17, "confirmed": 59, "held": 5},
        "busiest_route": "Bengaluru to Hyderabad",
        "busiest_route_seats": 45,
    }

    # CORS evidence
    cors_ok = client.options(
        "/bookings",
        headers={"Origin": "http://localhost:5500", "Access-Control-Request-Method": "POST"},
    )
    assert cors_ok.headers.get("access-control-allow-origin") == "http://localhost:5500"

    cors_bad = client.options(
        "/bookings",
        headers={"Origin": "http://evil.test", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in cors_bad.headers
    assert cors_bad.status_code == 400

    # Final ledger row verification
    conn = sqlite3.connect(DB_PATH)
    try:
        total_ledger = conn.execute("SELECT COUNT(*) FROM ledger").fetchone()[0]
        refund_ledger = conn.execute("SELECT COUNT(*) FROM ledger WHERE entry_type = 'refund'").fetchone()[0]
        assert total_ledger == 105
        assert refund_ledger == 14
    finally:
        conn.close()
