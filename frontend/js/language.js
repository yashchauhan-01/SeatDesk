/* Centralized English / Hindi Translation Dictionary and Language Switcher */
(function (window) {
  const LANG_KEY = "seatdesk_lang";

  const TRANSLATIONS = {
    en: {
      "nav.home": "Home",
      "nav.search": "Search Buses",
      "nav.bookings": "My Bookings",
      "nav.help": "Help",
      "nav.login": "Login",
      "nav.signup": "Sign Up",
      "nav.logout": "Log Out",
      "role.passenger": "Passenger",
      "role.operator": "Operator Desk",
      "role.conductor": "Conductor",
      "hero.badge": "Intercity Corridor Desk · Verified Synthetic Dataset",
      "hero.title": "Your Journey Begins With The Right Seat.",
      "hero.subtitle": "Discover comfortable journeys, compare buses and reserve your seat with confidence.",
      "search.origin": "From",
      "search.destination": "To",
      "search.maxFare": "Max Fare (INR)",
      "search.date": "Journey Date",
      "search.submit": "Search Buses",
      "search.clear": "Clear",
      "auth.tabLogin": "Sign In",
      "auth.tabSignup": "Sign Up",
      "auth.tabPhone": "Phone OTP",
      "auth.tabSocial": "Social",
      "auth.email": "Email Address",
      "auth.password": "Password",
      "auth.fullName": "Full Name",
      "auth.loginBtn": "Sign In to SeatDesk",
      "auth.signupBtn": "Create Passenger Account",
      "results.title": "Available Intercity Buses",
      "results.subtitle": "Upcoming trips departing on or after desk clock 2026-12-01 09:00",
      "ai.title": "AI Trip & Policy Assistant",
      "ai.subtitle": "Ask in plain English or search passenger travel advisories.",
      "bookings.title": "My Bookings & Payments",
      "bookings.subtitle": "Pay held reservations (dummy simulation) or cancel with corridor refund rules.",
      "routes.title": "Popular Intercity Corridors",
      "why.title": "Why Choose SeatDesk",
      "how.title": "How Booking Works",
      "benefits.title": "Passenger Benefits",
      "op.title": "Operations Command Center",
      "op.kpiRevenue": "Total Earnings",
      "op.kpiBookings": "Active & Total Bookings",
      "op.kpiDepartures": "Successful Departures",
      "op.releaseHolds": "Release Stale Holds (>15m)",
      "cond.title": "Conductor Boarding Console",
      "cond.subtitle": "Large touch controls to mark passengers boarded and completed."
    },
    hi: {
      "nav.home": "होम",
      "nav.search": "बस खोजें",
      "nav.bookings": "मेरी बुकिंग",
      "nav.help": "सहायता",
      "nav.login": "लॉग इन",
      "nav.signup": "साइन अप",
      "nav.logout": "लॉग आउट",
      "role.passenger": "यात्री",
      "role.operator": "ऑपरेटर डेस्क",
      "role.conductor": "कंडक्टर",
      "hero.badge": "इंटरसिटी कॉरिडोर डेस्क · सत्यापित डेमो डेटा",
      "hero.title": "आपकी यात्रा की शुरुआत सही सीट के साथ होती है।",
      "hero.subtitle": "आरामदायक यात्राएं खोजें, बसों की तुलना करें और भरोसे के साथ अपनी सीट आरक्षित करें।",
      "search.origin": "कहाँ से",
      "search.destination": "कहाँ तक",
      "search.maxFare": "अधिकतम किराया (INR)",
      "search.date": "यात्रा तिथि",
      "search.submit": "बसें खोजें",
      "search.clear": "रीसेट करें",
      "auth.tabLogin": "साइन इन",
      "auth.tabSignup": "साइन अप",
      "auth.tabPhone": "फ़ोन OTP",
      "auth.tabSocial": "सोशल",
      "auth.email": "ईमेल पता",
      "auth.password": "पासवर्ड",
      "auth.fullName": "पूरा नाम",
      "auth.loginBtn": "SeatDesk में साइन इन करें",
      "auth.signupBtn": "यात्री खाता बनाएं",
      "results.title": "उपलब्ध इंटरसिटी बसें",
      "results.subtitle": "डेस्क समय 2026-12-01 09:00 के बाद प्रस्थान करने वाली बसें",
      "ai.title": "AI यात्रा और नीति सहायक",
      "ai.subtitle": "साधारण वाक्य में बस खोजें या यात्री नीतियाँ देखें।",
      "bookings.title": "मेरी बुकिंग और भुगतान",
      "bookings.subtitle": "होल्ड की गई सीट का डेमो भुगतान करें या रिफंड नियमों के साथ रद्द करें।",
      "routes.title": "लोकप्रिय इंटरसिटी रूट",
      "why.title": "SeatDesk क्यों चुनें",
      "how.title": "बुकिंग कैसे काम करती है",
      "benefits.title": "यात्री लाभ",
      "op.title": "ऑपरेशंस कमांड सेंटर",
      "op.kpiRevenue": "कुल आय",
      "op.kpiBookings": "कुल और सक्रिय बुकिंग",
      "op.kpiDepartures": "सफल प्रस्थान",
      "op.releaseHolds": "पुराने होल्ड रिलीज़ करें (>15m)",
      "cond.title": "कंडक्टर बोर्डिंग कंसोल",
      "cond.subtitle": "यात्रियों को बोर्ड और पूर्ण चिह्नित करने के लिए बड़े टच बटन।"
    }
  };

  function getLang() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === "hi" ? "hi" : "en";
    } catch (_err) {
      return "en";
    }
  }

  function applyLanguage(lang) {
    const valid = lang === "hi" ? "hi" : "en";
    document.documentElement.setAttribute("lang", valid);
    try {
      localStorage.setItem(LANG_KEY, valid);
    } catch (_err) {
      // Ignore storage errors.
    }
    const dict = TRANSLATIONS[valid];
    const nodes = document.querySelectorAll("[data-i18n]");
    for (let i = 0; i < nodes.length; i += 1) {
      const key = nodes[i].getAttribute("data-i18n");
      if (dict[key]) {
        nodes[i].textContent = dict[key];
      }
    }
    const toggleBtn = document.getElementById("lang-toggle");
    if (toggleBtn) {
      toggleBtn.textContent = valid === "hi" ? "EN / हिं" : "हिं / EN";
      toggleBtn.setAttribute("aria-pressed", valid === "hi" ? "true" : "false");
    }
  }

  function initLanguage() {
    applyLanguage(getLang());
    const toggleBtn = document.getElementById("lang-toggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        applyLanguage(getLang() === "en" ? "hi" : "en");
      });
    }
  }

  window.SeatDeskLang = {
    init: initLanguage,
    apply: applyLanguage,
    get: getLang,
    t: function (key) {
      const dict = TRANSLATIONS[getLang()] || TRANSLATIONS.en;
      return dict[key] || TRANSLATIONS.en[key] || key;
    }
  };
})(window);
