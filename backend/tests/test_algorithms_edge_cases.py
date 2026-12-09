"""Edge-case unit tests for Part C1 algorithms and cosine similarity."""
import math

import algo
from llm_client import cosine_similarity


def test_merge_sorted_tie_stability_and_empty_inputs():
    assert algo.merge_sorted([], []) == []
    assert algo.merge_sorted([1, 3], []) == [1, 3]
    assert algo.merge_sorted([], [2, 4]) == [2, 4]
    a = [{"k": 1, "src": "a1"}, {"k": 2, "src": "a2"}]
    b = [{"k": 1, "src": "b1"}, {"k": 2, "src": "b2"}]
    merged = algo.merge_sorted(a, b, key=lambda x: x["k"])
    assert [m["src"] for m in merged] == ["a1", "b1", "a2", "b2"]


def test_second_highest_fare_edge_cases():
    assert algo.second_highest_fare([]) is None
    assert algo.second_highest_fare([420]) is None
    assert algo.second_highest_fare([420, 420, 420]) is None
    assert algo.second_highest_fare([100, 200]) == 100
    assert algo.second_highest_fare([300, 300, 200, 100]) == 200


def test_duplicate_bookings_and_budget_pairs_edge_cases():
    assert algo.duplicate_bookings([]) == []
    assert algo.duplicate_bookings([{"passenger_id": 1, "trip_id": 1}]) == []
    assert algo.duplicate_bookings(
        [
            {"passenger_id": 9, "trip_id": 2},
            {"passenger_id": 3, "trip_id": 5},
            {"passenger_id": 9, "trip_id": 2},
            {"passenger_id": 3, "trip_id": 5},
        ]
    ) == [(3, 5), (9, 2)]

    fares = [200, 300, 200, 500]
    n_pairs, n_cmp = algo.pairs_for_budget_nested(fares, 500)
    h_pairs, h_look = algo.pairs_for_budget_hashed(fares, 500)
    assert n_pairs == h_pairs == [(0, 1), (1, 2)]
    assert n_cmp == 6 and h_look == 4


def test_cosine_similarity_zero_and_orthogonal_vectors():
    assert cosine_similarity([0.0, 0.0], [0.0, 0.0]) == 0.0
    assert math.isclose(cosine_similarity([3.0, 4.0], [6.0, 8.0]), 1.0, abs_tol=1e-9)
    assert math.isclose(cosine_similarity([1.0, 0.0, -1.0], [1.0, 0.0, 1.0]), 0.0, abs_tol=1e-9)
