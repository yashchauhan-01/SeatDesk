"""Tests for JWT expiry/secret rejection and time-tiered refund boundaries."""
from datetime import datetime, timedelta, timezone

import jwt
from fastapi.testclient import TestClient

import config
from main import app
from services.refund_service import calculate_refund


def test_expired_and_wrong_secret_tokens_rejected():
    client = TestClient(app)

    expired_payload = {
        "sub": "5",
        "role": "passenger",
        "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
    }
    expired_token = jwt.encode(expired_payload, config.JWT_SECRET, algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401

    wrong_secret_payload = {
        "sub": "5",
        "role": "passenger",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
    }
    wrong_secret_token = jwt.encode(wrong_secret_payload, "completely-wrong-secret-key-for-test", algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {wrong_secret_token}"}).status_code == 401


def test_refund_time_tiers_relative_to_desk_now():
    # DESK_NOW is 2026-12-01 09:00:00
    assert calculate_refund("held", 1000, "2026-12-03 10:00:00") == 0
    # Exactly 24h -> 90%
    assert calculate_refund("confirmed", 1000, "2026-12-02 09:00:00") == 900
    # Exactly 12h -> 50%
    assert calculate_refund("confirmed", 1000, "2026-12-01 21:00:00") == 500
    # Just under 12h -> 0%
    assert calculate_refund("confirmed", 1000, "2026-12-01 20:59:00") == 0
