/* Authentication Panel Controller: Email/Password JWT, Sign Up, and Provider Status */
(function (window) {
  const TOKEN_KEY = "seatdesk_token";
  let currentUser = null;
  let onAuthChanged = null;

  function setMessage(text, variant) {
    const msgEl = document.getElementById("message");
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.classList.remove("is-error", "is-success");
    if (variant === "error") msgEl.classList.add("is-error");
    if (variant === "success") msgEl.classList.add("is-success");
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch (_err) {
      return null;
    }
  }

  function setToken(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch (_err) {
      // Ignore storage errors.
    }
  }

  function clearToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch (_err) {
      // Ignore storage errors.
    }
  }

  function updateSessionUI() {
    const badge = document.getElementById("nav-user-badge");
    const loginNavBtn = document.getElementById("nav-login-btn");
    const signupNavBtn = document.getElementById("nav-signup-btn");
    const logoutNavBtn = document.getElementById("nav-logout-btn");

    if (currentUser) {
      if (badge) {
        badge.textContent = currentUser.full_name + " (" + currentUser.role + ")";
        badge.classList.remove("hidden");
      }
      if (loginNavBtn) loginNavBtn.classList.add("hidden");
      if (signupNavBtn) signupNavBtn.classList.add("hidden");
      if (logoutNavBtn) logoutNavBtn.classList.remove("hidden");
    } else {
      if (badge) {
        badge.textContent = "";
        badge.classList.add("hidden");
      }
      if (loginNavBtn) loginNavBtn.classList.remove("hidden");
      if (signupNavBtn) signupNavBtn.classList.remove("hidden");
      if (logoutNavBtn) logoutNavBtn.classList.add("hidden");
    }
  }

  function refreshCurrentUser() {
    const token = getToken();
    if (!token) {
      currentUser = null;
      updateSessionUI();
      if (onAuthChanged) onAuthChanged(null);
      return Promise.resolve(null);
    }
    return window.SeatDeskAPI.fetchMe(token)
      .then(function (res) {
        if (res.ok) {
          currentUser = res.data;
        } else {
          currentUser = null;
        }
        updateSessionUI();
        if (onAuthChanged) onAuthChanged(currentUser);
        return currentUser;
      })
      .catch(function () {
        currentUser = null;
        updateSessionUI();
        return null;
      });
  }

  function switchAuthTab(tabName) {
    const tabs = document.querySelectorAll(".auth-tab");
    const panels = document.querySelectorAll(".auth-tab-panel");
    for (let i = 0; i < tabs.length; i += 1) {
      const name = tabs[i].getAttribute("data-auth-tab");
      tabs[i].classList.toggle("active", name === tabName);
    }
    for (let i = 0; i < panels.length; i += 1) {
      const panelName = panels[i].getAttribute("data-auth-panel");
      panels[i].classList.toggle("hidden", panelName !== tabName);
    }
  }

  function loadProviderStatus() {
    const statusTarget = document.getElementById("firebase-provider-status");
    const phoneStatus = document.getElementById("phone-provider-status");
    window.SeatDeskAPI.fetchAuthProviders()
      .then(function (info) {
        const msg = info.firebase_configured
          ? "Firebase Authentication is configured and active."
          : "Firebase credentials not configured (" +
            info.missing_configuration.join(", ") +
            "). Email/Password JWT sign-in is active; Phone OTP, Google, and Apple require Firebase configuration.";
        if (statusTarget) statusTarget.textContent = msg;
        if (phoneStatus) phoneStatus.textContent = msg;
      })
      .catch(function () {
        const fallback = "Could not verify optional auth provider status.";
        if (statusTarget) statusTarget.textContent = fallback;
        if (phoneStatus) phoneStatus.textContent = fallback;
      });
  }

  function initAuth(authChangeCallback) {
    onAuthChanged = authChangeCallback || null;

    const tabs = document.querySelectorAll(".auth-tab");
    for (let i = 0; i < tabs.length; i += 1) {
      tabs[i].addEventListener("click", function (event) {
        switchAuthTab(event.currentTarget.getAttribute("data-auth-tab"));
      });
    }

    const navLoginBtn = document.getElementById("nav-login-btn");
    const navSignupBtn = document.getElementById("nav-signup-btn");
    const navLogoutBtn = document.getElementById("nav-logout-btn");
    const opLogoutBtn = document.getElementById("operator-logout-btn");

    if (navLoginBtn) {
      navLoginBtn.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchRole("passenger");
        switchAuthTab("login");
        const emailInput = document.getElementById("email");
        if (emailInput) emailInput.focus();
      });
    }
    if (navSignupBtn) {
      navSignupBtn.addEventListener("click", function () {
        if (window.SeatDeskNav) window.SeatDeskNav.switchRole("passenger");
        switchAuthTab("signup");
        const nameInput = document.getElementById("reg-full-name");
        if (nameInput) nameInput.focus();
      });
    }

    function handleLogout() {
      clearToken();
      currentUser = null;
      updateSessionUI();
      setMessage("Signed out of SeatDesk", "success");
      if (onAuthChanged) onAuthChanged(null);
      if (window.SeatDeskNav) window.SeatDeskNav.switchRole("passenger");
    }

    if (navLogoutBtn) navLogoutBtn.addEventListener("click", handleLogout);
    if (opLogoutBtn) opLogoutBtn.addEventListener("click", handleLogout);

    const loginForm = document.getElementById("login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const emailVal = (document.getElementById("email").value || "").trim();
        const passwordVal = document.getElementById("password").value || "";

        window.SeatDeskAPI.loginUser(emailVal, passwordVal)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              setMessage("Logged in as " + emailVal, "success");
              refreshCurrentUser();
            } else {
              const detail = res.data && typeof res.data.detail === "string"
                ? res.data.detail
                : "Sign in failed";
              setMessage(detail, "error");
            }
          })
          .catch(function () {
            setMessage("Could not reach SeatDesk", "error");
          });
      });
    }

    const regForm = document.getElementById("register-form");
    const regFeedback = document.getElementById("register-feedback");
    if (regForm) {
      regForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const fullName = (document.getElementById("reg-full-name").value || "").trim();
        const regEmail = (document.getElementById("reg-email").value || "").trim();
        const regPassword = document.getElementById("reg-password").value || "";

        window.SeatDeskAPI.registerUser(fullName, regEmail, regPassword)
          .then(function (res) {
            if (res.ok && res.data && res.data.access_token) {
              setToken(res.data.access_token);
              if (regFeedback) regFeedback.textContent = "Account created and signed in as " + regEmail;
              setMessage("Logged in as " + regEmail, "success");
              refreshCurrentUser();
            } else {
              const detail = res.data && typeof res.data.detail === "string"
                ? res.data.detail
                : "Registration rejected (check password length 8-72 bytes)";
              if (regFeedback) regFeedback.textContent = detail;
            }
          })
          .catch(function () {
            if (regFeedback) regFeedback.textContent = "Could not reach SeatDesk";
          });
      });
    }

    const phoneForm = document.getElementById("phone-otp-form");
    const phoneStatus = document.getElementById("phone-provider-status");
    if (phoneForm) {
      phoneForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (phoneStatus) {
          phoneStatus.textContent =
            "OTP dispatch is disabled because Firebase Phone Auth credentials are not configured in .env. Use Email/Password sign-in.";
        }
      });
    }

    const googleBtn = document.getElementById("google-signin-btn");
    const appleBtn = document.getElementById("apple-signin-btn");
    const socialFeedback = document.getElementById("firebase-provider-status");

    function reportUnconfiguredProvider(providerName) {
      if (socialFeedback) {
        socialFeedback.textContent =
          providerName +
          " sign-in requires configured Firebase credentials (FIREBASE_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS). No fake sign-in was simulated.";
      }
    }

    if (googleBtn) googleBtn.addEventListener("click", function () { reportUnconfiguredProvider("Google"); });
    if (appleBtn) appleBtn.addEventListener("click", function () { reportUnconfiguredProvider("Apple"); });

    loadProviderStatus();
    refreshCurrentUser();
  }

  window.SeatDeskAuth = {
    init: initAuth,
    getToken: getToken,
    getUser: function () { return currentUser; },
    refreshUser: refreshCurrentUser,
    switchTab: switchAuthTab,
  };
})(window);
