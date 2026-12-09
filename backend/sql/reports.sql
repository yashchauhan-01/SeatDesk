-- SeatDesk SQL Reports (R1-R5)

-- R1: Route-wise non-cancelled bookings, seats, and total amount
SELECT
    r.origin,
    r.destination,
    COUNT(b.id) AS bookings,
    SUM(b.seats) AS seats,
    SUM(b.amount_inr) AS amount_inr
FROM bookings b
JOIN trips t ON t.id = b.trip_id
JOIN routes r ON r.id = t.route_id
WHERE b.status != 'cancelled'
GROUP BY r.id, r.origin, r.destination
ORDER BY r.origin, r.destination;

-- R2: Bus types whose non-cancelled booking revenue exceeds 60000
SELECT
    t.bus_type,
    SUM(b.amount_inr) AS amount_inr
FROM bookings b
JOIN trips t ON t.id = b.trip_id
WHERE b.status != 'cancelled'
GROUP BY t.bus_type
HAVING SUM(b.amount_inr) > 60000
ORDER BY t.bus_type;

-- R3: Trips with zero bookings of any status
SELECT
    t.id,
    r.origin,
    r.destination,
    COUNT(b.id) AS bookings
FROM trips t
JOIN routes r ON r.id = t.route_id
LEFT JOIN bookings b ON b.trip_id = t.id
GROUP BY t.id, r.origin, r.destination
HAVING COUNT(b.id) = 0
ORDER BY t.id;

-- R4: Stale held bookings created before '2026-12-01 08:45:00'
SELECT
    b.id,
    b.created_at
FROM bookings b
WHERE b.status = 'held'
  AND b.created_at < '2026-12-01 08:45:00'
ORDER BY b.id;

-- R5: Ledger summary by entry_type
SELECT
    l.entry_type,
    COUNT(*) AS entries,
    SUM(l.amount_inr) AS amount_inr
FROM ledger l
GROUP BY l.entry_type
ORDER BY l.entry_type;
