/* Main SeatDesk Passenger App Controller */
(function (window) {
  const UI = window.SeatDeskUI;
  let lastTrips = [];
  let myBookingsCache = [];
  let myBookingsTab = "all";
  let compareList = [];

  function setMessage(text, variant) {
    const msgEl = document.getElementById("message");
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.classList.remove("is-error", "is-success");
    if (variant === "error") msgEl.classList.add("is-error");
    if (variant === "success") msgEl.classList.add("is-success");
  }

  function isPositiveWholeNumber(val) {
    return /^[1-9]\d*$/.test(val);
  }

  function renderTripSkeletons() {
    const tripList = document.getElementById("trip-list");
    if (!tripList) return;
    UI.clearEl(tripList);
    for (let i = 0; i < 4; i += 1) {
      tripList.appendChild(UI.el("div", "skeleton-card"));
    }
  }

  function sortTripsClient(items) {
    const sortEl = document.getElementById("trip-sort-select");
    const mode = sortEl ? sortEl.value : "default";
    const copy = (items || []).slice();
    if (mode === "fare_asc") {
      copy.sort(function (a, b) { return a.fare_inr - b.fare_inr || a.id - b.id; });
    } else if (mode === "dep_asc") {
      copy.sort(function (a, b) { return a.departure_at.localeCompare(b.departure_at) || a.id - b.id; });
    } else if (mode === "seats_desc") {
      copy.sort(function (a, b) { return b.seats_left - a.seats_left || a.id - b.id; });
    }
    return copy;
  }

  function renderTrips(items) {
    const tripList = document.getElementById("trip-list");
    if (!tripList) return;
    UI.clearEl(tripList);

    const sorted = sortTripsClient(items);
    if (!sorted.length) {
      tripList.appendChild(UI.el("p", "empty", "No trips found"));
      return;
    }

    sorted.forEach(function (trip) {
      const card = UI.el("article", "trip-card");
      card.appendChild(UI.el("h3", "", trip.origin + " to " + trip.destination));
      card.appendChild(UI.el("p", "", trip.operator + " - " + trip.bus_type));
      card.appendChild(UI.el("p", "", trip.departure_at));
      card.appendChild(UI.el("p", "", "INR " + trip.fare_inr));
      card.appendChild(UI.el("p", "", trip.seats_left + " seats left"));

      const actions = UI.el("div", "trip-card-actions");
      const bookBtn = UI.el("button", "book-btn", "Book 1 Seat");
      bookBtn.type = "button";
      bookBtn.setAttribute("data-trip-id", String(trip.id));

      const detailsBtn = UI.el("button", "btn btn-secondary btn-sm details-btn", "Seats & Details");
      detailsBtn.type = "button";
      detailsBtn.setAttribute("data-details-trip-id", String(trip.id));

      actions.appendChild(bookBtn);
      actions.appendChild(detailsBtn);
      card.appendChild(actions);

      tripList.appendChild(card);
    });
  }

  function readSearchInputs() {
    const origin = (document.getElementById("origin").value || "").trim();
    const destination = (document.getElementById("destination").value || "").trim();
    const maxFare = (document.getElementById("max-fare").value || "").trim();
    const busTypeEl = document.getElementById("bus-type-filter");
    const busType = busTypeEl ? busTypeEl.value : "";
    return { origin: origin, destination: destination, maxFare: maxFare, busType: busType };
  }

  function loadTrips(preserveMessage) {
    const inputs = readSearchInputs();
    if (inputs.maxFare !== "" && !isPositiveWholeNumber(inputs.maxFare)) {
      setMessage("Max fare must be a positive whole number", "error");
      return;
    }

    if (!preserveMessage) renderTripSkeletons();
    const url = window.SeatDeskAPI.buildTripsUrl(inputs.origin, inputs.destination, inputs.maxFare, inputs.busType);
    fetch(url)
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        lastTrips = data.items || [];
        renderTrips(lastTrips);
        if (!preserveMessage) {
          setMessage(data.total + " trips found", "success");
        }
      })
      .catch(function () {
        UI.clearEl(document.getElementById("trip-list"));
        if (!preserveMessage) {
          setMessage("Could not reach SeatDesk", "error");
        }
      });
  }

  function renderCompareTray() {
    const tray = document.getElementById("compare-tray");
    const grid = document.getElementById("compare-grid");
    if (!tray || !grid) return;
    UI.clearEl(grid);

    if (!compareList.length) {
      tray.classList.add("hidden");
      return;
    }
    tray.classList.remove("hidden");
    compareList.forEach(function (rec) {
      const box = UI.el("div", "panel-card");
      box.appendChild(UI.el("h4", "", "#" + rec.trip.id + " · " + rec.trip.operator));
      box.appendChild(UI.el("p", "section-subtitle", rec.trip.origin + " -> " + rec.trip.destination));
      box.appendChild(UI.el("p", "", "Fare: " + UI.formatInr(rec.trip.fare_inr) + " (" + rec.trip.bus_type + ")"));
      box.appendChild(UI.el("p", "", "Score: " + rec.score + "/100 · Fulfillment: " + rec.reliability_pct + "%"));
      box.appendChild(UI.el("p", "", "Duration: " + Math.floor(rec.estimated_duration_minutes / 60) + "h " + (rec.estimated_duration_minutes % 60) + "m"));
      const selBtn = UI.el("button", "btn btn-primary btn-sm", "Select Seats");
      selBtn.type = "button";
      selBtn.addEventListener("click", function () {
        if (window.SeatDeskSeatMap) window.SeatDeskSeatMap.openTripDetailsModal(rec.trip.id, afterBookingMutation);
      });
      box.appendChild(selBtn);
      grid.appendChild(box);
    });
  }

  function runJourneyPlanner() {
    const listEl = document.getElementById("planner-results");
    if (!listEl) return;
    UI.clearEl(listEl);
    listEl.appendChild(UI.el("div", "skeleton-card"));

    const payload = {
      origin: ((document.getElementById("planner-origin") || {}).value || "").trim() || null,
      destination: ((document.getElementById("planner-destination") || {}).value || "").trim() || null,
      budget: Number((document.getElementById("planner-budget") || {}).value) || null,
      preferred_time: (document.getElementById("planner-time") || {}).value || "any",
      seat_preference: (document.getElementById("planner-seat") || {}).value || "any",
      priority: (document.getElementById("planner-priority") || {}).value || "balanced",
    };

    window.SeatDeskAPI.recommendTrips(payload)
      .then(function (res) {
        UI.clearEl(listEl);
        if (!res.ok) {
          listEl.appendChild(UI.el("p", "status-banner is-error", UI.extractErrorMsg(res.data, "Could not generate recommendations.")));
          return;
        }
        const recs = res.data || [];
        if (!recs.length) {
          listEl.appendChild(UI.el("p", "empty", "No future journeys match your planner criteria. Try widening budget or time."));
          return;
        }
        recs.slice(0, 6).forEach(function (rec) {
          const card = UI.el("article", "recommend-card");
          const top = UI.el("div", "section-header");
          top.appendChild(UI.el("strong", "", rec.trip.origin + " -> " + rec.trip.destination + " (#" + rec.trip.id + ")"));
          top.appendChild(UI.el("span", "score-pill", "Match " + rec.score + "/100"));
          card.appendChild(top);

          card.appendChild(
            UI.el(
              "p",
              "section-subtitle",
              rec.trip.operator + " · " + rec.trip.bus_type + " · Departs " + rec.trip.departure_at + " · " + rec.trip.seats_left + " seats left"
            )
          );
          card.appendChild(
            UI.el(
              "p",
              "",
              UI.formatInr(rec.trip.fare_inr) +
                " total payable · ~" +
                Math.floor(rec.estimated_duration_minutes / 60) +
                "h " +
                (rec.estimated_duration_minutes % 60) +
                "m journey"
            )
          );
          card.appendChild(UI.el("div", "reason-box", rec.recommendation_reason));

          const amRow = UI.el("div", "amenity-row");
          (rec.amenities || []).forEach(function (am) {
            amRow.appendChild(UI.el("span", "amenity-tag", am));
          });
          card.appendChild(amRow);

          const actions = UI.el("div", "search-actions");
          const seatBtn = UI.el("button", "btn btn-primary btn-sm", "Select Seats & Fare");
          seatBtn.type = "button";
          seatBtn.addEventListener("click", function () {
            if (window.SeatDeskSeatMap) window.SeatDeskSeatMap.openTripDetailsModal(rec.trip.id, afterBookingMutation);
          });

          const isCompared = compareList.some(function (x) { return x.trip.id === rec.trip.id; });
          const cmpBtn = UI.el("button", "btn btn-secondary btn-sm", isCompared ? "Remove Compare" : "+ Compare");
          cmpBtn.type = "button";
          cmpBtn.addEventListener("click", function () {
            const idx = compareList.findIndex(function (x) { return x.trip.id === rec.trip.id; });
            if (idx !== -1) {
              compareList.splice(idx, 1);
            } else if (compareList.length < 3) {
              compareList.push(rec);
            } else {
              UI.toast("Compare up to 3 journeys at once.", "warning");
            }
            renderCompareTray();
            cmpBtn.textContent = compareList.some(function (x) { return x.trip.id === rec.trip.id; }) ? "Remove Compare" : "+ Compare";
          });

          actions.appendChild(seatBtn);
          actions.appendChild(cmpBtn);
          card.appendChild(actions);
          listEl.appendChild(card);
        });
      })
      .catch(function () {
        UI.clearEl(listEl);
        listEl.appendChild(UI.el("p", "status-banner is-error", "Could not reach recommendation service."));
      });
  }

  function loadPublicDisruptions() {
    const strip = document.getElementById("public-disruptions-bar");
    if (!strip) return;
    window.SeatDeskAPI.fetchDisruptions(false)
      .then(function (res) {
        UI.clearEl(strip);
        if (!res.ok || !Array.isArray(res.data) || !res.data.length) {
          strip.classList.add("hidden");
          return;
        }
        strip.classList.remove("hidden");
        res.data.forEach(function (d) {
          const card = UI.el("div", "disruption-banner is-" + d.severity);
          const head = UI.el("div", "search-actions");
          head.appendChild(UI.el("span", "badge badge-held", "Simulated Advisory"));
          head.appendChild(UI.el("strong", "", d.route_label + " · Trip #" + d.trip_id));
          card.appendChild(head);
          card.appendChild(UI.el("strong", "", d.title));
          card.appendChild(UI.el("p", "section-subtitle", d.description));
          if (d.alternative_trip_ids && d.alternative_trip_ids.length) {
            const altBtn = UI.el("button", "btn btn-secondary btn-sm", "Inspect Alternative Trip #" + d.alternative_trip_ids[0]);
            altBtn.type = "button";
            altBtn.addEventListener("click", function () {
              if (window.SeatDeskSeatMap) {
                window.SeatDeskSeatMap.openTripDetailsModal(d.alternative_trip_ids[0], afterBookingMutation);
              }
            });
            card.appendChild(altBtn);
          }
          strip.appendChild(card);
        });
      })
      .catch(function () {});
  }

  function renderMyBookings() {
    const container = document.getElementById("my-bookings-list");
    const note = document.getElementById("my-bookings-note");
    if (!container) return;
    UI.clearEl(container);

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    if (!token || !user) {
      if (note) note.textContent = "Sign in as a passenger to view bookings, pay, download passes, or manage cancellations.";
      return;
    }
    if (user.role === "conductor") {
      if (note) note.textContent = "Signed in as conductor. Switch to Conductor above to verify boarding.";
      return;
    }

    let items = myBookingsCache.slice();
    if (myBookingsTab === "upcoming") {
      items = items.filter(function (b) { return b.is_upcoming && b.status !== "cancelled"; });
    } else if (myBookingsTab === "past") {
      items = items.filter(function (b) { return !b.is_upcoming || b.status === "completed"; });
    } else if (myBookingsTab === "cancelled") {
      items = items.filter(function (b) { return b.status === "cancelled"; });
    }

    if (note) note.textContent = "Showing " + items.length + " of " + myBookingsCache.length + " booking(s).";
    if (!items.length) {
      container.appendChild(UI.el("p", "section-subtitle", "No bookings match this filter tab."));
      return;
    }

    items.slice(0, 15).forEach(function (b) {
      const card = UI.el("div", "mini-item");
      const info = UI.el("div", "auth-form-stack");
      info.appendChild(
        UI.el("strong", "", "Booking #" + b.id + " · " + b.route + " (" + b.operator + ")")
      );
      info.appendChild(
        UI.el(
          "p",
          "section-subtitle",
          "Departs " + b.departure_at + " · " + b.seats + " seat(s) " + (b.seat_codes && b.seat_codes.length ? "[" + b.seat_codes.join(", ") + "]" : "") + " · " + UI.formatInr(b.amount_inr)
        )
      );
      info.appendChild(
        UI.el("p", "provider-note", "Boarding: " + b.boarding_point + " -> Drop: " + b.dropping_point)
      );

      if (b.active_disruptions && b.active_disruptions.length) {
        b.active_disruptions.forEach(function (dis) {
          const alertRow = UI.el("div", "disruption-banner is-" + dis.severity);
          alertRow.appendChild(UI.el("strong", "", dis.title));
          if (b.status === "held" || b.status === "confirmed") {
            const recBtns = UI.el("div", "search-actions");
            if (dis.full_refund_eligible) {
              const refBtn = UI.el("button", "btn btn-coral btn-sm", "Claim 100% Disruption Refund");
              refBtn.type = "button";
              refBtn.setAttribute("data-recover-refund-id", String(b.id));
              recBtns.appendChild(refBtn);
            }
            if (dis.alternative_trip_ids && dis.alternative_trip_ids.length) {
              const rebookBtn = UI.el("button", "btn btn-emerald btn-sm", "Free Rebook -> Trip #" + dis.alternative_trip_ids[0]);
              rebookBtn.type = "button";
              rebookBtn.setAttribute("data-recover-rebook-id", String(b.id));
              rebookBtn.setAttribute("data-alt-trip-id", String(dis.alternative_trip_ids[0]));
              recBtns.appendChild(rebookBtn);
            }
            alertRow.appendChild(recBtns);
          }
          info.appendChild(alertRow);
        });
      }

      const actions = UI.el("div", "search-actions");
      actions.appendChild(UI.badge(b.status));

      if (b.status === "held") {
        const payQuickBtn = UI.el("button", "btn btn-primary btn-sm", "Pay (Dummy)");
        payQuickBtn.type = "button";
        payQuickBtn.setAttribute("data-pay-booking-id", String(b.id));
        actions.appendChild(payQuickBtn);

        const payBtn = UI.el("button", "btn btn-secondary btn-sm", "Pay Gateway");
        payBtn.type = "button";
        payBtn.setAttribute("data-pay-modal-id", String(b.id));
        payBtn.setAttribute("data-pay-amt", String(b.amount_inr));
        payBtn.setAttribute("data-pay-route", b.route);
        actions.appendChild(payBtn);
      }

      if (b.status === "confirmed" || b.status === "boarded" || b.status === "completed") {
        const bpBtn = UI.el("button", "btn btn-secondary btn-sm", "Boarding Pass");
        bpBtn.type = "button";
        bpBtn.setAttribute("data-bp-booking-id", String(b.id));
        actions.appendChild(bpBtn);
      }

      if (b.status === "held" || b.status === "confirmed") {
        const cancelBtn = UI.el("button", "btn btn-ghost btn-sm", "Cancel");
        cancelBtn.type = "button";
        cancelBtn.setAttribute("data-cancel-booking-id", String(b.id));
        actions.appendChild(cancelBtn);
      }

      card.appendChild(info);
      card.appendChild(actions);
      container.appendChild(card);
    });
  }

  function refreshMyBookings() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    if (!token || !user || user.role === "conductor") {
      myBookingsCache = [];
      renderMyBookings();
      renderPaymentHistory([]);
      return;
    }

    window.SeatDeskAPI.fetchBookingsEnriched(token)
      .then(function (res) {
        myBookingsCache = res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : [];
        renderMyBookings();
      })
      .catch(function () {});

    if (user.role === "passenger") {
      window.SeatDeskAPI.fetchPaymentHistory(token)
        .then(function (res) {
          renderPaymentHistory(res.ok && Array.isArray(res.data) ? res.data : []);
        })
        .catch(function () {});
    }
  }

  function renderPaymentHistory(rows) {
    const list = document.getElementById("payment-history-list");
    if (!list) return;
    UI.clearEl(list);
    if (!rows.length) {
      list.appendChild(UI.el("p", "provider-note", "No mock payment transactions recorded yet."));
      return;
    }
    rows.slice(0, 6).forEach(function (tx) {
      const item = UI.el("div", "mini-item");
      item.appendChild(
        UI.el("span", "", tx.reference_code + " · Booking #" + tx.booking_id + " · " + tx.payment_method + " · " + UI.formatInr(tx.amount_inr))
      );
      item.appendChild(UI.badge(tx.status));
      list.appendChild(item);
    });
  }

  function loadOperatorProfiles() {
    const grid = document.getElementById("operator-trust-grid");
    if (!grid) return;
    window.SeatDeskAPI.fetchOperators()
      .then(function (res) {
        UI.clearEl(grid);
        if (!res.ok || !res.data || !Array.isArray(res.data.items)) return;
        res.data.items.forEach(function (op) {
          const card = UI.el("article", "operator-profile-card");
          const top = UI.el("div", "section-header");
          top.appendChild(UI.el("h3", "", op.operator_name));
          top.appendChild(UI.el("span", "badge badge-demo", "Synthetic Profile"));
          card.appendChild(top);
          card.appendChild(UI.el("p", "section-subtitle", op.description));
          card.appendChild(
            UI.el(
              "p",
              "",
              "Fleet Size: " + op.fleet_size + " coaches · Scheduled Trips: " + op.scheduled_trips + " · DB Fulfillment Rate: " + op.fulfillment_rate_pct + "%"
            )
          );
          card.appendChild(UI.el("p", "provider-note", "Support Desk: " + op.support_phone));
          const am = UI.el("div", "amenity-row");
          (op.amenities || []).forEach(function (a) {
            am.appendChild(UI.el("span", "amenity-tag", a));
          });
          card.appendChild(am);
          grid.appendChild(card);
        });
      })
      .catch(function () {});
  }

  function refreshProfileAndTickets() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const statusEl = document.getElementById("profile-auth-note");
    const ticketHost = document.getElementById("my-tickets-list");

    if (!token) {
      if (statusEl) statusEl.textContent = "Sign in above to save passenger seat & budget preferences or open support tickets.";
      if (ticketHost) {
        UI.clearEl(ticketHost);
        ticketHost.appendChild(UI.el("p", "provider-note", "Sign in to view your submitted tickets."));
      }
      return;
    }

    window.SeatDeskAPI.fetchProfile(token)
      .then(function (res) {
        if (!res.ok) return;
        const p = res.data;
        if (statusEl) statusEl.textContent = "Signed in profile synced for " + p.email;
        const setVal = function (id, v) {
          const el = document.getElementById(id);
          if (el) el.value = v || "";
        };
        setVal("prof-full-name", p.full_name);
        setVal("prof-phone", p.phone);
        setVal("prof-seat-type", p.preferred_seat_type);
        setVal("prof-zone", p.coach_zone);
        setVal("prof-berth", p.berth_preference);
        setVal("prof-budget", p.budget_cap_inr);
        setVal("prof-window", p.departure_window);
        setVal("prof-emergency", p.emergency_contact);
        setVal("prof-access", p.accessibility_notes);
      })
      .catch(function () {});

    window.SeatDeskAPI.fetchTickets(token)
      .then(function (res) {
        if (!ticketHost) return;
        UI.clearEl(ticketHost);
        if (!res.ok || !Array.isArray(res.data) || !res.data.length) {
          ticketHost.appendChild(UI.el("p", "provider-note", "No support tickets submitted yet."));
          return;
        }
        res.data.forEach(function (t) {
          const row = UI.el("div", "mini-item");
          const left = UI.el("div");
          left.appendChild(UI.el("strong", "", "#" + t.id + " · " + t.subject + " [" + t.category + "]"));
          left.appendChild(UI.el("p", "section-subtitle", t.message));
          row.appendChild(left);
          row.appendChild(UI.badge(t.status, "confirmed"));
          ticketHost.appendChild(row);
        });
      })
      .catch(function () {});
  }

  function afterBookingMutation() {
    loadTrips(true);
    refreshMyBookings();
    runJourneyPlanner();
  }

  function initAssistantAndCompanion() {
    const compForm = document.getElementById("companion-form");
    const compOut = document.getElementById("companion-response");
    if (compForm && compOut) {
      compForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const q = (document.getElementById("companion-input").value || "").trim();
        if (!q) return;
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        UI.clearEl(compOut);
        compOut.appendChild(UI.el("p", "section-subtitle", "Consulting travel advisories, bookings & schedules..."));

        window.SeatDeskAPI.askCompanion(q, token)
          .then(function (res) {
            UI.clearEl(compOut);
            if (!res.ok) {
              compOut.appendChild(UI.el("p", "status-banner is-error", UI.extractErrorMsg(res.data, "Companion unavailable")));
              return;
            }
            const data = res.data;
            compOut.appendChild(UI.el("span", "badge badge-demo", "Mode: " + data.mode));
            compOut.appendChild(UI.el("p", "", data.answer));

            if (data.suggested_trips && data.suggested_trips.length) {
              data.suggested_trips.forEach(function (t) {
                const row = UI.el("div", "mini-item");
                row.appendChild(UI.el("span", "", "Trip #" + t.id + " · " + t.origin + " -> " + t.destination + " · " + UI.formatInr(t.fare_inr)));
                const btn = UI.el("button", "btn btn-secondary btn-sm", "View Seats");
                btn.type = "button";
                btn.addEventListener("click", function () {
                  if (window.SeatDeskSeatMap) window.SeatDeskSeatMap.openTripDetailsModal(t.id, afterBookingMutation);
                });
                row.appendChild(btn);
                compOut.appendChild(row);
              });
            }
          })
          .catch(function () {
            UI.clearEl(compOut);
            compOut.appendChild(UI.el("p", "status-banner is-error", "Could not reach Travel Companion."));
          });
      });

      const compChips = document.querySelectorAll("[data-companion-q]");
      for (let i = 0; i < compChips.length; i += 1) {
        compChips[i].addEventListener("click", function (evt) {
          document.getElementById("companion-input").value = evt.currentTarget.getAttribute("data-companion-q");
          compForm.dispatchEvent(new Event("submit"));
        });
      }
    }

    const aiForm = document.getElementById("ai-search-form");
    const aiOut = document.getElementById("ai-search-results");
    if (aiForm && aiOut) {
      aiForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const q = (document.getElementById("ai-query-input").value || "").trim();
        if (!q) return;
        UI.clearEl(aiOut);
        aiOut.appendChild(UI.el("p", "section-subtitle", "Parsing trip request..."));

        window.SeatDeskAPI.aiTripSearch(q)
          .then(function (res) {
            UI.clearEl(aiOut);
            if (!res.ok) {
              aiOut.appendChild(UI.el("p", "status-banner is-error", UI.extractErrorMsg(res.data, "Could not understand trip query")));
              return;
            }
            const p = res.data.parsed || {};
            aiOut.appendChild(
              UI.el(
                "p",
                "provider-note",
                "Parsed filters: " +
                  (p.origin || "Any") +
                  " to " +
                  (p.destination || "Any") +
                  (p.max_fare_inr ? " · Max INR " + p.max_fare_inr : "") +
                  (p.bus_type ? " · " + p.bus_type : "") +
                  " (" +
                  res.data.total +
                  " total)"
              )
            );
            (res.data.trips || []).forEach(function (t) {
              const item = UI.el("div", "mini-item");
              item.appendChild(UI.el("span", "", "#" + t.id + " · " + t.origin + " to " + t.destination + " · " + t.bus_type + " · INR " + t.fare_inr));
              const useBtn = UI.el("button", "btn btn-secondary btn-sm", "Show in Grid");
              useBtn.type = "button";
              useBtn.addEventListener("click", function () {
                document.getElementById("origin").value = p.origin || "";
                document.getElementById("destination").value = p.destination || "";
                document.getElementById("max-fare").value = p.max_fare_inr ? String(p.max_fare_inr) : "";
                loadTrips(false);
                document.getElementById("search-results-section").scrollIntoView({ behavior: "smooth" });
              });
              item.appendChild(useBtn);
              aiOut.appendChild(item);
            });
          })
          .catch(function () {
            UI.clearEl(aiOut);
            aiOut.appendChild(UI.el("p", "status-banner is-error", "Could not reach SeatDesk"));
          });
      });
    }

    const advForm = document.getElementById("advisory-search-form");
    const advOut = document.getElementById("advisory-results");
    if (advForm && advOut) {
      advForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const q = (document.getElementById("advisory-query-input").value || "").trim();
        UI.clearEl(advOut);
        window.SeatDeskAPI.searchAdvisories(q, 3)
          .then(function (res) {
            if (!res.ok) {
              advOut.appendChild(UI.el("p", "status-banner is-error", UI.extractErrorMsg(res.data, "Enter at least 3 characters")));
              return;
            }
            (res.data || []).forEach(function (adv) {
              const row = UI.el("div", "mini-item");
              row.appendChild(UI.el("strong", "", "#" + adv.id + " · " + adv.title));
              row.appendChild(UI.el("span", "badge badge-confirmed", "Score " + adv.score.toFixed(4)));
              advOut.appendChild(row);
            });
          })
          .catch(function () {
            advOut.appendChild(UI.el("p", "status-banner is-error", "Could not reach SeatDesk"));
          });
      });
    }
  }

  function initMyBookingsActions() {
    const tabBtns = document.querySelectorAll("[data-mybooking-tab]");
    for (let i = 0; i < tabBtns.length; i += 1) {
      tabBtns[i].addEventListener("click", function (evt) {
        myBookingsTab = evt.currentTarget.getAttribute("data-mybooking-tab") || "all";
        for (let j = 0; j < tabBtns.length; j += 1) {
          tabBtns[j].classList.toggle("btn-primary", tabBtns[j] === evt.currentTarget);
          tabBtns[j].classList.toggle("btn-secondary", tabBtns[j] !== evt.currentTarget);
        }
        renderMyBookings();
      });
    }

    const container = document.getElementById("my-bookings-list");
    if (!container) return;
    container.addEventListener("click", function (event) {
      const target = event.target;
      if (!target) return;
      const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
      if (!token) return;

      const payQuickId = target.getAttribute("data-pay-booking-id");
      if (payQuickId) {
        window.SeatDeskAPI.payBooking(Number(payQuickId), token).then(function (res) {
          if (res.ok) {
            const msg = "Dummy payment confirmed for booking #" + res.data.id;
            setMessage(msg, "success");
            UI.toast(msg, "success");
            afterBookingMutation();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Payment failed"), "error");
          }
        });
        return;
      }

      const payModalId = target.getAttribute("data-pay-modal-id");
      if (payModalId) {
        window.SeatDeskSeatMap.openPaymentModal(
          Number(payModalId),
          Number(target.getAttribute("data-pay-amt")),
          target.getAttribute("data-pay-route") || "",
          afterBookingMutation
        );
        return;
      }

      const bpId = target.getAttribute("data-bp-booking-id");
      if (bpId) {
        window.SeatDeskSeatMap.openBoardingPassModal(Number(bpId));
        return;
      }

      const refundRecId = target.getAttribute("data-recover-refund-id");
      if (refundRecId) {
        UI.confirmDialog(
          "Claim 100% Disruption Refund",
          "Cancel this disrupted booking #" + refundRecId + " and process a full disruption refund under the Delayed Departure policy?",
          "Claim Full Refund"
        ).then(function (ok) {
          if (!ok) return;
          window.SeatDeskAPI.recoverBooking(Number(refundRecId), "full_refund", null, token).then(function (res) {
            if (res.ok) {
              UI.toast("Full disruption refund processed: " + UI.formatInr(res.data.refund_inr), "success");
              afterBookingMutation();
            } else {
              UI.toast(UI.extractErrorMsg(res.data, "Recovery failed"), "error");
            }
          });
        });
        return;
      }

      const rebookId = target.getAttribute("data-recover-rebook-id");
      if (rebookId) {
        const altId = Number(target.getAttribute("data-alt-trip-id"));
        UI.confirmDialog(
          "Transfer Booking to Alternative Trip",
          "Transfer booking #" + rebookId + " onto Trip #" + altId + " on the same corridor with no rebooking fee?",
          "Transfer Now"
        ).then(function (ok) {
          if (!ok) return;
          window.SeatDeskAPI.recoverBooking(Number(rebookId), "rebook", altId, token).then(function (res) {
            if (res.ok) {
              UI.toast(res.data.message || "Booking rebooked cleanly!", "success");
              afterBookingMutation();
            } else {
              UI.toast(UI.extractErrorMsg(res.data, "Rebooking failed"), "error");
            }
          });
        });
        return;
      }

      const cancelId = target.getAttribute("data-cancel-booking-id");
      if (cancelId) {
        UI.confirmDialog(
          "Confirm Cancellation",
          "Cancel booking #" + cancelId + "? Corridor refunds apply cleanly (90% >=24h, 50% 12-24h, 0% <12h or held).",
          "Cancel Booking"
        ).then(function (ok) {
          if (!ok) return;
          window.SeatDeskAPI.cancelBooking(Number(cancelId), token).then(function (res) {
            if (res.ok) {
              const msg = "Cancelled booking #" + res.data.id + " · Refund INR " + res.data.refund_inr;
              setMessage(msg, "success");
              UI.toast(msg, "success");
              afterBookingMutation();
            } else {
              UI.toast(UI.extractErrorMsg(res.data, "Cancellation failed"), "error");
            }
          });
        });
      }
    });
  }

  function initProfileAndHelpForms() {
    const profForm = document.getElementById("passenger-profile-form");
    if (profForm) {
      profForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Please sign in first to update preferences.", "error");
          return;
        }
        const payload = {
          full_name: (document.getElementById("prof-full-name").value || "").trim() || null,
          phone: (document.getElementById("prof-phone").value || "").trim() || null,
          preferred_seat_type: document.getElementById("prof-seat-type").value,
          coach_zone: document.getElementById("prof-zone").value,
          berth_preference: document.getElementById("prof-berth").value,
          budget_cap_inr: Number(document.getElementById("prof-budget").value) || null,
          departure_window: document.getElementById("prof-window").value,
          emergency_contact: (document.getElementById("prof-emergency").value || "").trim() || null,
          accessibility_notes: (document.getElementById("prof-access").value || "").trim() || null,
        };
        window.SeatDeskAPI.updateProfile(payload, token).then(function (res) {
          if (res.ok) {
            UI.toast("Profile & travel preferences saved.", "success");
            window.SeatDeskAuth.refreshUser(null, true);
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not update profile"), "error");
          }
        });
      });
    }

    const pwForm = document.getElementById("change-password-form");
    if (pwForm) {
      pwForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Sign in first to change password.", "error");
          return;
        }
        const cur = document.getElementById("prof-cur-password").value;
        const nxt = document.getElementById("prof-new-password").value;
        window.SeatDeskAPI.changePassword(cur, nxt, token).then(function (res) {
          if (res.ok) {
            UI.toast("Password updated cleanly.", "success");
            pwForm.reset();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not change password"), "error");
          }
        });
      });
    }

    const ticketForm = document.getElementById("support-ticket-form");
    if (ticketForm) {
      ticketForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Sign in first to open a support ticket.", "error");
          return;
        }
        const bidVal = (document.getElementById("ticket-booking-id").value || "").trim();
        const payload = {
          booking_id: bidVal ? Number(bidVal) : null,
          category: document.getElementById("ticket-category").value,
          subject: document.getElementById("ticket-subject").value.trim(),
          message: document.getElementById("ticket-message").value.trim(),
          rating: Number(document.getElementById("ticket-rating").value) || null,
        };
        window.SeatDeskAPI.createTicket(payload, token).then(function (res) {
          if (res.ok) {
            UI.toast("Support ticket #" + res.data.id + " submitted.", "success");
            ticketForm.reset();
            refreshProfileAndTickets();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not submit ticket"), "error");
          }
        });
      });
    }

    const faqForm = document.getElementById("help-faq-form");
    const faqList = document.getElementById("help-faq-results");
    if (faqForm && faqList) {
      faqForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const q = (document.getElementById("help-faq-input").value || "").trim();
        UI.clearEl(faqList);
        window.SeatDeskAPI.searchAdvisories(q, 5).then(function (res) {
          if (!res.ok) {
            faqList.appendChild(UI.el("p", "status-banner is-error", UI.extractErrorMsg(res.data, "Enter 3+ characters.")));
            return;
          }
          (res.data || []).forEach(function (a) {
            const row = UI.el("div", "mini-item");
            row.appendChild(UI.el("strong", "", a.title));
            row.appendChild(UI.el("span", "badge badge-demo", "Match " + a.score.toFixed(4)));
            faqList.appendChild(row);
          });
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
        refreshProfileAndTickets();
      });
    }

    const searchForm = document.getElementById("search-form");
    if (searchForm) {
      searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        loadTrips(false);
      });
    }

    const resetBtn = document.getElementById("search-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        document.getElementById("origin").value = "";
        document.getElementById("destination").value = "";
        document.getElementById("max-fare").value = "";
        const bt = document.getElementById("bus-type-filter");
        if (bt) bt.value = "";
        loadTrips(false);
      });
    }

    const busFilter = document.getElementById("bus-type-filter");
    const sortSel = document.getElementById("trip-sort-select");
    if (busFilter) busFilter.addEventListener("change", function () { loadTrips(false); });
    if (sortSel) sortSel.addEventListener("change", function () { renderTrips(lastTrips); });

    const chipBtns = document.querySelectorAll("[data-preset-origin]");
    for (let i = 0; i < chipBtns.length; i += 1) {
      chipBtns[i].addEventListener("click", function (event) {
        const b = event.currentTarget;
        document.getElementById("origin").value = b.getAttribute("data-preset-origin") || "";
        document.getElementById("destination").value = b.getAttribute("data-preset-destination") || "";
        document.getElementById("max-fare").value = b.getAttribute("data-preset-fare") || "";
        loadTrips(false);
        document.getElementById("search-results-section").scrollIntoView({ behavior: "smooth" });
      });
    }

    const plannerForm = document.getElementById("planner-form");
    if (plannerForm) {
      plannerForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        runJourneyPlanner();
      });
    }
    const cmpClearBtn = document.getElementById("compare-clear-btn");
    if (cmpClearBtn) {
      cmpClearBtn.addEventListener("click", function () {
        compareList = [];
        renderCompareTray();
      });
    }

    // Exactly ONE delegated click listener on #trip-list
    const tripList = document.getElementById("trip-list");
    if (tripList) {
      tripList.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || !target.classList) return;

        if (target.classList.contains("details-btn")) {
          const dTripId = Number(target.getAttribute("data-details-trip-id"));
          if (window.SeatDeskSeatMap) window.SeatDeskSeatMap.openTripDetailsModal(dTripId, afterBookingMutation);
          return;
        }

        if (!target.classList.contains("book-btn")) {
          return;
        }
        const tripId = Number(target.getAttribute("data-trip-id"));
        const token = localStorage.getItem("seatdesk_token");
        if (!token) {
          setMessage("Please log in first", "error");
          UI.toast("Please sign in first to book a seat.", "error");
          return;
        }

        window.SeatDeskAPI.createBooking(tripId, 1, token)
          .then(function (res) {
            if (res.status === 201 && res.data) {
              const msg = "Seat held: booking #" + res.data.id + ", INR " + res.data.amount_inr;
              setMessage(msg, "success");
              UI.toast(msg, "success");
              afterBookingMutation();
            } else {
              const detail = UI.extractErrorMsg(res.data, "Booking failed");
              setMessage(detail, "error");
              UI.toast(detail, "error");
            }
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
          });
      });
    }

    initAssistantAndCompanion();
    initMyBookingsActions();
    initProfileAndHelpForms();

    const footerApiEl = document.getElementById("footer-api-url");
    if (footerApiEl && window.SeatDeskAPI) {
      footerApiEl.textContent = "API: " + window.SeatDeskAPI.API_BASE;
    }

    loadTrips(false);
    runJourneyPlanner();
    loadPublicDisruptions();
    loadOperatorProfiles();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
