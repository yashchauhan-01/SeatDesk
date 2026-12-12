/* 5-Step Seat Selection, Group Checkout, Mock Payment & Boarding Pass Flow */
(function (window) {
  const UI = window.SeatDeskUI;

  let flow = {
    step: 1,
    tripId: null,
    details: null,
    seatMap: null,
    activeDeck: "lower",
    selectedCodes: [],
    quote: null,
    passengers: [],
    boardingPoint: "",
    droppingPoint: "",
    heldBooking: null,
    onFlowComplete: null,
  };

  function setStep(stepNumber) {
    flow.step = stepNumber;
    const stepNodes = document.querySelectorAll(".step-node[data-checkout-step]");
    for (let i = 0; i < stepNodes.length; i += 1) {
      const s = Number(stepNodes[i].getAttribute("data-checkout-step"));
      stepNodes[i].classList.toggle("is-active", s === stepNumber);
      stepNodes[i].classList.toggle("is-done", s < stepNumber);
    }

    const panels = document.querySelectorAll("[data-step-panel]");
    for (let j = 0; j < panels.length; j += 1) {
      const pNum = Number(panels[j].getAttribute("data-step-panel"));
      panels[j].classList.toggle("hidden", pNum !== stepNumber);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderFareRows(container, breakdown) {
    UI.clearEl(container);
    if (!breakdown) {
      container.appendChild(UI.el("p", "muted", "Select 1 to 6 seats to calculate transparent fare."));
      return;
    }

    const items = [
      ["Base corridor fare", UI.formatInr(breakdown.base_fare_inr)],
      ["Seat selection fee", UI.formatInr(breakdown.seat_premium_inr)],
      ["5% GST (included)", UI.formatInr(breakdown.tax_inr)],
      ["Platform fee", UI.formatInr(breakdown.platform_fee_inr)],
      ["Discount", "-" + UI.formatInr(breakdown.discount_inr)],
    ];

    items.forEach(function (pair) {
      const row = UI.el("div", "fare-row");
      row.appendChild(UI.el("span", "muted", pair[0]));
      row.appendChild(UI.el("span", "", pair[1]));
      container.appendChild(row);
    });

    const total = UI.el("div", "fare-row fare-total");
    total.appendChild(UI.el("span", "", "Total Payable"));
    total.appendChild(UI.el("span", "", UI.formatInr(breakdown.total_payable_inr)));
    container.appendChild(total);
  }

  function renderDeckSeatMap() {
    const deckTabs = document.getElementById("checkout-deck-tabs");
    const grid = document.getElementById("checkout-seat-grid");
    const layoutNote = document.getElementById("checkout-layout-note");
    if (!grid || !flow.seatMap) return;

    const mapData = flow.seatMap;
    if (layoutNote) layoutNote.textContent = mapData.layout_note;

    const hasUpper = mapData.seats.some(function (s) { return s.deck === "upper"; });
    if (deckTabs) {
      UI.clearEl(deckTabs);
      if (hasUpper) {
        ["lower", "upper"].forEach(function (deck) {
          const btn = UI.el("button", "tab-btn" + (flow.activeDeck === deck ? " active" : ""), deck === "lower" ? "Lower Deck" : "Upper Deck");
          btn.type = "button";
          btn.addEventListener("click", function () {
            flow.activeDeck = deck;
            renderDeckSeatMap();
          });
          deckTabs.appendChild(btn);
        });
      }
    }

    UI.clearEl(grid);
    const visibleSeats = hasUpper
      ? mapData.seats.filter(function (s) { return s.deck === flow.activeDeck; })
      : mapData.seats;

    const byRow = {};
    visibleSeats.forEach(function (s) {
      if (!byRow[s.row]) byRow[s.row] = [];
      byRow[s.row].push(s);
    });

    Object.keys(byRow).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (rk) {
      const rowSeats = byRow[rk];
      const rowEl = UI.el("div", hasUpper ? "seat-row-12" : "seat-row-22");
      rowSeats.forEach(function (seat, idx) {
        if ((hasUpper && idx === 1) || (!hasUpper && idx === 2)) {
          rowEl.appendChild(UI.el("span", "", ""));
        }

        const selected = flow.selectedCodes.indexOf(seat.seat_code) !== -1;
        let cls = "seat-cell";
        if (seat.premium_inr > 0) cls += " is-premium";
        if (selected) cls += " is-selected";

        const btn = UI.el("button", cls);
        btn.type = "button";
        btn.disabled = !seat.available;
        btn.title = seat.seat_code + " (" + seat.seat_type + ", " + seat.zone + (seat.premium_inr ? ", +INR " + seat.premium_inr : "") + ")";
        btn.appendChild(UI.el("span", "", seat.seat_code));
        btn.appendChild(UI.el("span", "seat-sub", seat.available ? (seat.premium_inr ? "+" + seat.premium_inr : "Avail") : "Taken"));

        btn.addEventListener("click", function () {
          const pos = flow.selectedCodes.indexOf(seat.seat_code);
          if (pos !== -1) {
            flow.selectedCodes.splice(pos, 1);
          } else {
            if (flow.selectedCodes.length >= 6) {
              UI.toast("Maximum 6 seats per booking.", "warning");
              return;
            }
            flow.selectedCodes.push(seat.seat_code);
          }
          renderDeckSeatMap();
          refreshStickySummary();
        });

        rowEl.appendChild(btn);
      });
      grid.appendChild(rowEl);
    });
  }

  function refreshStickySummary() {
    const seatsText = document.getElementById("checkout-selected-seats");
    const totalEl = document.getElementById("checkout-sticky-total");
    const mobileTotal = document.getElementById("mobile-sticky-total");
    const nextBtn = document.getElementById("step1-next-btn");
    const mobileNext = document.getElementById("mobile-step1-next-btn");
    const count = flow.selectedCodes.length;

    if (seatsText) {
      seatsText.textContent = count ? flow.selectedCodes.join(", ") + " (" + count + "/6)" : "None selected";
    }
    if (nextBtn) nextBtn.disabled = count === 0;
    if (mobileNext) mobileNext.disabled = count === 0;

    if (count === 0) {
      flow.quote = null;
      if (totalEl) totalEl.textContent = UI.formatInr(0);
      if (mobileTotal) mobileTotal.textContent = UI.formatInr(0);
      return;
    }

    window.SeatDeskAPI.quoteBooking(flow.tripId, count, flow.selectedCodes).then(function (res) {
      if (res.ok && res.data && res.data.fare_breakdown) {
        flow.quote = res.data.fare_breakdown;
        const amt = UI.formatInr(flow.quote.total_payable_inr);
        if (totalEl) totalEl.textContent = amt;
        if (mobileTotal) mobileTotal.textContent = amt;
      }
    });
  }

  function renderStep2Passengers() {
    const host = document.getElementById("step2-passenger-fields");
    if (!host) return;
    UI.clearEl(host);
    const user = window.SeatDeskAuth ? window.SeatDeskAuth.getUser() : null;

    flow.selectedCodes.forEach(function (code, idx) {
      const box = UI.el("div", "card");
      const title = UI.el("h4", "", "Passenger " + (idx + 1) + " · Seat " + code);
      box.appendChild(title);

      const grid = UI.el("div", "grid-2");
      const nameWrap = UI.el("div", "field");
      const nameLbl = UI.el("label", "", "Full Name");
      const nameInp = UI.el("input", "input");
      nameInp.type = "text";
      nameInp.required = true;
      nameInp.setAttribute("data-step2-name", code);
      nameInp.value = (flow.passengers[idx] && flow.passengers[idx].full_name) || (idx === 0 && user ? user.full_name : "Traveller " + (idx + 1));
      nameWrap.appendChild(nameLbl);
      nameWrap.appendChild(nameInp);

      const ageWrap = UI.el("div", "field");
      const ageLbl = UI.el("label", "", "Age (5-110)");
      const ageInp = UI.el("input", "input");
      ageInp.type = "number";
      ageInp.min = "5";
      ageInp.max = "110";
      ageInp.required = true;
      ageInp.setAttribute("data-step2-age", code);
      ageInp.value = (flow.passengers[idx] && flow.passengers[idx].age) || "28";
      ageWrap.appendChild(ageLbl);
      ageWrap.appendChild(ageInp);

      grid.appendChild(nameWrap);
      grid.appendChild(ageWrap);
      box.appendChild(grid);
      host.appendChild(box);
    });
  }

  function renderStep3Review() {
    const summaryEl = document.getElementById("step3-itinerary");
    const fareEl = document.getElementById("step3-fare-breakdown");
    const policyEl = document.getElementById("step3-policy-text");
    const d = flow.details;
    if (summaryEl && d) {
      UI.clearEl(summaryEl);
      summaryEl.appendChild(UI.el("h4", "", d.trip.origin + " to " + d.trip.destination + " · " + d.trip.operator));
      summaryEl.appendChild(UI.el("p", "muted", d.trip.bus_type + " · Departure " + d.trip.departure_at));
      summaryEl.appendChild(UI.el("p", "muted", "Seats: " + flow.selectedCodes.join(", ")));
      summaryEl.appendChild(UI.el("p", "muted", "Boarding: " + flow.boardingPoint + " · Drop: " + flow.droppingPoint));
    }
    if (fareEl) renderFareRows(fareEl, flow.quote);
    if (policyEl && d) policyEl.textContent = d.cancellation_policy;
  }

  function proceedFromReviewToPayment() {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    if (!token) {
      UI.toast("Please sign in to complete your booking.", "warning");
      if (window.SeatDeskAuth) {
        window.SeatDeskAuth.openModal("login", function (signedInUser) {
          if (signedInUser && signedInUser.role !== "passenger") {
            UI.toast("Only passenger accounts can create bookings.", "error");
            return;
          }
          proceedFromReviewToPayment();
        });
      }
      return;
    }

    window.SeatDeskAPI.createBooking(flow.tripId, flow.selectedCodes.length, token, {
      seat_codes: flow.selectedCodes,
      boarding_point: flow.boardingPoint,
      dropping_point: flow.droppingPoint,
      passengers: flow.passengers,
    })
      .then(function (res) {
        if (!res.ok) {
          UI.toast(UI.extractErrorMsg(res.data, "Could not hold selected seats."), "error");
          return;
        }
        flow.heldBooking = res.data;
        prepareStep4Payment();
        setStep(4);
        if (flow.onFlowComplete) flow.onFlowComplete();
      })
      .catch(function () {
        UI.toast("Could not reach SeatDesk API.", "error");
      });
  }

  function prepareStep4Payment() {
    const infoEl = document.getElementById("step4-booking-summary");
    const statusEl = document.getElementById("step4-payment-status");
    if (infoEl && flow.heldBooking) {
      infoEl.textContent =
        "Booking #" + flow.heldBooking.id + " · Amount Payable: " + UI.formatInr(flow.heldBooking.amount_inr);
    }
    if (statusEl) {
      statusEl.textContent = "Simulated payment mode — no real funds are charged.";
      statusEl.className = "status-msg";
    }
  }

  function executeStep4Payment(simulateOutcome) {
    const token = window.SeatDeskAuth ? window.SeatDeskAuth.getToken() : null;
    const statusEl = document.getElementById("step4-payment-status");
    const methodEl = document.getElementById("step4-payment-method");
    if (!token || !flow.heldBooking) return;

    const method = methodEl ? methodEl.value : "upi_mock";
    window.SeatDeskAPI.initiatePayment(flow.heldBooking.id, method, token)
      .then(function (initRes) {
        if (!initRes.ok) {
          const msg = UI.extractErrorMsg(initRes.data, "Payment initiation failed");
          if (statusEl) { statusEl.textContent = msg; statusEl.className = "status-msg is-error"; }
          return null;
        }
        return window.SeatDeskAPI.confirmPayment(
          initRes.data.id,
          simulateOutcome,
          simulateOutcome === "failure" ? "Simulated payment failure test" : null,
          token
        );
      })
      .then(function (confRes) {
        if (!confRes) return;
        if (!confRes.ok) {
          const err = UI.extractErrorMsg(confRes.data, "Payment failed");
          if (statusEl) { statusEl.textContent = err; statusEl.className = "status-msg is-error"; }
          return;
        }
        const tx = confRes.data.transaction;
        if (tx.status === "succeeded") {
          UI.toast("Payment confirmed! Issuing digital boarding pass.", "success");
          if (flow.onFlowComplete) flow.onFlowComplete();
          renderStep5Confirmation(flow.heldBooking.id, token);
          setStep(5);
        } else {
          if (statusEl) {
            statusEl.textContent = "Simulated failure: " + (tx.failure_reason || "Declined") + ". Your booking remains Held so you can retry.";
            statusEl.className = "status-msg is-error";
          }
          if (flow.onFlowComplete) flow.onFlowComplete();
        }
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = "Network error reaching payment service.";
          statusEl.className = "status-msg is-error";
        }
      });
  }

  function renderStep5Confirmation(bookingId, token) {
    const host = document.getElementById("step5-pass-preview");
    if (!host) return;
    UI.clearEl(host);
    window.SeatDeskAPI.fetchBoardingPass(bookingId, token).then(function (res) {
      if (!res.ok) return;
      renderPassCardInto(host, res.data);
    });
  }

  function renderPassCardInto(host, bp) {
    UI.clearEl(host);
    const card = UI.el("div", "pass-card");
    const info = UI.el("div", "section-stack");
    info.appendChild(UI.el("h3", "", bp.route + " · " + bp.operator));
    info.appendChild(UI.el("p", "muted", "Booking #" + bp.booking_id + " · " + bp.passenger_name));
    info.appendChild(UI.el("p", "muted", "Departure: " + bp.departure_at + " · " + bp.bus_type));
    info.appendChild(UI.el("p", "", "Seats: " + (bp.seat_codes || []).join(", ")));
    info.appendChild(UI.el("p", "muted", bp.boarding_point + " -> " + bp.dropping_point));

    const tokenPill = UI.el("code", "mono", bp.boarding_token);
    const copyBtn = UI.el("button", "btn btn-secondary btn-sm", "Copy Token");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(bp.boarding_token).catch(function () {});
      }
      UI.toast("Copied token: " + bp.boarding_token, "success");
    });

    const row = UI.el("div", "row-actions");
    row.appendChild(tokenPill);
    row.appendChild(copyBtn);
    info.appendChild(row);

    const qr = UI.el("div", "seat-qr-box");
    UI.renderSvgQr(qr, bp.boarding_token);
    card.appendChild(info);
    card.appendChild(qr);
    host.appendChild(card);
  }

  function startCheckout(tripId, onComplete) {
    flow = {
      step: 1,
      tripId: Number(tripId),
      details: null,
      seatMap: null,
      activeDeck: "lower",
      selectedCodes: [],
      quote: null,
      passengers: [],
      boardingPoint: "",
      droppingPoint: "",
      heldBooking: null,
      onFlowComplete: onComplete || null,
    };

    if (window.SeatDeskNav) window.SeatDeskNav.switchPassengerPage("checkout");
    setStep(1);

    const headEl = document.getElementById("checkout-trip-title");
    const subEl = document.getElementById("checkout-trip-sub");
    const metaEl = document.getElementById("checkout-trip-meta");
    if (headEl) headEl.textContent = "Loading coach layout...";
    if (subEl) subEl.textContent = "";
    UI.clearEl(metaEl);

    Promise.all([
      window.SeatDeskAPI.fetchTripDetails(flow.tripId),
      window.SeatDeskAPI.fetchTripSeats(flow.tripId),
    ])
      .then(function (results) {
        const dRes = results[0];
        const sRes = results[1];
        if (!dRes.ok || !sRes.ok) {
          UI.toast("Could not load trip details.", "error");
          if (window.SeatDeskNav) window.SeatDeskNav.switchPassengerPage("search");
          return;
        }
        flow.details = dRes.data;
        flow.seatMap = sRes.data;
        const d = dRes.data;

        if (headEl) headEl.textContent = d.trip.origin + " to " + d.trip.destination + " · " + d.trip.operator;
        if (subEl) subEl.textContent = d.trip.bus_type + " · Departs " + d.trip.departure_at + " · Arrival ~" + d.estimated_arrival_at;

        if (metaEl && d.active_disruptions && d.active_disruptions.length) {
          d.active_disruptions.forEach(function (dis) {
            metaEl.appendChild(UI.badge(dis.title, "warning"));
          });
        }

        const bpSel = document.getElementById("checkout-boarding-select");
        const dpSel = document.getElementById("checkout-dropping-select");
        if (bpSel) {
          UI.clearEl(bpSel);
          (d.boarding_points || []).forEach(function (pt) {
            const opt = UI.el("option", "", pt);
            opt.value = pt;
            bpSel.appendChild(opt);
          });
          flow.boardingPoint = bpSel.value;
        }
        if (dpSel) {
          UI.clearEl(dpSel);
          (d.dropping_points || []).forEach(function (pt) {
            const opt = UI.el("option", "", pt);
            opt.value = pt;
            dpSel.appendChild(opt);
          });
          flow.droppingPoint = dpSel.value;
        }

        renderDeckSeatMap();
        refreshStickySummary();
      })
      .catch(function () {
        UI.toast("Could not reach SeatDesk API.", "error");
      });
  }

  function startPaymentForExistingBooking(bookingRow, onComplete) {
    flow.heldBooking = { id: bookingRow.id, amount_inr: bookingRow.amount_inr };
    flow.onFlowComplete = onComplete || null;
    if (window.SeatDeskNav) window.SeatDeskNav.switchPassengerPage("checkout");
    prepareStep4Payment();
    setStep(4);
  }

  function initCheckout() {
    const backSearch = document.getElementById("checkout-back-search");
    if (backSearch) {
      backSearch.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchPassengerPage("search");
      });
    }

    function goStep2() {
      if (!flow.selectedCodes.length) return;
      const bpSel = document.getElementById("checkout-boarding-select");
      const dpSel = document.getElementById("checkout-dropping-select");
      flow.boardingPoint = bpSel ? bpSel.value : "";
      flow.droppingPoint = dpSel ? dpSel.value : "";
      renderStep2Passengers();
      setStep(2);
    }

    const s1Next = document.getElementById("step1-next-btn");
    const m1Next = document.getElementById("mobile-step1-next-btn");
    if (s1Next) s1Next.addEventListener("click", goStep2);
    if (m1Next) m1Next.addEventListener("click", goStep2);

    const s2Back = document.getElementById("step2-back-btn");
    const s2Form = document.getElementById("step2-passenger-form");
    if (s2Back) s2Back.addEventListener("click", function () { setStep(1); });
    if (s2Form) {
      s2Form.addEventListener("submit", function (evt) {
        evt.preventDefault();
        flow.passengers = flow.selectedCodes.map(function (code) {
          const nEl = document.querySelector('[data-step2-name="' + code + '"]');
          const aEl = document.querySelector('[data-step2-age="' + code + '"]');
          return {
            full_name: (nEl && nEl.value.trim()) || "Traveller",
            age: Number((aEl && aEl.value) || 28),
            seat_code: code,
          };
        });
        renderStep3Review();
        setStep(3);
      });
    }

    const s3Back = document.getElementById("step3-back-btn");
    const s3Next = document.getElementById("step3-confirm-hold-btn");
    if (s3Back) s3Back.addEventListener("click", function () { setStep(2); });
    if (s3Next) s3Next.addEventListener("click", proceedFromReviewToPayment);

    const s4Success = document.getElementById("step4-pay-success-btn");
    const s4Fail = document.getElementById("step4-pay-fail-btn");
    if (s4Success) s4Success.addEventListener("click", function () { executeStep4Payment("success"); });
    if (s4Fail) s4Fail.addEventListener("click", function () { executeStep4Payment("failure"); });

    const s5Bookings = document.getElementById("step5-view-bookings-btn");
    if (s5Bookings) {
      s5Bookings.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchPassengerPage("bookings");
      });
    }
  }

  window.SeatDeskSeatMap = {
    init: initCheckout,
    startCheckout: startCheckout,
    startPaymentForExistingBooking: startPaymentForExistingBooking,
    renderPassCardInto: renderPassCardInto,
    renderFareRows: renderFareRows,
  };
})(window);
