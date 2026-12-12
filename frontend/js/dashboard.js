/* Operator SaaS Dashboard (8-Tab Workspace) & Conductor Mobile Boarding Console */
(function (window) {
  const UI = window.SeatDeskUI;
  let cachedBookings = [];
  let activeBookingStatus = "";
  let bookingSearchText = "";
  let bookingPage = 1;
  const pageSize = 8;

  function renderBars(containerId, items, labelKey, valueKey) {
    const host = document.getElementById(containerId);
    if (!host) return;
    UI.clearEl(host);
    if (!items || !items.length) {
      host.appendChild(UI.el("p", "muted", "No metrics recorded yet."));
      return;
    }
    const maxVal = Math.max.apply(
      null,
      items.map(function (r) { return Number(r[valueKey] || 0); })
    ) || 1;

    items.forEach(function (row) {
      const wrap = UI.el("div");
      const head = UI.el("div", "bar-head");
      head.appendChild(UI.el("span", "", row[labelKey]));
      head.appendChild(UI.el("span", "", UI.formatInr(row[valueKey]) + " (" + row.bookings + ")"));
      const track = UI.el("div", "bar-track");
      const fill = UI.el("div", "bar-fill");
      const pct = Math.max(4, Math.round((Number(row[valueKey] || 0) / maxVal) * 100));
      fill.style.width = pct + "%";
      track.appendChild(fill);
      wrap.appendChild(head);
      wrap.appendChild(track);
      host.appendChild(wrap);
    });
  }

  function renderUpcomingTripsTables() {
    const ovBody = document.getElementById("op-overview-trips-tbody");
    const fullBody = document.getElementById("op-all-trips-tbody");
    const fleetBody = document.getElementById("op-fleet-tbody");

    window.SeatDeskAPI.fetchTrips("", "", "")
      .then(function (data) {
        const items = (data && data.items) || [];

        if (ovBody) {
          UI.clearEl(ovBody);
          items.slice(0, 5).forEach(function (t) {
            const tr = UI.el("tr");
            tr.appendChild(UI.el("td", "", "#" + t.id + " · " + t.origin + " to " + t.destination));
            tr.appendChild(UI.el("td", "", t.operator));
            tr.appendChild(UI.el("td", "", t.departure_at));
            tr.appendChild(UI.el("td", "", t.seats_left + " seats left"));
            ovBody.appendChild(tr);
          });
        }

        if (fullBody) {
          UI.clearEl(fullBody);
          items.forEach(function (t) {
            const tr = UI.el("tr");
            tr.appendChild(UI.el("td", "", "Trip #" + t.id));
            tr.appendChild(UI.el("td", "", t.origin + " -> " + t.destination));
            tr.appendChild(UI.el("td", "", t.operator + " (" + t.bus_type + ")"));
            tr.appendChild(UI.el("td", "", t.departure_at));
            tr.appendChild(UI.el("td", "", UI.formatInr(t.fare_inr) + " · " + t.seats_left + " left"));
            fullBody.appendChild(tr);
          });
        }

        if (fleetBody) {
          UI.clearEl(fleetBody);
          items.slice(0, 10).forEach(function (t) {
            const tr = UI.el("tr");
            tr.appendChild(UI.el("td", "", "BUS-" + String(t.id).padStart(3, "0")));
            tr.appendChild(UI.el("td", "", t.operator));
            tr.appendChild(UI.el("td", "", t.origin + " -> " + t.destination));
            tr.appendChild(UI.el("td", "", t.bus_type));
            tr.appendChild(UI.el("td", "", t.seats_left + " seats left"));
            fleetBody.appendChild(tr);
          });
        }
      })
      .catch(function () {});
  }

  function renderOperatorBookings() {
    const tbody = document.getElementById("op-bookings-tbody");
    const pageInfo = document.getElementById("op-bookings-page-info");
    if (!tbody) return;
    UI.clearEl(tbody);

    const filtered = cachedBookings.filter(function (row) {
      const stOk = !activeBookingStatus || row.status === activeBookingStatus;
      const q = bookingSearchText.trim().toLowerCase();
      const qOk =
        !q ||
        row.passenger_name.toLowerCase().includes(q) ||
        row.route.toLowerCase().includes(q) ||
        String(row.id).includes(q);
      return stOk && qOk;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (bookingPage > totalPages) bookingPage = totalPages;
    const start = (bookingPage - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    if (pageInfo) pageInfo.textContent = "Page " + bookingPage + " of " + totalPages;

    if (!visible.length) {
      const tr = UI.el("tr");
      const td = UI.el("td", "muted", "No matching bookings found.");
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    visible.forEach(function (row) {
      const tr = UI.el("tr");
      tr.appendChild(UI.el("td", "", "#" + row.id + " · " + row.passenger_name));
      tr.appendChild(UI.el("td", "", row.route));
      tr.appendChild(UI.el("td", "", row.departure_at));
      tr.appendChild(UI.el("td", "", UI.formatInr(row.amount_inr)));

      const stTd = UI.el("td");
      stTd.appendChild(UI.badge(row.status));
      tr.appendChild(stTd);

      const actTd = UI.el("td");
      if (row.status === "confirmed") {
        const bBtn = UI.el("button", "btn btn-secondary btn-sm", "Mark Boarded");
        bBtn.type = "button";
        bBtn.setAttribute("data-op-status-id", String(row.id));
        bBtn.setAttribute("data-next-status", "boarded");
        actTd.appendChild(bBtn);
      } else if (row.status === "boarded") {
        const cBtn = UI.el("button", "btn btn-primary btn-sm", "Complete");
        cBtn.type = "button";
        cBtn.setAttribute("data-op-status-id", String(row.id));
        cBtn.setAttribute("data-next-status", "completed");
        actTd.appendChild(cBtn);
      } else {
        actTd.appendChild(UI.el("span", "muted", "—"));
      }
      tr.appendChild(actTd);
      tbody.appendChild(tr);
    });
  }

  function renderDisruptions(items) {
    const list = document.getElementById("op-disruptions-list");
    if (!list) return;
    UI.clearEl(list);
    if (!items.length) {
      list.appendChild(UI.el("p", "muted", "No disruption advisories recorded."));
      return;
    }
    items.forEach(function (d) {
      const row = UI.el("div", "list-row");
      const info = UI.el("div");
      info.appendChild(UI.el("strong", "", "#" + d.id + " · Trip #" + d.trip_id + " (" + d.route_label + ") — " + d.title));
      info.appendChild(UI.el("p", "muted", d.event_type + " · " + d.delay_minutes + "m delay · Status: " + d.status));
      row.appendChild(info);

      if (d.status === "active") {
        const rBtn = UI.el("button", "btn btn-secondary btn-sm", "Resolve");
        rBtn.type = "button";
        rBtn.setAttribute("data-resolve-disr-id", String(d.id));
        row.appendChild(rBtn);
      } else {
        row.appendChild(UI.badge("resolved", "completed"));
      }
      list.appendChild(row);
    });
  }

  function refreshOperatorDashboard() {
    renderUpcomingTripsTables();

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    const statusMsg = document.getElementById("op-auth-banner");

    window.SeatDeskAPI.fetchOperators().then(function (res) {
      const host = document.getElementById("op-fleet-profiles");
      if (!host || !res.ok || !res.data) return;
      UI.clearEl(host);
      (res.data.items || []).forEach(function (op) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h4", "", op.operator_name));
        card.appendChild(UI.el("p", "muted", op.description));
        card.appendChild(UI.el("p", "", "Fleet: " + op.fleet_size + " · Trips: " + op.scheduled_trips + " · Fulfillment: " + op.fulfillment_rate_pct + "%"));
        host.appendChild(card);
      });
    });

    if (!token || !user || user.role !== "operator") {
      if (statusMsg) statusMsg.classList.remove("hidden");
      return;
    }
    if (statusMsg) statusMsg.classList.add("hidden");

    Promise.all([
      window.SeatDeskAPI.fetchOperatorSummary(token),
      window.SeatDeskAPI.fetchOperatorAnalytics(token),
    ]).then(function (results) {
      const sumRes = results[0];
      const anaRes = results[1];
      if (sumRes.ok) {
        const counts = sumRes.data.bookings_by_status || {};
        const total = Object.keys(counts).reduce(function (a, k) { return a + counts[k]; }, 0);
        const revEl = document.getElementById("op-kpi-revenue");
        const bkgEl = document.getElementById("op-kpi-bookings");
        const depEl = document.getElementById("op-kpi-departures");
        if (revEl) revEl.textContent = UI.formatInr(sumRes.data.revenue_inr);
        if (bkgEl) bkgEl.textContent = String(total);
        if (depEl) depEl.textContent = String(counts.completed || 0);
      }
      if (anaRes.ok && anaRes.data) {
        const ana = anaRes.data;
        const occEl = document.getElementById("op-kpi-occupancy");
        if (occEl) occEl.textContent = ana.occupancy_pct + "%";
        renderBars("op-main-route-chart", (ana.route_stats || []).slice(0, 6), "route", "revenue_inr");
        renderBars("op-coach-chart", ana.bus_type_stats || [], "bus_type", "revenue_inr");
      }
    });

    window.SeatDeskAPI.fetchOperatorBookingsEnriched(token).then(function (res) {
      if (!res.ok) return;
      cachedBookings = res.data.items || [];
      renderOperatorBookings();

      const activity = document.getElementById("op-recent-activity");
      if (activity) {
        UI.clearEl(activity);
        cachedBookings.slice(0, 6).forEach(function (b) {
          const row = UI.el("div", "list-row");
          const left = UI.el("div");
          left.appendChild(UI.el("strong", "", "#" + b.id + " · " + b.passenger_name));
          left.appendChild(UI.el("p", "muted", b.route + " · " + UI.formatInr(b.amount_inr)));
          row.appendChild(left);
          row.appendChild(UI.badge(b.status));
          activity.appendChild(row);
        });
      }
    });

    window.SeatDeskAPI.fetchOperatorCustomers(token).then(function (res) {
      const body = document.getElementById("op-customers-tbody");
      if (!body || !res.ok) return;
      UI.clearEl(body);
      (res.data.items || []).forEach(function (c) {
        const tr = UI.el("tr");
        tr.appendChild(UI.el("td", "", c.full_name));
        tr.appendChild(UI.el("td", "", c.email));
        tr.appendChild(UI.el("td", "", String(c.bookings_count)));
        tr.appendChild(UI.el("td", "", UI.formatInr(c.total_spent_inr)));
        body.appendChild(tr);
      });
    });

    window.SeatDeskAPI.fetchOperatorDisruptions(token).then(function (res) {
      if (res.ok && Array.isArray(res.data)) renderDisruptions(res.data);
    });

    window.SeatDeskAPI.fetchTickets(token).then(function (res) {
      const host = document.getElementById("op-tickets-list");
      if (!host || !res.ok) return;
      UI.clearEl(host);
      if (!res.data.length) {
        host.appendChild(UI.el("p", "muted", "No support tickets submitted."));
        return;
      }
      res.data.slice(0, 8).forEach(function (t) {
        const row = UI.el("div", "list-row");
        row.appendChild(UI.el("span", "", "#" + t.id + " [" + t.category + "] " + t.subject));
        row.appendChild(UI.badge(t.status, "confirmed"));
        host.appendChild(row);
      });
    });
  }

  function refreshConductorConsole() {
    const listEl = document.getElementById("cond-manifest-list");
    const statusBanner = document.getElementById("cond-auth-banner");
    const tripFilterSel = document.getElementById("cond-trip-filter");
    const routeEl = document.getElementById("cond-assigned-route");
    const depEl = document.getElementById("cond-assigned-dep");
    const countEl = document.getElementById("cond-passenger-count");
    const progBar = document.getElementById("cond-progress-fill");
    const progText = document.getElementById("cond-progress-text");

    if (!listEl) return;
    UI.clearEl(listEl);

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;

    if (!token || !user || (user.role !== "conductor" && user.role !== "operator")) {
      if (statusBanner) statusBanner.classList.remove("hidden");
      return;
    }
    if (statusBanner) statusBanner.classList.add("hidden");

    window.SeatDeskAPI.fetchConductorManifest(token)
      .then(function (res) {
        if (!res.ok) return;
        const allItems = res.data.items || [];

        // Populate assigned trip dropdown once/cleanly
        if (tripFilterSel && tripFilterSel.options.length <= 1 && allItems.length) {
          const seenTrips = {};
          allItems.forEach(function (r) {
            if (!seenTrips[r.trip_id]) {
              seenTrips[r.trip_id] = r.route + " · " + r.departure_at + " (" + r.operator + ")";
              const opt = UI.el("option", "", "Trip #" + r.trip_id + " — " + seenTrips[r.trip_id]);
              opt.value = String(r.trip_id);
              tripFilterSel.appendChild(opt);
            }
          });
        }

        const selectedTrip = tripFilterSel ? tripFilterSel.value : "";
        const items = allItems.filter(function (row) {
          return !selectedTrip || String(row.trip_id) === selectedTrip;
        });

        let boardedOrDone = 0;
        items.forEach(function (r) {
          if (r.status === "boarded" || r.status === "completed") boardedOrDone += 1;
        });
        const pct = items.length ? Math.round((boardedOrDone / items.length) * 100) : 0;

        if (routeEl) {
          routeEl.textContent = selectedTrip && items.length ? items[0].route : "All Assigned Upcoming Trips";
        }
        if (depEl) {
          depEl.textContent = selectedTrip && items.length ? items[0].departure_at + " · " + items[0].operator : "Select a specific trip to focus manifest";
        }
        if (countEl) countEl.textContent = items.length + " bookings";
        if (progBar) progBar.style.width = pct + "%";
        if (progText) progText.textContent = boardedOrDone + " of " + items.length + " boarded (" + pct + "%)";

        if (!items.length) {
          listEl.appendChild(UI.el("p", "muted", "No passenger bookings on upcoming departures."));
          return;
        }

        items.slice(0, 30).forEach(function (row) {
          const card = UI.el("article", "card section-stack");
          const top = UI.el("div", "section-head");
          const left = UI.el("div");
          left.appendChild(UI.el("h4", "", "#" + row.booking_id + " · " + row.passenger_name));
          left.appendChild(UI.el("p", "muted", row.route + " · " + row.departure_at));
          top.appendChild(left);
          top.appendChild(UI.badge(row.status));
          card.appendChild(top);

          const seatTxt = row.seat_codes && row.seat_codes.length ? row.seat_codes.join(", ") : row.seats + " seat(s)";
          card.appendChild(UI.el("p", "", "Seats: " + seatTxt + " · Token: " + row.boarding_token));

          const acts = UI.el("div", "grid-2");
          const boardBtn = UI.el("button", "btn btn-primary btn-touch", "Mark Boarded");
          boardBtn.type = "button";
          boardBtn.disabled = row.status !== "confirmed";
          boardBtn.setAttribute("data-cond-booking-id", String(row.booking_id));
          boardBtn.setAttribute("data-cond-next", "boarded");

          const doneBtn = UI.el("button", "btn btn-secondary btn-touch", "Mark Completed");
          doneBtn.type = "button";
          doneBtn.disabled = row.status !== "boarded";
          doneBtn.setAttribute("data-cond-booking-id", String(row.booking_id));
          doneBtn.setAttribute("data-cond-next", "completed");

          acts.appendChild(boardBtn);
          acts.appendChild(doneBtn);
          card.appendChild(acts);
          listEl.appendChild(card);
        });
      })
      .catch(function () {});
  }

  function loadTimetable() {
    const sel = document.getElementById("op-timetable-route");
    const list = document.getElementById("op-timetable-list");
    if (!sel || !list) return;
    UI.clearEl(list);

    window.SeatDeskAPI.fetchRouteTimetable(sel.value || 1, "Coastline Express", "Highway Kings").then(function (res) {
      if (!res.ok) return;
      res.data.forEach(function (item) {
        const row = UI.el("div", "list-row");
        row.appendChild(UI.el("strong", "", "Trip #" + item.trip_id + " · " + item.operator));
        row.appendChild(UI.badge(item.departure_at, "confirmed"));
        list.appendChild(row);
      });
    });
  }

  function initDashboard() {
    const releaseBtn = document.getElementById("op-release-holds-btn");
    if (releaseBtn) {
      releaseBtn.addEventListener("click", function () {
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.releaseStaleHolds(token).then(function (res) {
          if (res.ok) {
            UI.toast("Released " + res.data.released + " stale holds.", "success");
            refreshOperatorDashboard();
          }
        });
      });
    }

    const createTripForm = document.getElementById("op-create-trip-form");
    if (createTripForm) {
      createTripForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        const payload = {
          route_id: Number(document.getElementById("op-trip-route").value),
          operator: document.getElementById("op-trip-operator").value,
          departure_at: document.getElementById("op-trip-departure").value.trim(),
          bus_type: document.getElementById("op-trip-bustype").value,
          fare_inr: Number(document.getElementById("op-trip-fare").value),
        };
        window.SeatDeskAPI.createOperatorTrip(payload, token).then(function (res) {
          if (res.ok) {
            UI.toast("Scheduled Trip #" + res.data.id, "success");
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not schedule trip"), "error");
          }
        });
      });
    }

    const disrForm = document.getElementById("op-disruption-form");
    if (disrForm) {
      disrForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        const payload = {
          trip_id: Number(document.getElementById("op-disr-trip").value),
          event_type: document.getElementById("op-disr-type").value,
          severity: document.getElementById("op-disr-severity").value,
          delay_minutes: Number(document.getElementById("op-disr-delay").value) || 0,
          title: document.getElementById("op-disr-title").value.trim(),
          description: document.getElementById("op-disr-desc").value.trim(),
        };
        window.SeatDeskAPI.createOperatorDisruption(payload, token).then(function (res) {
          if (res.ok) {
            UI.toast("Published simulated disruption advisory.", "success");
            disrForm.reset();
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not publish advisory"), "error");
          }
        });
      });
    }

    const disrList = document.getElementById("op-disruptions-list");
    if (disrList) {
      disrList.addEventListener("click", function (evt) {
        const id = evt.target && evt.target.getAttribute("data-resolve-disr-id");
        if (!id) return;
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.resolveOperatorDisruption(Number(id), token).then(function (res) {
          if (res.ok) {
            UI.toast("Disruption #" + id + " resolved.", "success");
            refreshOperatorDashboard();
          }
        });
      });
    }

    const filterBtns = document.querySelectorAll("[data-op-booking-filter]");
    for (let i = 0; i < filterBtns.length; i += 1) {
      filterBtns[i].addEventListener("click", function (evt) {
        for (let j = 0; j < filterBtns.length; j += 1) filterBtns[j].classList.remove("active");
        evt.currentTarget.classList.add("active");
        activeBookingStatus = evt.currentTarget.getAttribute("data-op-booking-filter") || "";
        bookingPage = 1;
        renderOperatorBookings();
      });
    }

    const searchInp = document.getElementById("op-bookings-search");
    if (searchInp) {
      searchInp.addEventListener("input", function (evt) {
        bookingSearchText = evt.target.value || "";
        bookingPage = 1;
        renderOperatorBookings();
      });
    }

    const prevB = document.getElementById("op-bookings-prev");
    const nextB = document.getElementById("op-bookings-next");
    if (prevB) prevB.addEventListener("click", function () { if (bookingPage > 1) { bookingPage -= 1; renderOperatorBookings(); } });
    if (nextB) nextB.addEventListener("click", function () { bookingPage += 1; renderOperatorBookings(); });

    const opTbody = document.getElementById("op-bookings-tbody");
    if (opTbody) {
      opTbody.addEventListener("click", function (evt) {
        const id = evt.target && evt.target.getAttribute("data-op-status-id");
        if (!id) return;
        const nextSt = evt.target.getAttribute("data-next-status");
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.updateBookingStatus(Number(id), nextSt, token).then(function (res) {
          if (res.ok) {
            UI.toast("Booking #" + id + " marked " + nextSt, "success");
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Update failed"), "error");
          }
        });
      });
    }

    const verifyForm = document.getElementById("cond-verify-form");
    const verifyMsg = document.getElementById("cond-verify-result");
    if (verifyForm && verifyMsg) {
      verifyForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        const passTok = (document.getElementById("cond-token-input").value || "").trim();
        if (!token || !passTok) return;
        window.SeatDeskAPI.verifyBoardingPass(passTok, token).then(function (res) {
          if (res.ok) {
            verifyMsg.textContent = res.data.message;
            verifyMsg.className = "status-msg is-success";
            UI.toast("Boarding verified!", "success");
            refreshConductorConsole();
          } else {
            const err = UI.extractErrorMsg(res.data, "Verification failed");
            verifyMsg.textContent = err;
            verifyMsg.className = "status-msg is-error";
            UI.toast(err, "error");
          }
        });
      });
    }

    const condList = document.getElementById("cond-manifest-list");
    if (condList) {
      condList.addEventListener("click", function (evt) {
        const id = evt.target && evt.target.getAttribute("data-cond-booking-id");
        if (!id) return;
        const nextSt = evt.target.getAttribute("data-cond-next");
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.updateBookingStatus(Number(id), nextSt, token).then(function (res) {
          if (res.ok) {
            UI.toast("Booking #" + id + " marked " + nextSt, "success");
            refreshConductorConsole();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not update status"), "error");
          }
        });
      });
    }

    const condTripSel = document.getElementById("cond-trip-filter");
    const condRefresh = document.getElementById("cond-refresh-btn");
    if (condTripSel) condTripSel.addEventListener("change", refreshConductorConsole);
    if (condRefresh) condRefresh.addEventListener("click", refreshConductorConsole);

    const ttBtn = document.getElementById("op-timetable-btn");
    if (ttBtn) ttBtn.addEventListener("click", loadTimetable);

    window.SeatDeskAPI.fetchRoutes().then(function (routes) {
      if (!Array.isArray(routes)) return;
      ["op-timetable-route", "op-trip-route"].forEach(function (id) {
        const sel = document.getElementById(id);
        if (!sel) return;
        UI.clearEl(sel);
        routes.forEach(function (r) {
          const opt = UI.el("option", "", r.origin + " to " + r.destination + " (" + r.distance_km + " km)");
          opt.value = String(r.id);
          sel.appendChild(opt);
        });
      });
      loadTimetable();
    }).catch(function () {});
  }

  window.SeatDeskDashboard = {
    init: initDashboard,
    refreshOperator: refreshOperatorDashboard,
    refreshConductor: refreshConductorConsole,
  };
})(window);
