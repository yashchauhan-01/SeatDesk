/* Centralized English / Hindi Translations */
(function (window) {
  const STORAGE_KEY = "seatdesk_lang";

  const TRANSLATIONS = {
    en: {
      "nav.tickets": "Bus Tickets",
      "nav.offers": "Offers",
      "nav.track": "Track Booking",
      "nav.help": "Help",
      "nav.bookings": "My Bookings",
      "nav.signin": "Sign In",
      "nav.signup": "Sign Up",
      "nav.logout": "Log Out",
      "hero.title": "Every Journey Has a Better Way.",
      "hero.subtitle": "Discover comfortable buses, transparent fares and smarter ways to travel across India.",
      "search.origin": "From",
      "search.destination": "To",
      "search.date": "Journey Date",
      "search.maxFare": "Max Fare",
      "search.submit": "Search Buses",
      "offers.title": "Exclusive Travel Offers",
      "offers.subtitle": "Illustrative demonstration offers clearly labelled as sample promos.",
      "routes.title": "Popular Routes Across India",
      "routes.subtitle": "Synthetic intercity schedules with live database starting fares and distances.",
      "home.recommended": "Recommended Journeys",
      "home.recommendedSub": "Modern coach departures scored across fare, speed, comfort, and reliability.",
      "why.title": "Why Travel With SeatDesk",
      "exp.title": "More Than a Ticket. A Better Journey.",
      "bookings.title": "My Bookings",
      "bookings.subtitle": "Manage upcoming journeys, view boarding passes, or inspect completed trips.",
      "help.title": "Help Centre & Travel Companion",
      "help.subtitle": "Ask booking questions, search corridor policies, or reach support.",
      "profile.title": "Account & Travel Preferences",
      "op.title": "Operations Overview",
      "cond.title": "Conductor Gate",
    },
    hi: {
      "nav.tickets": "बस टिकट",
      "nav.offers": "ऑफ़र",
      "nav.track": "बुकिंग ट्रैक करें",
      "nav.help": "सहायता",
      "nav.bookings": "मेरी बुकिंग",
      "nav.signin": "लॉग इन",
      "nav.signup": "साइन अप",
      "nav.logout": "लॉग आउट",
      "hero.title": "हर सफ़र का एक बेहतर रास्ता।",
      "hero.subtitle": "पूरे भारत में आरामदायक बसें, पारदर्शी किराया और स्मार्ट यात्रा चुनें।",
      "search.origin": "कहाँ से",
      "search.destination": "कहाँ तक",
      "search.date": "यात्रा तिथि",
      "search.maxFare": "अधिकतम किराया",
      "search.submit": "बसें खोजें",
      "offers.title": "विशेष यात्रा ऑफ़र",
      "offers.subtitle": "डेमो प्रचार ऑफ़र (स्पष्ट रूप से नमूने के रूप में चिह्नित)।",
      "routes.title": "भारत के लोकप्रिय रूट",
      "routes.subtitle": "लाइव डेटाबेस शुरुआती किराए और दूरी के साथ सिंथेटिक इंटरसिटी रूट।",
      "home.recommended": "अनुशंसित यात्राएँ",
      "home.recommendedSub": "किराया, गति, आराम और विश्वसनीयता के आधार पर चुनिंदा बसें।",
      "why.title": "SeatDesk क्यों चुनें",
      "exp.title": "सिर्फ़ एक टिकट नहीं, एक बेहतर सफ़र।",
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
