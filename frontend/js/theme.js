/* SeatDesk Theme Controller (Light / Dark) with persistent localStorage */
(function (window) {
  const THEME_KEY = "seatdesk_theme";

  function getCurrentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme) {
    const valid = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", valid);
    try {
      localStorage.setItem(THEME_KEY, valid);
    } catch (_err) {
      // Ignore storage failures in restricted contexts.
    }
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", valid === "dark" ? "true" : "false");
      btn.textContent = valid === "dark" ? "Light Mode" : "Dark Mode";
    }
  }

  function initTheme() {
    let saved = "light";
    try {
      saved = localStorage.getItem(THEME_KEY) || "light";
    } catch (_err) {
      saved = "light";
    }
    applyTheme(saved);
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.addEventListener("click", function () {
        applyTheme(getCurrentTheme() === "dark" ? "light" : "dark");
      });
    }
  }

  window.SeatDeskTheme = {
    init: initTheme,
    apply: applyTheme,
    get: getCurrentTheme,
  };
})(window);
