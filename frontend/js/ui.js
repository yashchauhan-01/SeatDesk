/* Shared DOM, Toast, Confirmation Dialog, Formatting, and SVG QR Utilities */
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
    const n = Number(amount || 0);
    return "INR " + n.toLocaleString("en-IN");
  }

  function extractErrorMsg(data, fallback) {
    if (!data) return fallback || "Request failed";
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      if (first && typeof first.msg === "string") {
        return first.msg.replace(/^Value error,\s*/i, "");
      }
    }
    if (typeof data.message === "string" && data.message.trim()) {
      return data.message;
    }
    return fallback || "Request failed";
  }

  function toast(message, variant) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const item = el("div", "toast-item" + (variant ? " is-" + variant : ""));
    item.setAttribute("role", "status");
    const txt = el("span", "", message);
    const closeBtn = el("button", "btn btn-ghost btn-sm", "Dismiss");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", function () {
      if (item.parentNode) item.parentNode.removeChild(item);
    });
    item.appendChild(txt);
    item.appendChild(closeBtn);
    container.appendChild(item);

    window.setTimeout(function () {
      if (item.parentNode) item.parentNode.removeChild(item);
    }, 4500);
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

      titleEl.textContent = title || "Confirm Action";
      bodyEl.textContent = bodyText || "";
      okBtn.textContent = confirmLabel || "Confirm";
      backdrop.classList.remove("hidden");

      function cleanup(result) {
        backdrop.classList.add("hidden");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        backdrop.removeEventListener("click", onBackdrop);
        resolve(result);
      }

      function onOk() {
        cleanup(true);
      }
      function onCancel() {
        cleanup(false);
      }
      function onBackdrop(evt) {
        if (evt.target === backdrop) cleanup(false);
      }

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      backdrop.addEventListener("click", onBackdrop);
    });
  }

  function badge(statusText, variant) {
    const cls = variant || String(statusText || "").toLowerCase();
    return el("span", "badge badge-" + cls, statusText);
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
    svg.setAttribute("aria-label", "Visual QR pattern for boarding pass token");

    const str = String(tokenText || "SEATDESK");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    function addRect(x, y, w, h) {
      const rect = document.createElementNS(ns, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(w));
      rect.setAttribute("height", String(h));
      rect.setAttribute("fill", "#0f172a");
      svg.appendChild(rect);
    }

    // Corner finder patterns
    [[0, 0], [size - 3, 0], [0, size - 3]].forEach(function (corner) {
      addRect(corner[0], corner[1], 3, 3);
    });

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const inFinder =
          (r < 4 && c < 4) ||
          (r < 4 && c >= size - 4) ||
          (r >= size - 4 && c < 4);
        if (inFinder) continue;
        const bit = ((hash >>> ((r * 7 + c * 3) % 24)) ^ (r * 13 + c * 17)) & 1;
        if (bit) addRect(c, r, 1, 1);
      }
    }
    container.appendChild(svg);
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
  };
})(window);
