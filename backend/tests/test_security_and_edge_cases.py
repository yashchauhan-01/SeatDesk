"""Security, hygiene, and static frontend safety assertions."""
from pathlib import Path
import re

from fastapi.testclient import TestClient

import load_seed
from main import app
from seed_data import DEMO_PASSWORD

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"


def _token(client: TestClient, email: str) -> str:
    r = client.post("/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_frontend_static_hygiene_no_inline_handlers_styles_or_innerhtml():
    html = (FRONTEND_DIR / "index.html").read_text(encoding="utf-8")
    assert 'style="' not in html.lower()
    assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE)

    required_ids = [
        "login-form",
        "email",
        "password",
        "search-form",
        "origin",
        "destination",
        "max-fare",
        "message",
        "trip-list",
    ]
    for elem_id in required_ids:
        assert f'id="{elem_id}"' in html, f"Missing required id: {elem_id}"

    for js_file in (FRONTEND_DIR / "js").glob("*.js"):
        src = js_file.read_text(encoding="utf-8")
        assert "innerHTML" not in src, f"Forbidden innerHTML usage found in {js_file}"


def test_role_boundaries_and_server_side_pricing():
    load_seed.load()
    client = TestClient(app)

    passenger_tok = _token(client, "aarav@mail.test")
    conductor_tok = _token(client, "conductor.one@seatdesk.test")
    operator_tok = _token(client, "ops.manager@seatdesk.test")

    # Passenger cannot access operator endpoints or conductor manifest
    assert client.get("/operator/summary", headers={"Authorization": f"Bearer {passenger_tok}"}).status_code == 403
    assert client.post("/operator/release-stale-holds", headers={"Authorization": f"Bearer {passenger_tok}"}).status_code == 403
    assert client.get("/conductor/manifest", headers={"Authorization": f"Bearer {passenger_tok}"}).status_code == 403

    # Conductor cannot access operator endpoints or GET /bookings
    assert client.get("/operator/summary", headers={"Authorization": f"Bearer {conductor_tok}"}).status_code == 403
    assert client.get("/bookings", headers={"Authorization": f"Bearer {conductor_tok}"}).status_code == 403

    # Operator cannot create passenger booking
    assert (
        client.post(
            "/bookings",
            json={"trip_id": 22, "seats": 1},
            headers={"Authorization": f"Bearer {operator_tok}"},
        ).status_code
        == 403
    )

    # Server ignores any client-supplied amount_inr and calculates fare server-side
    r = client.post(
        "/bookings",
        json={"trip_id": 22, "seats": 2, "amount_inr": 1},
        headers={"Authorization": f"Bearer {passenger_tok}"},
    )
    assert r.status_code == 201
    assert r.json()["amount_inr"] == 2 * 280


def test_sql_injection_inputs_do_not_bypass_filters():
    load_seed.load()
    client = TestClient(app)
    r = client.get("/trips", params={"origin": "Pune' OR '1'='1"})
    assert r.status_code == 200
    assert r.json()["total"] == 0
    assert r.json()["items"] == []
