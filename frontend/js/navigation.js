/* Multi-Page Navigation, Scroll Header Shadow, Section Anchor Jump, Profile Dropdown */
(function (window) {
  let activeRole = "passenger";
  let activePassengerPage = "home";
  let activeOperatorTab = "overview";

  function switchRoleView(role) {
    activeRole = role || "passenger";
    const workspaces = {
      passenger: document.getElementById("workspace-passenger"),
      operator: document.getElementById("workspace-operator"),
      conductor: document.getElementById("workspace-conductor"),
    };

    Object.keys(workspaces).forEach(function (k) {
      if (!workspaces[k]) return;
      workspaces[k].classList.toggle("hidden", k !== activeRole);
    });

    const headerPassenger = document.getElementById("passenger-nav-block");
    const headerBookingsBtn = document.getElementById("header-mybookings-btn");
    if (headerPassenger) headerPassenger.classList.toggle("hidden", activeRole !== "passenger");
    if (headerBookingsBtn) headerBookingsBtn.classList.toggle("hidden", activeRole !== "passenger");

    const roleSelect = document.getElementById("workspace-role-select");
    const mobileRoleSelect = document.getElementById("mobile-role-select");
    if (roleSelect && roleSelect.value !== activeRole) roleSelect.value = activeRole;
    if (mobileRoleSelect && mobileRoleSelect.value !== activeRole) mobileRoleSelect.value = activeRole;

    closeDropdowns();
    closeMobileDrawer();

    if (activeRole === "operator" && window.SeatDeskDashboard) window.SeatDeskDashboard.refreshOperator();
    if (activeRole === "conductor" && window.SeatDeskDashboard) window.SeatDeskDashboard.refreshConductor();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchPassengerPage(pageName, scrollTargetId) {
    if (activeRole !== "passenger") switchRoleView("passenger");
    activePassengerPage = pageName || "home";

    const pages = document.querySelectorAll("[data-passenger-page]");
    for (let i = 0; i < pages.length; i += 1) {
      const node = pages[i];
      const match = node.getAttribute("data-passenger-page") === activePassengerPage;
      node.classList.toggle("hidden", !match);
      if (match) {
        node.classList.remove("view-enter");
        void node.offsetWidth;
        node.classList.add("view-enter");
      }
    }

    const navBtns = document.querySelectorAll("[data-nav-page]");
    for (let j = 0; j < navBtns.length; j += 1) {
      const pAttr = navBtns[j].getAttribute("data-nav-page");
      const hasScroll = navBtns[j].hasAttribute("data-scroll-to");
      navBtns[j].classList.toggle("active", !hasScroll && pAttr === activePassengerPage);
    }

    closeDropdowns();
    closeMobileDrawer();

    if (scrollTargetId) {
      const target = document.getElementById(scrollTargetId);
      if (target) {
        window.setTimeout(function () {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchOperatorTab(tabName) {
    activeOperatorTab = tabName || "overview";
    const panels = document.querySelectorAll("[data-op-panel]");
    for (let i = 0; i < panels.length; i += 1) {
      const match = panels[i].getAttribute("data-op-panel") === activeOperatorTab;
      panels[i].classList.toggle("hidden", !match);
      if (match) {
        panels[i].classList.remove("view-enter");
        void panels[i].offsetWidth;
        panels[i].classList.add("view-enter");
      }
    }
    const items = document.querySelectorAll(".op-nav-item[data-op-tab]");
    for (let j = 0; j < items.length; j += 1) {
      items[j].classList.toggle("active", items[j].getAttribute("data-op-tab") === activeOperatorTab);
    }
  }

  function closeDropdowns() {
    const menu = document.getElementById("profile-dropdown-menu");
    const trig = document.getElementById("profile-dropdown-trigger");
    if (menu) menu.classList.add("hidden");
    if (trig) trig.setAttribute("aria-expanded", "false");
  }

  function closeMobileDrawer() {
    const drawer = document.getElementById("mobile-nav-drawer");
    const btn = document.getElementById("mobile-menu-btn");
    if (drawer) drawer.classList.add("hidden");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function initNavigation() {
    // Sticky navbar scroll shadow
    const topbar = document.querySelector(".topbar");
    if (topbar) {
      window.addEventListener("scroll", function () {
        topbar.classList.toggle("is-scrolled", window.scrollY > 12);
      }, { passive: true });
    }

    // Navigation page buttons (with optional anchor scrolling e.g. Offers)
    const navBtns = document.querySelectorAll("[data-nav-page]");
    for (let i = 0; i < navBtns.length; i += 1) {
      navBtns[i].addEventListener("click", function (evt) {
        const targetPage = evt.currentTarget.getAttribute("data-nav-page");
        const scrollId = evt.currentTarget.getAttribute("data-scroll-to");
        switchPassengerPage(targetPage, scrollId);
      });
    }

    // Footer workspace buttons
    const roleBtns = document.querySelectorAll("[data-switch-role]");
    for (let r = 0; r < roleBtns.length; r += 1) {
      roleBtns[r].addEventListener("click", function (evt) {
        switchRoleView(evt.currentTarget.getAttribute("data-switch-role"));
      });
    }

    // Operator tabs
    const opTabs = document.querySelectorAll(".op-nav-item[data-op-tab]");
    for (let k = 0; k < opTabs.length; k += 1) {
      opTabs[k].addEventListener("click", function (evt) {
        switchOperatorTab(evt.currentTarget.getAttribute("data-op-tab"));
      });
    }

    // Role selectors
    const roleSelect = document.getElementById("workspace-role-select");
    const mobileRoleSelect = document.getElementById("mobile-role-select");
    [roleSelect, mobileRoleSelect].forEach(function (sel) {
      if (sel) {
        sel.addEventListener("change", function (evt) {
          switchRoleView(evt.target.value);
        });
      }
    });

    // Mobile drawer
    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileDrawer = document.getElementById("mobile-nav-drawer");
    if (mobileBtn && mobileDrawer) {
      mobileBtn.addEventListener("click", function () {
        const isHidden = mobileDrawer.classList.contains("hidden");
        mobileDrawer.classList.toggle("hidden", !isHidden);
        mobileBtn.setAttribute("aria-expanded", String(isHidden));
      });
    }

    // Profile dropdown
    const profTrig = document.getElementById("profile-dropdown-trigger");
    const profMenu = document.getElementById("profile-dropdown-menu");
    if (profTrig && profMenu) {
      profTrig.addEventListener("click", function (evt) {
        evt.stopPropagation();
        const isHidden = profMenu.classList.contains("hidden");
        profMenu.classList.toggle("hidden", !isHidden);
        profTrig.setAttribute("aria-expanded", String(isHidden));
      });
    }

    document.addEventListener("click", function (evt) {
      const wrap = document.getElementById("profile-dropdown-wrap");
      if (wrap && !wrap.contains(evt.target)) closeDropdowns();
    });

    document.addEventListener("keydown", function (evt) {
      if (evt.key === "Escape") {
        closeDropdowns();
        const modals = document.querySelectorAll(".modal-backdrop:not(.hidden)");
        for (let m = 0; m < modals.length; m += 1) modals[m].classList.add("hidden");
      }
    });
  }

  window.SeatDeskNav = {
    init: initNavigation,
    switchRoleView: switchRoleView,
    switchPassengerPage: switchPassengerPage,
    switchOperatorTab: switchOperatorTab,
    getActiveRole: function () { return activeRole; },
    getActivePassengerPage: function () { return activePassengerPage; },
  };
})(window);
