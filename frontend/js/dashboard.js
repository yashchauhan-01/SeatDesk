/* Operator Analytics Command Center & Mobile-First Conductor Boarding Console */
(function (window) {
  const UI = window.SeatDeskUI;
  let cachedBookings = [];
  let activeBookingStatus = "";
  let bookingSearchText = "";
  let bookingPage = 1;
  const pageSize = 8;

  function renderBarChart(containerId, items, labelKey, valueKey, fillClass) {
    const host = document.getElementById(containerId);
    if (!host) return;
    UI.clearEl(host);
    if (!items || !items.length) {
      host.appendChild(UI.el("p", "provider-note", "No database metrics available yet."));
      return;
    }
    const maxVal = Math.max.apply(
      null,
      items.map(function (r) {
        return Number(r[valueKey] || 0);
      })
    ) || 1;

    items.forEach(function (row) {
      const wrap = UI.el("div", "chart-row");
      const head = UI.el("div", "chart-row-head");
      head.appendChild(UI.el("span", "", row[labelKey]));
      head.appendChild(UI.el("strong", "", UI.formatInr(row[valueKey]) + " (" + row.bookings + " bkg)"));

      const track = UI.el("div", "chart-track");
      const fill = UI.el("div", "chart-fill" + (fillClass ? " " + fillClass : ""));
      const pct = Math.max(4, Math.round((Number(row[valueKey] || 0) / maxVal) * 100));
      fill.setAttribute("data-pct", String(pct));
      fill.style.width = pct + "%";
      // Note: CSS property width via DOM style property (not HTML style="..." attribute!) works cleanly while keeping index.html free of inline styles.
      track.appendChild(fill);

      wrap.appendChild(head);
      wrap.appendChild(track);
      host.appendChild(wrap);
    });
  }

  function loadPublicFleetPreview() {
    const fleetBody = document.getElementById("operator-fleet-tbody");
    if (!fleetBody) return;
    UI.clearEl(fleetBody);

    window.SeatDeskAPI.fetchTrips("", "", "")
      .then(function (data) {
        const items = (data && data.items) || [];
        if (!items.length) {
          const row = UI.el("tr");
          const cell = UI.el("td", "empty", "No scheduled trips found.");
          cell.colSpan = 6;
          row.appendChild(cell);
          fleetBody.appendChild(row);
          return;
        }
        items.slice(0, 12).forEach(function (t) {
          const tr = UI.el("tr");
          tr.appendChild(UI.el("td", "", "BUS-" + String(t.id).padStart(3, "0")));
          tr.appendChild(UI.el("td", "", t.operator));
          tr.appendChild(UI.el("td", "", t.origin + " -> " + t.destination));
          tr.appendChild(UI.el("td", "", t.bus_type));
          tr.appendChild(UI.el("td", "", t.departure_at));
          tr.appendChild(UI.el("td", "", t.seats_left + " left · " + UI.formatInr(t.fare_inr)));
          fleetBody.appendChild(tr);
        });
      })
      .catch(function () {});
  }

  function renderOperatorBookings() {
    const tbody = document.getElementById("operator-bookings-tbody");
    const pageInfo = document.getElementById("op-bookings-page-info");
    if (!tbody) return;
    UI.clearEl(tbody);

    const filtered = cachedBookings.filter(function (row) {
      const statusOk = !activeBookingStatus || row.status === activeBookingStatus;
      const q = bookingSearchText.trim().toLowerCase();
      const textOk =
        !q ||
        row.passenger_name.toLowerCase().includes(q) ||
        row.route.toLowerCase().includes(q) ||
        row.operator.toLowerCase().includes(q) ||
        String(row.id).includes(q);
      return statusOk && textOk;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (bookingPage > totalPages) bookingPage = totalPages;
    const start = (bookingPage - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    if (pageInfo) {
      pageInfo.textContent = "Page " + bookingPage + " of " + totalPages + " (" + filtered.length + " rows)";
    }

    if (!visible.length) {
      const emptyRow = UI.el("tr");
      const td = UI.el("td", "empty", "No matching bookings found.");
      td.colSpan = 7;
      emptyRow.appendChild(td);
      tbody.appendChild(emptyRow);
      return;
    }

    visible.forEach(function (row) {
      const tr = UI.el("tr");
      tr.appendChild(UI.el("td", "", "#" + row.id + " · " + row.passenger_name));
      tr.appendChild(UI.el("td", "", row.route + " (" + row.operator + ")"));
      tr.appendChild(UI.el("td", "", row.departure_at));
      tr.appendChild(UI.el("td", "", row.seats + " (" + row.bus_type + ")"));
      tr.appendChild(UI.el("td", "", UI.formatInr(row.amount_inr)));

      const statusCell = UI.el("td");
      statusCell.appendChild(UI.badge(row.status));
      tr.appendChild(statusCell);

      const actionCell = UI.el("td");
      if (row.status === "confirmed") {
        const boardBtn = UI.el("button", "btn btn-secondary btn-sm", "Board");
        boardBtn.type = "button";
        boardBtn.setAttribute("data-op-status-id", String(row.id));
        boardBtn.setAttribute("data-next-status", "boarded");
        actionCell.appendChild(boardBtn);
      } else if (row.status === "boarded") {
        const doneBtn = UI.el("button", "btn btn-primary btn-sm", "Complete");
        doneBtn.type = "button";
        doneBtn.setAttribute("data-op-status-id", String(row.id));
        doneBtn.setAttribute("data-next-status", "completed");
        actionCell.appendChild(doneBtn);
      } else {
        actionCell.appendChild(UI.el("span", "section-subtitle", "-"));
      }
      tr.appendChild(actionCell);
      tbody.appendChild(tr);
    });
  }

  function renderOperatorDisruptions(items) {
    const list = document.getElementById("operator-disruptions-list");
    if (!list) return;
    UI.clearEl(list);
    if (!items.length) {
      list.appendChild(UI.el("p", "provider-note", "No disruption advisories recorded."));
      return;
    }
    items.forEach(function (d) {
      const card = UI.el("div", "mini-item");
      const info = UI.el("div");
      info.appendChild(UI.el("strong", "", "#" + d.id + " · Trip #" + d.trip_id + " (" + d.route_label + ") — " + d.title));
      info.appendChild(UI.el("p", "section-subtitle", d.event_type + " · " + d.delay_minutes + "m · Status: " + d.status));
      card.appendChild(info);

      if (d.status === "active") {
        const resBtn = UI.el("button", "btn btn-emerald btn-sm", "Resolve");
        resBtn.type = "button";
        resBtn.setAttribute("data-resolve-disr-id", String(d.id));
        card.appendChild(resBtn);
      } else {
        card.appendChild(UI.badge("resolved", "completed"));
      }
      list.appendChild(card);
    });
  }

  function refreshOperatorDashboard() {
    loadPublicFleetPreview();

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    const statusMsg = document.getElementById("operator-status-message");

    if (!token || !user || user.role !== "operator") {
      if (statusMsg) {
        statusMsg.textContent = "Sign in with an operator account to unlock live KPI metrics, analytics charts, trip scheduling, disruptions, and customer data.";
      }
      return;
    }

    if (statusMsg) {
      statusMsg.textContent = "Connected to live PostgreSQL/SQLite operations desk as " + user.full_name + ".";
    }

    Promise.all([
      window.SeatDeskAPI.fetchOperatorSummary(token),
      window.SeatDeskAPI.fetchOperatorAnalytics(token),
    ])
      .then(function (results) {
        const sumRes = results[0];
        const anaRes = results[1];
        if (sumRes.ok) {
          const revEl = document.getElementById("kpi-revenue-value");
          const bkgEl = document.getElementById("kpi-bookings-value");
          const depEl = document.getElementById("kpi-departures-value");
          const bkgMeta = document.getElementById("kpi-bookings-meta");
          const depMeta = document.getElementById("kpi-departures-meta");

          const counts = sumRes.data.bookings_by_status || {};
          const totalBookings = Object.keys(counts).reduce(function (acc, k) {
            return acc + counts[k];
          }, 0);

          if (revEl) revEl.textContent = UI.formatInr(sumRes.data.revenue_inr);
          if (bkgEl) bkgEl.textContent = String(totalBookings);
          if (depEl) depEl.textContent = String(counts.completed || 0);
          if (bkgMeta) {
            bkgMeta.textContent =
              "Held " + (counts.held || 0) + " · Confirmed " + (counts.confirmed || 0) + " · Cancelled " + (counts.cancelled || 0);
          }
          if (depMeta) {
            depMeta.textContent =
              "Busiest: " + sumRes.data.busiest_route + " (" + sumRes.data.busiest_route_seats + " seats)";
          }
        }

        if (anaRes.ok && anaRes.data) {
          const ana = anaRes.data;
          const occEl = document.getElementById("kpi-occupancy-value");
          const occMeta = document.getElementById("kpi-occupancy-meta");
          if (occEl) occEl.textContent = ana.occupancy_pct + "%";
          if (occMeta) {
            occMeta.textContent = "Cancel rate: " + ana.cancellation_rate_pct + "% across " + ana.total_trips + " trips";
          }
          renderBarChart("analytics-route-chart", (ana.route_stats || []).slice(0, 6), "route", "revenue_inr", "");
          renderBarChart("analytics-bustype-chart", ana.bus_type_stats || [], "bus_type", "revenue_inr", "chart-fill-emerald");
        }
      })
      .catch(function () {});

    window.SeatDeskAPI.fetchOperatorBookingsEnriched(token).then(function (res) {
      if (!res.ok) return;
      cachedBookings = res.data.items || [];
      renderOperatorBookings();

      const activityList = document.getElementById("operator-activity-list");
      if (activityList) {
        UI.clearEl(activityList);
        cachedBookings.slice(0, 6).forEach(function (b) {
          const item = UI.el("div", "timeline-item");
          item.appendChild(UI.el("strong", "", "Booking #" + b.id + " · " + b.passenger_name + " (" + b.status + ")"));
          item.appendChild(UI.el("span", "section-subtitle", b.route + " · " + UI.formatInr(b.amount_inr) + " · " + b.created_at));
          activityList.appendChild(item);
        });
      }
    });

    window.SeatDeskAPI.fetchOperatorCustomers(token).then(function (res) {
      const custBody = document.getElementById("operator-customers-tbody");
      if (!custBody || !res.ok) return;
      UI.clearEl(custBody);
      (res.data.items || []).forEach(function (c) {
        const tr = UI.el("tr");
        tr.appendChild(UI.el("td", "", c.full_name));
        tr.appendChild(UI.el("td", "", c.email));
        tr.appendChild(UI.el("td", "", String(c.bookings_count)));
        tr.appendChild(UI.el("td", "", UI.formatInr(c.total_spent_inr)));
        custBody.appendChild(tr);
      });
    });

    window.SeatDeskAPI.fetchOperatorDisruptions(token).then(function (res) {
      if (res.ok && Array.isArray(res.data)) {
        renderOperatorDisruptions(res.data);
      }
    });

    window.SeatDeskAPI.fetchTickets(token).then(function (res) {
      const host = document.getElementById("operator-tickets-list");
      if (!host || !res.ok) return;
      UI.clearEl(host);
      if (!res.data.length) {
        host.appendChild(UI.el("p", "provider-note", "No passenger support tickets open."));
        return;
      }
      res.data.slice(0, 8).forEach(function (t) {
        const row = UI.el("div", "mini-item");
        row.appendChild(UI.el("span", "", "#" + t.id + " [" + t.category + "] " + t.subject + " — " + t.message));
        row.appendChild(UI.badge(t.status, "confirmed"));
        host.appendChild(row);
      });
    });
  }

  function refreshConductorConsole() {
    const listEl = document.getElementById("conductor-manifest-list");
    const statusEl = document.getElementById("conductor-status-msg");
    if (!listEl) return;
    UI.clearEl(listEl);

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;

    if (!token || !user || (user.role !== "conductor" && user.role !== "operator")) {
      if (statusEl) statusEl.textContent = "Sign in with a conductor or operator account to verify boarding passes and board passengers.";
      return;
    }

    const opFilter = (document.getElementById("conductor-operator-filter") || {}).value || "";
    window.SeatDeskAPI.fetchConductorManifest(token)
      .then(function (res) {
        if (!res.ok) {
          if (statusEl) statusEl.textContent = UI.extractErrorMsg(res.data, "Could not load manifest");
          return;
        }
        const items = (res.data.items || []).filter(function (row) {
          return !opFilter || row.operator === opFilter;
        });

        let readyCount = 0;
        let boardedCount = 0;
        let doneCount = 0;
        items.forEach(function (r) {
          if (r.status === "confirmed") readyCount += 1;
          if (r.status === "boarded") boardedCount += 1;
          if (r.status === "completed") doneCount += 1;
        });
        const readyEl = document.getElementById("cond-stat-ready");
        const boardedEl = document.getElementById("cond-stat-boarded");
        const compEl = document.getElementById("cond-stat-completed");
        if (readyEl) readyEl.textContent = String(readyCount);
        if (boardedEl) boardedEl.textContent = String(boardedCount);
        if (compEl) compEl.textContent = String(doneCount);

        if (statusEl) statusEl.textContent = "Loaded " + items.length + " upcoming passenger bookings.";
        if (!items.length) {
          listEl.appendChild(UI.el("p", "empty", "No matching bookings on upcoming trips."));
          return;
        }
        items.slice(0, 24).forEach(function (row) {
          const card = UI.el("article", "conductor-card");
          const top = UI.el("div", "section-header");
          const left = UI.el("div");
          left.appendChild(UI.el("h3", "", "#" + row.booking_id + " · " + row.passenger_name));
          left.appendChild(UI.el("p", "section-subtitle", row.route + " · " + row.operator + " · " + row.departure_at));
          top.appendChild(left);
          top.appendChild(UI.badge(row.status));
          card.appendChild(top);

          const seatText = row.seat_codes && row.seat_codes.length ? "Seats: " + row.seat_codes.join(", ") : row.seats + " seat(s)";
          card.appendChild(UI.el("p", "", row.bus_type + " · " + seatText + " · " + UI.formatInr(row.amount_inr)));
          card.appendChild(UI.el("p", "boarding-token-pill", "Token: " + row.boarding_token));

          const actions = UI.el("div", "conductor-actions");
          const boardBtn = UI.el("button", "btn btn-primary btn-lg", "Mark Boarded");
          boardBtn.type = "button";
          boardBtn.disabled = row.status !== "confirmed";
          boardBtn.setAttribute("data-cond-booking-id", String(row.booking_id));
          boardBtn.setAttribute("data-cond-next", "boarded");

          const compBtn = UI.el("button", "btn btn-secondary btn-lg", "Mark Completed");
          compBtn.type = "button";
          compBtn.disabled = row.status !== "boarded";
          compBtn.setAttribute("data-cond-booking-id", String(row.booking_id));
          compBtn.setAttribute("data-cond-next", "completed");

          actions.appendChild(boardBtn);
          actions.appendChild(compBtn);
          card.appendChild(actions);
          listEl.appendChild(card);
        });
      })
      .catch(function () {
        if (statusEl) statusEl.textContent = "Could not reach SeatDesk";
      });
  }

  function loadTimetable() {
    const routeSelect = document.getElementById("timetable-route-select");
    const opA = (document.getElementById("timetable-op-a") || {}).value || "Coastline Express";
    const opB = (document.getElementById("timetable-op-b") || {}).value || "Highway Kings";
    const list = document.getElementById("timetable-list");
    if (!routeSelect || !list) return;
    UI.clearEl(list);

    window.SeatDeskAPI.fetchRouteTimetable(routeSelect.value || 1, opA, opB)
      .then(function (res) {
        if (!res.ok) {
          list.appendChild(UI.el("p", "section-subtitle", "Could not load timetable."));
          return;
        }
        res.data.forEach(function (item) {
          const row = UI.el("div", "mini-item");
          row.appendChild(UI.el("strong", "", "Trip #" + item.trip_id + " · " + item.operator));
          row.appendChild(UI.el("span", "badge badge-confirmed", item.departure_at));
          list.appendChild(row);
        });
      })
      .catch(function () {});
  }

  function initDashboard() {
    const sideBtns = document.querySelectorAll(".sidebar-item[data-op-section]");
    for (let i = 0; i < sideBtns.length; i += 1) {
      sideBtns[i].addEventListener("click", function (event) {
        for (let j = 0; j < sideBtns.length; j += 1) sideBtns[j].classList.remove("active");
        event.currentTarget.classList.add("active");
        const targetId = event.currentTarget.getAttribute("data-op-section");
        const targetEl = document.getElementById(targetId);
        if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    const listBtn = document.getElementById("bus-view-list-btn");
    const mapBtn = document.getElementById("bus-view-map-btn");
    const listView = document.getElementById("operator-bus-list-panel");
    const mapView = document.getElementById("operator-bus-map-panel");
    if (listBtn && mapBtn && listView && mapView) {
      listBtn.addEventListener("click", function () {
        listBtn.classList.add("active");
        mapBtn.classList.remove("active");
        listView.classList.remove("hidden");
        mapView.classList.add("hidden");
      });
      mapBtn.addEventListener("click", function () {
        mapBtn.classList.add("active");
        listBtn.classList.remove("active");
        mapView.classList.remove("hidden");
        listView.classList.add("hidden");
      });
    }

    const releaseBtn = document.getElementById("release-stale-holds-btn");
    const opStatusMsg = document.getElementById("operator-status-message");
    if (releaseBtn) {
      releaseBtn.addEventListener("click", function () {
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Please sign in as an Operator first.", "error");
          return;
        }
        window.SeatDeskAPI.releaseStaleHolds(token).then(function (res) {
          if (res.ok) {
            const msg = "Released " + res.data.released + " stale holds: [" + res.data.booking_ids.join(", ") + "]";
            if (opStatusMsg) opStatusMsg.textContent = msg;
            UI.toast(msg, "success");
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Action failed"), "error");
          }
        });
      });
    }

    const createTripForm = document.getElementById("operator-create-trip-form");
    if (createTripForm) {
      createTripForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Sign in as an operator first.", "error");
          return;
        }
        const payload = {
          route_id: Number(document.getElementById("op-trip-route").value),
          operator: document.getElementById("op-trip-operator").value,
          departure_at: document.getElementById("op-trip-departure").value.trim(),
          bus_type: document.getElementById("op-trip-bustype").value,
          fare_inr: Number(document.getElementById("op-trip-fare").value),
        };
        window.SeatDeskAPI.createOperatorTrip(payload, token).then(function (res) {
          if (res.ok) {
            UI.toast("Scheduled new Trip #" + res.data.id, "success");
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not create trip"), "error");
          }
        });
      });
    }

    const disrForm = document.getElementById("operator-disruption-form");
    if (disrForm) {
      disrForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          UI.toast("Sign in as an operator first.", "error");
          return;
        }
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
            UI.toast("Published simulated disruption advisory #" + res.data.id, "success");
            disrForm.reset();
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not publish disruption"), "error");
          }
        });
      });
    }

    const disrList = document.getElementById("operator-disruptions-list");
    if (disrList) {
      disrList.addEventListener("click", function (evt) {
        const id = evt.target && evt.target.getAttribute("data-resolve-disr-id");
        if (!id) return;
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.resolveOperatorDisruption(Number(id), token).then(function (res) {
          if (res.ok) {
            UI.toast("Marked disruption #" + id + " resolved.", "success");
            refreshOperatorDashboard();
          }
        });
      });
    }

    const filterPills = document.querySelectorAll("[data-booking-filter]");
    for (let i = 0; i < filterPills.length; i += 1) {
      filterPills[i].addEventListener("click", function (event) {
        for (let j = 0; j < filterPills.length; j += 1) {
          filterPills[j].classList.remove("btn-primary");
          filterPills[j].classList.add("btn-secondary");
        }
        event.currentTarget.classList.remove("btn-secondary");
        event.currentTarget.classList.add("btn-primary");
        activeBookingStatus = event.currentTarget.getAttribute("data-booking-filter") || "";
        bookingPage = 1;
        renderOperatorBookings();
      });
    }

    const opSearch = document.getElementById("operator-search-input");
    if (opSearch) {
      opSearch.addEventListener("input", function (event) {
        bookingSearchText = event.target.value || "";
        bookingPage = 1;
        renderOperatorBookings();
      });
    }

    const prevBtn = document.getElementById("op-bookings-prev");
    const nextBtn = document.getElementById("op-bookings-next");
    if (prevBtn) prevBtn.addEventListener("click", function () { if (bookingPage > 1) { bookingPage -= 1; renderOperatorBookings(); } });
    if (nextBtn) nextBtn.addEventListener("click", function () { bookingPage += 1; renderOperatorBookings(); });

    const opTbody = document.getElementById("operator-bookings-tbody");
    if (opTbody) {
      opTbody.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || !target.getAttribute("data-op-status-id")) return;
        const bookingId = Number(target.getAttribute("data-op-status-id"));
        const nextStatus = target.getAttribute("data-next-status");
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.updateBookingStatus(bookingId, nextStatus, token).then(function (res) {
          if (res.ok) {
            UI.toast("Booking #" + bookingId + " moved to " + nextStatus, "success");
            refreshOperatorDashboard();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Status update failed"), "error");
          }
        });
      });
    }

    const verifyForm = document.getElementById("conductor-verify-form");
    const verifyOut = document.getElementById("conductor-verify-result");
    if (verifyForm && verifyOut) {
      verifyForm.addEventListener("submit", function (evt) {
        evt.preventDefault();
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        const passToken = (document.getElementById("conductor-token-input").value || "").trim();
        if (!token || !passToken) return;

        window.SeatDeskAPI.verifyBoardingPass(passToken, token).then(function (res) {
          if (res.ok) {
            verifyOut.textContent = res.data.message + " Seats: " + (res.data.seat_codes || []).join(", ");
            verifyOut.className = "status-banner is-success";
            UI.toast("Boarding verified!", "success");
            refreshConductorConsole();
          } else {
            const msg = UI.extractErrorMsg(res.data, "Token verification rejected");
            verifyOut.textContent = msg;
            verifyOut.className = "status-banner is-error";
            UI.toast(msg, "error");
          }
        });
      });
    }

    const condList = document.getElementById("conductor-manifest-list");
    if (condList) {
      condList.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || !target.getAttribute("data-cond-booking-id")) return;
        const bookingId = Number(target.getAttribute("data-cond-booking-id"));
        const nextStatus = target.getAttribute("data-cond-next");
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) return;
        window.SeatDeskAPI.updateBookingStatus(bookingId, nextStatus, token).then(function (res) {
          if (res.ok) {
            UI.toast("Booking #" + bookingId + " marked " + nextStatus, "success");
            refreshConductorConsole();
          } else {
            UI.toast(UI.extractErrorMsg(res.data, "Could not update boarding status"), "error");
          }
        });
      });
    }

    const condFilter = document.getElementById("conductor-operator-filter");
    const condRefresh = document.getElementById("conductor-refresh-btn");
    if (condFilter) condFilter.addEventListener("change", refreshConductorConsole);
    if (condRefresh) condRefresh.addEventListener("click", refreshConductorConsole);

    const timetableBtn = document.getElementById("load-timetable-btn");
    if (timetableBtn) timetableBtn.addEventListener("click", loadTimetable);
    window.SeatDeskAPI.fetchRoutes()
      .then(function (routes) {
        const select = document.getElementById("timetable-route-select");
        const createRouteSel = document.getElementById("op-trip-route");
        if (Array.isArray(routes)) {
          [select, createRouteSel].forEach(function (sel) {
            if (!sel) return;
            UI.clearEl(sel);
            routes.forEach(function (r) {
              const opt = UI.el("option", "", r.origin + " to " + r.destination + " (" + r.distance_km + " km)");
              opt.value = String(r.id);
              sel.appendChild(opt);
            });
          });
          loadTimetable();
        }
      })
      .catch(function () {});
  }

  window.SeatDeskDashboard = {
    init: initDashboard,
    refreshOperator: refreshOperatorDashboard,
    refreshConductor: refreshConductorConsole,
  };
})(window);
