/* Centralized English / Hindi Translations */
(function (window) {
  const STORAGE_KEY = "seatdesk_lang";

  const TRANSLATIONS = {
    en: {
      "nav.home": "Home",
      "nav.search": "Search Buses",
      "nav.bookings": "My Bookings",
      "nav.help": "Help",
      "nav.profile": "Profile",
      "nav.signin": "Sign In",
      "nav.signup": "Sign Up",
      "nav.logout": "Log Out",
      "hero.title": "Your next journey, made simpler.",
      "hero.subtitle": "Compare intercity coaches, inspect real seat comfort, and travel with clear pricing.",
      "search.origin": "From",
      "search.destination": "To",
      "search.date": "Journey Date",
      "search.maxFare": "Max Fare",
      "search.submit": "Search Buses",
      "home.recommended": "Recommended Journeys",
      "home.recommendedSub": "Top-rated upcoming departures scored for fare, comfort, and reliability.",
      "home.benefits": "Built for calm intercity travel",
      "bookings.title": "My Bookings",
      "bookings.subtitle": "Manage upcoming journeys, view boarding passes, or review completed trips.",
      "help.title": "Help Centre & Travel Companion",
      "help.subtitle": "Ask booking questions, search corridor policies, or reach support.",
      "profile.title": "Account & Travel Preferences",
      "op.title": "Operations Overview",
      "cond.title": "Conductor Gate",
    },
    hi: {
      "nav.home": "होम",
      "nav.search": "बसें खोजें",
      "nav.bookings": "मेरी बुकिंग",
      "nav.help": "सहायता",
      "nav.profile": "प्रोफ़ाइल",
      "nav.signin": "लॉग इन",
      "nav.signup": "साइन अप",
      "nav.logout": "लॉग आउट",
      "hero.title": "आपकी अगली यात्रा, अब और सरल।",
      "hero.subtitle": "इंटरसिटी बसों की तुलना करें, सीट लेआउट चुनें और पारदर्शी किराए के साथ यात्रा करें।",
      "search.origin": "कहाँ से",
      "search.destination": "कहाँ तक",
      "search.date": "यात्रा तिथि",
      "search.maxFare": "अधिकतम किराया",
      "search.submit": "बसें खोजें",
      "home.recommended": "अनुशंसित यात्राएँ",
      "home.recommendedSub": "किराया, आराम और विश्वसनीयता के आधार पर चुनिंदा आगामी बसें।",
      "home.benefits": "सुलभ इंटरसिटी यात्रा के लिए निर्मित",
      "bookings.title": "मेरी बुकिंग",
      "bookings.subtitle": "आगामी यात्राएँ, बोर्डिंग पास और रद्दीकरण आसानी से प्रबंधित करें।",
      "help.title": "सहायता केंद्र और ट्रैवल साथी",
      "help.subtitle": "बुकिंग प्रश्न पूछें, नीतियाँ खोजें या सपोर्ट टिकट भेजें।",
      "profile.title": "खाता और यात्रा पसंद",
      "op.title": "ऑपरेशंस अवलोकन",
      "cond.title": "कंडक्टर गेट",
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
      if (dict[key]) nodes[i].textContent = dict[key];
    }

    const btns = document.querySelectorAll("#lang-toggle, #mobile-lang-toggle");
    for (let j = 0; j < btns.length; j += 1) {
      btns[j].textContent = code === "en" ? "हिं / EN" : "EN / हिं";
      btns[j].setAttribute("aria-pressed", String(code === "hi"));
    }
  }

  function initLanguage() {
    applyLanguage(localStorage.getItem(STORAGE_KEY) || "en");
    const btns = document.querySelectorAll("#lang-toggle, #mobile-lang-toggle");
    for (let i = 0; i < btns.length; i += 1) {
      btns[i].addEventListener("click", function () {
        applyLanguage(localStorage.getItem(STORAGE_KEY) === "hi" ? "en" : "hi");
      });
    }
  }

  window.SeatDeskLang = {
    TRANSLATIONS: TRANSLATIONS,
    applyLanguage: applyLanguage,
    init: initLanguage,
  };
})(window);
