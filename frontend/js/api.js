/* SeatDesk API Client: Base URL from runtime config.js and Fetch Wrappers */
const API_BASE = String(
  (window.SEATDESK_CONFIG && window.SEATDESK_CONFIG.API_BASE) || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function buildTripsUrl(origin, destination, maxFare) {
  const params = [];
  if (origin) {
    params.push("origin=" + encodeURIComponent(origin));
  }
  if (destination) {
    params.push("destination=" + encodeURIComponent(destination));
  }
  if (maxFare) {
    params.push("max_fare=" + encodeURIComponent(maxFare));
  }
  return API_BASE + "/trips" + (params.length ? "?" + params.join("&") : "");
}

function fetchTrips(origin, destination, maxFare) {
  const url = buildTripsUrl(origin, destination, maxFare);
  return fetch(url).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function loginUser(email, password) {
  return fetch(API_BASE + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email, password: password }),
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function registerUser(fullName, email, password) {
  return fetch(API_BASE + "/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ full_name: fullName, email: email, password: password }),
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchMe(token) {
  return fetch(API_BASE + "/auth/me", {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchAuthProviders() {
  return fetch(API_BASE + "/auth/providers").then(function (res) {
    return res.json();
  });
}

function createBooking(tripId, seats, token) {
  return fetch(API_BASE + "/bookings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ trip_id: tripId, seats: seats }),
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchBookings(token, statusFilter, page, limit) {
  const params = [];
  if (statusFilter) params.push("status=" + encodeURIComponent(statusFilter));
  if (page) params.push("page=" + encodeURIComponent(String(page)));
  if (limit) params.push("limit=" + encodeURIComponent(String(limit)));
  const qs = params.length ? "?" + params.join("&") : "";
  return fetch(API_BASE + "/bookings" + qs, {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function payBooking(bookingId, token) {
  return fetch(API_BASE + "/bookings/" + encodeURIComponent(String(bookingId)) + "/pay", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function cancelBooking(bookingId, token) {
  return fetch(API_BASE + "/bookings/" + encodeURIComponent(String(bookingId)) + "/cancel", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function updateBookingStatus(bookingId, newStatus, token) {
  return fetch(API_BASE + "/bookings/" + encodeURIComponent(String(bookingId)) + "/status", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ status: newStatus }),
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchOperatorSummary(token) {
  return fetch(API_BASE + "/operator/summary", {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function releaseStaleHolds(token) {
  return fetch(API_BASE + "/operator/release-stale-holds", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchOperatorBookingsEnriched(token) {
  return fetch(API_BASE + "/operator/bookings-enriched", {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchOperatorCustomers(token) {
  return fetch(API_BASE + "/operator/customers", {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchConductorManifest(token) {
  return fetch(API_BASE + "/conductor/manifest", {
    headers: { Authorization: "Bearer " + token },
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function fetchRoutes() {
  return fetch(API_BASE + "/routes").then(function (res) {
    return res.json();
  });
}

function fetchRouteTimetable(routeId, opA, opB) {
  const url =
    API_BASE +
    "/routes/" +
    encodeURIComponent(String(routeId)) +
    "/timetable?operator_a=" +
    encodeURIComponent(opA) +
    "&operator_b=" +
    encodeURIComponent(opB);
  return fetch(url).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function aiTripSearch(queryText) {
  return fetch(API_BASE + "/ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: queryText }),
  }).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

function searchAdvisories(queryText, topK) {
  const url =
    API_BASE +
    "/advisories/search?q=" +
    encodeURIComponent(queryText) +
    "&top_k=" +
    encodeURIComponent(String(topK || 3));
  return fetch(url).then(function (res) {
    return res.json().then(function (data) {
      return { ok: res.ok, status: res.status, data: data };
    });
  });
}

window.SeatDeskAPI = {
  API_BASE: API_BASE,
  buildTripsUrl: buildTripsUrl,
  fetchTrips: fetchTrips,
  loginUser: loginUser,
  registerUser: registerUser,
  fetchMe: fetchMe,
  fetchAuthProviders: fetchAuthProviders,
  createBooking: createBooking,
  fetchBookings: fetchBookings,
  payBooking: payBooking,
  cancelBooking: cancelBooking,
  updateBookingStatus: updateBookingStatus,
  fetchOperatorSummary: fetchOperatorSummary,
  releaseStaleHolds: releaseStaleHolds,
  fetchOperatorBookingsEnriched: fetchOperatorBookingsEnriched,
  fetchOperatorCustomers: fetchOperatorCustomers,
  fetchConductorManifest: fetchConductorManifest,
  fetchRoutes: fetchRoutes,
  fetchRouteTimetable: fetchRouteTimetable,
  aiTripSearch: aiTripSearch,
  searchAdvisories: searchAdvisories,
};
