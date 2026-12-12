/* Authentication Modal, Profile Menu State, JWT Persistence & Provider Honesty */
(function (window) {
  const TOKEN_KEY = "seatdesk_token";
  let currentUser = null;
  let pendingPostAuthAction = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  function openAuthModal(tabName, onSuccessAction) {
    pendingPostAuthAction = onSuccessAction || null;
    showAuthTab(tabName || "login");
    const modal = document.getElementById("auth-modal");
    if (modal) {
      modal.classList.remove("hidden");
      const targetInput = document.getElementById(tabName === "signup" ? "reg-full-name" : "email");
      if (targetInput) targetInput.focus();
    }
  }

  function closeAuthModal() {
    const modal = document.getElementById("auth-modal");
    if (modal) modal.classList.add("hidden");
  }

  function showAuthTab(tabName) {
    const tabs = document.querySelectorAll("[data-auth-tab]");
    const panels = document.querySelectorAll("[data-auth-panel]");
    for (let i = 0; i < tabs.length; i += 1) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-auth-tab") === tabName);
    }
    for (let j = 0; j < panels.length; j += 1) {
      panels[j].classList.toggle("hidden", panels[j].getAttribute("data-auth-panel") !== tabName);
    }
  }

  function setAuthNote(elId, text, variant) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = text;
    el.classList.remove("is-error", "is-success");
    if (variant) el.classList.add("is-" + variant);
  }

  function updateHeaderSessionUi() {
    const guestGroup = document.getElementById("auth-guest-actions");
    const userDropdownWrap = document.getElementById("profile-dropdown-wrap");
    const userLabel = document.getElementById("profile-trigger-name");
    const dropName = document.getElementById("dropdown-user-name");
    const dropRole = document.getElementById("dropdown-user-role");
    const opGreeting = document.getElementById("op-user-greeting");
    const condUser = document.getElementById("cond-user-label");

    if (currentUser) {
      if (guestGroup) guestGroup.classList.add("hidden");
      if (userDropdownWrap) userDropdownWrap.classList.remove("hidden");
      if (userLabel) userLabel.textContent = currentUser.full_name.split(" ")[0];
      if (dropName) dropName.textContent = currentUser.full_name;
      if (dropRole) dropRole.textContent = currentUser.email + " (" + currentUser.role + ")";
      if (opGreeting) opGreeting.textContent = "Welcome back, " + currentUser.full_name;
      if (condUser) condUser.textContent = currentUser.full_name;
    } else {
      if (guestGroup) guestGroup.classList.remove("hidden");
      if (userDropdownWrap) userDropdownWrap.classList.add("hidden");
      if (opGreeting) opGreeting.textContent = "Sign in as Operator to manage operations";
      if (condUser) condUser.textContent = "Conductor Gate";
    }
  }

  function emitAuthChanged() {
    document.dispatchEvent(new CustomEvent("seatdesk:auth-changed", { detail: { user: currentUser } }));
  }

  function refreshCurrentUser(onChange, silentExpired) {
    const token = getToken();
    if (!token) {
      currentUser = null;
      updateHeaderSessionUi();
      if (onChange) onChange(null);
      emitAuthChanged();
      return Promise.resolve(null);
    }

    return window.SeatDeskAPI.fetchMe(token)
      .then(function (res) {
        if (res.ok && res.data && res.data.id) {
          currentUser = res.data;
          updateHeaderSessionUi();
          if (onChange) onChange(currentUser);
          emitAuthChanged();
          return currentUser;
        }
        setToken(null);
        currentUser = null;
        updateHeaderSessionUi();
        if (!silentExpired && window.SeatDeskUI) {
          window.SeatDeskUI.toast("Session expired — please sign in again.", "warning");
        }
        if (onChange) onChange(null);
        emitAuthChanged();
        return null;
      })
      .catch(function () {
        currentUser = null;
        updateHeaderSessionUi();
        if (onChange) onChange(null);
        emitAuthChanged();
        return null;
      });
  }

  function loadProviderStatus() {
    const statusEl = document.getElementById("firebase-provider-status");
    const googleBtn = document.getElementById("google-signin-btn");
    const appleBtn = document.getElementById("apple-signin-btn");
    const otpBtn = document.getElementById("otp-signin-btn");

    window.SeatDeskAPI.fetchAuthProviders()
      .then(function (res) {
        if (!res.ok) return;
        const info = res.data;
        if (info.firebase_configured) {
          if (statusEl) statusEl.textContent = "Firebase Google, Apple & Phone OTP configured.";
        } else {
          const msg =
            "Social & OTP sign-in require Firebase credentials (" +
            (info.missing_configuration || []).join(", ") +
            "). Use Email + Password above.";
          if (statusEl) statusEl.textContent = msg;
          [googleBtn, appleBtn, otpBtn].forEach(function (btn) {
            if (btn) {
              btn.addEventListener("click", function () {
                setAuthNote("firebase-provider-status", msg, "error");
              });
            }
          });
        }
      })
      .catch(function () {});
  }

  function performLogout(onChange) {
    window.SeatDeskAPI.logout().catch(function () {});
    setToken(null);
    currentUser = null;
    updateHeaderSessionUi();
    if (window.SeatDeskUI) window.SeatDeskUI.toast("Signed out cleanly.", "success");
    if (window.SeatDeskNav) {
      window.SeatDeskNav.switchRoleView("passenger");
      window.SeatDeskNav.switchPassengerPage("home");
    }
    if (onChange) onChange(null);
    emitAuthChanged();
  }

  function initAuth(onChange) {
    loadProviderStatus();
    refreshCurrentUser(onChange, true);

    const openLoginBtn = document.getElementById("open-login-btn");
    const openSignupBtn = document.getElementById("open-signup-btn");
    const closeModalBtn = document.getElementById("auth-modal-close");
    const modalBackdrop = document.getElementById("auth-modal");

    if (openLoginBtn) openLoginBtn.addEventListener("click", function () { openAuthModal("login"); });
    if (openSignupBtn) openSignupBtn.addEventListener("click", function () { openAuthModal("signup"); });
    if (closeModalBtn) closeModalBtn.addEventListener("click", closeAuthModal);
    if (modalBackdrop) {
      modalBackdrop.addEventListener("click", function (evt) {
        if (evt.target === modalBackdrop) closeAuthModal();
      });
    }

    const tabs = document.querySelectorAll("[data-auth-tab]");
    for (let i = 0; i < tabs.length; i += 1) {
      tabs[i].addEventListener("click", function (evt) {
        showAuthTab(evt.currentTarget.getAttribute("data-auth-tab"));
      });
    }

    const logoutBtns = document.querySelectorAll("[data-action-logout]");
    for (let l = 0; l < logoutBtns.length; l += 1) {
      logoutBtns[l].addEventListener("click", function () { performLogout(onChange); });
    }

    // Login Form (#login-form with #email, #password preserved)
    const loginForm = document.getElementById("login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const emailVal = (document.getElementById("email").value || "").trim();
        const passwordVal = document.getElementById("password").value || "";

        if (!emailVal || !passwordVal) {
          setAuthNote("login-feedback", "Enter your email address and password.", "error");
          return;
        }

        window.SeatDeskAPI.login(emailVal, passwordVal)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              setAuthNote("login-feedback", "", "");
              return refreshCurrentUser(onChange, false).then(function (user) {
                closeAuthModal();
                if (window.SeatDeskUI && user) {
                  window.SeatDeskUI.toast("Welcome back, " + user.full_name, "success");
                }
                const searchMsg = document.getElementById("message");
                if (searchMsg) searchMsg.textContent = "Logged in as " + emailVal;
                if (pendingPostAuthAction) {
                  const cb = pendingPostAuthAction;
                  pendingPostAuthAction = null;
                  cb(user);
                } else if (user && window.SeatDeskNav) {
                  if (user.role === "operator") window.SeatDeskNav.switchRoleView("operator");
                  if (user.role === "conductor") window.SeatDeskNav.switchRoleView("conductor");
                }
              });
            }
            const errMsg = window.SeatDeskUI.extractErrorMsg(res.data, "Wrong email or password");
            setAuthNote("login-feedback", errMsg, "error");
            return null;
          })
          .catch(function () {
            setAuthNote("login-feedback", "Could not reach SeatDesk backend.", "error");
          });
      });
    }

    // Signup Form
    const regForm = document.getElementById("register-form");
    if (regForm) {
      regForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const nameVal = (document.getElementById("reg-full-name").value || "").trim();
        const emailVal = (document.getElementById("reg-email").value || "").trim();
        const phoneVal = (document.getElementById("reg-phone").value || "").trim();
        const passVal = document.getElementById("reg-password").value || "";
        const confirmVal = document.getElementById("reg-confirm-password").value || "";

        if (!nameVal || !emailVal) {
          setAuthNote("register-feedback", "Full name and email address are required.", "error");
          return;
        }
        if (passVal.length < 8) {
          setAuthNote("register-feedback", "Password must be at least 8 characters.", "error");
          return;
        }
        if (passVal !== confirmVal) {
          setAuthNote("register-feedback", "Passwords do not match.", "error");
          return;
        }

        window.SeatDeskAPI.register(nameVal, emailVal, passVal, confirmVal, phoneVal || null)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              setAuthNote("register-feedback", "", "");
              return refreshCurrentUser(onChange, false).then(function (user) {
                closeAuthModal();
                window.SeatDeskUI.toast("Account created! Signed in as " + nameVal, "success");
                if (pendingPostAuthAction) {
                  const cb = pendingPostAuthAction;
                  pendingPostAuthAction = null;
                  cb(user);
                }
              });
            }
            setAuthNote("register-feedback", window.SeatDeskUI.extractErrorMsg(res.data, "Registration failed"), "error");
            return null;
          })
          .catch(function () {
            setAuthNote("register-feedback", "Could not reach SeatDesk backend.", "error");
          });
      });
    }
  }

  window.SeatDeskAuth = {
    init: initAuth,
    openModal: openAuthModal,
    closeModal: closeAuthModal,
    getToken: getToken,
    getUser: function () { return currentUser; },
    refreshUser: refreshCurrentUser,
    logout: performLogout,
  };
})(window);
