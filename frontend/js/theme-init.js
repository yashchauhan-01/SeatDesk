/* Pre-paint theme loader to prevent flash of unstyled/wrong theme */
(function () {
  var savedTheme = "light";
  try {
    savedTheme = localStorage.getItem("seatdesk_theme") || "light";
  } catch (err) {
    savedTheme = "light";
  }
  if (savedTheme !== "dark" && savedTheme !== "light") {
    savedTheme = "light";
  }
  document.documentElement.setAttribute("data-theme", savedTheme);
})();
