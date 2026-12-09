"""Tests for Part C algorithms, combined timetable, AI trip search, policy search, and providers."""
import math
from fastapi.testclient import TestClient

import algo
import load_seed
import seed_data
from llm_client import cosine_similarity
from main import app


def test_c1_algorithms_checkpoints():
    assert algo.merge_sorted([360, 540, 1320], [375, 540, 900]) == [360, 375, 540, 540, 900, 1320]
    assert algo.merge_sorted([], [5]) == [5]
    assert algo.merge_sorted([(1, "a"), (2, "a")], [(1, "b"), (2, "b")], key=lambda t: t[0]) == [
        (1, "a"),
        (1, "b"),
        (2, "a"),
        (2, "b"),
    ]

    assert algo.second_highest_fare([920, 700, 920, 690, 700]) == 700
    assert algo.second_highest_fare([500, 500]) is None
    assert algo.second_highest_fare([]) is None

    assert algo.duplicate_bookings(
        [
            {"passenger_id": 1, "trip_id": 2},
            {"passenger_id": 1, "trip_id": 2},
            {"passenger_id": 1, "trip_id": 2},
            {"passenger_id": 3, "trip_id": 2},
        ]
    ) == [(1, 2)]

    data = seed_data.build()
    fares = [t["fare_inr"] for t in data["trips"]]
    assert len(fares) == 50
    assert algo.second_highest_fare(fares) == 1500
    assert algo.duplicate_bookings(data["bookings"]) == [(6, 15), (15, 48), (18, 47), (20, 43)]

    p1000_n, cmp1000 = algo.pairs_for_budget_nested(fares, 1000)
    p1000_h, look1000 = algo.pairs_for_budget_hashed(fares, 1000)
    assert p1000_n == p1000_h == [(0, 25), (2, 24), (23, 42), (27, 42)]
    assert cmp1000 == 1225 and look1000 == 50

    p1500_n, cmp1500 = algo.pairs_for_budget_nested(fares, 1500)
    p1500_h, look1500 = algo.pairs_for_budget_hashed(fares, 1500)
    expected_1500 = [
        (0, 34),
        (2, 33),
        (17, 29),
        (20, 30),
        (20, 43),
        (25, 40),
        (35, 45),
        (35, 47),
        (42, 44),
        (45, 46),
        (46, 47),
    ]
    assert p1500_n == p1500_h == expected_1500
    assert cmp1500 == 1225 and look1500 == 50


def test_c2_combined_timetable():
    load_seed.load()
    client = TestClient(app)

    r1 = client.get("/routes/1/timetable?operator_a=Coastline%20Express&operator_b=Highway%20Kings")
    assert r1.status_code == 200
    items1 = r1.json()
    assert [t["trip_id"] for t in items1] == [2, 3, 4, 5]
    assert [t["operator"] for t in items1] == [
        "Highway Kings",
        "Coastline Express",
        "Highway Kings",
        "Coastline Express",
    ]
    assert [t["departure_at"] for t in items1] == [
        "2026-12-01 18:00:00",
        "2026-12-02 06:15:00",
        "2026-12-02 21:45:00",
        "2026-12-03 10:00:00",
    ]

    r_swap = client.get("/routes/1/timetable?operator_a=Highway%20Kings&operator_b=Coastline%20Express")
    assert r_swap.status_code == 200 and r_swap.json() == items1

    r_one = client.get("/routes/1/timetable?operator_a=Highway%20Kings&operator_b=Nobody")
    assert r_one.status_code == 200 and [t["trip_id"] for t in r_one.json()] == [2, 4]

    assert client.get("/routes/999/timetable?operator_a=A&operator_b=B").status_code == 404
    assert client.get("/routes/1/timetable?operator_a=Highway%20Kings").status_code == 422


def test_c3_ai_search_mock_mode():
    load_seed.load()
    client = TestClient(app)

    r1 = client.post("/ai/search", json={"query": "Pune to Goa under 800"})
    assert r1.status_code == 200
    assert r1.json()["parsed"] == {"origin": "Pune", "destination": "Goa", "max_fare_inr": 800, "bus_type": None}
    assert r1.json()["total"] == 2
    assert [t["id"] for t in r1.json()["trips"]] == [42, 43]

    r2 = client.post("/ai/search", json={"query": "I need an AC sleeper from Mumbai to Goa below INR 1,200"})
    assert r2.status_code == 200
    assert r2.json()["parsed"] == {
        "origin": "Mumbai",
        "destination": "Goa",
        "max_fare_inr": 1200,
        "bus_type": "AC Sleeper",
    }
    assert r2.json()["total"] == 0 and r2.json()["trips"] == []

    r3 = client.post("/ai/search", json={"query": "non ac bus Hyderabad to Pune"})
    assert r3.status_code == 200
    assert r3.json()["parsed"] == {
        "origin": "Hyderabad",
        "destination": "Pune",
        "max_fare_inr": None,
        "bus_type": "Non-AC Seater",
    }
    assert r3.json()["total"] == 2
    assert [t["id"] for t in r3.json()["trips"]] == [47, 48]

    r4 = client.post("/ai/search", json={"query": "anything leaving Chennai"})
    assert r4.status_code == 200
    assert r4.json()["parsed"] == {"origin": "Chennai", "destination": None, "max_fare_inr": None, "bus_type": None}
    assert r4.json()["total"] == 4
    assert [t["id"] for t in r4.json()["trips"]] == [7, 8, 9, 10]

    r5 = client.post("/ai/search", json={"query": "cheap bus to Bengaluru within 600 rupees"})
    assert r5.status_code == 200
    assert r5.json()["parsed"] == {"origin": None, "destination": "Bengaluru", "max_fare_inr": 600, "bus_type": None}
    assert r5.json()["total"] == 3
    assert [t["id"] for t in r5.json()["trips"]] == [8, 9, 10]

    assert client.post("/ai/search", json={"query": "hello there"}).status_code == 502
    assert client.post("/ai/search", json={"query": "Delhi to Jaipur under 500"}).status_code == 502


def test_c4_cosine_and_advisory_search():
    assert math.isclose(cosine_similarity([1, 0], [1, 0]), 1.0, abs_tol=1e-9)
    assert math.isclose(cosine_similarity([1, 0], [0, 1]), 0.0, abs_tol=1e-9)
    assert math.isclose(cosine_similarity([0, 0], [1, 1]), 0.0, abs_tol=1e-9)
    assert math.isclose(cosine_similarity([1, 2, 3], [2, 4, 6]), 1.0, abs_tol=1e-9)
    assert math.isclose(cosine_similarity([1, 1, 0], [1, 0, 1]), 0.5, abs_tol=1e-9)

    client = TestClient(app)

    cases = [
        ("refund for cancelling a ticket", [(1, 0.4042), (3, 0.3397), (8, 0.2981)]),
        ("luggage kg allowance", [(2, 0.6236), (6, 0.2722), (3, 0.2265)]),
        ("pay seat hold within minutes", [(5, 0.6025), (7, 0.2683), (3, 0.2631)]),
        ("child ticket", [(7, 0.4243), (3, 0.2774), (8, 0.1826)]),
    ]
    for q, expected in cases:
        r = client.get("/advisories/search", params={"q": q, "top_k": 3})
        assert r.status_code == 200
        results = r.json()
        assert len(results) == 3
        for item, (exp_id, exp_score) in zip(results, expected):
            assert item["id"] == exp_id
            assert math.isclose(item["score"], exp_score, abs_tol=0.0005)

    assert client.get("/advisories/search?q=ab").status_code == 422


def test_optional_provider_interfaces_honest_when_unconfigured():
    client = TestClient(app)
    r_prov = client.get("/auth/providers")
    assert r_prov.status_code == 200
    assert r_prov.json()["jwt_email_password"] is True
    assert r_prov.json()["firebase_configured"] is False

    r_fb = client.post("/auth/firebase", json={"id_token": "dummy", "provider": "google"})
    assert r_fb.status_code == 501
