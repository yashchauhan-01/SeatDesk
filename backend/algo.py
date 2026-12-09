"""Standard-library-only algorithms toolkit for SeatDesk (Part C1)."""


def merge_sorted(a, b, key=lambda x: x):
    """Merge two lists already sorted by key into one new sorted list; ties take from a first."""
    merged = []
    i = 0
    j = 0
    while i < len(a) and j < len(b):
        if key(a[i]) <= key(b[j]):
            merged.append(a[i])
            i += 1
        else:
            merged.append(b[j])
            j += 1
    while i < len(a):
        merged.append(a[i])
        i += 1
    while j < len(b):
        merged.append(b[j])
        j += 1
    return merged


def second_highest_fare(fares):
    """Return the second-largest distinct value in fares in one O(n) pass, or None."""
    largest = None
    second = None
    for fare in fares:
        if largest is None or fare > largest:
            second = largest
            largest = fare
        elif fare != largest and (second is None or fare > second):
            second = fare
    return second


def duplicate_bookings(bookings):
    """Return the sorted list of (passenger_id, trip_id) pairs occurring more than once."""
    counts = {}
    for booking in bookings:
        pair = (booking["passenger_id"], booking["trip_id"])
        counts[pair] = counts.get(pair, 0) + 1
    return sorted(pair for pair, count in counts.items() if count > 1)


def pairs_for_budget_nested(fares, budget):
    """Return ([(i, j), ...], comparisons) using O(n^2) nested loops."""
    pairs = []
    comparisons = 0
    n = len(fares)
    for i in range(n):
        for j in range(i + 1, n):
            comparisons += 1
            if fares[i] + fares[j] == budget:
                pairs.append((i, j))
    return pairs, comparisons


def pairs_for_budget_hashed(fares, budget):
    """Return ([(i, j), ...], lookups) using an O(n) single-pass hash map of earlier indices."""
    seen = {}
    pairs = []
    lookups = 0
    for j, fare in enumerate(fares):
        complement = budget - fare
        lookups += 1
        if complement in seen:
            for i in seen[complement]:
                pairs.append((i, j))
        seen.setdefault(fare, []).append(j)
    pairs.sort()
    return pairs, lookups
