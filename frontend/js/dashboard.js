/* Operator Admin Dashboard and Conductor Boarding Console Controllers */
(function (window) {
  let activeBookingStatus = "";
  let bookingSearchText = "";
  let bookingPage = 1;
  const BOOKING_PAGE_SIZE = 8;
  let cachedBookings = [];
  let cachedTrips = [];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearEl(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function formatInr(val) {
    return "INR " + Number(val || 0).toLocaleString("en-IN");
  }

  function statusBadge(statusVal) {
    return el("span", "badge badge-" + statusVal, statusVal);
  }

  function renderFleetList(trips, isDemoPreview) {
    const body = document.getElementById("operator-fleet-tbody");
    const modeTag = document.getElementById("fleet-data-badge");
    if (!body) return;
    clearEl(body);
    if (modeTag) {
      modeTag.textContent = isDemoPreview ? "Public Schedule (API)" : "Live Fleet Inventory";
    }
    if (!trips.length) {
      const tr = el("tr");
      const td = el("td", "", "No scheduled buses available.");
      td.colSpan = 6;
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }

    trips.slice(0, 12).forEach(function (trip) {
      const tr = el("tr");
      tr.appendChild(el("td", "", "SD-" + String(trip.id).padStart(3, "0")));
      tr.appendChild(el("td", "", trip.operator));
      tr.appendChild(el("td", "", trip.origin + " to " + trip.destination));
      tr.appendChild(el("td", "", trip.bus_type));
      tr.appendChild(el("td", "", trip.departure_at));
      tr.appendChild(el("td", "", trip.seats_left + " seats left"));
      body.appendChild(tr);
    });
  }

  function renderOperatorBookings() {
    const tbody = document.getElementById("operator-bookings-tbody");
    const pageInfo = document.getElementById("op-bookings-page-info");
    if (!tbody) return;
    clearEl(tbody);

    const filtered = cachedBookings.filter(function (row) {
      const matchStatus = !activeBookingStatus || row.status === activeBookingStatus;
      const q = bookingSearchText.toLowerCase();
      const matchText =
        !q ||
        row.passenger_name.toLowerCase().includes(q) ||
        row.route.toLowerCase().includes(q) ||
        String(row.id).includes(q);
      return matchStatus && matchText;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / BOOKING_PAGE_SIZE));
    if (bookingPage > totalPages) bookingPage = totalPages;
    const start = (bookingPage - 1) * BOOKING_PAGE_SIZE;
    const pageRows = filtered.slice(start, start + BOOKING_PAGE_SIZE);

    if (pageInfo) {
      pageInfo.textContent = "Page " + bookingPage + " of " + totalPages + " (" + filtered.length + " bookings)";
    }

    if (!pageRows.length) {
      const tr = el("tr");
      const td = el("td", "", "No bookings match the current filter (sign in as Operator to manage all bookings).");
      td.colSpan = 7;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    pageRows.forEach(function (row) {
      const tr = el("tr");
      tr.appendChild(el("td", "", "#" + row.id + " · " + row.passenger_name));
      tr.appendChild(el("td", "", row.route));
      tr.appendChild(el("td", "", row.departure_at));
      tr.appendChild(el("td", "", row.seats + " seat(s)"));
      tr.appendChild(el("td", "", formatInr(row.amount_inr)));

      const statusCell = el("td");
      statusCell.appendChild(statusBadge(row.status));
      tr.appendChild(statusCell);

      const actionCell = el("td");
      if (row.status === "confirmed") {
        const boardBtn = el("button", "btn btn-secondary", "Board");
        boardBtn.type = "button";
        boardBtn.setAttribute("data-op-status-id", String(row.id));
        boardBtn.setAttribute("data-next-status", "boarded");
        actionCell.appendChild(boardBtn);
      } else if (row.status === "boarded") {
        const compBtn = el("button", "btn btn-primary", "Complete");
        compBtn.type = "button";
        compBtn.setAttribute("data-op-status-id", String(row.id));
        compBtn.setAttribute("data-next-status", "completed");
        actionCell.appendChild(compBtn);
      } else {
        actionCell.appendChild(el("span", "section-subtitle", "—"));
      }
      tr.appendChild(actionCell);
      tbody.appendChild(tr);
    });
  }

  function renderCustomers(customers) {
    const tbody = document.getElementById("operator-customers-tbody");
    if (!tbody) return;
    clearEl(tbody);
    if (!customers.length) {
      const tr = el("tr");
      const td = el("td", "", "Sign in as an Operator to view customer records.");
      td.colSpan = 4;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }
    customers.forEach(function (c) {
      const tr = el("tr");
      tr.appendChild(el("td", "", c.full_name));
      tr.appendChild(el("td", "", c.email));
      tr.appendChild(el("td", "", c.bookings_count));
      tr.appendChild(el("td", "", formatInr(c.total_spent_inr)));
      tbody.appendChild(tr);
    });
  }

  function renderActivityTimeline(bookings) {
    const list = document.getElementById("operator-activity-list");
    if (!list) return;
    clearEl(list);
    if (!bookings.length) {
      list.appendChild(el("p", "section-subtitle", "Sign in as ops.manager@seatdesk.test to view live corridor activity."));
      return;
    }
    bookings.slice(0, 5).forEach(function (b) {
      const item = el("div", "timeline-item");
      item.appendChild(el("span", "timeline-dot"));
      const box = el("div");
      box.appendChild(el("strong", "", "Booking #" + b.id + " (" + b.status + ") · " + b.route));
      box.appendChild(el("p", "section-subtitle", b.passenger_name + " · " + b.seats + " seats · " + formatInr(b.amount_inr)));
      item.appendChild(box);
      list.appendChild(item);
    });
  }

  function refreshOperatorDashboard() {
    const greeting = document.getElementById("operator-greeting");
    const revEl = document.getElementById("kpi-revenue-value");
    const bookEl = document.getElementById("kpi-bookings-value");
    const depEl = document.getElementById("kpi-departures-value");
    const revMeta = document.getElementById("kpi-revenue-meta");
    const bookMeta = document.getElementById("kpi-bookings-meta");
    const depMeta = document.getElementById("kpi-departures-meta");
    const statusMsg = document.getElementById("operator-status-message");

    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;

    window.SeatDeskAPI.fetchTrips("", "", "")
      .then(function (res) {
        if (res.ok && res.data && Array.isArray(res.data.items)) {
          cachedTrips = res.data.items;
          renderFleetList(cachedTrips, !(user && user.role === "operator"));
        }
      })
      .catch(function () {});

    if (!token || !user || user.role !== "operator") {
      if (greeting) greeting.textContent = "Operations Desk · Demo Preview (Sign in as ops.manager@seatdesk.test for live metrics)";
      if (revEl) revEl.textContent = "Demo: INR 1,82,705";
      if (revMeta) revMeta.textContent = "Demo label · Sign in as operator for live ledger";
      if (bookEl) bookEl.textContent = "Demo: 110";
      if (bookMeta) bookMeta.textContent = "Demo label · 62 confirmed · 14 held";
      if (depEl) depEl.textContent = "Demo: 16";
      if (depMeta) depMeta.textContent = "Demo label · Busiest: Goa to Mumbai";
      cachedBookings = [];
      renderOperatorBookings();
      renderCustomers([]);
      renderActivityTimeline([]);
      return;
    }

    if (greeting) greeting.textContent = "Welcome back, " + user.full_name + " (Live Operator Session)";

    window.SeatDeskAPI.fetchOperatorSummary(token).then(function (res) {
      if (!res.ok) return;
      const s = res.data;
      const counts = s.bookings_by_status || {};
      const totalBookings = Object.values(counts).reduce(function (acc, n) { return acc + n; }, 0);
      if (revEl) revEl.textContent = formatInr(s.revenue_inr);
      if (revMeta) revMeta.textContent = "Live net ledger revenue (charges - refunds)";
      if (bookEl) bookEl.textContent = String(totalBookings);
      if (bookMeta) {
        bookMeta.textContent =
          (counts.confirmed || 0) + " confirmed · " + (counts.held || 0) + " held · " + (counts.cancelled || 0) + " cancelled";
      }
      if (depEl) depEl.textContent = String(counts.completed || 0);
      if (depMeta) depMeta.textContent = "Busiest: " + s.busiest_route + " (" + s.busiest_route_seats + " seats)";
    });

    window.SeatDeskAPI.fetchOperatorBookingsEnriched(token).then(function (res) {
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        cachedBookings = res.data.items;
        renderOperatorBookings();
        renderActivityTimeline(cachedBookings);
      }
    });

    window.SeatDeskAPI.fetchOperatorCustomers(token).then(function (res) {
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        renderCustomers(res.data.items);
      }
    });

    if (statusMsg) statusMsg.textContent = "Synced live operator data from SeatDesk API.";
  }

  function refreshConductorConsole() {
    const listEl = document.getElementById("conductor-manifest-list");
    const statusEl = document.getElementById("conductor-status-msg");
    if (!listEl) return;
    clearEl(listEl);

    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    if (!token || !user || (user.role !== "conductor" && user.role !== "operator")) {
      if (statusEl) {
        statusEl.textContent = "Sign in as conductor.one@seatdesk.test (or operator) to access live boarding controls.";
      }
      const demoCard = el("div", "conductor-card");
      demoCard.appendChild(el("span", "badge badge-demo", "Demo Preview Only"));
      demoCard.appendChild(el("h3", "", "Sample Manifest · Trip #22 Pune to Mumbai"));
      demoCard.appendChild(el("p", "", "Sign in with a conductor account to mark real passengers as boarded or completed."));
      listEl.appendChild(demoCard);
      return;
    }

    const opFilter = (document.getElementById("conductor-operator-filter") || {}).value || "";
    window.SeatDeskAPI.fetchConductorManifest(token)
      .then(function (res) {
        if (!res.ok) {
          if (statusEl) statusEl.textContent = (res.data && res.data.detail) || "Could not load manifest";
          return;
        }
        const items = (res.data.items || []).filter(function (row) {
          return !opFilter || row.operator === opFilter;
        });
        if (statusEl) statusEl.textContent = "Loaded " + items.length + " upcoming passenger bookings for boarding.";
        if (!items.length) {
          listEl.appendChild(el("p", "empty", "No matching bookings on upcoming trips."));
          return;
        }
        items.slice(0, 20).forEach(function (row) {
          const card = el("article", "conductor-card");
          const top = el("div", "section-header");
          const left = el("div");
          left.appendChild(el("h3", "", "#" + row.booking_id + " · " + row.passenger_name));
          left.appendChild(el("p", "section-subtitle", row.route + " · " + row.operator + " · " + row.departure_at));
          top.appendChild(left);
          top.appendChild(statusBadge(row.status));
          card.appendChild(top);

          card.appendChild(el("p", "", row.bus_type + " · " + row.seats + " seat(s) · " + formatInr(row.amount_inr)));

          const actions = el("div", "conductor-actions");
          const boardBtn = el("button", "btn btn-primary btn-lg", "Mark Boarded");
          boardBtn.type = "button";
          boardBtn.disabled = row.status !== "confirmed";
          boardBtn.setAttribute("data-cond-booking-id", String(row.booking_id));
          boardBtn.setAttribute("data-cond-next", "boarded");

          const compBtn = el("button", "btn btn-secondary btn-lg", "Mark Completed");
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
    clearEl(list);

    window.SeatDeskAPI.fetchRouteTimetable(routeSelect.value || 1, opA, opB)
      .then(function (res) {
        if (!res.ok) {
          list.appendChild(el("p", "section-subtitle", "Could not load timetable."));
          return;
        }
        res.data.forEach(function (item) {
          const row = el("div", "mini-item");
          row.appendChild(el("strong", "", "Trip #" + item.trip_id + " · " + item.operator));
          row.appendChild(el("span", "badge badge-confirmed", item.departure_at));
          list.appendChild(row);
        });
      })
      .catch(function () {
        list.appendChild(el("p", "section-subtitle", "Could not reach SeatDesk"));
      });
  }

  function initDashboard() {
    // Sidebar section focus scroll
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

    // List / Map view toggle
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

    // Release stale holds
    const releaseBtn = document.getElementById("release-stale-holds-btn");
    const opStatusMsg = document.getElementById("operator-status-message");
    if (releaseBtn) {
      releaseBtn.addEventListener("click", function () {
        const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
        if (!token) {
          if (opStatusMsg) opStatusMsg.textContent = "Please sign in as an Operator first.";
          return;
        }
        window.SeatDeskAPI.releaseStaleHolds(token).then(function (res) {
          if (res.ok) {
            if (opStatusMsg) {
              opStatusMsg.textContent =
                "Released " + res.data.released + " stale holds: [" + res.data.booking_ids.join(", ") + "]";
            }
            refreshOperatorDashboard();
          } else if (opStatusMsg) {
            opStatusMsg.textContent = (res.data && res.data.detail) || "Action failed";
          }
        });
      });
    }

    // Add Bus / Trip placeholder UI button
    const addBusBtn = document.getElementById("add-trip-placeholder-btn");
    if (addBusBtn) {
      addBusBtn.addEventListener("click", function () {
        if (opStatusMsg) {
          opStatusMsg.textContent =
            "Add Trip / Fleet creation is a UI preview entry point; deterministic seed corridors remain unchanged.";
        }
      });
    }

    // Booking table filter pills + search + pagination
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
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (bookingPage > 1) {
          bookingPage -= 1;
          renderOperatorBookings();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        bookingPage += 1;
        renderOperatorBookings();
      });
    }

    // Operator table status update delegation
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
            if (opStatusMsg) opStatusMsg.textContent = "Booking #" + bookingId + " moved to " + nextStatus;
            refreshOperatorDashboard();
          } else if (opStatusMsg) {
            opStatusMsg.textContent = (res.data && res.data.detail) || "Status update failed";
          }
        });
      });
    }

    // Conductor delegation
    const condList = document.getElementById("conductor-manifest-list");
    const condMsg = document.getElementById("conductor-status-msg");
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
            if (condMsg) condMsg.textContent = "Booking #" + bookingId + " marked " + nextStatus + ".";
            refreshConductorConsole();
          } else if (condMsg) {
            condMsg.textContent = (res.data && res.data.detail) || "Could not update boarding status.";
          }
        });
      });
    }

    const condFilter = document.getElementById("conductor-operator-filter");
    const condRefresh = document.getElementById("conductor-refresh-btn");
    if (condFilter) condFilter.addEventListener("change", refreshConductorConsole);
    if (condRefresh) condRefresh.addEventListener("click", refreshConductorConsole);

    // Combined Timetable loader
    const timetableBtn = document.getElementById("load-timetable-btn");
    if (timetableBtn) timetableBtn.addEventListener("click", loadTimetable);
    window.SeatDeskAPI.fetchRoutes()
      .then(function (routes) {
        const select = document.getElementById("timetable-route-select");
        if (select && Array.isArray(routes)) {
          clearEl(select);
          routes.forEach(function (r) {
            const opt = el("option", "", r.origin + " to " + r.destination + " (" + r.distance_km + " km)");
            opt.value = String(r.id);
            select.appendChild(opt);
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
