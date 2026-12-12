"""End-to-end automated tests for SeatDesk product transformation workflows."""
from fastapi.testclient import TestClient

import config
import load_seed
from main import app
from seed_data import DEMO_PASSWORD


def _login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> str:
    res = client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_default_cors_includes_localhost_and_127_loopback(monkeypatch):
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    origins = config.parse_cors_origins()
    assert "http://localhost:5500" in origins
    assert "http://127.0.0.1:5500" in origins

    client = TestClient(app)
    preflight = client.options(
        "/auth/login",
        headers={
            "Origin": "http://localhost:5500",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5500"


def test_registration_validation_profile_password_change_and_logout():
    load_seed.load()
    client = TestClient(app)

    mismatch = client.post(
        "/auth/register",
        json={
            "email": "new.traveler@seatdesk.test",
            "full_name": "New Traveler",
            "password": "Password@123",
            "confirm_password": "Password@999",
            "phone": "+919876543210",
        },
    )
    assert mismatch.status_code == 422

    short_pw = client.post(
        "/auth/register",
        json={
            "email": "new.traveler@seatdesk.test",
            "full_name": "New Traveler",
            "password": "123",
            "confirm_password": "123",
        },
    )
    assert short_pw.status_code == 422

    ok_reg = client.post(
        "/auth/register",
        json={
            "email": "new.traveler@seatdesk.test",
            "full_name": "New Traveler",
            "password": "Password@123",
            "confirm_password": "Password@123",
            "phone": "+919876543210",
        },
    )
    assert ok_reg.status_code == 201
    token = ok_reg.json()["access_token"]

    dup = client.post(
        "/auth/register",
        json={
            "email": "new.traveler@seatdesk.test",
            "full_name": "Duplicate",
            "password": "Password@123",
            "confirm_password": "Password@123",
        },
    )
    assert dup.status_code == 400

    prof = client.get("/profile", headers=_headers(token))
    assert prof.status_code == 200
    assert prof.json()["phone"] == "+919876543210"

    upd = client.put(
        "/profile",
        headers=_headers(token),
        json={
            "preferred_seat_type": "window",
            "coach_zone": "front",
            "emergency_contact": "Priya +919800000001",
            "saved_routes": ["Pune to Goa"],
        },
    )
    assert upd.status_code == 200
    assert upd.json()["preferred_seat_type"] == "window"
    assert upd.json()["saved_routes"] == ["Pune to Goa"]

    bad_pw = client.patch(
        "/profile/password",
        headers=_headers(token),
        json={"current_password": "WrongPassword", "new_password": "NewPassword@123"},
    )
    assert bad_pw.status_code == 400

    good_pw = client.patch(
        "/profile/password",
        headers=_headers(token),
        json={"current_password": "Password@123", "new_password": "NewPassword@123"},
    )
    assert good_pw.status_code == 200

    relogin = client.post(
        "/auth/login",
        json={"email": "new.traveler@seatdesk.test", "password": "NewPassword@123"},
    )
    assert relogin.status_code == 200

    out = client.post("/auth/logout")
    assert out.status_code == 200
    assert out.json()["status"] == "logged_out"


def test_recommendations_seat_map_locking_quote_and_group_booking():
    load_seed.load()
    client = TestClient(app)
    p1_tok = _login(client, "aarav@mail.test")
    p2_tok = _login(client, "diya@mail.test")

    rec = client.post(
        "/trips/recommend",
        json={
            "origin": "Pune",
            "destination": "Goa",
            "budget": 1200,
            "seat_preference": "window",
            "priority": "balanced",
        },
    )
    assert rec.status_code == 200
    items = rec.json()
    assert len(items) > 0
    assert items[0]["is_synthetic_metrics"] is True
    assert "Recommended because" in items[0]["recommendation_reason"]

    trip_id = 42  # Upcoming Pune-Goa trip
    details = client.get(f"/trips/{trip_id}/details")
    assert details.status_code == 200
    d_body = details.json()
    assert len(d_body["boarding_points"]) >= 1
    assert len(d_body["amenities"]) >= 1

    seat_map_res = client.get(f"/trips/{trip_id}/seats")
    assert seat_map_res.status_code == 200
    seat_map = seat_map_res.json()
    avail_seats = [s for s in seat_map["seats"] if s["available"]]
    assert len(avail_seats) == seat_map["seats_left"]
    chosen_codes = [avail_seats[-1]["seat_code"], avail_seats[-2]["seat_code"]]

    quote_res = client.post(
        "/bookings/quote",
        json={"trip_id": trip_id, "seats": 2, "seat_codes": chosen_codes},
    )
    assert quote_res.status_code == 200
    q_body = quote_res.json()
    expected_total = q_body["fare_breakdown"]["total_payable_inr"]

    group_booking = client.post(
        "/bookings",
        headers=_headers(p1_tok),
        json={
            "trip_id": trip_id,
            "seats": 2,
            "seat_codes": chosen_codes,
            "boarding_point": d_body["boarding_points"][0],
            "dropping_point": d_body["dropping_points"][0],
            "passengers": [
                {"full_name": "Aarav Rao", "age": 28, "seat_code": chosen_codes[0]},
                {"full_name": "Kiran Rao", "age": 26, "seat_code": chosen_codes[1]},
            ],
        },
    )
    assert group_booking.status_code == 201
    assert group_booking.json()["amount_inr"] == expected_total
    bid = group_booking.json()["id"]

    # Double-booking the same seat must fail
    double_book = client.post(
        "/bookings",
        headers=_headers(p2_tok),
        json={"trip_id": trip_id, "seats": 1, "seat_codes": [chosen_codes[0]]},
    )
    assert double_book.status_code == 400
    assert "already reserved" in double_book.json()["detail"].lower()

    # Cancelling releases those seat codes back to available
    cancel_res = client.post(f"/bookings/{bid}/cancel", headers=_headers(p1_tok))
    assert cancel_res.status_code == 200

    re_avail = client.get(f"/trips/{trip_id}/seats").json()
    codes_avail_now = {s["seat_code"] for s in re_avail["seats"] if s["available"]}
    assert set(chosen_codes).issubset(codes_avail_now)


def test_mock_payment_boarding_pass_and_conductor_verification():
    load_seed.load()
    client = TestClient(app)
    passenger_tok = _login(client, "aarav@mail.test")
    conductor_tok = _login(client, "conductor.one@seatdesk.test")

    seat_map = client.get("/trips/22/seats").json()
    avail = [s["seat_code"] for s in seat_map["seats"] if s["available"]][:2]

    booking = client.post(
        "/bookings",
        headers=_headers(passenger_tok),
        json={"trip_id": 22, "seats": 2, "seat_codes": avail},
    )
    assert booking.status_code == 201
    bid = booking.json()["id"]

    # Simulated payment failure leaves booking held
    init_fail = client.post(
        "/payments/initiate",
        headers=_headers(passenger_tok),
        json={"booking_id": bid, "payment_method": "upi_mock"},
    )
    assert init_fail.status_code == 201
    tx1_id = init_fail.json()["id"]

    fail_res = client.post(
        f"/payments/{tx1_id}/confirm",
        headers=_headers(passenger_tok),
        json={"simulate_outcome": "failure", "failure_reason": "Simulated bank timeout"},
    )
    assert fail_res.status_code == 200
    assert fail_res.json()["transaction"]["status"] == "failed"
    assert fail_res.json()["booking_status"] == "held"

    # Successful retry confirms booking
    init_ok = client.post(
        "/payments/initiate",
        headers=_headers(passenger_tok),
        json={"booking_id": bid, "payment_method": "card_mock"},
    )
    assert init_ok.status_code == 201
    tx2_id = init_ok.json()["id"]

    ok_res = client.post(
        f"/payments/{tx2_id}/confirm",
        headers=_headers(passenger_tok),
        json={"simulate_outcome": "success"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["transaction"]["status"] == "succeeded"
    assert ok_res.json()["booking_status"] == "confirmed"

    # Duplicate payment initiation blocked
    dup_pay = client.post(
        "/payments/initiate",
        headers=_headers(passenger_tok),
        json={"booking_id": bid, "payment_method": "upi_mock"},
    )
    assert dup_pay.status_code == 400

    history = client.get("/payments/history", headers=_headers(passenger_tok))
    assert history.status_code == 200
    assert len(history.json()) >= 2

    # Boarding pass generation & conductor scan verification
    bp_res = client.get(f"/bookings/{bid}/boarding-pass", headers=_headers(passenger_tok))
    assert bp_res.status_code == 200
    token_str = bp_res.json()["boarding_token"]
    assert token_str.startswith(f"SD-{bid}-22-")

    # Passenger cannot verify pass on conductor endpoint
    assert (
        client.post(
            "/conductor/verify-pass",
            headers=_headers(passenger_tok),
            json={"boarding_token": token_str},
        ).status_code
        == 403
    )

    verify_ok = client.post(
        "/conductor/verify-pass",
        headers=_headers(conductor_tok),
        json={"boarding_token": token_str},
    )
    assert verify_ok.status_code == 200
    assert verify_ok.json()["valid"] is True
    assert verify_ok.json()["new_status"] == "boarded"

    # Duplicate boarding verification blocked
    verify_dup = client.post(
        "/conductor/verify-pass",
        headers=_headers(conductor_tok),
        json={"boarding_token": token_str},
    )
    assert verify_dup.status_code == 400
    assert "duplicate" in verify_dup.json()["detail"].lower()


def test_disruptions_recovery_companion_tickets_and_operator_analytics():
    load_seed.load()
    client = TestClient(app)
    passenger_tok = _login(client, "aarav@mail.test")
    operator_tok = _login(client, "ops.manager@seatdesk.test")

    # Public simulated disruptions should exist (Trips 14 & 44)
    disr_res = client.get("/disruptions")
    assert disr_res.status_code == 200
    disruptions = disr_res.json()
    assert any(d["trip_id"] == 14 and d["is_simulated"] is True for d in disruptions)
    t14_disr = next(d for d in disruptions if d["trip_id"] == 14)

    # Passenger creates & pays booking on disrupted Trip 14, then recovers via full_refund
    b1 = client.post(
        "/bookings",
        headers=_headers(passenger_tok),
        json={"trip_id": 14, "seats": 1},
    )
    assert b1.status_code == 201
    b1_id = b1.json()["id"]
    b1_amt = b1.json()["amount_inr"]
    assert client.post(f"/bookings/{b1_id}/pay", headers=_headers(passenger_tok)).status_code == 200

    rec_refund = client.post(
        f"/bookings/{b1_id}/recover",
        headers=_headers(passenger_tok),
        json={"action": "full_refund"},
    )
    assert rec_refund.status_code == 200
    assert rec_refund.json()["refund_inr"] == b1_amt
    assert rec_refund.json()["status"] == "cancelled"

    # Passenger creates second booking on Trip 14 and recovers via rebook
    alt_trip_id = t14_disr["alternative_trip_ids"][0]
    b2 = client.post(
        "/bookings",
        headers=_headers(passenger_tok),
        json={"trip_id": 14, "seats": 1},
    )
    assert b2.status_code == 201
    b2_id = b2.json()["id"]
    assert client.post(f"/bookings/{b2_id}/pay", headers=_headers(passenger_tok)).status_code == 200

    # Companion sees active alert for disrupted booking or asks about cancellation
    comp = client.post(
        "/companion/ask",
        headers=_headers(passenger_tok),
        json={"question": "Pune to Goa under 800 cancellation policy"},
    )
    assert comp.status_code == 200
    assert len(comp.json()["matched_advisories"]) > 0
    assert len(comp.json()["affected_bookings"]) >= 1

    rec_rebook = client.post(
        f"/bookings/{b2_id}/recover",
        headers=_headers(passenger_tok),
        json={"action": "rebook", "alternative_trip_id": alt_trip_id},
    )
    assert rec_rebook.status_code == 200
    assert rec_rebook.json()["new_trip_id"] == alt_trip_id

    # Enriched bookings list
    enriched = client.get("/bookings/enriched", headers=_headers(passenger_tok))
    assert enriched.status_code == 200
    assert any(item["id"] == b2_id and item["trip_id"] == alt_trip_id for item in enriched.json()["items"])

    # Tickets CRUD
    t_res = client.post(
        "/tickets",
        headers=_headers(passenger_tok),
        json={
            "booking_id": b2_id,
            "category": "disruption",
            "subject": "Rebooking confirmation check",
            "message": "Confirming boarding bay after rebooking.",
            "rating": 5,
        },
    )
    assert t_res.status_code == 201
    assert len(client.get("/tickets", headers=_headers(passenger_tok)).json()) == 1

    # Operator analytics, create trip, create & resolve disruption, RBAC enforcement
    assert client.get("/operator/analytics", headers=_headers(passenger_tok)).status_code == 403
    analytics = client.get("/operator/analytics", headers=_headers(operator_tok))
    assert analytics.status_code == 200
    assert analytics.json()["total_trips"] == 50
    assert len(analytics.json()["route_stats"]) == 10

    new_trip = client.post(
        "/operator/trips",
        headers=_headers(operator_tok),
        json={
            "route_id": 1,
            "operator": "Coastline Express",
            "departure_at": "2026-12-03 18:00:00",
            "bus_type": "AC Sleeper",
            "fare_inr": 1150,
        },
    )
    assert new_trip.status_code == 201
    new_tid = new_trip.json()["id"]

    new_disr = client.post(
        "/operator/disruptions",
        headers=_headers(operator_tok),
        json={
            "trip_id": new_tid,
            "event_type": "boarding_change",
            "severity": "low",
            "delay_minutes": 15,
            "title": "Simulated Bay Relocation",
            "description": "Board from Gate 4 instead of Gate 2.",
            "new_boarding_point": "Gate 4",
        },
    )
    assert new_disr.status_code == 201
    disr_id = new_disr.json()["id"]

    resolved = client.patch(f"/operator/disruptions/{disr_id}/resolve", headers=_headers(operator_tok))
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"

    ops_prof = client.get("/operators")
    assert ops_prof.status_code == 200
    assert len(ops_prof.json()["items"]) == 2
