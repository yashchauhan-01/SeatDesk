/* Multi-Trigger Light / Dark Theme Switcher with localStorage Persistence */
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
    } catch (_err) {}

    const btns = document.querySelectorAll("#theme-toggle, [data-theme-toggle]");
    for (let i = 0; i < btns.length; i += 1) {
      btns[i].setAttribute("aria-pressed", valid === "dark" ? "true" : "false");
      if (btns[i].getAttribute("data-theme-label") !== "icon") {
        btns[i].textContent = valid === "dark" ? "Light Mode" : "Dark Mode";
      } else {
        btns[i].textContent = valid === "dark" ? "Light" : "Dark";
        btns[i].title = valid === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
      }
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

    const btns = document.querySelectorAll("#theme-toggle, [data-theme-toggle]");
    for (let i = 0; i < btns.length; i += 1) {
      btns[i].addEventListener("click", function () {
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
