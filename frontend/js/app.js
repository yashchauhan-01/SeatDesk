/* SeatDesk Travel UI Application: Hero Search, Demo Offers Carousel, Real Route Cards, Recommendations, Inner Pages */
(function (window) {
  const UI = window.SeatDeskUI;
  let routeDistanceMap = {};
  let rawSearchTrips = [];
  let searchPage = 1;
  let searchTotal = 0;
  let myBookingsCache = [];
  let myBookingsTab = "upcoming";
  let operatorAmenitiesMap = {};

  const ROUTE_IMAGE_MAP = {
    "Pune-Goa": "assets/images/route-coastal.jpg",
    "Mumbai-Goa": "assets/images/route-coastal.jpg",
    "Mumbai-Pune": "assets/images/route-ghats.jpg",
    "Pune-Mumbai": "assets/images/route-ghats.jpg",
    "Bengaluru-Chennai": "assets/images/route-chennai.jpg",
    "Chennai-Bengaluru": "assets/images/route-metro.jpg",
    "Bengaluru-Hyderabad": "assets/images/route-hyderabad.jpg",
    "Hyderabad-Bengaluru": "assets/images/route-metro.jpg",
    "Hyderabad-Pune": "assets/images/route-hyderabad.jpg",
  };

  const DEMO_OFFERS = {
    "first-journey": {
      title: "Your First Journey — Sample Promo (Demo)",
      badge: "DEMO PROMO",
      body: "Illustrative 15% savings concept for first-time SeatDesk travellers on upcoming SeatDesk test routes. No real promotional code or financial deduction is applied until discount rules are implemented in a future release.",
      origin: "Pune",
      destination: "Goa",
    },
    "group-together": {
      title: "Travel Together — Group Seat Illustration (Demo)",
      badge: "GROUP DEMO",
      body: "Select up to 6 connected seats cleanly in SeatDesk's interactive coach map with shared passenger details and itemized fare transparency. Demo banner only—standard server corridor fares apply.",
      origin: "Bengaluru",
      destination: "Chennai",
    },
    "weekend-escape": {
      title: "Weekend Escape — Coastal Corridors (Demo)",
      badge: "WEEKEND DEMO",
      body: "Compare weekend departures along Pune to Goa and Mumbai to Goa corridors sorted by fare, seat comfort, and database fulfillment metrics.",
      origin: "Mumbai",
      destination: "Goa",
    },
    "smart-traveller": {
      title: "Smart Traveller — Fare Transparency (Demo)",
      badge: "TRANSPARENT FARES",
      body: "Every SeatDesk quote separates Base Corridor Fare, optional Seat Comfort Fee, 5% GST Included, and Platform Fee before reservation.",
      origin: "Mumbai",
      destination: "Pune",
    },
    "coastal-sleeper": {
      title: "Coastal Express — AC Sleeper Comfort (Demo)",
      badge: "SLEEPER DEMO",
      body: "Explore Lower and Upper deck sleeper berths operated by Coastline Express across coastal routes (synthetic schedule).",
      origin: "Pune",
      destination: "Goa",
    },
    "trunk-priority": {
      title: "Highway Kings Trunk Routes (Demo)",
      badge: "TRUNK DEMO",
      body: "Inspect trunk departures between Bengaluru, Hyderabad, Pune, and Chennai with live DB availability counts.",
      origin: "Bengaluru",
      destination: "Hyderabad",
    },
  };

  function setMessage(text, variant) {
    const msgEl = document.getElementById("message");
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.className = "status-msg" + (variant ? " is-" + variant : "");
  }

  function isPositiveWholeNumber(val) {
    return /^[1-9]\d*$/.test(val);
  }

  function estimateTiming(trip) {
    const key = trip.origin + "->" + trip.destination;
    const km = routeDistanceMap[key] || 350;
    const speed = trip.bus_type === "AC Sleeper" ? 48 : 52;
    let mins = Math.max(90, Math.round((km / speed) * 60));
    if (km > 500) mins += 20;

    const parts = trip.departure_at.split(" ");
    const hm = (parts[1] || "00:00:00").split(":");
    const depTotal = Number(hm[0]) * 60 + Number(hm[1]);
    const arrTotal = (depTotal + mins) % 1440;
    const arrH = String(Math.floor(arrTotal / 60)).padStart(2, "0");
    const arrM = String(arrTotal % 60).padStart(2, "0");
    return {
      depTime: (parts[1] || "").slice(0, 5),
      arrTime: arrH + ":" + arrM,
      duration: Math.floor(mins / 60) + "h " + (mins % 60) + "m",
    };
  }

  function renderPopularRoutes(routes, upcomingTrips) {
    const grid = document.getElementById("popular-routes-grid");
    if (!grid || !Array.isArray(routes)) return;
    UI.clearEl(grid);

    const minFareByRoute = {};
    (upcomingTrips || []).forEach(function (t) {
      const k = t.origin + "-" + t.destination;
      if (minFareByRoute[k] === undefined || t.fare_inr < minFareByRoute[k]) {
        minFareByRoute[k] = t.fare_inr;
      }
    });

    // Display 6 distinct real DB corridors with scenic images
    const featuredKeys = [
      "Bengaluru-Chennai",
      "Mumbai-Pune",
      "Pune-Goa",
      "Bengaluru-Hyderabad",
      "Mumbai-Goa",
      "Hyderabad-Pune",
    ];

    const picked = [];
    featuredKeys.forEach(function (fk) {
      const found = routes.find(function (r) { return r.origin + "-" + r.destination === fk; });
      if (found) picked.push(found);
    });
    if (picked.length < 6) {
      routes.forEach(function (r) {
        if (picked.length < 6 && picked.indexOf(r) === -1) picked.push(r);
      });
    }

    picked.forEach(function (r) {
      const rKey = r.origin + "-" + r.destination;
      const card = UI.el("article", "route-card");

      const thumbWrap = UI.el("div", "route-thumb-wrap");
      const img = document.createElement("img");
      img.className = "route-thumb-img";
      img.src = ROUTE_IMAGE_MAP[rKey] || "assets/images/route-metro.jpg";
      img.alt = r.origin + " to " + r.destination + " corridor view";
      img.loading = "lazy";
      thumbWrap.appendChild(img);
      thumbWrap.appendChild(UI.el("span", "route-thumb-tag", "Demo Route · " + r.distance_km + " km"));

      const body = UI.el("div", "route-card-body");
      body.appendChild(UI.el("h3", "", r.origin + " → " + r.destination));
      const estHours = Math.max(2, Math.round(r.distance_km / 50));
      body.appendChild(UI.el("p", "muted", "Est. " + estHours + "h journey · Synthetic schedule"));

      const foot = UI.el("div", "route-card-foot");
      const startFare = minFareByRoute[rKey];
      foot.appendChild(UI.el("span", "route-price-tag", startFare ? "From " + UI.formatInr(startFare) : "View fares"));

      const expBtn = UI.el("button", "btn btn-primary btn-sm", "Explore →");
      expBtn.type = "button";
      expBtn.addEventListener("click", function () {
        document.getElementById("origin").value = r.origin;
        document.getElementById("destination").value = r.destination;
        document.getElementById("max-fare").value = "";
        searchPage = 1;
        window.SeatDeskNav.switchPassengerPage("search");
        loadTrips(false);
      });
      foot.appendChild(expBtn);

      body.appendChild(foot);
      card.appendChild(thumbWrap);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function loadHomeRecommendations() {
    const host = document.getElementById("home-recommendations");
    if (!host) return;
    window.SeatDeskAPI.recommendTrips({ priority: "balanced" }).then(function (res) {
      UI.clearEl(host);
      if (!res.ok || !Array.isArray(res.data)) return;
      res.data.slice(0, 3).forEach(function (rec) {
        const card = UI.el("article", "card rec-card");
        const top = UI.el("div", "section-head");
        top.appendChild(UI.el("strong", "", rec.trip.operator));
        top.appendChild(UI.badge(rec.trip.bus_type, "orange"));
        card.appendChild(top);

        card.appendChild(UI.el("h3", "", rec.trip.origin + " → " + rec.trip.destination));
        const depTime = (rec.trip.departure_at || "").slice(11, 16);
        const arrTime = (rec.estimated_arrival_at || "").slice(11, 16);
        const durStr = Math.floor(rec.estimated_duration_minutes / 60) + "h " + (rec.estimated_duration_minutes % 60) + "m";
        card.appendChild(UI.el("p", "muted", depTime + " → " + arrTime + " (" + durStr + ") · " + rec.trip.departure_at.slice(0, 10)));
        card.appendChild(UI.el("p", "", UI.formatInr(rec.trip.fare_inr) + " · " + rec.trip.seats_left + " seats left"));

        const amRow = UI.el("div", "amenity-row");
        (rec.amenities || []).slice(0, 3).forEach(function (am) {
          amRow.appendChild(UI.el("span", "amenity-pill", am));
        });
        card.appendChild(amRow);

        card.appendChild(UI.el("p", "muted", rec.recommendation_reason));

        const btn = UI.el("button", "btn btn-primary btn-sm rec-card-cta", "View Seats");
        btn.type = "button";
        btn.addEventListener("click", function () {
          window.SeatDeskSeatMap.startCheckout(rec.trip.id, afterBookingMutation);
        });
        card.appendChild(btn);
        host.appendChild(card);
      });
    }).catch(function () {});
  }

  function getSelectedSidebarFilters() {
    const timeRadio = document.querySelector('input[name="filter-time"]:checked');
    const depWindow = timeRadio ? timeRadio.value : "any";
    const busBoxes = document.querySelectorAll('input[name="filter-bus-type"]:checked');
    const busTypes = [];
    for (let i = 0; i < busBoxes.length; i += 1) busTypes.push(busBoxes[i].value);
    const amBoxes = document.querySelectorAll('input[name="filter-amenity"]:checked');
    const amenities = [];
    for (let j = 0; j < amBoxes.length; j += 1) amenities.push(amBoxes[j].value);
    return { depWindow: depWindow, busTypes: busTypes, amenities: amenities };
  }

  function applyClientFiltersAndSort(items) {
    const f = getSelectedSidebarFilters();
    const sortVal = (document.getElementById("trip-sort-select") || {}).value || "default";

    let list = (items || []).filter(function (trip) {
      if (f.busTypes.length && f.busTypes.indexOf(trip.bus_type) === -1) return false;
      if (f.depWindow !== "any") {
        const hr = Number((trip.departure_at || "").slice(11, 13));
        if (f.depWindow === "morning" && !(hr >= 5 && hr < 12)) return false;
        if (f.depWindow === "afternoon" && !(hr >= 12 && hr < 17)) return false;
        if (f.depWindow === "evening" && !(hr >= 17 && hr < 21)) return false;
        if (f.depWindow === "night" && (hr >= 5 && hr < 21)) return false;
      }
      if (f.amenities.length) {
        const opAms = operatorAmenitiesMap[trip.operator] || ["Charging Ports"];
        const hasAll = f.amenities.every(function (req) {
          return opAms.some(function (a) { return a.toLowerCase().indexOf(req.toLowerCase()) !== -1; });
        });
        if (!hasAll) return false;
      }
      return true;
    });

    list = list.slice();
    if (sortVal === "fare_asc") list.sort(function (a, b) { return a.fare_inr - b.fare_inr || a.id - b.id; });
    else if (sortVal === "dep_asc") list.sort(function (a, b) { return a.departure_at.localeCompare(b.departure_at); });
    else if (sortVal === "seats_desc") list.sort(function (a, b) { return b.seats_left - a.seats_left; });
    return list;
  }

  function renderTrips(items) {
    const tripList = document.getElementById("trip-list");
    if (!tripList) return;
    UI.clearEl(tripList);

    const visible = applyClientFiltersAndSort(items);
    if (!visible.length) {
      tripList.appendChild(UI.el("p", "muted", "No trips match these filters."));
      return;
    }

    visible.forEach(function (trip) {
      const timing = estimateTiming(trip);
      const card = UI.el("article", "trip-card");

      const colMeta = UI.el("div", "trip-col-meta");
      colMeta.appendChild(UI.el("h3", "", trip.origin + " to " + trip.destination));
      colMeta.appendChild(UI.el("p", "", trip.operator + " · " + trip.bus_type));

      const colTime = UI.el("div", "trip-col-time");
      colTime.appendChild(UI.el("p", "", timing.depTime + " → " + timing.arrTime + " (" + timing.duration + ")"));
      colTime.appendChild(UI.el("p", "muted", trip.departure_at.slice(0, 10)));

      const colFare = UI.el("div", "trip-col-fare");
      colFare.appendChild(UI.el("p", "trip-fare-val", UI.formatInr(trip.fare_inr)));
      colFare.appendChild(UI.el("p", "trip-seats-val", trip.seats_left + " seats left"));

      const actions = UI.el("div", "trip-card-actions");
      const viewBtn = UI.el("button", "btn btn-primary btn-sm details-btn", "View Seats");
      viewBtn.type = "button";
      viewBtn.setAttribute("data-details-trip-id", String(trip.id));

      const quickHoldBtn = UI.el("button", "book-btn btn-sm", "Hold 1 Seat");
      quickHoldBtn.type = "button";
      quickHoldBtn.setAttribute("data-trip-id", String(trip.id));

      actions.appendChild(viewBtn);
      actions.appendChild(quickHoldBtn);
      colFare.appendChild(actions);

      card.appendChild(colMeta);
      card.appendChild(colTime);
      card.appendChild(colFare);
      tripList.appendChild(card);
    });
  }

  function renderSearchSkeletons() {
    const tripList = document.getElementById("trip-list");
    if (!tripList) return;
    UI.clearEl(tripList);
    for (let i = 0; i < 4; i += 1) tripList.appendChild(UI.el("div", "skeleton-row"));
  }

  function updateSearchHeader(origin, destination) {
    const titleEl = document.getElementById("search-route-title");
    const dateEl = document.getElementById("search-date-label");
    const jDate = (document.getElementById("journey-date") || {}).value || "2026-12-01";
    if (titleEl) {
      titleEl.textContent =
        origin && destination ? origin + " to " + destination : origin ? "From " + origin : destination ? "To " + destination : "All Intercity Departures";
    }
    if (dateEl) dateEl.textContent = "Journey Date: " + jDate;
  }

  function loadTrips(preserveMessage) {
    const origin = (document.getElementById("origin").value || "").trim();
    const destination = (document.getElementById("destination").value || "").trim();
    const maxFare = (document.getElementById("max-fare").value || "").trim();

    if (maxFare !== "" && !isPositiveWholeNumber(maxFare)) {
      setMessage("Max fare must be a positive whole number", "error");
      return;
    }

    updateSearchHeader(origin, destination);
    if (!preserveMessage) renderSearchSkeletons();

    const url = window.SeatDeskAPI.buildTripsUrl(origin, destination, maxFare, "", searchPage);
    fetch(url)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        rawSearchTrips = data.items || [];
        searchTotal = Number(data.total || 0);
        renderTrips(rawSearchTrips);
        if (!preserveMessage) setMessage(searchTotal + " buses available", "success");

        const pageInfo = document.getElementById("search-page-info");
        if (pageInfo) pageInfo.textContent = "Page " + searchPage + " · " + searchTotal + " total";
        const prevBtn = document.getElementById("search-prev-btn");
        const nextBtn = document.getElementById("search-next-btn");
        if (prevBtn) prevBtn.disabled = searchPage <= 1;
        if (nextBtn) nextBtn.disabled = searchPage * 10 >= searchTotal;
      })
      .catch(function () {
        if (!preserveMessage) setMessage("Could not reach SeatDesk API.", "error");
      });
  }

  function openBookingDetailModal(bookingRow) {
    const modal = document.getElementById("booking-detail-modal");
    const title = document.getElementById("booking-detail-title");
    const body = document.getElementById("booking-detail-body");
    if (!modal || !body) return;
    if (title) title.textContent = "Booking #" + bookingRow.id + " · " + bookingRow.route;
    UI.clearEl(body);

    const statusLine = UI.el("div", "row-actions");
    statusLine.appendChild(UI.badge(bookingRow.status));
    statusLine.appendChild(UI.el("span", "muted", bookingRow.operator + " · " + bookingRow.bus_type));
    body.appendChild(statusLine);

    body.appendChild(
      UI.el("p", "muted", "Departure: " + bookingRow.departure_at + " · Seats: " + (bookingRow.seat_codes && bookingRow.seat_codes.length ? bookingRow.seat_codes.join(", ") : bookingRow.seats))
    );
    body.appendChild(UI.el("p", "muted", "Boarding: " + bookingRow.boarding_point + " → Drop: " + bookingRow.dropping_point));

    const fareBox = UI.el("div", "card");
    fareBox.appendChild(UI.el("h4", "", "Fare Breakdown"));
    const fareInner = UI.el("div");
    window.SeatDeskSeatMap.renderFareRows(fareInner, bookingRow.fare_breakdown);
    fareBox.appendChild(fareInner);
    body.appendChild(fareBox);

    if (bookingRow.status === "confirmed" || bookingRow.status === "boarded" || bookingRow.status === "completed") {
      const passHost = UI.el("div");
      body.appendChild(passHost);
      const token = window.SeatDeskAuth.getToken();
      if (token) {
        window.SeatDeskAPI.fetchBoardingPass(bookingRow.id, token).then(function (res) {
          if (res.ok) window.SeatDeskSeatMap.renderPassCardInto(passHost, res.data);
        });
      }
    }

    if (bookingRow.active_disruptions && bookingRow.active_disruptions.length && (bookingRow.status === "held" || bookingRow.status === "confirmed")) {
      bookingRow.active_disruptions.forEach(function (dis) {
        const alertCard = UI.el("div", "card");
        alertCard.appendChild(UI.badge(dis.title, "warning"));
        alertCard.appendChild(UI.el("p", "muted", dis.description));
        const rRow = UI.el("div", "row-actions");
        if (dis.full_refund_eligible) {
          const refBtn = UI.el("button", "btn btn-danger btn-sm", "Claim Full Disruption Refund");
          refBtn.type = "button";
          refBtn.addEventListener("click", function () {
            UI.confirmDialog("Disruption Full Refund", "Cancel booking #" + bookingRow.id + " for a 100% disruption refund?", "Claim Refund").then(function (ok) {
              if (!ok) return;
              window.SeatDeskAPI.recoverBooking(bookingRow.id, "full_refund", null, window.SeatDeskAuth.getToken()).then(function (res) {
                if (res.ok) {
                  UI.toast("Processed full disruption refund: " + UI.formatInr(res.data.refund_inr), "success");
                  modal.classList.add("hidden");
                  afterBookingMutation();
                } else {
                  UI.toast(UI.extractErrorMsg(res.data, "Refund failed"), "error");
                }
              });
            });
          });
          rRow.appendChild(refBtn);
        }
        if (dis.alternative_trip_ids && dis.alternative_trip_ids.length) {
          const rebBtn = UI.el("button", "btn btn-success btn-sm", "Free Rebook → Trip #" + dis.alternative_trip_ids[0]);
          rebBtn.type = "button";
          rebBtn.addEventListener("click", function () {
            window.SeatDeskAPI.recoverBooking(bookingRow.id, "rebook", dis.alternative_trip_ids[0], window.SeatDeskAuth.getToken()).then(function (res) {
              if (res.ok) {
                UI.toast("Booking moved to Trip #" + dis.alternative_trip_ids[0], "success");
                modal.classList.add("hidden");
                afterBookingMutation();
              }
            });
          });
          rRow.appendChild(rebBtn);
        }
        alertCard.appendChild(rRow);
        body.appendChild(alertCard);
      });
    }

    const footerActions = UI.el("div", "row-actions");
    if (bookingRow.status === "held") {
      const payBtn = UI.el("button", "btn btn-primary", "Complete Payment (Mock)");
      payBtn.type = "button";
      payBtn.addEventListener("click", function () {
        modal.classList.add("hidden");
        window.SeatDeskSeatMap.startPaymentForExistingBooking(bookingRow, afterBookingMutation);
      });
      footerActions.appendChild(payBtn);
    }

    if (bookingRow.status === "held" || bookingRow.status === "confirmed") {
      const cancelBtn = UI.el("button", "btn btn-danger", "Cancel Booking");
      cancelBtn.type = "button";
      cancelBtn.addEventListener("click", function () {
        UI.confirmDialog("Cancel Booking #" + bookingRow.id, "Corridor refund tiers apply (90% >=24h, 50% 12-24h, 0% <12h or held). Proceed?", "Cancel Booking").then(function (ok) {
          if (!ok) return;
          window.SeatDeskAPI.cancelBooking(bookingRow.id, window.SeatDeskAuth.getToken()).then(function (res) {
            if (res.ok) {
              UI.toast("Cancelled #" + bookingRow.id + " · Refund " + UI.formatInr(res.data.refund_inr), "success");
              modal.classList.add("hidden");
              afterBookingMutation();
            } else {
              UI.toast(UI.extractErrorMsg(res.data, "Cancellation failed"), "error");
            }
          });
        });
      });
      footerActions.appendChild(cancelBtn);
    }
    body.appendChild(footerActions);
    modal.classList.remove("hidden");
  }

  function renderMyBookings() {
    const host = document.getElementById("my-bookings-list");
    const note = document.getElementById("my-bookings-note");
    if (!host) return;
    UI.clearEl(host);

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    if (!token || !user) {
      if (note) note.textContent = "Sign in to view your upcoming, completed, and cancelled journeys.";
      const btn = UI.el("button", "btn btn-primary", "Sign In to View Bookings");
      btn.type = "button";
      btn.addEventListener("click", function () { window.SeatDeskAuth.openModal("login"); });
      host.appendChild(btn);
      return;
    }
    if (user.role !== "passenger") {
      if (note) note.textContent = "Signed in as " + user.role + ". Use your role workspace above for operations.";
      return;
    }

    const filtered = myBookingsCache.filter(function (b) {
      if (myBookingsTab === "upcoming") return b.is_upcoming && b.status !== "cancelled" && b.status !== "completed";
      if (myBookingsTab === "completed") return b.status === "completed" || (!b.is_upcoming && b.status !== "cancelled");
      if (myBookingsTab === "cancelled") return b.status === "cancelled";
      return true;
    });

    if (note) note.textContent = "Showing " + filtered.length + " " + myBookingsTab + " booking(s).";
    if (!filtered.length) {
      host.appendChild(UI.el("p", "muted", "No " + myBookingsTab + " journeys yet."));
      return;
    }

    filtered.forEach(function (b) {
      const row = UI.el("div", "list-row");
      const info = UI.el("div");
      info.appendChild(UI.el("h4", "", b.route + " · " + b.operator));
      info.appendChild(UI.el("p", "muted", b.departure_at + " · " + b.seats + " seat(s) · " + UI.formatInr(b.amount_inr)));

      const right = UI.el("div", "row-actions");
      right.appendChild(UI.badge(b.status));
      if (b.active_disruptions && b.active_disruptions.length) right.appendChild(UI.badge("Advisory", "warning"));

      const detBtn = UI.el("button", "btn btn-secondary btn-sm", "View Details");
      detBtn.type = "button";
      detBtn.addEventListener("click", function () { openBookingDetailModal(b); });
      right.appendChild(detBtn);

      row.appendChild(info);
      row.appendChild(right);
      host.appendChild(row);
    });
  }

  function refreshMyBookings() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    if (!token || !user || user.role !== "passenger") {
      myBookingsCache = [];
      renderMyBookings();
      return;
    }

    window.SeatDeskAPI.fetchBookingsEnriched(token).then(function (res) {
      myBookingsCache = res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : [];
      renderMyBookings();
    }).catch(function () {});

    window.SeatDeskAPI.fetchPaymentHistory(token).then(function (res) {
      const hist = document.getElementById("payment-history-list");
      if (!hist || !res.ok || !Array.isArray(res.data)) return;
      UI.clearEl(hist);
      if (!res.data.length) {
        hist.appendChild(UI.el("p", "muted", "No mock payment transactions recorded."));
        return;
      }
      res.data.slice(0, 8).forEach(function (tx) {
        const row = UI.el("div", "list-row");
        row.appendChild(UI.el("span", "", tx.reference_code + " · Booking #" + tx.booking_id + " · " + UI.formatInr(tx.amount_inr)));
        row.appendChild(UI.badge(tx.status));
        hist.appendChild(row);
      });
    }).catch(function () {});
  }

  function refreshProfileAndHelp() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const noteEl = document.getElementById("profile-auth-note");
    const ticketHost = document.getElementById("my-tickets-list");

    window.SeatDeskAPI.fetchOperators().then(function (res) {
      const grid = document.getElementById("operator-trust-grid");
      if (!res.ok || !res.data) return;
      (res.data.items || []).forEach(function (o) { operatorAmenitiesMap[o.operator_name] = o.amenities || []; });
      if (!grid) return;
      UI.clearEl(grid);
      (res.data.items || []).forEach(function (op) {
        const c = UI.el("div", "card");
        c.appendChild(UI.el("h4", "", op.operator_name));
        c.appendChild(UI.el("p", "muted", op.description));
        c.appendChild(UI.el("p", "", "Fleet: " + op.fleet_size + " · DB Fulfillment Rate: " + op.fulfillment_rate_pct + "% (Synthetic profile)"));
        grid.appendChild(c);
      });
    }).catch(function () {});

    if (!token) {
      if (noteEl) noteEl.textContent = "Sign in to manage personal preferences and security settings.";
      if (ticketHost) {
        UI.clearEl(ticketHost);
        ticketHost.appendChild(UI.el("p", "muted", "Sign in to view your submitted support tickets."));
      }
      return;
    }

    window.SeatDeskAPI.fetchProfile(token).then(function (res) {
      if (!res.ok) return;
      const p = res.data;
      if (noteEl) noteEl.textContent = "Profile synced for " + p.email;
      const setV = function (id, val) { const el = document.getElementById(id); if (el) el.value = val || ""; };
      setV("prof-full-name", p.full_name);
      setV("prof-phone", p.phone);
      setV("prof-seat-type", p.preferred_seat_type);
      setV("prof-zone", p.coach_zone);
      setV("prof-berth", p.berth_preference);
      setV("prof-budget", p.budget_cap_inr);
      setV("prof-window", p.departure_window);
      setV("prof-emergency", p.emergency_contact);
      setV("prof-access", p.accessibility_notes);
    }).catch(function () {});

    window.SeatDeskAPI.fetchTickets(token).then(function (res) {
      if (!ticketHost) return;
      UI.clearEl(ticketHost);
      if (!res.ok || !Array.isArray(res.data) || !res.data.length) {
        ticketHost.appendChild(UI.el("p", "muted", "No support tickets submitted yet."));
        return;
      }
      res.data.forEach(function (t) {
        const row = UI.el("div", "list-row");
        const l = UI.el("div");
        l.appendChild(UI.el("strong", "", "#" + t.id + " · " + t.subject));
        l.appendChild(UI.el("p", "muted", t.message));
        row.appendChild(l);
        row.appendChild(UI.badge(t.status, "confirmed"));
        ticketHost.appendChild(row);
      });
    }).catch(function () {});
  }

  function afterBookingMutation() {
    loadTrips(true);
    refreshMyBookings();
    loadHomeRecommendations();
  }

  function openOfferModal(offerKey) {
    const offer = DEMO_OFFERS[offerKey];
    const modal = document.getElementById("offer-detail-modal");
    const titleEl = document.getElementById("offer-modal-title");
    const badgeEl = document.getElementById("offer-modal-badge");
    const bodyEl = document.getElementById("offer-modal-body");
    const applyBtn = document.getElementById("offer-modal-explore");
    if (!offer || !modal) return;

    if (titleEl) titleEl.textContent = offer.title;
    if (badgeEl) badgeEl.textContent = offer.badge;
    if (bodyEl) bodyEl.textContent = offer.body;
    if (applyBtn) {
      applyBtn.onclick = function () {
        modal.classList.add("hidden");
        document.getElementById("origin").value = offer.origin;
        document.getElementById("destination").value = offer.destination;
        document.getElementById("max-fare").value = "";
        searchPage = 1;
        window.SeatDeskNav.switchPassengerPage("search");
        loadTrips(false);
      };
    }
    modal.classList.remove("hidden");
  }

  function initFormsAndListeners() {
    // Today / Tomorrow shortcuts (anchored to Desk Clock 2026-12-01)
    const jDate = document.getElementById("journey-date");
    const todayBtn = document.getElementById("date-today-btn");
    const tmrwBtn = document.getElementById("date-tomorrow-btn");
    if (jDate && todayBtn && tmrwBtn) {
      todayBtn.addEventListener("click", function () {
        jDate.value = "2026-12-01";
        todayBtn.classList.add("active");
        tmrwBtn.classList.remove("active");
      });
      tmrwBtn.addEventListener("click", function () {
        jDate.value = "2026-12-02";
        tmrwBtn.classList.add("active");
        todayBtn.classList.remove("active");
      });
    }

    // Offers horizontal carousel controls & detail modals
    const track = document.getElementById("offers-carousel-track");
    const prevOff = document.getElementById("offers-prev-btn");
    const nextOff = document.getElementById("offers-next-btn");
    if (track && prevOff && nextOff) {
      prevOff.addEventListener("click", function () { track.scrollBy({ left: -340, behavior: "smooth" }); });
      nextOff.addEventListener("click", function () { track.scrollBy({ left: 340, behavior: "smooth" }); });
    }
    const offerBtns = document.querySelectorAll("[data-offer-key]");
    for (let o = 0; o < offerBtns.length; o += 1) {
      offerBtns[o].addEventListener("click", function (evt) {
        openOfferModal(evt.currentTarget.getAttribute("data-offer-key"));
      });
    }
    const offerClose = document.getElementById("offer-modal-close");
    if (offerClose) {
      offerClose.addEventListener("click", function () { document.getElementById("offer-detail-modal").classList.add("hidden"); });
    }

    // Swap Origin <-> Destination
    const swapBtn = document.getElementById("swap-route-btn");
    if (swapBtn) {
      swapBtn.addEventListener("click", function () {
        const orig = document.getElementById("origin");
        const dest = document.getElementById("destination");
        const tmp = orig.value;
        orig.value = dest.value;
        dest.value = tmp;
        orig.focus();
      });
    }

    // Search form submit
    const searchForm = document.getElementById("search-form");
    if (searchForm) {
      searchForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        searchPage = 1;
        window.SeatDeskNav.switchPassengerPage("search");
        loadTrips(false);
      });
    }

    const modToggle = document.getElementById("modify-search-toggle");
    if (modToggle) {
      modToggle.addEventListener("click", function () {
        window.SeatDeskNav.switchPassengerPage("home");
        document.getElementById("origin").focus();
      });
    }

    const expCta = document.getElementById("experience-search-btn");
    if (expCta) {
      expCta.addEventListener("click", function () {
        window.SeatDeskNav.switchPassengerPage("search");
        loadTrips(false);
      });
    }

    // Sidebar filter triggers
    const filterInputs = document.querySelectorAll('input[name="filter-time"], input[name="filter-bus-type"], input[name="filter-amenity"]');
    for (let k = 0; k < filterInputs.length; k += 1) {
      filterInputs[k].addEventListener("change", function () { renderTrips(rawSearchTrips); });
    }
    const sortSel = document.getElementById("trip-sort-select");
    if (sortSel) sortSel.addEventListener("change", function () { renderTrips(rawSearchTrips); });

    const priceSlider = document.getElementById("filter-price-range");
    const priceLabel = document.getElementById("filter-price-val");
    if (priceSlider && priceLabel) {
      priceSlider.addEventListener("input", function () { priceLabel.textContent = "Up to " + UI.formatInr(priceSlider.value); });
      priceSlider.addEventListener("change", function () {
        document.getElementById("max-fare").value = priceSlider.value;
        searchPage = 1;
        loadTrips(false);
      });
    }

    const clearFiltersBtn = document.getElementById("clear-filters-btn");
    if (clearFiltersBtn) {
      clearFiltersBtn.addEventListener("click", function () {
        document.getElementById("origin").value = "";
        document.getElementById("destination").value = "";
        document.getElementById("max-fare").value = "";
        if (priceSlider && priceLabel) { priceSlider.value = "2500"; priceLabel.textContent = "Any fare"; }
        const anyRadio = document.querySelector('input[name="filter-time"][value="any"]');
        if (anyRadio) anyRadio.checked = true;
        const boxes = document.querySelectorAll('input[name="filter-bus-type"], input[name="filter-amenity"]');
        for (let m = 0; m < boxes.length; m += 1) boxes[m].checked = false;
        searchPage = 1;
        loadTrips(false);
      });
    }

    const mobileFilterBtn = document.getElementById("mobile-filter-toggle");
    const filterSidebar = document.getElementById("filter-sidebar");
    if (mobileFilterBtn && filterSidebar) {
      mobileFilterBtn.addEventListener("click", function () { filterSidebar.classList.toggle("is-collapsed-mobile"); });
    }

    const prevPage = document.getElementById("search-prev-btn");
    const nextPage = document.getElementById("search-next-btn");
    if (prevPage) prevPage.addEventListener("click", function () { if (searchPage > 1) { searchPage -= 1; loadTrips(false); } });
    if (nextPage) nextPage.addEventListener("click", function () { searchPage += 1; loadTrips(false); });

    // Delegated listener on #trip-list
    const tripList = document.getElementById("trip-list");
    if (tripList) {
      tripList.addEventListener("click", function (event) {
        const t = event.target;
        if (!t || !t.classList) return;
        if (t.classList.contains("details-btn")) {
          window.SeatDeskSeatMap.startCheckout(Number(t.getAttribute("data-details-trip-id")), afterBookingMutation);
          return;
        }
        if (t.classList.contains("book-btn")) {
          const tripId = Number(t.getAttribute("data-trip-id"));
          const token = localStorage.getItem("seatdesk_token");
          if (!token) {
            setMessage("Please log in first", "error");
            window.SeatDeskAuth.openModal("login");
            return;
          }
          window.SeatDeskAPI.createBooking(tripId, 1, token).then(function (res) {
            if (res.status === 201 && res.data) {
              const msg = "Seat held: booking #" + res.data.id + ", INR " + res.data.amount_inr;
              setMessage(msg, "success");
              UI.toast(msg, "success");
              afterBookingMutation();
            } else {
              const err = UI.extractErrorMsg(res.data, "Booking failed");
              setMessage(err, "error");
              UI.toast(err, "error");
            }
          });
        }
      });
    }

    const aiForm = document.getElementById("ai-search-form");
    const aiOut = document.getElementById("ai-search-results");
    if (aiForm && aiOut) {
      aiForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const q = (document.getElementById("ai-query-input").value || "").trim();
        if (!q) return;
        UI.clearEl(aiOut);
        window.SeatDeskAPI.aiTripSearch(q).then(function (res) {
          if (!res.ok) {
            aiOut.appendChild(UI.el("p", "status-msg is-error", UI.extractErrorMsg(res.data, "Could not parse query")));
            return;
          }
          const p = res.data.parsed || {};
          document.getElementById("origin").value = p.origin || "";
          document.getElementById("destination").value = p.destination || "";
          document.getElementById("max-fare").value = p.max_fare_inr ? String(p.max_fare_inr) : "";
          searchPage = 1;
          loadTrips(false);
          UI.toast("Applied AI search filters (" + res.data.total + " matches).", "success");
        });
      });
    }

    const bTabs = document.querySelectorAll("[data-mybooking-tab]");
    for (let b = 0; b < bTabs.length; b += 1) {
      bTabs[b].addEventListener("click", function (evt) {
        myBookingsTab = evt.currentTarget.getAttribute("data-mybooking-tab");
        for (let c = 0; c < bTabs.length; c += 1) bTabs[c].classList.toggle("active", bTabs[c] === evt.currentTarget);
        renderMyBookings();
      });
    }
    const detailClose = document.getElementById("booking-detail-close");
    if (detailClose) detailClose.addEventListener("click", function () { document.getElementById("booking-detail-modal").classList.add("hidden"); });

    const compForm = document.getElementById("companion-form");
    const compOut = document.getElementById("companion-response");
    if (compForm && compOut) {
      compForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const q = (document.getElementById("companion-input").value || "").trim();
        if (!q) return;
        UI.clearEl(compOut);
        compOut.appendChild(UI.el("p", "muted", "Looking up advisories and active journeys..."));
        window.SeatDeskAPI.askCompanion(q, window.SeatDeskAuth.getToken()).then(function (res) {
          UI.clearEl(compOut);
          if (!res.ok) {
            compOut.appendChild(UI.el("p", "status-msg is-error", UI.extractErrorMsg(res.data, "Assistant error")));
            return;
          }
          compOut.appendChild(UI.el("p", "", res.data.answer));
          (res.data.suggested_trips || []).forEach(function (t) {
            const row = UI.el("div", "list-row");
            row.appendChild(UI.el("span", "", "#" + t.id + " · " + t.origin + " → " + t.destination + " · " + UI.formatInr(t.fare_inr)));
            const btn = UI.el("button", "btn btn-secondary btn-sm", "View Seats");
            btn.type = "button";
            btn.addEventListener("click", function () { window.SeatDeskSeatMap.startCheckout(t.id, afterBookingMutation); });
            row.appendChild(btn);
            compOut.appendChild(row);
          });
        });
      });
    }

    const helpFaqForm = document.getElementById("help-faq-form");
    const helpFaqOut = document.getElementById("help-faq-results");
    if (helpFaqForm && helpFaqOut) {
      helpFaqForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const q = (document.getElementById("help-faq-input").value || "").trim();
        UI.clearEl(helpFaqOut);
        window.SeatDeskAPI.searchAdvisories(q, 4).then(function (res) {
          if (!res.ok) {
            helpFaqOut.appendChild(UI.el("p", "status-msg is-error", UI.extractErrorMsg(res.data, "Enter at least 3 characters.")));
            return;
          }
          (res.data || []).forEach(function (a) {
            const row = UI.el("div", "list-row");
            row.appendChild(UI.el("strong", "", a.title));
            row.appendChild(UI.badge("Score " + a.score.toFixed(3), "neutral"));
            helpFaqOut.appendChild(row);
          });
        });
      });
    }

    const accBtns = document.querySelectorAll(".accordion-trigger");
    for (let x = 0; x < accBtns.length; x += 1) {
      accBtns[x].addEventListener("click", function (evt) {
        const panel = evt.currentTarget.nextElementSibling;
        if (panel) panel.classList.toggle("hidden");
      });
    }

    const profTabs = document.querySelectorAll("[data-prof-tab]");
    const profPanels = document.querySelectorAll("[data-prof-panel]");
    for (let p = 0; p < profTabs.length; p += 1) {
      profTabs[p].addEventListener("click", function (evt) {
        const name = evt.currentTarget.getAttribute("data-prof-tab");
        for (let q = 0; q < profTabs.length; q += 1) profTabs[q].classList.toggle("active", profTabs[q] === evt.currentTarget);
        for (let r = 0; r < profPanels.length; r += 1) profPanels[r].classList.toggle("hidden", profPanels[r].getAttribute("data-prof-panel") !== name);
      });
    }

    const profForm = document.getElementById("passenger-profile-form");
    if (profForm) {
      profForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth.getToken();
        if (!token) { window.SeatDeskAuth.openModal("login"); return; }
        window.SeatDeskAPI.updateProfile({
          full_name: (document.getElementById("prof-full-name").value || "").trim() || null,
          phone: (document.getElementById("prof-phone").value || "").trim() || null,
          preferred_seat_type: document.getElementById("prof-seat-type").value,
          coach_zone: document.getElementById("prof-zone").value,
          berth_preference: document.getElementById("prof-berth").value,
          budget_cap_inr: Number(document.getElementById("prof-budget").value) || null,
          departure_window: document.getElementById("prof-window").value,
          emergency_contact: (document.getElementById("prof-emergency").value || "").trim() || null,
          accessibility_notes: (document.getElementById("prof-access").value || "").trim() || null,
        }, token).then(function (res) {
          if (res.ok) {
            UI.toast("Preferences saved.", "success");
            window.SeatDeskAuth.refreshUser(null, true);
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Update failed"), "error");
          }
        });
      });
    }

    const pwForm = document.getElementById("change-password-form");
    if (pwForm) {
      pwForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth.getToken();
        if (!token) { window.SeatDeskAuth.openModal("login"); return; }
        window.SeatDeskAPI.changePassword(
          document.getElementById("prof-cur-password").value,
          document.getElementById("prof-new-password").value,
          token
        ).then(function (res) {
          if (res.ok) {
            UI.toast("Password updated cleanly.", "success");
            pwForm.reset();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Password update failed"), "error");
          }
        });
      });
    }

    const ticketForm = document.getElementById("support-ticket-form");
    if (ticketForm) {
      ticketForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth.getToken();
        if (!token) { window.SeatDeskAuth.openModal("login"); return; }
        const bid = (document.getElementById("ticket-booking-id").value || "").trim();
        window.SeatDeskAPI.createTicket({
          booking_id: bid ? Number(bid) : null,
          category: document.getElementById("ticket-category").value,
          subject: document.getElementById("ticket-subject").value.trim(),
          message: document.getElementById("ticket-message").value.trim(),
          rating: Number(document.getElementById("ticket-rating").value) || null,
        }, token).then(function (res) {
          if (res.ok) {
            UI.toast("Support ticket #" + res.data.id + " submitted.", "success");
            ticketForm.reset();
            refreshProfileAndHelp();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Ticket failed"), "error");
          }
        });
      });
    }
  }

  function init() {
    if (window.SeatDeskTheme) window.SeatDeskTheme.init();
    if (window.SeatDeskLang) window.SeatDeskLang.init();
    if (window.SeatDeskNav) window.SeatDeskNav.init();
    if (window.SeatDeskSeatMap) window.SeatDeskSeatMap.init();
    if (window.SeatDeskDashboard) window.SeatDeskDashboard.init();
    if (window.SeatDeskAuth) {
      window.SeatDeskAuth.init(function () {
        refreshMyBookings();
        refreshProfileAndHelp();
      });
    }

    initFormsAndListeners();
    UI.initScrollReveals();

    const footerApi = document.getElementById("footer-api-url");
    if (footerApi && window.SeatDeskAPI) footerApi.textContent = "API: " + window.SeatDeskAPI.API_BASE;

    Promise.all([
      window.SeatDeskAPI.fetchRoutes(),
      fetch(window.SeatDeskAPI.API_BASE + "/trips?limit=50").then(function (r) { return r.json(); }).catch(function () { return {}; }),
    ]).then(function (results) {
      const routes = results[0];
      const allTrips = (results[1] && results[1].items) || [];
      if (Array.isArray(routes)) {
        routes.forEach(function (r) { routeDistanceMap[r.origin + "->" + r.destination] = r.distance_km; });
        const cityList = document.getElementById("city-datalist");
        if (cityList) {
          const seen = {};
          routes.forEach(function (r) { seen[r.origin] = true; seen[r.destination] = true; });
          Object.keys(seen).sort().forEach(function (city) {
            const opt = UI.el("option");
            opt.value = city;
            cityList.appendChild(opt);
          });
        }
        renderPopularRoutes(routes, allTrips);
      }
      loadTrips(false);
    }).catch(function () { loadTrips(false); });

    loadHomeRecommendations();
    refreshProfileAndHelp();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
