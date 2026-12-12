/* Multi-Role Navigation, Mobile Menu Drawer, and Operator Sidebar Collapse */
(function (window) {
  let activeRole = "passenger";

  function switchRoleView(role) {
    activeRole = role || "passenger";
    const views = {
      passenger: document.getElementById("view-passenger"),
      operator: document.getElementById("view-operator"),
      conductor: document.getElementById("view-conductor"),
    };

    Object.keys(views).forEach(function (key) {
      if (!views[key]) return;
      if (key === activeRole) {
        views[key].classList.remove("hidden");
      } else {
        views[key].classList.add("hidden");
      }
    });

    const rolePills = document.querySelectorAll(".role-pill[data-role-view]");
    for (let i = 0; i < rolePills.length; i += 1) {
      const btn = rolePills[i];
      const match = btn.getAttribute("data-role-view") === activeRole;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-pressed", String(match));
    }

    if (activeRole === "operator" && window.SeatDeskDashboard) {
      window.SeatDeskDashboard.refreshOperator();
    }
    if (activeRole === "conductor" && window.SeatDeskDashboard) {
      window.SeatDeskDashboard.refreshConductor();
    }
  }

  function initNavigation() {
    const rolePills = document.querySelectorAll(".role-pill[data-role-view]");
    for (let i = 0; i < rolePills.length; i += 1) {
      rolePills[i].addEventListener("click", function (event) {
        const role = event.currentTarget.getAttribute("data-role-view");
        switchRoleView(role);
      });
    }

    const menuBtn = document.getElementById("mobile-nav-toggle");
    const navLinks = document.getElementById("main-nav-links");
    if (menuBtn && navLinks) {
      menuBtn.addEventListener("click", function () {
        const isOpen = navLinks.classList.toggle("open");
        menuBtn.setAttribute("aria-expanded", String(isOpen));
      });
      const anchors = navLinks.querySelectorAll("a");
      for (let j = 0; j < anchors.length; j += 1) {
        anchors[j].addEventListener("click", function () {
          switchRoleView("passenger");
          navLinks.classList.remove("open");
          menuBtn.setAttribute("aria-expanded", "false");
        });
      }
    }

    const collapseBtn = document.getElementById("sidebar-collapse-btn");
    const opShell = document.getElementById("operator-shell");
    if (collapseBtn && opShell) {
      collapseBtn.addEventListener("click", function () {
        if (window.innerWidth <= 1120) {
          opShell.classList.toggle("sidebar-expanded-mobile");
        } else {
          opShell.classList.toggle("sidebar-collapsed");
        }
      });
    }
  }

  window.SeatDeskNav = {
    init: initNavigation,
    switchRoleView: switchRoleView,
    getActiveRole: function () {
      return activeRole;
    },
  };
})(window);
