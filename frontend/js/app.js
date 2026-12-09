/* Main SeatDesk Passenger App Logic (D1-D3, F1-F10, AI Search, Advisories, My Bookings) */
(function (window) {
  function setMessage(text, variant) {
    const msgEl = document.getElementById("message");
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.classList.remove("is-error", "is-success");
    if (variant === "error") msgEl.classList.add("is-error");
    if (variant === "success") msgEl.classList.add("is-success");
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderTrips(items) {
    const tripList = document.getElementById("trip-list");
    if (!tripList) return;
    clearChildren(tripList);

    if (!items || !items.length) {
      tripList.appendChild(createEl("p", "empty", "No trips found"));
      return;
    }

    items.forEach(function (trip) {
      const card = createEl("article", "trip-card");
      card.appendChild(createEl("h3", "", trip.origin + " to " + trip.destination));
      card.appendChild(createEl("p", "", trip.operator + " - " + trip.bus_type));
      card.appendChild(createEl("p", "", trip.departure_at));
      card.appendChild(createEl("p", "", "INR " + trip.fare_inr));
      card.appendChild(createEl("p", "", trip.seats_left + " seats left"));

      const btn = createEl("button", "book-btn", "Book 1 Seat");
      btn.type = "button";
      btn.setAttribute("data-trip-id", String(trip.id));
      card.appendChild(btn);

      tripList.appendChild(card);
    });
  }

  function readSearchInputs() {
    const origin = (document.getElementById("origin").value || "").trim();
    const destination = (document.getElementById("destination").value || "").trim();
    const maxFare = (document.getElementById("max-fare").value || "").trim();
    return { origin: origin, destination: destination, maxFare: maxFare };
  }

  function isPositiveWholeNumber(val) {
    return /^[1-9]\d*$/.test(val);
  }

  function loadTrips(preserveMessage) {
    const inputs = readSearchInputs();
    if (inputs.maxFare !== "" && !isPositiveWholeNumber(inputs.maxFare)) {
      setMessage("Max fare must be a positive whole number", "error");
      return;
    }

    const url = window.SeatDeskAPI.buildTripsUrl(inputs.origin, inputs.destination, inputs.maxFare);
    fetch(url)
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        renderTrips(data.items || []);
        if (!preserveMessage) {
          setMessage(data.total + " trips found", "success");
        }
      })
      .catch(function () {
        if (!preserveMessage) {
          setMessage("Could not reach SeatDesk", "error");
        }
      });
  }

  function refreshMyBookings() {
    const container = document.getElementById("my-bookings-list");
    const note = document.getElementById("my-bookings-note");
    if (!container) return;
    clearChildren(container);

    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;

    if (!token || !user) {
      if (note) note.textContent = "Sign in as a passenger to view, pay, or cancel your bookings.";
      return;
    }
    if (user.role === "conductor") {
      if (note) note.textContent = "Signed in as conductor. Switch to Conductor Console above to manage boarding.";
      return;
    }

    window.SeatDeskAPI.fetchBookings(token, "", 1, 50)
      .then(function (res) {
        if (!res.ok) {
          if (note) note.textContent = (res.data && res.data.detail) || "Could not load bookings.";
          return;
        }
        const items = (res.data.items || []).slice().reverse();
        const visible = items.slice(0, 12);
        if (note) note.textContent = "Showing newest " + visible.length + " of " + res.data.total + " booking(s).";
        if (!visible.length) {
          container.appendChild(createEl("p", "section-subtitle", "No bookings found for this account."));
          return;
        }
        visible.forEach(function (b) {
          const row = createEl("div", "mini-item");
          const info = createEl("div");
          info.appendChild(createEl("strong", "", "Booking #" + b.id + " · Trip #" + b.trip_id));
          info.appendChild(
            createEl("p", "section-subtitle", b.seats + " seat(s) · INR " + b.amount_inr + " · " + b.created_at)
          );
          row.appendChild(info);

          const right = createEl("div", "search-actions");
          right.appendChild(createEl("span", "badge badge-" + b.status, b.status));

          if (b.status === "held") {
            const payBtn = createEl("button", "btn btn-primary", "Pay (Dummy)");
            payBtn.type = "button";
            payBtn.setAttribute("data-pay-booking-id", String(b.id));
            right.appendChild(payBtn);
          }
          if (b.status === "held" || b.status === "confirmed") {
            const cancelBtn = createEl("button", "btn btn-ghost", "Cancel");
            cancelBtn.type = "button";
            cancelBtn.setAttribute("data-cancel-booking-id", String(b.id));
            right.appendChild(cancelBtn);
          }

          row.appendChild(right);
          container.appendChild(row);
        });
      })
      .catch(function () {
        if (note) note.textContent = "Could not reach SeatDesk";
      });
  }

  function initAssistantForms() {
    const aiForm = document.getElementById("ai-search-form");
    const aiOut = document.getElementById("ai-search-results");
    if (aiForm && aiOut) {
      aiForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const q = (document.getElementById("ai-query-input").value || "").trim();
        if (!q) return;
        clearChildren(aiOut);
        aiOut.appendChild(createEl("p", "section-subtitle", "Parsing trip request..."));

        window.SeatDeskAPI.aiTripSearch(q)
          .then(function (res) {
            clearChildren(aiOut);
            if (!res.ok) {
              aiOut.appendChild(
                createEl("p", "status-banner is-error", (res.data && res.data.detail) || "Could not understand trip query")
              );
              return;
            }
            const p = res.data.parsed || {};
            const summaryText =
              "Parsed filters: " +
              (p.origin || "Any") +
              " to " +
              (p.destination || "Any") +
              (p.max_fare_inr ? " · Max INR " + p.max_fare_inr : "") +
              (p.bus_type ? " · " + p.bus_type : "") +
              " (" +
              res.data.total +
              " total match(es))";
            aiOut.appendChild(createEl("p", "provider-note", summaryText));

            (res.data.trips || []).forEach(function (t) {
              const item = createEl("div", "mini-item");
              const txt = createEl(
                "span",
                "",
                "#" + t.id + " · " + t.origin + " to " + t.destination + " · " + t.bus_type + " · INR " + t.fare_inr
              );
              const useBtn = createEl("button", "btn btn-secondary", "Show in Grid");
              useBtn.type = "button";
              useBtn.addEventListener("click", function () {
                document.getElementById("origin").value = p.origin || "";
                document.getElementById("destination").value = p.destination || "";
                document.getElementById("max-fare").value = p.max_fare_inr ? String(p.max_fare_inr) : "";
                loadTrips(false);
                document.getElementById("search-results-section").scrollIntoView({ behavior: "smooth" });
              });
              item.appendChild(txt);
              item.appendChild(useBtn);
              aiOut.appendChild(item);
            });
          })
          .catch(function () {
            clearChildren(aiOut);
            aiOut.appendChild(createEl("p", "status-banner is-error", "Could not reach SeatDesk"));
          });
      });
    }

    const advForm = document.getElementById("advisory-search-form");
    const advOut = document.getElementById("advisory-results");
    if (advForm && advOut) {
      advForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const q = (document.getElementById("advisory-query-input").value || "").trim();
        clearChildren(advOut);
        window.SeatDeskAPI.searchAdvisories(q, 3)
          .then(function (res) {
            if (!res.ok) {
              const detail = res.data && typeof res.data.detail === "string"
                ? res.data.detail
                : "Enter at least 3 characters to search advisories.";
              advOut.appendChild(createEl("p", "status-banner is-error", detail));
              return;
            }
            (res.data || []).forEach(function (adv) {
              const row = createEl("div", "mini-item");
              row.appendChild(createEl("strong", "", "#" + adv.id + " · " + adv.title));
              row.appendChild(createEl("span", "badge badge-confirmed", "Score " + adv.score.toFixed(4)));
              advOut.appendChild(row);
            });
          })
          .catch(function () {
            advOut.appendChild(createEl("p", "status-banner is-error", "Could not reach SeatDesk"));
          });
      });
    }
  }

  function initMyBookingsActions() {
    const container = document.getElementById("my-bookings-list");
    if (!container) return;
    container.addEventListener("click", function (event) {
      const target = event.target;
      if (!target) return;
      const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
      if (!token) return;

      const payId = target.getAttribute("data-pay-booking-id");
      if (payId) {
        window.SeatDeskAPI.payBooking(Number(payId), token)
          .then(function (res) {
            if (res.ok) {
              setMessage("Dummy payment confirmed for booking #" + res.data.id, "success");
              refreshMyBookings();
            } else {
              setMessage((res.data && res.data.detail) || "Payment failed", "error");
            }
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
          });
        return;
      }

      const cancelId = target.getAttribute("data-cancel-booking-id");
      if (cancelId) {
        window.SeatDeskAPI.cancelBooking(Number(cancelId), token)
          .then(function (res) {
            if (res.ok) {
              setMessage(
                "Cancelled booking #" + res.data.id + " · Refund INR " + res.data.refund_inr,
                "success"
              );
              loadTrips(true);
              refreshMyBookings();
            } else {
              setMessage((res.data && res.data.detail) || "Cancellation failed", "error");
            }
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
          });
      }
    });
  }

  function init() {
    if (window.SeatDeskTheme) window.SeatDeskTheme.init();
    if (window.SeatDeskLang) window.SeatDeskLang.init();
    if (window.SeatDeskNav) window.SeatDeskNav.init();
    if (window.SeatDeskDashboard) window.SeatDeskDashboard.init();
    if (window.SeatDeskAuth) {
      window.SeatDeskAuth.init(function () {
        refreshMyBookings();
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
        loadTrips(false);
      });
    }

    // Quick corridor preset buttons
    const chipBtns = document.querySelectorAll("[data-preset-origin]");
    for (let i = 0; i < chipBtns.length; i += 1) {
      chipBtns[i].addEventListener("click", function (event) {
        const elBtn = event.currentTarget;
        document.getElementById("origin").value = elBtn.getAttribute("data-preset-origin") || "";
        document.getElementById("destination").value = elBtn.getAttribute("data-preset-destination") || "";
        document.getElementById("max-fare").value = elBtn.getAttribute("data-preset-fare") || "";
        loadTrips(false);
        const resultsSec = document.getElementById("search-results-section");
        if (resultsSec) resultsSec.scrollIntoView({ behavior: "smooth" });
      });
    }

    // Exactly ONE delegated click listener on #trip-list
    const tripList = document.getElementById("trip-list");
    if (tripList) {
      tripList.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || !target.classList || !target.classList.contains("book-btn")) {
          return;
        }
        const tripId = Number(target.getAttribute("data-trip-id"));
        const token = localStorage.getItem("seatdesk_token");
        if (!token) {
          setMessage("Please log in first", "error");
          return;
        }

        window.SeatDeskAPI.createBooking(tripId, 1, token)
          .then(function (res) {
            if (res.status === 201 && res.data) {
              const msg = "Seat held: booking #" + res.data.id + ", INR " + res.data.amount_inr;
              setMessage(msg, "success");
              loadTrips(true);
              refreshMyBookings();
            } else if (res.data && typeof res.data.detail === "string") {
              setMessage(res.data.detail, "error");
            } else {
              setMessage("Booking failed", "error");
            }
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
          });
      });
    }

    initAssistantForms();
    initMyBookingsActions();
    const footerApiEl = document.getElementById("footer-api-url");
    if (footerApiEl && window.SeatDeskAPI) {
      footerApiEl.textContent = "API: " + window.SeatDeskAPI.API_BASE;
    }
    loadTrips(false);
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
