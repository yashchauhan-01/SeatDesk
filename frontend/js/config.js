/* Runtime configuration for SeatDesk frontend (vanilla JS, no build step required).
 * Local development default: http://127.0.0.1:8000
 * For Vercel production: update API_BASE to your deployed Render URL (e.g. https://seatdesk-api.onrender.com).
 */
(function (window) {
  window.SEATDESK_CONFIG = window.SEATDESK_CONFIG || {
    API_BASE: "http://127.0.0.1:8000",
  };
})(window);
