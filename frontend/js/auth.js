/* Authentication Controller: JWT Session, Robust Validation, Health Check, Provider Status */
(function (window) {
  const TOKEN_KEY = "seatdesk_token";
  let currentUser = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  function showAuthTab(tabName) {
    const tabs = document.querySelectorAll(".auth-tab");
    const panels = document.querySelectorAll(".auth-tab-panel");
    for (let i = 0; i < tabs.length; i += 1) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-auth-tab") === tabName);
    }
    for (let j = 0; j < panels.length; j += 1) {
      panels[j].classList.toggle("hidden", panels[j].getAttribute("data-auth-panel") !== tabName);
    }
  }

  function setMessage(text, variant) {
    const msgEl = document.getElementById("message");
    if (msgEl) {
      msgEl.textContent = text;
      msgEl.classList.remove("is-error", "is-success");
      if (variant === "error") msgEl.classList.add("is-error");
      if (variant === "success") msgEl.classList.add("is-success");
    }
  }

  function setAuthNote(elementId, text, variant) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = text;
    el.classList.remove("is-error", "is-success");
    if (variant === "error") el.classList.add("is-error");
    if (variant === "success") el.classList.add("is-success");
  }

  function updateNavbarState() {
    const badge = document.getElementById("nav-user-badge");
    const logoutBtn = document.getElementById("nav-logout-btn");
    const loginOpenBtn = document.getElementById("nav-login-btn");
    const signupOpenBtn = document.getElementById("nav-signup-btn");
    const opGreeting = document.getElementById("operator-greeting");

    if (currentUser) {
      if (badge) {
        badge.textContent = currentUser.full_name + " (" + currentUser.role + ")";
        badge.classList.remove("hidden");
      }
      if (logoutBtn) logoutBtn.classList.remove("hidden");
      if (loginOpenBtn) loginOpenBtn.classList.add("hidden");
      if (signupOpenBtn) signupOpenBtn.classList.add("hidden");
      if (opGreeting) opGreeting.textContent = "Welcome back, " + currentUser.full_name;
    } else {
      if (badge) badge.classList.add("hidden");
      if (logoutBtn) logoutBtn.classList.add("hidden");
      if (loginOpenBtn) loginOpenBtn.classList.remove("hidden");
      if (signupOpenBtn) signupOpenBtn.classList.remove("hidden");
      if (opGreeting) opGreeting.textContent = "Operations Desk (Sign In Required)";
    }
  }

  function emitAuthChanged() {
    document.dispatchEvent(new CustomEvent("seatdesk:auth-changed", { detail: { user: currentUser } }));
  }

  function refreshCurrentUser(onChange, silentExpiredToast) {
    const token = getToken();
    if (!token) {
      currentUser = null;
      updateNavbarState();
      if (onChange) onChange(null);
      emitAuthChanged();
      return Promise.resolve(null);
    }

    return window.SeatDeskAPI.fetchMe(token)
      .then(function (res) {
        if (res.ok && res.data && res.data.id) {
          currentUser = res.data;
          updateNavbarState();
          if (onChange) onChange(currentUser);
          emitAuthChanged();
          return currentUser;
        }
        setToken(null);
        currentUser = null;
        updateNavbarState();
        if (!silentExpiredToast && window.SeatDeskUI) {
          window.SeatDeskUI.toast("Session expired — please sign in again.", "warning");
        }
        if (onChange) onChange(null);
        emitAuthChanged();
        return null;
      })
      .catch(function () {
        currentUser = null;
        updateNavbarState();
        if (onChange) onChange(null);
        emitAuthChanged();
        return null;
      });
  }

  function checkBackendHealth() {
    const pill = document.getElementById("api-health-pill");
    if (!pill || !window.SeatDeskAPI) return;
    window.SeatDeskAPI.fetchHealth()
      .then(function (res) {
        pill.classList.remove("is-online", "is-offline");
        if (res.ok && res.data && res.data.status === "ok") {
          pill.textContent = "API Online";
          pill.classList.add("is-online");
        } else {
          pill.textContent = "API Degraded";
          pill.classList.add("is-offline");
        }
      })
      .catch(function () {
        pill.textContent = "API Unreachable";
        pill.classList.remove("is-online");
        pill.classList.add("is-offline");
      });
  }

  function loadProviderStatus() {
    const statusEl = document.getElementById("firebase-provider-status");
    const phoneStatusEl = document.getElementById("phone-provider-status");
    const googleBtn = document.getElementById("google-signin-btn");
    const appleBtn = document.getElementById("apple-signin-btn");

    window.SeatDeskAPI.fetchAuthProviders()
      .then(function (res) {
        if (!res.ok) return;
        const info = res.data;
        if (info.firebase_configured) {
          if (statusEl) statusEl.textContent = "Firebase Web Auth configured and ready.";
          if (phoneStatusEl) phoneStatusEl.textContent = "Firebase Phone OTP ready.";
        } else {
          const msg =
            "Social & OTP sign-in requires configured Firebase credentials (missing: " +
            (info.missing_configuration || []).join(", ") +
            "). Use Email + Password sign in.";
          if (statusEl) statusEl.textContent = msg;
          if (phoneStatusEl) phoneStatusEl.textContent = msg;
          if (googleBtn) {
            googleBtn.addEventListener("click", function () {
              setAuthNote("firebase-provider-status", msg, "error");
              if (window.SeatDeskUI) window.SeatDeskUI.toast(msg, "warning");
            });
          }
          if (appleBtn) {
            appleBtn.addEventListener("click", function () {
              setAuthNote("firebase-provider-status", msg, "error");
              if (window.SeatDeskUI) window.SeatDeskUI.toast(msg, "warning");
            });
          }
        }
      })
      .catch(function () {
        if (statusEl) statusEl.textContent = "Backend health check pending — verify backend server is running.";
      });
  }

  function performLogout(onChange) {
    window.SeatDeskAPI.logout().catch(function () {});
    setToken(null);
    currentUser = null;
    updateNavbarState();
    setMessage("Signed out cleanly", "success");
    if (window.SeatDeskUI) {
      window.SeatDeskUI.toast("Signed out cleanly", "success");
    }
    if (window.SeatDeskNav) {
      window.SeatDeskNav.switchRoleView("passenger");
    }
    if (onChange) onChange(null);
    emitAuthChanged();
  }

  function initAuth(onChange) {
    checkBackendHealth();
    loadProviderStatus();
    refreshCurrentUser(onChange, true);

    const authTabs = document.querySelectorAll(".auth-tab");
    for (let i = 0; i < authTabs.length; i += 1) {
      authTabs[i].addEventListener("click", function (event) {
        showAuthTab(event.currentTarget.getAttribute("data-auth-tab"));
      });
    }

    const navLogin = document.getElementById("nav-login-btn");
    const navSignup = document.getElementById("nav-signup-btn");
    const navLogout = document.getElementById("nav-logout-btn");
    const opLogout = document.getElementById("operator-logout-btn");
    if (navLogin) {
      navLogin.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchRoleView("passenger");
        showAuthTab("login");
        const el = document.getElementById("email");
        if (el) el.focus();
      });
    }
    if (navSignup) {
      navSignup.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchRoleView("passenger");
        showAuthTab("signup");
        const el = document.getElementById("reg-full-name");
        if (el) el.focus();
      });
    }
    if (navLogout) {
      navLogout.addEventListener("click", function () {
        performLogout(onChange);
      });
    }
    if (opLogout) {
      opLogout.addEventListener("click", function () {
        performLogout(onChange);
      });
    }

    const loginForm = document.getElementById("login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const emailVal = (document.getElementById("email").value || "").trim();
        const passwordVal = document.getElementById("password").value || "";

        if (!emailVal || !passwordVal) {
          setMessage("Enter both email and password", "error");
          return;
        }

        window.SeatDeskAPI.login(emailVal, passwordVal)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              setMessage("Logged in as " + emailVal, "success");
              return refreshCurrentUser(onChange, false).then(function (user) {
                if (window.SeatDeskUI && user) {
                  window.SeatDeskUI.toast("Signed in as " + user.full_name, "success");
                }
                if (user && window.SeatDeskNav) {
                  if (user.role === "operator") window.SeatDeskNav.switchRoleView("operator");
                  if (user.role === "conductor") window.SeatDeskNav.switchRoleView("conductor");
                }
              });
            }
            const errMsg = window.SeatDeskUI
              ? window.SeatDeskUI.extractErrorMsg(res.data, "Wrong email or password")
              : "Wrong email or password";
            setMessage(errMsg, "error");
            if (window.SeatDeskUI) window.SeatDeskUI.toast(errMsg, "error");
            return null;
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
            if (window.SeatDeskUI) window.SeatDeskUI.toast("Could not reach SeatDesk backend API", "error");
          });
      });
    }

    const regForm = document.getElementById("register-form");
    if (regForm) {
      regForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const nameVal = (document.getElementById("reg-full-name").value || "").trim();
        const emailVal = (document.getElementById("reg-email").value || "").trim();
        const phoneEl = document.getElementById("reg-phone");
        const phoneVal = phoneEl ? phoneEl.value.trim() : "";
        const passVal = document.getElementById("reg-password").value || "";
        const confirmEl = document.getElementById("reg-confirm-password");
        const confirmVal = confirmEl ? confirmEl.value : passVal;

        if (!nameVal || !emailVal) {
          setAuthNote("register-feedback", "Full name and email address are required.", "error");
          return;
        }
        if (passVal.length < 8) {
          setAuthNote("register-feedback", "Password must be at least 8 characters long.", "error");
          return;
        }
        if (confirmEl && passVal !== confirmVal) {
          setAuthNote("register-feedback", "Password and confirm password must match.", "error");
          return;
        }

        window.SeatDeskAPI.register(nameVal, emailVal, passVal, confirmVal, phoneVal || null)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              setAuthNote("register-feedback", "Passenger account created and signed in!", "success");
              setMessage("Registered and logged in", "success");
              if (window.SeatDeskUI) {
                window.SeatDeskUI.toast("Welcome to SeatDesk! Account created.", "success");
              }
              return refreshCurrentUser(onChange, false);
            }
            const err = window.SeatDeskUI
              ? window.SeatDeskUI.extractErrorMsg(res.data, "Registration failed")
              : "Registration failed";
            setAuthNote("register-feedback", err, "error");
            setMessage(err, "error");
            return null;
          })
          .catch(function () {
            setAuthNote("register-feedback", "Could not reach SeatDesk", "error");
          });
      });
    }

    const phoneForm = document.getElementById("phone-otp-form");
    if (phoneForm) {
      phoneForm.addEventListener("submit", function (event) {
        event.preventDefault();
        setAuthNote(
          "phone-provider-status",
          "Phone OTP requires Firebase credentials configured on backend; sign in with Email + Password.",
          "error"
        );
      });
    }
  }

  window.SeatDeskAuth = {
    init: initAuth,
    getToken: getToken,
    getUser: function () {
      return currentUser;
    },
    refreshUser: refreshCurrentUser,
    logout: performLogout,
  };
})(window);
