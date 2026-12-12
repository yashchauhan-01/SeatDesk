/* SeatDesk API Communication Layer */
(function (window) {
  const configuredBase =
    (window.SEATDESK_CONFIG && window.SEATDESK_CONFIG.API_BASE) || "http://127.0.0.1:8000";
  const API_BASE = String(configuredBase).replace(/\/+$/, "");

  function apiFetch(path, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.token) {
      headers["Authorization"] = "Bearer " + opts.token;
    }
    if (opts.json !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    return fetch(API_BASE + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
    }).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
    });
  }

  function buildTripsUrl(origin, destination, maxFare, busType, page) {
    const url = new URL(API_BASE + "/trips");
    if (origin) url.searchParams.set("origin", origin);
    if (destination) url.searchParams.set("destination", destination);
    if (maxFare) url.searchParams.set("max_fare", maxFare);
    if (busType) url.searchParams.set("bus_type", busType);
    if (page && Number(page) > 1) url.searchParams.set("page", String(page));
    return url.toString();
  }

  window.SeatDeskAPI = {
    API_BASE: API_BASE,
    buildTripsUrl: buildTripsUrl,
    fetchHealth: function () {
      return apiFetch("/health");
    },
    register: function (fullName, email, password, confirmPassword, phone) {
      return apiFetch("/auth/register", {
        method: "POST",
        json: {
          full_name: fullName,
          email: email,
          password: password,
          confirm_password: confirmPassword !== undefined ? confirmPassword : password,
          phone: phone || null,
        },
      });
    },
    login: function (email, password) {
      return apiFetch("/auth/login", {
        method: "POST",
        json: { email: email, password: password },
      });
    },
    logout: function () {
      return apiFetch("/auth/logout", { method: "POST" });
    },
    fetchMe: function (token) {
      return apiFetch("/auth/me", { token: token });
    },
    fetchAuthProviders: function () {
      return apiFetch("/auth/providers");
    },
    fetchTrips: function (origin, destination, maxFare, busType) {
      return fetch(buildTripsUrl(origin, destination, maxFare, busType)).then(function (res) {
        return res.json();
      });
    },
    recommendTrips: function (payload) {
      return apiFetch("/trips/recommend", { method: "POST", json: payload });
    },
    fetchTripDetails: function (tripId) {
      return apiFetch("/trips/" + tripId + "/details");
    },
    fetchTripSeats: function (tripId) {
      return apiFetch("/trips/" + tripId + "/seats");
    },
    fetchOperators: function () {
      return apiFetch("/operators");
    },
    fetchDisruptions: function (includeResolved) {
      const qs = includeResolved ? "?include_resolved=true" : "";
      return apiFetch("/disruptions" + qs);
    },
    quoteBooking: function (tripId, seats, seatCodes) {
      return apiFetch("/bookings/quote", {
        method: "POST",
        json: { trip_id: tripId, seats: seats, seat_codes: seatCodes || null },
      });
    },
    createBooking: function (tripId, seats, token, extras) {
      const body = Object.assign({ trip_id: tripId, seats: seats }, extras || {});
      return apiFetch("/bookings", { method: "POST", token: token, json: body });
    },
    fetchBookings: function (token, statusFilter, page, limit) {
      const params = new URLSearchParams();
      params.set("page", String(page || 1));
      params.set("limit", String(limit || 20));
      if (statusFilter) params.set("status", statusFilter);
      return apiFetch("/bookings?" + params.toString(), { token: token });
    },
    fetchBookingsEnriched: function (token) {
      return apiFetch("/bookings/enriched", { token: token });
    },
    payBooking: function (bookingId, token) {
      return apiFetch("/bookings/" + bookingId + "/pay", { method: "POST", token: token });
    },
    initiatePayment: function (bookingId, paymentMethod, token) {
      return apiFetch("/payments/initiate", {
        method: "POST",
        token: token,
        json: { booking_id: bookingId, payment_method: paymentMethod || "upi_mock" },
      });
    },
    confirmPayment: function (txId, simulateOutcome, failureReason, token) {
      return apiFetch("/payments/" + txId + "/confirm", {
        method: "POST",
        token: token,
        json: { simulate_outcome: simulateOutcome || "success", failure_reason: failureReason || null },
      });
    },
    fetchPaymentHistory: function (token) {
      return apiFetch("/payments/history", { token: token });
    },
    fetchBoardingPass: function (bookingId, token) {
      return apiFetch("/bookings/" + bookingId + "/boarding-pass", { token: token });
    },
    recoverBooking: function (bookingId, action, alternativeTripId, token) {
      return apiFetch("/bookings/" + bookingId + "/recover", {
        method: "POST",
        token: token,
        json: { action: action, alternative_trip_id: alternativeTripId || null },
      });
    },
    updateBookingStatus: function (bookingId, nextStatus, token) {
      return apiFetch("/bookings/" + bookingId + "/status", {
        method: "PATCH",
        token: token,
        json: { status: nextStatus },
      });
    },
    cancelBooking: function (bookingId, token) {
      return apiFetch("/bookings/" + bookingId + "/cancel", { method: "POST", token: token });
    },
    fetchOperatorSummary: function (token) {
      return apiFetch("/operator/summary", { token: token });
    },
    fetchOperatorAnalytics: function (token) {
      return apiFetch("/operator/analytics", { token: token });
    },
    fetchOperatorBookingsEnriched: function (token) {
      return apiFetch("/operator/bookings-enriched", { token: token });
    },
    fetchOperatorCustomers: function (token) {
      return apiFetch("/operator/customers", { token: token });
    },
    releaseStaleHolds: function (token) {
      return apiFetch("/operator/release-stale-holds", { method: "POST", token: token });
    },
    createOperatorTrip: function (payload, token) {
      return apiFetch("/operator/trips", { method: "POST", token: token, json: payload });
    },
    fetchOperatorDisruptions: function (token) {
      return apiFetch("/operator/disruptions", { token: token });
    },
    createOperatorDisruption: function (payload, token) {
      return apiFetch("/operator/disruptions", { method: "POST", token: token, json: payload });
    },
    resolveOperatorDisruption: function (disruptionId, token) {
      return apiFetch("/operator/disruptions/" + disruptionId + "/resolve", {
        method: "PATCH",
        token: token,
      });
    },
    fetchConductorManifest: function (token) {
      return apiFetch("/conductor/manifest", { token: token });
    },
    verifyBoardingPass: function (boardingToken, token) {
      return apiFetch("/conductor/verify-pass", {
        method: "POST",
        token: token,
        json: { boarding_token: boardingToken },
      });
    },
    fetchRoutes: function () {
      return fetch(API_BASE + "/routes").then(function (res) {
        return res.json();
      });
    },
    fetchRouteTimetable: function (routeId, opA, opB) {
      const params = new URLSearchParams({ operator_a: opA, operator_b: opB });
      return apiFetch("/routes/" + routeId + "/timetable?" + params.toString());
    },
    aiTripSearch: function (query) {
      return apiFetch("/ai/search", { method: "POST", json: { query: query } });
    },
    searchAdvisories: function (q, topK) {
      const params = new URLSearchParams({ q: q, top_k: String(topK || 3) });
      return apiFetch("/advisories/search?" + params.toString());
    },
    askCompanion: function (question, token) {
      return apiFetch("/companion/ask", {
        method: "POST",
        token: token || undefined,
        json: { question: question },
      });
    },
    fetchProfile: function (token) {
      return apiFetch("/profile", { token: token });
    },
    updateProfile: function (payload, token) {
      return apiFetch("/profile", { method: "PUT", token: token, json: payload });
    },
    changePassword: function (currentPassword, newPassword, token) {
      return apiFetch("/profile/password", {
        method: "PATCH",
        token: token,
        json: { current_password: currentPassword, new_password: newPassword },
      });
    },
    fetchTickets: function (token) {
      return apiFetch("/tickets", { token: token });
    },
    createTicket: function (payload, token) {
      return apiFetch("/tickets", { method: "POST", token: token, json: payload });
    },
  };
})(window);
