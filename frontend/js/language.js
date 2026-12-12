/* Centralized English / Hindi Translation Dictionary and Language Switcher */
(function (window) {
  const STORAGE_KEY = "seatdesk_lang";

  const TRANSLATIONS = {
    en: {
      "nav.home": "Home",
      "nav.planner": "Smart Planner",
      "nav.search": "Search Buses",
      "nav.bookings": "My Journeys",
      "nav.profile": "Profile",
      "nav.help": "Help Centre",
      "nav.login": "Sign In",
      "nav.signup": "Sign Up",
      "nav.logout": "Log Out",
      "role.passenger": "Passenger",
      "role.operator": "Operator Desk",
      "role.conductor": "Conductor",
      "hero.badge": "Travel Smarter. Arrive Better.",
      "hero.title": "Your Journey Begins With The Right Seat.",
      "hero.subtitle": "Discover intelligent intercity recommendations, inspect seat comfort maps, verify transparent fares, and manage every disruption cleanly.",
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
      "auth.fullName": "Full Name",
      "auth.phone": "Phone (Optional)",
      "auth.password": "Password",
      "auth.confirmPassword": "Confirm Password",
      "auth.loginBtn": "Sign In to SeatDesk",
      "auth.signupBtn": "Create Passenger Account",
      "planner.title": "Smart Journey Intelligence",
      "planner.subtitle": "Transparent multi-factor trip scoring with comfort, fare, and reliability context (synthetic metrics clearly labelled).",
      "results.title": "Available Intercity Buses",
      "results.subtitle": "Upcoming trips departing on or after desk clock 2026-12-01 09:00",
      "companion.title": "Smart Travel Companion & Policy Desk",
      "companion.subtitle": "Ask natural questions about trips, booking disruption alerts, or corridor policies.",
      "bookings.title": "My Journeys, Payments & Boarding Passes",
      "bookings.subtitle": "Inspect fare breakdowns, open digital boarding passes, recover disrupted trips, or cancel.",
      "routes.title": "Popular Intercity Corridors",
      "trust.title": "Operator Fleet & Trust Directory",
      "trust.subtitle": "Synthetic operator profiles combined with real database trip fulfillment metrics.",
      "profile.title": "Passenger Profile & Travel Preferences",
      "help.title": "Help Centre & Support Tickets",
      "op.title": "Operations Command Center",
      "op.releaseHolds": "Release Stale Holds (>15m)",
      "cond.title": "Conductor Mobile Boarding Gate",
      "cond.subtitle": "Validate HMAC boarding tokens cleanly and prevent duplicate boarding scans.",
    },
    hi: {
      "nav.home": "होम",
      "nav.planner": "स्मार्ट प्लानर",
      "nav.search": "बसें खोजें",
      "nav.bookings": "मेरी यात्राएँ",
      "nav.profile": "प्रोफ़ाइल",
      "nav.help": "सहायता केंद्र",
      "nav.login": "लॉग इन",
      "nav.signup": "साइन अप",
      "nav.logout": "लॉग आउट",
      "role.passenger": "यात्री",
      "role.operator": "ऑपरेटर डेस्क",
      "role.conductor": "कंडक्टर",
      "hero.badge": "समझदारी से यात्रा करें। बेहतर पहुँचें।",
      "hero.title": "आपकी यात्रा की शुरुआत सही सीट से होती है।",
      "hero.subtitle": "स्मार्ट बस सुझाव देखें, सीट लेआउट चुनें, पारदर्शी किराया समझें और यात्रा बदलाव आसानी से प्रबंधित करें।",
      "search.origin": "कहाँ से",
      "search.destination": "कहाँ तक",
      "search.maxFare": "अधिकतम किराया (INR)",
      "search.date": "यात्रा तिथि",
      "search.submit": "बसें खोजें",
      "search.clear": "साफ़ करें",
      "auth.tabLogin": "लॉग इन",
      "auth.tabSignup": "नया खाता",
      "auth.tabPhone": "फ़ोन OTP",
      "auth.tabSocial": "सोशल",
      "auth.email": "ईमेल पता",
      "auth.fullName": "पूरा नाम",
      "auth.phone": "फ़ोन (वैकल्पिक)",
      "auth.password": "पासवर्ड",
      "auth.confirmPassword": "पासवर्ड पुष्टि",
      "auth.loginBtn": "SeatDesk में लॉग इन करें",
      "auth.signupBtn": "यात्री खाता बनाएँ",
      "planner.title": "स्मार्ट यात्रा इंटेलिजेंस",
      "planner.subtitle": "किराया, समय, आराम और विश्वसनीयता के आधार पर स्पष्ट अनुशंसाएँ (सिंथेटिक मेट्रिक्स स्पष्ट रूप से चिह्नित)।",
      "results.title": "उपलब्ध इंटरसिटी बसें",
      "results.subtitle": "2026-12-01 09:00 के बाद प्रस्थान करने वाली आगामी बसें",
      "companion.title": "स्मार्ट ट्रैवल साथी और नीति सहायता",
      "companion.subtitle": "यात्रा खोज, रद्द करने के नियम या व्यवधान अलर्ट के बारे में प्रश्न पूछें।",
      "bookings.title": "मेरी यात्राएँ, भुगतान और बोर्डिंग पास",
      "bookings.subtitle": "किराया विवरण, डिजिटल बोर्डिंग पास, व्यवधान रिकवरी या बुकिंग रद्दीकरण देखें।",
      "routes.title": "लोकप्रिय इंटरसिटी रूट",
      "trust.title": "ऑपरेटर फ़्लीट और विश्वसनीयता निर्देशिका",
      "trust.subtitle": "डेटाबेस पूर्ति आँकड़ों के साथ सिंथेटिक ऑपरेटर प्रोफ़ाइल।",
      "profile.title": "यात्री प्रोफ़ाइल और पसंद",
      "help.title": "सहायता केंद्र और सपोर्ट टिकट",
      "op.title": "ऑपरेशंस कमांड सेंटर",
      "op.releaseHolds": "पुराने होल्ड मुक्त करें (>15m)",
      "cond.title": "कंडक्टर मोबाइल बोर्डिंग गेट",
      "cond.subtitle": "डिजिटल बोर्डिंग टोकन सत्यापित करें और दोहरी बोर्डिंग रोकें।",
    },
  };

  function applyLanguage(lang) {
    const code = TRANSLATIONS[lang] ? lang : "en";
    const dict = TRANSLATIONS[code];
    document.documentElement.setAttribute("lang", code);
    localStorage.setItem(STORAGE_KEY, code);

    const nodes = document.querySelectorAll("[data-i18n]");
    for (let i = 0; i < nodes.length; i += 1) {
      const key = nodes[i].getAttribute("data-i18n");
      if (dict[key]) {
        nodes[i].textContent = dict[key];
      }
    }

    const langBtn = document.getElementById("lang-toggle");
    if (langBtn) {
      langBtn.textContent = code === "en" ? "हिन्दी / EN" : "English / हिं";
      langBtn.setAttribute("aria-pressed", String(code === "hi"));
    }
  }

  function initLanguage() {
    const saved = localStorage.getItem(STORAGE_KEY) || "en";
    applyLanguage(saved);

    const langBtn = document.getElementById("lang-toggle");
    if (langBtn) {
      langBtn.addEventListener("click", function () {
        const next = localStorage.getItem(STORAGE_KEY) === "hi" ? "en" : "hi";
        applyLanguage(next);
      });
    }
  }

  window.SeatDeskLang = {
    TRANSLATIONS: TRANSLATIONS,
    applyLanguage: applyLanguage,
    init: initLanguage,
  };
})(window);
