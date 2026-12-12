/* Interactive Bus Details, Seat Comfort Map, Fare Transparency, Mock Payment, and Boarding Pass */
(function (window) {
  const UI = window.SeatDeskUI;
  let modalState = {
    tripId: null,
    details: null,
    seatMap: null,
    activeDeck: "lower",
    selectedCodes: [],
    onBookingDone: null,
  };

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add("hidden");
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove("hidden");
  }

  function renderFareBreakdown(container, breakdown) {
    UI.clearEl(container);
    if (!breakdown) {
      container.appendChild(UI.el("p", "section-subtitle", "Select 1 to 6 seats to view itemized fare transparency."));
      return;
    }

    const lines = [
      ["Base Corridor Fare", UI.formatInr(breakdown.base_fare_inr)],
      ["Seat Comfort Selection", UI.formatInr(breakdown.seat_premium_inr)],
      ["5% GST (Included)", UI.formatInr(breakdown.tax_inr)],
      ["SeatDesk Platform Fee", UI.formatInr(breakdown.platform_fee_inr)],
      ["Promotional Discount", "-" + UI.formatInr(breakdown.discount_inr)],
    ];

    lines.forEach(function (pair) {
      const row = UI.el("div", "fare-line");
      row.appendChild(UI.el("span", "", pair[0]));
      row.appendChild(UI.el("strong", "", pair[1]));
      container.appendChild(row);
    });

    const total = UI.el("div", "fare-line fare-total");
    total.appendChild(UI.el("span", "", "Total Payable"));
    total.appendChild(UI.el("span", "", UI.formatInr(breakdown.total_payable_inr)));
    container.appendChild(total);

    if (breakdown.explanations && breakdown.explanations.seat_premium) {
      container.appendChild(UI.el("p", "provider-note", breakdown.explanations.seat_premium));
    }
  }

  function refreshQuote() {
    const fareContainer = document.getElementById("modal-fare-breakdown");
    const submitBtn = document.getElementById("seat-confirm-hold-btn");
    const selectedLabel = document.getElementById("seat-selected-summary");
    if (!modalState.tripId) return;

    const count = modalState.selectedCodes.length;
    if (selectedLabel) {
      selectedLabel.textContent = count
        ? "Selected (" + count + "/6): " + modalState.selectedCodes.join(", ")
        : "No seats selected yet (choose up to 6 seats)";
    }
    if (submitBtn) submitBtn.disabled = count === 0;

    renderPassengerInputs();

    if (count === 0) {
      if (modalState.details && modalState.details.trip) {
        renderFareBreakdown(fareContainer, null);
      }
      return;
    }

    window.SeatDeskAPI.quoteBooking(modalState.tripId, count, modalState.selectedCodes)
      .then(function (res) {
        if (res.ok && res.data && res.data.fare_breakdown) {
          renderFareBreakdown(fareContainer, res.data.fare_breakdown);
        }
      })
      .catch(function () {});
  }

  function renderPassengerInputs() {
    const host = document.getElementById("group-passenger-inputs");
    if (!host) return;
    UI.clearEl(host);
    if (!modalState.selectedCodes.length) return;

    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;
    host.appendChild(UI.el("h4", "", "Group Passenger Details"));

    modalState.selectedCodes.forEach(function (code, idx) {
      const row = UI.el("div", "inline-form");
      const nameInput = UI.el("input", "field-input");
      nameInput.type = "text";
      nameInput.placeholder = "Passenger for " + code;
      nameInput.setAttribute("data-pax-name", code);
      nameInput.value = idx === 0 && user ? user.full_name : "Passenger " + (idx + 1);

      const ageInput = UI.el("input", "field-input");
      ageInput.type = "number";
      ageInput.min = "5";
      ageInput.max = "110";
      ageInput.value = "28";
      ageInput.setAttribute("data-pax-age", code);

      row.appendChild(nameInput);
      row.appendChild(ageInput);
      host.appendChild(row);
    });
  }

  function renderSeatGrid() {
    const gridHost = document.getElementById("seat-map-grid");
    const deckBar = document.getElementById("seat-deck-tabs");
    const noteEl = document.getElementById("seat-layout-note");
    if (!gridHost || !modalState.seatMap) return;

    const mapData = modalState.seatMap;
    if (noteEl) noteEl.textContent = mapData.layout_note;

    const hasUpper = mapData.seats.some(function (s) {
      return s.deck === "upper";
    });

    if (deckBar) {
      UI.clearEl(deckBar);
      if (hasUpper) {
        ["lower", "upper"].forEach(function (deckName) {
          const btn = UI.el(
            "button",
            "btn btn-sm " + (modalState.activeDeck === deckName ? "btn-primary" : "btn-secondary"),
            deckName === "lower" ? "Lower Deck" : "Upper Deck"
          );
          btn.type = "button";
          btn.addEventListener("click", function () {
            modalState.activeDeck = deckName;
            renderSeatGrid();
          });
          deckBar.appendChild(btn);
        });
      }
    }

    UI.clearEl(gridHost);
    const filtered = hasUpper
      ? mapData.seats.filter(function (s) {
          return s.deck === modalState.activeDeck;
        })
      : mapData.seats;

    const rowsMap = {};
    filtered.forEach(function (s) {
      if (!rowsMap[s.row]) rowsMap[s.row] = [];
      rowsMap[s.row].push(s);
    });

    Object.keys(rowsMap)
      .sort(function (a, b) {
        return Number(a) - Number(b);
      })
      .forEach(function (rowKey) {
        const rowSeats = rowsMap[rowKey];
        const rowEl = UI.el("div", hasUpper ? "seat-row-sleeper" : "seat-row");

        rowSeats.forEach(function (seat, idx) {
          const isSleeperAisle = hasUpper && idx === 1;
          const isSeaterAisle = !hasUpper && idx === 2;
          if (isSleeperAisle || isSeaterAisle) {
            rowEl.appendChild(UI.el("span", "seat-aisle", "|"));
          }

          const isSelected = modalState.selectedCodes.indexOf(seat.seat_code) !== -1;
          let cls = "seat-btn";
          if (seat.premium_inr > 0) cls += " is-premium";
          if (isSelected) cls += " is-selected";

          const btn = UI.el("button", cls);
          btn.type = "button";
          btn.disabled = !seat.available;
          btn.title =
            seat.seat_code +
            " · " +
            seat.seat_type +
            " · " +
            seat.zone +
            (seat.extra_legroom ? " · Extra legroom" : "") +
            (seat.premium_inr ? " · +INR " + seat.premium_inr : "");

          btn.appendChild(UI.el("span", "", seat.seat_code));
          const subTxt = seat.available
            ? seat.premium_inr > 0
              ? "+" + seat.premium_inr
              : seat.seat_type === "window"
              ? "Win"
              : "Std"
            : "Booked";
          btn.appendChild(UI.el("span", "seat-sub", subTxt));

          btn.addEventListener("click", function () {
            const pos = modalState.selectedCodes.indexOf(seat.seat_code);
            if (pos !== -1) {
              modalState.selectedCodes.splice(pos, 1);
            } else {
              if (modalState.selectedCodes.length >= 6) {
                UI.toast("Group booking limit is 6 seats per reservation.", "warning");
                return;
              }
              modalState.selectedCodes.push(seat.seat_code);
            }
            renderSeatGrid();
            refreshQuote();
          });

          rowEl.appendChild(btn);
        });
        gridHost.appendChild(rowEl);
      });
  }

  function openTripDetailsModal(tripId, onBookingDone) {
    modalState = {
      tripId: Number(tripId),
      details: null,
      seatMap: null,
      activeDeck: "lower",
      selectedCodes: [],
      onBookingDone: onBookingDone || null,
    };

    const titleEl = document.getElementById("trip-modal-title");
    const subEl = document.getElementById("trip-modal-subtitle");
    const metaEl = document.getElementById("trip-modal-meta");
    const bpSelect = document.getElementById("modal-boarding-select");
    const dpSelect = document.getElementById("modal-dropping-select");

    if (titleEl) titleEl.textContent = "Loading Bus Details...";
    if (subEl) subEl.textContent = "Fetching live seat availability & corridor telemetry...";
    UI.clearEl(metaEl);
    openModal("trip-details-modal");

    Promise.all([
      window.SeatDeskAPI.fetchTripDetails(modalState.tripId),
      window.SeatDeskAPI.fetchTripSeats(modalState.tripId),
    ])
      .then(function (results) {
        const dRes = results[0];
        const sRes = results[1];
        if (!dRes.ok || !sRes.ok) {
          UI.toast("Could not load bus details.", "error");
          closeModal("trip-details-modal");
          return;
        }
        modalState.details = dRes.data;
        modalState.seatMap = sRes.data;
        const d = dRes.data;

        if (titleEl) {
          titleEl.textContent =
            d.trip.origin + " to " + d.trip.destination + " · " + d.trip.operator;
        }
        if (subEl) {
          subEl.textContent =
            d.trip.bus_type +
            " · Departs " +
            d.trip.departure_at +
            " · Est. Arrival " +
            d.estimated_arrival_at +
            " (" +
            Math.floor(d.estimated_duration_minutes / 60) +
            "h " +
            (d.estimated_duration_minutes % 60) +
            "m)";
        }

        if (metaEl) {
          UI.clearEl(metaEl);
          const relBadge = UI.el(
            "span",
            "badge badge-demo",
            "Fulfillment: " + d.reliability_pct + "% (Synthetic/DB metric)"
          );
          metaEl.appendChild(relBadge);

          const amRow = UI.el("div", "amenity-row");
          (d.amenities || []).forEach(function (am) {
            amRow.appendChild(UI.el("span", "amenity-tag", am));
          });
          metaEl.appendChild(amRow);

          if (d.active_disruptions && d.active_disruptions.length) {
            d.active_disruptions.forEach(function (dis) {
              const warn = UI.el("div", "disruption-banner is-" + dis.severity);
              warn.appendChild(UI.el("strong", "", dis.title));
              warn.appendChild(UI.el("p", "section-subtitle", dis.description));
              metaEl.appendChild(warn);
            });
          }

          metaEl.appendChild(UI.el("p", "provider-note", "Policy: " + d.cancellation_policy));
        }

        if (bpSelect) {
          UI.clearEl(bpSelect);
          (d.boarding_points || []).forEach(function (pt) {
            const opt = UI.el("option", "", pt);
            opt.value = pt;
            bpSelect.appendChild(opt);
          });
        }
        if (dpSelect) {
          UI.clearEl(dpSelect);
          (d.dropping_points || []).forEach(function (pt) {
            const opt = UI.el("option", "", pt);
            opt.value = pt;
            dpSelect.appendChild(opt);
          });
        }

        renderSeatGrid();
        refreshQuote();
      })
      .catch(function () {
        UI.toast("Could not reach SeatDesk API", "error");
        closeModal("trip-details-modal");
      });
  }

  function submitSelectedSeatsBooking() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    if (!token) {
      UI.toast("Please sign in as a passenger before reserving seats.", "error");
      return;
    }
    if (!modalState.selectedCodes.length || !modalState.tripId) return;

    const bpSelect = document.getElementById("modal-boarding-select");
    const dpSelect = document.getElementById("modal-dropping-select");
    const paxList = modalState.selectedCodes.map(function (code) {
      const nameEl = document.querySelector('[data-pax-name="' + code + '"]');
      const ageEl = document.querySelector('[data-pax-age="' + code + '"]');
      return {
        full_name: (nameEl && nameEl.value.trim()) || "Passenger",
        age: Number((ageEl && ageEl.value) || 28),
        seat_code: code,
      };
    });

    window.SeatDeskAPI.createBooking(modalState.tripId, modalState.selectedCodes.length, token, {
      seat_codes: modalState.selectedCodes,
      boarding_point: bpSelect ? bpSelect.value : null,
      dropping_point: dpSelect ? dpSelect.value : null,
      passengers: paxList,
    })
      .then(function (res) {
        if (!res.ok) {
          UI.toast(UI.extractErrorMsg(res.data, "Could not hold selected seats"), "error");
          return;
        }
        const booking = res.data;
        const routeLabel =
          modalState.details && modalState.details.trip
            ? modalState.details.trip.origin + " to " + modalState.details.trip.destination
            : "Trip #" + booking.trip_id;
        const doneCb = modalState.onBookingDone;
        closeModal("trip-details-modal");
        UI.toast("Held booking #" + booking.id + " cleanly! Complete mock payment next.", "success");
        if (doneCb) doneCb();
        openPaymentModal(booking.id, booking.amount_inr, routeLabel, doneCb);
      })
      .catch(function () {
        UI.toast("Could not reach SeatDesk API", "error");
      });
  }

  let activePaymentBookingId = null;
  let activePaymentCallback = null;

  function openPaymentModal(bookingId, amountInr, routeLabel, onDone) {
    activePaymentBookingId = Number(bookingId);
    activePaymentCallback = onDone || null;
    const summaryEl = document.getElementById("payment-modal-summary");
    const resultEl = document.getElementById("payment-modal-result");
    if (summaryEl) {
      summaryEl.textContent =
        "Booking #" + activePaymentBookingId + " (" + routeLabel + ") · Total Payable: " + UI.formatInr(amountInr);
    }
    if (resultEl) {
      resultEl.textContent = "Select a mock payment method and execute test payment.";
      resultEl.className = "provider-note";
    }
    openModal("payment-modal");
  }

  function executeMockPayment(simulateOutcome) {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const methodEl = document.getElementById("payment-method-select");
    const resultEl = document.getElementById("payment-modal-result");
    if (!token || !activePaymentBookingId) return;

    const method = methodEl ? methodEl.value : "upi_mock";
    window.SeatDeskAPI.initiatePayment(activePaymentBookingId, method, token)
      .then(function (initRes) {
        if (!initRes.ok) {
          const msg = UI.extractErrorMsg(initRes.data, "Payment initiation failed");
          if (resultEl) {
            resultEl.textContent = msg;
            resultEl.className = "provider-note is-error";
          }
          UI.toast(msg, "error");
          return null;
        }
        return window.SeatDeskAPI.confirmPayment(
          initRes.data.id,
          simulateOutcome,
          simulateOutcome === "failure" ? "Simulated gateway failure from UI" : null,
          token
        );
      })
      .then(function (confRes) {
        if (!confRes) return;
        if (!confRes.ok) {
          const err = UI.extractErrorMsg(confRes.data, "Payment confirmation error");
          if (resultEl) {
            resultEl.textContent = err;
            resultEl.className = "provider-note is-error";
          }
          return;
        }
        const tx = confRes.data.transaction;
        if (tx.status === "succeeded") {
          UI.toast("Mock payment succeeded (" + tx.reference_code + ")! Booking confirmed.", "success");
          closeModal("payment-modal");
          if (activePaymentCallback) activePaymentCallback();
        } else {
          if (resultEl) {
            resultEl.textContent =
              "Simulated Failure: " + (tx.failure_reason || "Declined") + ". Booking remains Held so you can retry safely.";
            resultEl.className = "provider-note is-error";
          }
          UI.toast("Simulated payment failed cleanly — booking remains held.", "warning");
          if (activePaymentCallback) activePaymentCallback();
        }
      })
      .catch(function () {
        UI.toast("Could not reach payment service", "error");
      });
  }

  function openBoardingPassModal(bookingId) {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    if (!token) return;

    window.SeatDeskAPI.fetchBoardingPass(bookingId, token)
      .then(function (res) {
        if (!res.ok) {
          UI.toast(UI.extractErrorMsg(res.data, "Could not load boarding pass"), "error");
          return;
        }
        const bp = res.data;
        const body = document.getElementById("boarding-pass-content");
        if (!body) return;
        UI.clearEl(body);

        const card = UI.el("div", "boarding-pass-card");
        const detailsCol = UI.el("div", "auth-form-stack");
        detailsCol.appendChild(UI.el("h3", "", bp.route + " · " + bp.operator));
        detailsCol.appendChild(UI.el("p", "", "Booking #" + bp.booking_id + " · Status: " + bp.status.toUpperCase()));
        detailsCol.appendChild(UI.el("p", "section-subtitle", "Passenger: " + bp.passenger_name + " (" + bp.passenger_email + ")"));
        detailsCol.appendChild(UI.el("p", "section-subtitle", "Departure: " + bp.departure_at + " · " + bp.bus_type));
        detailsCol.appendChild(UI.el("p", "section-subtitle", "Seats: " + (bp.seat_codes || []).join(", ") + " (" + bp.seats + " total)"));
        detailsCol.appendChild(UI.el("p", "section-subtitle", "Boarding: " + bp.boarding_point + " -> Drop: " + bp.dropping_point));
        detailsCol.appendChild(UI.el("div", "boarding-token-pill", bp.boarding_token));

        const copyBtn = UI.el("button", "btn btn-secondary btn-sm", "Copy Verification Token");
        copyBtn.type = "button";
        copyBtn.addEventListener("click", function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(bp.boarding_token).catch(function () {});
          }
          UI.toast("Copied boarding token: " + bp.boarding_token, "success");
        });
        detailsCol.appendChild(copyBtn);

        const qrCol = UI.el("div", "qr-frame");
        UI.renderSvgQr(qrCol, bp.boarding_token);

        card.appendChild(detailsCol);
        card.appendChild(qrCol);
        body.appendChild(card);
        body.appendChild(UI.el("p", "provider-note", bp.verification_note));

        openModal("boarding-pass-modal");
      })
      .catch(function () {
        UI.toast("Could not load digital boarding pass", "error");
      });
  }

  function initSeatMapModals() {
    const pairs = [
      ["trip-modal-close", "trip-details-modal"],
      ["payment-modal-close", "payment-modal"],
      ["boarding-pass-close", "boarding-pass-modal"],
    ];
    pairs.forEach(function (pair) {
      const btn = document.getElementById(pair[0]);
      if (btn) {
        btn.addEventListener("click", function () {
          closeModal(pair[1]);
        });
      }
    });

    const holdBtn = document.getElementById("seat-confirm-hold-btn");
    if (holdBtn) holdBtn.addEventListener("click", submitSelectedSeatsBooking);

    const paySuccessBtn = document.getElementById("payment-confirm-success-btn");
    const payFailBtn = document.getElementById("payment-confirm-fail-btn");
    if (paySuccessBtn) {
      paySuccessBtn.addEventListener("click", function () {
        executeMockPayment("success");
      });
    }
    if (payFailBtn) {
      payFailBtn.addEventListener("click", function () {
        executeMockPayment("failure");
      });
    }
  }

  window.SeatDeskSeatMap = {
    init: initSeatMapModals,
    openTripDetailsModal: openTripDetailsModal,
    openPaymentModal: openPaymentModal,
    openBoardingPassModal: openBoardingPassModal,
  };
})(window);
