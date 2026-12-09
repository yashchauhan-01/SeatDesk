/* Role View Switcher, Mobile Drawer, and Smooth Anchor Navigation */
(function (window) {
  function switchRoleView(roleName) {
    const views = {
      passenger: document.getElementById("view-passenger"),
      operator: document.getElementById("view-operator"),
      conductor: document.getElementById("view-conductor"),
    };
    const pills = document.querySelectorAll(".role-pill[data-role-view]");

    Object.keys(views).forEach(function (key) {
      if (views[key]) {
        if (key === roleName) {
          views[key].classList.remove("hidden");
        } else {
          views[key].classList.add("hidden");
        }
      }
    });

    for (let i = 0; i < pills.length; i += 1) {
      const target = pills[i].getAttribute("data-role-view");
      if (target === roleName) {
        pills[i].classList.add("active");
      } else {
        pills[i].classList.remove("active");
      }
    }

    if (roleName === "operator" && window.SeatDeskDashboard) {
      window.SeatDeskDashboard.refreshOperator();
    } else if (roleName === "conductor" && window.SeatDeskDashboard) {
      window.SeatDeskDashboard.refreshConductor();
    }
  }

  function initNavigation() {
    const pills = document.querySelectorAll(".role-pill[data-role-view]");
    for (let i = 0; i < pills.length; i += 1) {
      pills[i].addEventListener("click", function (event) {
        const target = event.currentTarget.getAttribute("data-role-view");
        switchRoleView(target || "passenger");
      });
    }

    const mobileBtn = document.getElementById("mobile-nav-toggle");
    const navLinks = document.getElementById("main-nav-links");
    if (mobileBtn && navLinks) {
      mobileBtn.addEventListener("click", function () {
        const isOpen = navLinks.classList.toggle("open");
        mobileBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    }

    const links = document.querySelectorAll(".nav-link");
    for (let i = 0; i < links.length; i += 1) {
      links[i].addEventListener("click", function () {
        switchRoleView("passenger");
        if (navLinks) {
          navLinks.classList.remove("open");
        }
      });
    }

    const sidebarToggle = document.getElementById("sidebar-collapse-btn");
    const dashboardShell = document.getElementById("operator-shell");
    if (sidebarToggle && dashboardShell) {
      sidebarToggle.addEventListener("click", function () {
        dashboardShell.classList.toggle("sidebar-collapsed");
        dashboardShell.classList.toggle("sidebar-expanded-mobile");
      });
    }
  }

  window.SeatDeskNav = {
    init: initNavigation,
    switchRole: switchRoleView,
  };
})(window);
