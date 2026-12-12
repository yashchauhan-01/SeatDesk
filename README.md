# SeatDesk — Intelligent Intercity Mobility & Bus Booking Platform

> **Tagline:** *Travel Smarter. Arrive Better.*

## 1. Project Title and Introduction
**SeatDesk** is an intelligent intercity mobility, seat-inventory, and corridor operations platform built with Python/FastAPI (`backend/`), SQLAlchemy 2.x (compatible with both Supabase PostgreSQL and local SQLite), and a zero-framework vanilla HTML5/CSS3/JavaScript web application (`frontend/`).

Beyond standard reservation CRUD, SeatDesk provides **Smart Journey Intelligence** (multi-factor trip scoring and explanations), **Interactive Seat Comfort Maps** (Lower/Upper sleeper and 2+2 seater decks with seat-level locking), a **Fare Transparency Engine** (itemized base fare, seat fee, tax, fee, and comparison tray), a **Journey Disruption & Recovery System**, a **Simulated Multi-Channel Mock Payment Flow**, and **HMAC-SHA256 Signed Digital Boarding Passes** verified on the Conductor Gate.

All routes, operators, trip timings, and transactions in the seed dataset are synthetic and fictional, evaluated deterministically against a fixed desk clock (`DESK_NOW = "2026-12-01 09:00:00"`).

---

## 2. Problem Statement
Intercity bus corridor operations face four recurring operational challenges:
1. **Real-Time Group Seat Inventory:** Seats are booked in groups (1–6 seats), requiring atomic, race-free seat tracking (`total_seats - active non-cancelled seats`) so buses cannot be overbooked.
2. **Unpaid Hold Contention:** Travellers hold seats at booking start; unpaid holds older than 15 minutes silently block seats until released by operations.
3. **Time-Tiered Cancellation Refunds:** Cancellations occur continuously and refund percentages depend strictly on hours remaining until departure (`90%` at >= 24h, `50%` for 12–24h, `0%` under 12h).
4. **Role Isolation & Assistance:** Passengers, Conductors, and Operations Managers must enforce strict server-side access boundaries while supporting natural-language trip search and passenger policy lookups.

---

## 3. Project Objectives
- Model seat inventory, reservations, and immutable financial ledger entries cleanly across five normalized tables.
- Enforce bcrypt password hashing, HS256 JWT authentication, server-side pricing, and FastAPI role-based access control (RBAC).
- Prevent concurrent PostgreSQL double-booking via row-level locking (`SELECT ... FOR UPDATE`).
- Provide offline-capable natural-language trip parsing and semantic policy search (`mock_llm.py`) with optional Google Gemini (`google-genai`) integration.
- Deliver a responsive, light/dark-themed, bilingual (English / Hindi) plain HTML/CSS/JS frontend deployable cleanly on Vercel alongside Render + Supabase.

---

## 4. Technology Stack
- **Backend:** Python `3.11.9`, FastAPI `0.165.2`, Starlette `1.10.0`, Uvicorn `0.56.0`, Pydantic `2.14.4`
- **Database & ORM:** SQLAlchemy `2.1.10` (`DeclarativeBase`, `mapped_column`), `psycopg[binary]` `3.3.10` (PostgreSQL v3 / Supabase), SQLite (local development & tests)
- **Security & Config:** `bcrypt` `5.1.0`, `PyJWT` `2.15.1`, `python-dotenv` `1.2.4`
- **Frontend:** HTML5, CSS3 (modular stylesheets), Vanilla JavaScript (ES6+, zero build system)
- **AI / Assistant:** `mock_llm.py` + `advisories.py` (default offline mode), optional `google-genai` (`LLM_MODE=gemini`)
- **Testing & Hosting:** `pytest` `9.2.0`, `httpx` `0.29.0`, Supabase (PostgreSQL), Render (Backend), Vercel (Frontend)

---

## 5. System Architecture
The application separates presentation (`frontend/`), API routing (`backend/routers/`), domain/concurrency services (`backend/services/`), security/JWT enforcement (`backend/security.py`), ORM persistence (`backend/models.py`, `backend/db.py`), and algorithms/AI parsing (`backend/algo.py`, `backend/llm_client.py`). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full architecture notes, `LEFT JOIN` vs `INNER JOIN` analysis, and security design.

---

## 6. Features
- **Smart Journey Intelligence & Comparison:** Scores upcoming trips across fare, duration, preferred departure window, seat preference match, and historical DB fulfillment rate (`POST /trips/recommend`), displaying clear explanations and a side-by-side comparison tray (metrics explicitly marked synthetic).
- **Interactive Seat Comfort Map & Group Travel:** Renders deck-aware coach layouts (`GET /trips/{id}/seats` for Sleeper Lower/Upper and Seater 2+2), displays Window/Aisle/Extra-Legroom pricing, captures group passenger details (1–6 seats), and prevents double-booking via seat allocations + DB locking.
- **Fare Transparency Engine:** Calculates itemized pre-booking quotes (`POST /bookings/quote`: base corridor fare, seat comfort premium, included 5% GST, platform fee, discount) with zero hidden fees.
- **Trip Search & Seat Inventory:** Case-insensitive exact corridor filtering (`origin`, `destination`, `bus_type`), max fare filtering, pagination, client sorting, and live remaining-seat computation.
- **Simulated Mock Payment Gateway & Ledger:** Multi-channel payment testing (`upi_mock`, `card_mock`, `wallet_mock`) supporting both simulated success and simulated failure states (`POST /payments/initiate`, `POST /payments/{id}/confirm`), duplicate payment prevention, and payment history (`GET /payments/history`).
- **Digital Boarding Pass & Conductor Gate Verification:** Generates deterministic QR visuals + HMAC-SHA256 signed tokens (`GET /bookings/{id}/boarding-pass`) and blocks duplicate boarding scans on `POST /conductor/verify-pass`.
- **Journey Disruption & Recovery System:** Publishes simulated disruption advisories (`delay`, `cancellation`, `boarding_change`, `route_diversion`), lets affected passengers claim 100% refunds or transfer free to alternative corridor trips (`POST /bookings/{id}/recover`).
- **Operator Command Desk:** Net ledger revenue (`charges - refunds`), occupancy %, cancellation rate, live DB bar charts (`GET /operator/analytics`), trip scheduling (`POST /operator/trips`), disruption command center, List/Map fleet view (visual placeholder map), searchable/paginated booking management, stale-hold cleanup (`>15m`), and combined timetables (`merge_sorted`).
- **Passenger Profile, Trust Profiles & Help Centre:** Saved travel preferences, password change (`PATCH /profile/password`), synthetic Operator Fleet profiles (`GET /operators`), FAQ search, and support tickets (`POST /tickets`).
- **Smart Travel Companion & AI/Policy Search:** Personalized travel companion (`POST /companion/ask`), free-text trip search (`POST /ai/search`), and cosine-similarity advisory ranking (`GET /advisories/search`).
- **Theme, Language & Auth UI:** Light/Dark theme persistence, centralized English/Hindi switcher, local development CORS (`localhost:5500` & `127.0.0.1:5500`), Pydantic validation error parsing, and optional Firebase provider status reporting.

---

## 7. User Roles
- **Passenger (`passenger`):** Registers new accounts, searches upcoming trips, holds seats, completes dummy payments, cancels own bookings with refund computation, and views own booking history.
- **Operator (`operator`):** Views net revenue and corridor KPIs, inspects all bookings and passenger summaries, releases stale unpaid holds older than 15 minutes, compares operator timetables, and updates boarding/completion states.
- **Conductor (`conductor`):** Accesses upcoming boarding manifests (`GET /conductor/manifest`) and transitions confirmed bookings through `boarded -> completed` (`PATCH /bookings/{id}/status`). Cannot view operator financial summaries or `GET /bookings`.

---

## 8. AI and Advisory Features
- **Free-Text Trip Search (`POST /ai/search`):** Uses `extract_trip_query(text)` in `backend/llm_client.py`. In default `LLM_MODE=mock`, `mock_parse_trip_request` turns sentences like `"Pune to Goa under 800"` into structured JSON validated against `TripQuery` (explicitly nullable fields). Unrecognized or unsupported queries return `502`. Setting `LLM_MODE=gemini` with `GEMINI_API_KEY` enables Google Gemini (`google-genai`).
- **Policy Advisory Search (`GET /advisories/search`):** Embeds the query and all 8 rules in `backend/advisories.py` (`title + " " + text`) via `mock_embed`, ranks matches using hand-written `cosine_similarity(a, b)`, rounds scores to 4 decimals, and sorts descending by score then ascending by `id`.

---

## 9. Database Schema Overview
Core five Part-A relational tables plus seven extended mobility tables defined in `backend/models.py`:
1. `users`: `id` (PK), `email` (`String(255)`, unique, not null), `password_hash` (`String(255)`, not null), `full_name` (`String(100)`, not null), `role` (`String(20)`, default `'passenger'`, checked `passenger | operator | conductor`).
2. `routes`: `id` (PK), `origin` (`String(50)`), `destination` (`String(50)`), `distance_km` (`Integer`).
3. `trips`: `id` (PK), `route_id` (FK -> `routes.id`), `operator` (`String(50)`), `departure_at` (`String(19)`), `bus_type` (`String(20)`), `fare_inr` (`Integer`), `total_seats` (`Integer`).
4. `bookings`: `id` (PK), `trip_id` (FK -> `trips.id`), `passenger_id` (FK -> `users.id`), `seats` (`Integer`), `amount_inr` (`Integer`), `status` (`String(20)`, default `'held'`), `created_at` (`String(19)`).
5. `ledger`: `id` (PK), `booking_id` (FK -> `bookings.id`), `entry_type` (`String(10)`, `charge | refund`), `amount_inr` (`Integer`).
6. `passenger_preferences`: `user_id` (PK/FK -> `users.id`), phone, seat/zone/berth/budget/window preferences, accessibility notes, emergency contact, saved routes JSON.
7. `operator_profiles`: `id` (PK), `operator_name` (unique), `fleet_size`, `amenities_json`, `description`, `support_phone`, `is_synthetic_profile`.
8. `seat_allocations`: `id` (PK), `trip_id` (FK), `booking_id` (FK), `seat_code`, `seat_type`, `deck`, `premium_inr`, `status` (prevents double-booking specific seats).
9. `booking_metadata`: `booking_id` (PK/FK -> `bookings.id`), itemized fare columns (`base_fare_inr`, `seat_premium_inr`, `tax_inr`, `platform_fee_inr`, `discount_inr`), `boarding_point`, `dropping_point`, `passengers_json`, HMAC `boarding_token`, `payment_status`, `payment_reference`.
10. `disruption_events`: `id` (PK), `trip_id` (FK), `event_type`, `severity`, `delay_minutes`, `title`, `description`, `new_boarding_point`, `status`, `is_simulated`, `created_at`.
11. `payment_transactions`: `id` (PK), `booking_id` (FK), `passenger_id` (FK), `payment_method`, `amount_inr`, `status` (`initiated | succeeded | failed`), `reference_code`, `failure_reason`, `created_at`.
12. `support_tickets`: `id` (PK), `user_id` (FK), `booking_id` (FK nullable), `category`, `subject`, `message`, `rating`, `status`, `created_at`.

---

## 10. Project Folder Structure
```text
SeatDesk/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── db.py
│   ├── models.py
│   ├── schemas.py
│   ├── security.py
│   ├── load_seed.py
│   ├── seed_data.py
│   ├── mock_llm.py
│   ├── advisories.py
│   ├── algo.py
│   ├── llm_client.py
│   ├── requirements.txt
│   ├── .python-version
│   ├── .env.example
│   ├── routers/            # auth.py, profile.py, trips.py, bookings.py, operator.py, assistant.py
│   ├── services/           # booking_service.py, trip_service.py, refund_service.py, seat_service.py, boarding_service.py, payment_service.py, disruption_service.py, intelligence_service.py, notification_service.py
│   ├── sql/reports.sql     # Analytical SQL queries R1-R5
│   └── tests/              # Automated pytest suites
├── frontend/
│   ├── index.html
│   ├── vercel.json
│   ├── css/                # variables.css, reset.css, themes.css, layout.css, components.css, animations.css, responsive.css
│   ├── js/                 # config.js, theme-init.js, ui.js, api.js, theme.js, language.js, navigation.js, auth.js, seatmap.js, dashboard.js, app.js
│   └── assets/             # Coral SeatDesk SVG logo + local bus & highway photography (.jpg)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEPLOYMENT.md
│   └── DEMO_SCRIPT.md
├── .gitignore
├── .env.example
└── README.md
```

---

## 11. Local Installation Requirements
- **Python:** 3.11+ (tested with Python `3.11.9`, pinned in `backend/.python-version`)
- **Git:** Any recent version
- **Browser:** Modern Chrome, Edge, or Firefox (no Node.js, npm, or frontend build tool required)

---

## 12. Backend Setup
Run from a clean clone (Windows PowerShell):

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python load_seed.py
uvicorn main:app --reload --port 8000
```

On macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python load_seed.py
uvicorn main:app --reload --port 8000
```

---

## 13. Frontend Setup
Open a second terminal (leaving the backend running on port `8000`):

```powershell
cd frontend
py -m http.server 5500
```

Verify `frontend/js/config.js` points to `http://127.0.0.1:8000`, then open either `http://localhost:5500` or `http://127.0.0.1:5500` in your browser (both origins are permitted by default development `CORS_ORIGINS`).

---

## 14. Environment Variables
Copy `backend/.env.example` to `backend/.env` for local runs, or configure these keys in Render's **Environment** tab:

| Variable | Default / Example | Required | Description |
|---|---|---|---|
| `ENVIRONMENT` | `development` (`production` on Render) | Yes | Rejects missing/placeholder `JWT_SECRET` when `production` |
| `DATABASE_URL` | `sqlite:///./seatdesk.db` | Yes | SQLite locally or Supabase PostgreSQL URI in production |
| `JWT_SECRET` | `seatdesk-dev-only-jwt-secret-key-2026-32chars` | Yes | >=32 char HS256 signing key (must be replaced in production) |
| `JWT_EXPIRE_MINUTES` | `60` | Yes | Real-UTC token expiry duration in minutes |
| `CORS_ORIGINS` | `http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501` | Yes | Comma-separated allowed origins (add your Vercel URL on Render) |
| `LLM_MODE` | `mock` | No | `mock` (offline deterministic parser) or `gemini` |
| `GEMINI_API_KEY` | *(blank)* | No | Required only if `LLM_MODE=gemini` |
| `GEMINI_MODEL` | `gemini-2.5-flash` | No | Gemini model ID when `LLM_MODE=gemini` |
| `GEMINI_FALLBACK_TO_MOCK` | `false` | No | Set `true` to fall back to `mock_llm.py` on Gemini errors |
| `FIREBASE_*` / `GOOGLE_APPLICATION_CREDENTIALS` | *(blank)* | No | Optional Firebase ID token verification for Google/Apple/Phone |

---

## 15. Supabase PostgreSQL Configuration
`backend/db.py` supports `postgresql://`, `postgres://`, and `postgresql+psycopg://` via `psycopg[binary]` (`3.3.10`):
- Automatically rewrites `postgres://` and `postgresql://` to `postgresql+psycopg://`.
- Automatically enables `sslmode=require` for non-local PostgreSQL hosts when absent from the URL.
- Configures `prepare_threshold=None` for Supabase PgBouncer pooler compatibility, using `NullPool` on transaction pooler port `6543` and `QueuePool` (`pool_pre_ping=True`, `pool_recycle=300`, `pool_size=5`, `max_overflow=10`) on session pooler port `5432` or direct connections.
- Uses row-level `SELECT ... FOR UPDATE` locks in `backend/services/booking_service.py` on PostgreSQL to prevent concurrent overbooking and double charges/refunds.

---

## 16. Database Initialization
**Important:** `python load_seed.py` (with no flags) calls `Base.metadata.drop_all()` and destroys all existing rows. Never run it in Render's start command or against live user data.

- **Non-destructive schema creation (production):**
  ```powershell
  python load_seed.py --schema-only
  ```
- **Safe initial demo seeding (inserts only if `users` table is empty):**
  ```powershell
  python load_seed.py --if-empty
  ```
- **Deterministic local/demo reset (drops & recreates tables; syncs PostgreSQL sequences):**
  ```powershell
  python load_seed.py
  # Expected output:
  # loaded: users=20 routes=10 trips=50 bookings=110 ledger=102
  ```

---

## 17. API Documentation
FastAPI automatically generates interactive OpenAPI documentation:
- **Swagger UI:** `http://127.0.0.1:8000/docs` (or `https://<your-render-service>.onrender.com/docs`)
- **ReDoc:** `http://127.0.0.1:8000/redoc`
- **OpenAPI JSON:** `http://127.0.0.1:8000/openapi.json`

Use **Authorize** in Swagger UI with `Bearer <access_token>` obtained from `POST /auth/login`.

---

## 18. API Endpoint Table
| Method & Path | Role Required | Success | Failure Statuses |
|---|---|---|---|
| `GET /health` | Anyone | `200` | — |
| `POST /auth/register` | Anyone | `201` | `400`, `422` |
| `POST /auth/login` | Anyone | `200` | `401`, `422` |
| `GET /auth/me` | Any signed-in user | `200` | `401` |
| `POST /auth/logout` | Anyone | `200` | — |
| `GET /auth/providers` | Anyone | `200` | — |
| `POST /auth/firebase` | Anyone (valid ID token) | `200` | `401`, `501` |
| `GET /profile`, `PUT /profile`, `PATCH /profile/password` | Signed-in user | `200` | `400`, `401`, `422` |
| `GET /tickets`, `POST /tickets` | Signed-in user | `200` / `201` | `401`, `403`, `404`, `422` |
| `GET /trips` | Anyone | `200` | `422` |
| `POST /trips/recommend` | Anyone | `200` | `422` |
| `GET /trips/{trip_id}`, `/details`, `/seats` | Anyone | `200` | `404`, `422` |
| `GET /operators`, `GET /disruptions` | Anyone | `200` | — |
| `GET /routes`, `GET /routes/{route_id}/timetable` | Anyone | `200` | `404`, `422` |
| `POST /bookings/quote` | Anyone | `200` | `400`, `404`, `422` |
| `POST /bookings` | `passenger` | `201` | `400`, `401`, `403`, `404`, `422` |
| `GET /bookings`, `GET /bookings/enriched` | `passenger` (own), `operator` (all) | `200` | `401`, `403`, `422` |
| `POST /bookings/{booking_id}/pay` | `passenger` (owner) | `200` | `400`, `401`, `403`, `404` |
| `POST /payments/initiate`, `/{id}/confirm`, `GET /payments/history` | `passenger` | `200` / `201` | `400`, `401`, `403`, `404` |
| `GET /bookings/{booking_id}/boarding-pass` | Owner, `operator`, `conductor` | `200` | `401`, `403`, `404` |
| `POST /bookings/{booking_id}/recover` | `passenger` (owner) | `200` | `400`, `401`, `403`, `404`, `422` |
| `PATCH /bookings/{booking_id}/status` | `operator`, `conductor` | `200` | `400`, `401`, `403`, `404`, `422` |
| `POST /bookings/{booking_id}/cancel` | `passenger` (owner) | `200` | `400`, `401`, `403`, `404` |
| `GET /conductor/manifest`, `POST /conductor/verify-pass` | `operator`, `conductor` | `200` | `400`, `401`, `403`, `404` |
| `GET /operator/summary`, `/analytics`, `/bookings-enriched`, `/customers` | `operator` | `200` | `401`, `403` |
| `POST /operator/release-stale-holds`, `POST /operator/trips` | `operator` | `200` / `201` | `401`, `403`, `404`, `422` |
| `GET /operator/disruptions`, `POST /operator/disruptions`, `PATCH .../resolve` | `operator` | `200` / `201` | `401`, `403`, `404`, `422` |
| `POST /companion/ask`, `POST /ai/search`, `GET /advisories/search` | Anyone | `200` | `422`, `502` |

---

## 19. Authentication Instructions
- **Email/Password JWT:** Submit `POST /auth/login` with JSON `{"email": "...", "password": "..."}`. Include `Authorization: Bearer <access_token>` on protected requests.
- **New Passengers:** Register via `POST /auth/register` (`{"email", "password", "full_name"}`; passwords must be 8 characters to 72 UTF-8 bytes; new accounts always receive `role="passenger"`).
- **Optional Firebase Providers:** Phone OTP, Google, and Apple tabs check `GET /auth/providers`. Without Firebase credentials, no fake sign-in or fake OTP is simulated.

---

## 20. Demo Account Credentials
All seeded synthetic users share the demonstration password `SeatDesk@2026`:

| Role | Email | Full Name | Primary Capabilities |
|---|---|---|---|
| `operator` | `ops.manager@seatdesk.test` | Ops Manager | Operator KPIs, release stale holds, all bookings, customers |
| `operator` | `ops.lead@seatdesk.test` | Ops Lead | Operator KPIs and fleet operations |
| `conductor` | `conductor.one@seatdesk.test` | Conductor One | Boarding manifest & `boarded`/`completed` updates |
| `conductor` | `conductor.two@seatdesk.test` | Conductor Two | Boarding manifest & `boarded`/`completed` updates |
| `passenger` | `aarav@mail.test` | Aarav Rao | Search, hold seats, dummy pay, cancel/refund |
| `passenger` | `diya@mail.test` | Diya Rao | Search, hold seats, dummy pay, cancel/refund |

*(Additional seeded passenger accounts: `kabir@mail.test`, `meera@mail.test`, `rohan@mail.test`, `isha@mail.test`, `vivaan@mail.test`, `anaya@mail.test`, `arjun@mail.test`, `saanvi@mail.test`, `dev@mail.test`, `tara@mail.test`, `ishaan@mail.test`, `riya@mail.test`, `nikhil@mail.test`, `pooja@mail.test`.)*

---

## 21. Render Deployment
Full step-by-step instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Summary:
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Required Env Vars:** `ENVIRONMENT=production`, `DATABASE_URL` (Supabase URI), `JWT_SECRET` (>=32 random chars), `JWT_EXPIRE_MINUTES=60`, `CORS_ORIGINS` (Vercel URL), `LLM_MODE=mock`.

---

## 22. Vercel Deployment
Full step-by-step instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Summary:
- **Root Directory:** `frontend`
- **Framework Preset:** `Other`
- **Build Command:** *(empty — no build step)*
- **Output Directory:** `.`
- **API URL Configuration:** Update `API_BASE` inside `frontend/js/config.js` to your Render HTTPS URL (e.g. `https://<service>.onrender.com`), then update `CORS_ORIGINS` on Render to match your live Vercel URL.

---

## 23. Deployment URLs
*(Update these placeholders after completing manual Render, Vercel, and Supabase deployment steps.)*

- **Frontend Live URL (Vercel):** `https://<your-vercel-project>.vercel.app` *(pending manual deployment)*
- **Backend API URL (Render):** `https://<your-render-service>.onrender.com` *(pending manual deployment)*
- **Backend Health Check:** `https://<your-render-service>.onrender.com/health` *(pending manual deployment)*
- **Swagger UI Documentation:** `https://<your-render-service>.onrender.com/docs` *(pending manual deployment)*

---

## 24. Post-Deployment Testing
After deploying to Render + Vercel + Supabase, verify:
1. `GET https://<render-url>/health` returns `200 {"status": "ok"}`.
2. `GET https://<render-url>/docs` loads Swagger UI.
3. `OPTIONS /bookings` with `Origin: https://<vercel-url>` returns `Access-Control-Allow-Origin: https://<vercel-url>`, while an unauthorized origin returns `400`.
4. Register, sign in (`diya@mail.test`), search `Pune -> Goa`, hold 1 seat, complete dummy payment, verify cancellation refund, verify Operator KPIs (`ops.manager@seatdesk.test`), and verify Conductor boarding (`conductor.one@seatdesk.test`).

### Verified Local Checkpoints (`R1`–`R5`, `W01`–`W28`, Part C & `F1`–`F10`)

- **Seed Loader Repeatability:** `loaded: users=20 routes=10 trips=50 bookings=110 ledger=102` (verified twice in a row).
- **SQL Reports (`backend/sql/reports.sql`):**
  - `R1`: 10 routes matching expected non-cancelled bookings, seats, and INR sums (`Bengaluru-Chennai: 6/24/16440` ... `Pune-Mumbai: 8/21/6620`).
  - `R2`: `AC Seater` (`67750`), `AC Sleeper` (`70000`); `Non-AC Seater` (`57450`) excluded.
  - `R3`: Empty trips `[13, 17, 20, 50]` with `bookings = 0`. *(An `INNER JOIN` returns 46 trips with bookings; `COUNT(*)` would report 1 per empty trip because `LEFT JOIN` emits a `NULL`-extended row that `COUNT(*)` counts, whereas `COUNT(b.id)` ignores `NULL`s.)*
  - `R4`: Stale held booking IDs `[8, 11, 14, 25, 28, 58, 63, 78, 104, 105, 106, 107]`.
  - `R5`: `charge` (`90`, `195670`), `refund` (`12`, `12965`); net `182705`.
- **Walkthrough `W01`–`W28`, CORS & Security:** All 28 steps verified; tampered/expired/wrong-secret JWTs rejected (`401`); `notifications.log` written post-response (`booking 111: ...`); `CORS` allows `http://localhost:5500` (`200`) and rejects `http://evil.test` (`400`); final ledger has `105` rows (`14` refunds).
- **Part C:** Timetable route 1 returns `[2, 3, 4, 5]`; AI search returns exact checkpoint IDs and `502` on unsupported queries; cosine units match within `1e-9` and advisory rankings match within `±0.0005`.
- **Browser `F1`–`F10` (Headless Playwright on `http://localhost:5500`):** All 10 checkpoints verified, Dark Mode & Hindi persistence verified across reload, Operator & Conductor views verified, and `0` horizontal overflow verified at `1280x800`, `768x1024`, and `375x812`.

---

## 25. Algorithms and Complexity
All five functions in `backend/algo.py` use only the Python standard library:

| Function | Approach | Time Complexity | Measured Result |
|---|---|---|---|
| `merge_sorted(a, b, key=lambda x: x)` | Two-pointer pass (`<=` keeps `a` first on ties) | `O(n + m)` | Powers `/routes/{route_id}/timetable` |
| `second_highest_fare(fares)` | Single pass tracking top two distinct values | `O(n)` | `1500` on 50 seed trips |
| `duplicate_bookings(bookings)` | Single-pass frequency dict + sorted duplicates | `O(n + k log k)` | `[(6, 15), (15, 48), (18, 47), (20, 43)]` |
| `pairs_for_budget_nested(fares, budget)` | Nested `(i, j)` loops (`i < j`) | `O(n^2)` | `1225` comparisons (`50 * 49 / 2`) |
| `pairs_for_budget_hashed(fares, budget)` | Hash map of earlier indices + sort matched pairs | `O(n)` pass (`O(p log p)` sort) | `50` dictionary lookups |

Dictionary lookup count (`50`) does not grow quadratically with the list length because Python dictionary lookups compute key hashes in expected `O(1)` time regardless of how many earlier fares are indexed.

---

## 26. Automated Testing
Run all backend, algorithm, database, security, and deployment readiness tests from `backend/` (or from repo root targeting `backend/tests`):

```powershell
cd backend
pytest -v
```

Syntax and dependency checks:

```powershell
python -m compileall backend
pip check
```

---

## 27. Known Limitations
- **Synthetic Data & Fixed Desk Clock:** Routes, operators, fares, and bookings are synthetic (`seed_data.py`), and booking/refund cutoffs use fixed `DESK_NOW = "2026-12-01 09:00:00"` rather than real-world wall time.
- **Dummy Payment Only:** `POST /bookings/{id}/pay` simulates payment without a real payment gateway or card collection.
- **Ephemeral Notification Log:** `notifications.log` is written to local container disk in `backend/`; on Render's ephemeral filesystem it resets across restarts.
- **Optional External Services:** Hosted Gemini (`LLM_MODE=gemini`), Firebase Auth (Google/Apple/Phone OTP), and live Supabase/Render/Vercel instances require external account credentials and manual cloud provisioning before live use.
- **Operator Map View:** The Bus Management Map toggle renders a clean static corridor SVG placeholder without live GPS telemetry.

---

## 28. Future Enhancements
- Replace `notifications.log` with persistent email/SMS webhooks or an external queue.
- Integrate a real payment gateway (Razorpay / Stripe) with signed webhook verification.
- Enable live Firebase Authentication (`firebase-admin`) and Google Gemini (`google-genai`) via configured production keys.
- Add database migrations (Alembic) for zero-downtime schema evolution beyond initial provisioning.

---

## 29. Demo Instructions
Follow the structured 5-minute walkthrough and narration guide in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), including offline local fallback instructions if cloud cold-starts or internet issues occur.

---

## 30. Author / Project Information
- **Project:** SeatDesk — Intercity Bus Seat-Inventory & Booking Platform (Capstone IV)
- **Repository Branch:** `main`
- **Documentation:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
