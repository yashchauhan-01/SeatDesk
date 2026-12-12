# SeatDesk 5-Minute Live Demonstration Script

**Audience:** Project mentors, evaluators, and peers  
**Target Duration:** 5 minutes  
**Backup Mode:** Run locally (`http://localhost:5500` + `http://127.0.0.1:8000`) if internet or cloud cold-start latency occurs.

---

## Pre-Demo Checklist (2 Minutes Before Presenting)
- Ensure Render API (`/health`) and Vercel frontend are awake (Render free tier sleeps after inactivity—hit `/health` once beforehand).
- Keep demo credentials ready:
  - Passenger: `diya@mail.test` / `SeatDesk@2026` (or `aarav@mail.test` / `SeatDesk@2026`)
  - Operator: `ops.manager@seatdesk.test` / `SeatDesk@2026`
  - Conductor: `conductor.one@seatdesk.test` / `SeatDesk@2026`
- Open three tabs:
  1. Live SeatDesk Frontend (`https://<vercel-url>` or `http://localhost:5500`)
  2. Swagger UI (`https://<render-url>/docs` or `http://127.0.0.1:8000/docs`)
  3. GitHub Repository (`main` branch)

---

## Segment-by-Segment Script

### 0:00–0:30 — Introduction & Problem Statement
- **Screen:** SeatDesk Passenger Homepage hero (`"Your Journey Begins With The Right Seat."`), toggle Light/Dark mode and English/Hindi briefly.
- **Narration:**
  > "SeatDesk is a role-based intercity bus booking and corridor operations platform built with FastAPI, PostgreSQL on Supabase, and a zero-framework HTML/CSS/JavaScript frontend. Intercity bus corridors deal with four operational problems: group bookings competing for limited seats, unpaid holds blocking inventory, time-tiered cancellation refunds, and strict separation between passengers, conductors, and operations managers."

### 0:30–1:15 — Passenger Sign-In & Trip Search
- **Screen:** Passenger Homepage search form and Sign-In card.
- **Actions:**
  1. Filter `From = Pune`, `To = Goa`, click **Search Buses** -> show 4 upcoming trips and live seat counts.
  2. Enter `Max Fare = 0` -> demonstrate client validation (`"Max fare must be a positive whole number"`, zero network request sent).
  3. Clear `Max Fare`, sign in as `diya@mail.test` / `SeatDesk@2026` -> message displays `"Logged in as diya@mail.test"` and JWT is stored.
- **Narration:**
  > "Passengers can search upcoming buses using case-insensitive corridor and fare filters, switch between English and Hindi, and sign in with bcrypt-verified JWT authentication."

### 1:15–2:00 — Seat Comfort Map, Fare Transparency, Mock Payment & Boarding Pass
- **Screen:** Smart Journey Intelligence card -> **Select Seats & Fare** modal, **Mock Payment Gateway** modal, and **My Journeys**.
- **Actions:**
  1. Show Smart Journey Intelligence scores, clear recommendation explanations, and **+ Compare** side-by-side tray.
  2. Click **Select Seats & Fare** on a Pune -> Goa trip -> pick Lower/Upper deck seats -> inspect live **Fare Transparency** breakdown (base fare, seat selection fee, 5% GST, platform fee) and group passenger inputs.
  3. Click **Hold Selected Seats & Proceed to Pay** -> test **Simulate Failure** once (booking stays Held safely), then click **Pay Now (Mock Success)** -> booking transitions to `confirmed` and writes a `charge` ledger row.
  4. Click **Boarding Pass** -> present deterministic SVG QR + HMAC token (`SD-...`) and copy the token for Conductor Gate scanning.
- **Narration:**
  > "SeatDesk prevents double-booking at both the seat-code allocation and PostgreSQL `FOR UPDATE` levels, decomposes fares transparently prior to checkout, and issues HMAC-signed digital boarding tokens validated by the conductor."

### 2:00–2:45 — Conductor Verification, Operator Analytics & Disruption Recovery
- **Screen:** Role Switcher -> **Conductor**, then **Operator Desk**.
- **Actions:**
  1. Sign in as `conductor.one@seatdesk.test` / `SeatDesk@2026` -> paste the copied `SD-...` boarding token into **Verify & Board** -> observe verification success, then submit the same token again to show **Duplicate scan blocked**.
  2. Sign in as `ops.manager@seatdesk.test` / `SeatDesk@2026` and click **Operator Desk**.
  3. Show live DB KPI cards, **Corridor & Coach Revenue Bar Charts**, **Schedule New Trip**, **Simulated Disruption Command Center** (`Publish Advisory` / `Resolve`), **List / Map** toggle, **Combined Operator Timetable** (`merge_sorted`), and **Release Stale Holds (>15m)**.
- **Narration:**
  > "Conductors get a touch-first mobile boarding gate with one-time HMAC token verification, while Operations Managers monitor live corridor charts, manage simulated disruption advisories (unlocking 100% refunds or free alternative-trip rebooking for affected passengers), and release stale unpaid holds."

### 2:45–3:30 — AI Trip Search & Policy Advisory Search
- **Screen:** **AI Trip & Policy Assistant** panel on Passenger View.
- **Actions:**
  1. Type `"Pune to Goa under 800"` in AI Find -> show parsed JSON filters and matching trips (`2 total match(es)`).
  2. Type `"refund for cancelling a ticket"` in Ask Policy -> show top 3 ranked advisories with cosine similarity scores (`0.4042`, `0.3397`, `0.2981`).
- **Narration:**
  > "Natural-language search validates structured `TripQuery` output via Pydantic v2 before querying trips, defaulting to our deterministic offline `mock_llm.py` and optionally switching to Google Gemini (`LLM_MODE=gemini`). Policy search ranks passenger rules using a hand-written cosine similarity implementation."

### 3:30–4:15 — Architecture, Database & Security Highlights
- **Screen:** `docs/ARCHITECTURE.md` or GitHub `backend/` + `frontend/` tree.
- **Narration:**
  > "The repository separates `backend/` (deployed on Render) and `frontend/` (deployed on Vercel) while keeping SQLite support for automated local testing (`pytest`). All five tables—`users`, `routes`, `trips`, `bookings`, `ledger`—enforce foreign keys and check constraints, `password_hash` is stripped from every response schema, and production mode rejects placeholder JWT secrets."

### 4:15–5:00 — Live Deployment, Swagger UI & Honest Limitations
- **Screen:** Render `/docs` Swagger UI + GitHub repository.
- **Actions:**
  1. Show `/health` and `/docs` interactive OpenAPI endpoints.
  2. Summarize limitations honestly before closing.
- **Narration:**
  > "Here is the interactive OpenAPI documentation at `/docs`. To summarize our current scope honestly: all routes and operators are synthetic demonstration data anchored to a fixed desk clock (`2026-12-01 09:00:00`), payments are simulated without a live gateway, and Google/Apple/Phone OTP via Firebase plus hosted Gemini remain optional until their external credentials are provided. Thank you—I am happy to take questions."

---

## Offline Backup Procedure (If Internet / Cloud Fails)
1. Terminal 1: `cd backend && .\.venv\Scripts\Activate.ps1 && python load_seed.py && uvicorn main:app --port 8000`
2. Terminal 2: `cd frontend && py -m http.server 5500`
3. Verify `frontend/js/config.js` points to `http://127.0.0.1:8000`, then open `http://localhost:5500` and `http://127.0.0.1:8000/docs`.
