/* Shared UI Utilities: DOM Builders, Toasts, Confirm Dialog, SVG QR, Error Formatting, Scroll Observer */
(function (window) {
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearEl(node) {
    if (!node) return;
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function formatInr(amount) {
    return "INR " + Number(amount || 0).toLocaleString("en-IN");
  }

  function extractErrorMsg(data, fallback) {
    if (!data) return fallback || "Something went wrong";
    if (typeof data.detail === "string" && data.detail.trim()) return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      if (first && typeof first.msg === "string") {
        return first.msg.replace(/^Value error,\s*/i, "");
      }
    }
    if (typeof data.message === "string" && data.message.trim()) return data.message;
    return fallback || "Request failed";
  }

  function toast(message, variant) {
    const stack = document.getElementById("toast-container");
    if (!stack) return;
    while (stack.children.length >= 2) {
      stack.removeChild(stack.firstChild);
    }
    const item = el("div", "toast" + (variant ? " is-" + variant : ""));
    item.setAttribute("role", "status");
    item.appendChild(el("span", "", message));
    const close = el("button", "btn btn-text btn-sm", "Dismiss");
    close.type = "button";
    close.addEventListener("click", function () {
      if (item.parentNode) item.parentNode.removeChild(item);
    });
    item.appendChild(close);
    stack.appendChild(item);
    window.setTimeout(function () {
      if (item.parentNode) item.parentNode.removeChild(item);
    }, 4200);
  }

  function confirmDialog(title, bodyText, confirmLabel) {
    return new Promise(function (resolve) {
      const backdrop = document.getElementById("confirm-modal");
      const titleEl = document.getElementById("confirm-modal-title");
      const bodyEl = document.getElementById("confirm-modal-body");
      const okBtn = document.getElementById("confirm-modal-ok");
      const cancelBtn = document.getElementById("confirm-modal-cancel");

      if (!backdrop || !titleEl || !bodyEl || !okBtn || !cancelBtn) {
        resolve(window.confirm(bodyText || title));
        return;
      }

      titleEl.textContent = title || "Confirm";
      bodyEl.textContent = bodyText || "";
      okBtn.textContent = confirmLabel || "Confirm";
      backdrop.classList.remove("hidden");

      function finish(result) {
        backdrop.classList.add("hidden");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        backdrop.removeEventListener("click", onOutside);
        resolve(result);
      }

      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onOutside(e) { if (e.target === backdrop) finish(false); }

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      backdrop.addEventListener("click", onOutside);
    });
  }

  function badge(statusText, variant) {
    const key = variant || String(statusText || "").toLowerCase();
    return el("span", "badge badge-" + key, statusText);
  }

  function renderSvgQr(container, tokenText) {
    clearEl(container);
    const ns = "http://www.w3.org/2000/svg";
    const size = 15;
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    svg.setAttribute("width", "124");
    svg.setAttribute("height", "124");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Digital boarding pass QR code");

    const str = String(tokenText || "SEATDESK");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    function drawSq(x, y, w, h) {
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", String(x));
      r.setAttribute("y", String(y));
      r.setAttribute("width", String(w));
      r.setAttribute("height", String(h));
      r.setAttribute("fill", "#0F172A");
      svg.appendChild(r);
    }

    [[0, 0], [size - 3, 0], [0, size - 3]].forEach(function (c) {
      drawSq(c[0], c[1], 3, 3);
    });

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const finder = (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
        if (finder) continue;
        const bit = ((hash >>> ((r * 7 + c * 3) % 24)) ^ (r * 13 + c * 17)) & 1;
        if (bit) drawSq(c, r, 1, 1);
      }
    }
    container.appendChild(svg);
  }

  function initScrollReveals() {
    const items = document.querySelectorAll(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      for (let i = 0; i < items.length; i += 1) items[i].classList.add("is-visible");
      return;
    }
    const obs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    for (let i = 0; i < items.length; i += 1) obs.observe(items[i]);
  }

  window.SeatDeskUI = {
    el: el,
    clearEl: clearEl,
    formatInr: formatInr,
    extractErrorMsg: extractErrorMsg,
    toast: toast,
    confirmDialog: confirmDialog,
    badge: badge,
    renderSvgQr: renderSvgQr,
    initScrollReveals: initScrollReveals,
  };
})(window);
