# SeatDesk — System Architecture

## 1. Project Overview
SeatDesk is an intercity bus seat-inventory, booking, and corridor operations platform built for three user roles: **Passengers**, **Operators**, and **Conductors**. It pairs a role-protected FastAPI REST API (`backend/`) and SQLAlchemy 2.x relational database (PostgreSQL on Supabase for production; SQLite for local development and tests) with a plain HTML5/CSS3/Vanilla JavaScript browser client (`frontend/`).

All routes, bus operators, schedules, and transactions in the default dataset are synthetic and fictional, seeded deterministically against a fixed desk clock (`DESK_NOW = "2026-12-01 09:00:00"`).

## 2. Product Objectives
- Maintain server-verified seat availability (`total_seats - active non-cancelled seats`) using row-level locking on PostgreSQL to prevent concurrent overbooking.
- Separate unpaid seat holds (`held`) from paid reservations (`confirmed`) with a 15-minute stale-hold release operation for operators.
- Enforce strict server-side pricing, time-tiered cancellation refunds, and role-based access control (RBAC).
- Support corridor timetable merging (`merge_sorted`), natural-language trip parsing, and semantic policy search completely offline via deterministic stand-ins, with clean optional switches to Google Gemini and Firebase Authentication.
- Deliver a responsive, accessible, bilingual (English / Hindi), light/dark-themed frontend without build tools or frameworks.

## 3. Technology Stack
- **Backend:** Python 3.11.9, FastAPI 0.165.2, Starlette 1.10.0, Uvicorn 0.56.0, Pydantic v2 (2.14.4)
- **Database & ORM:** SQLAlchemy 2.1.10 (`DeclarativeBase`, `mapped_column`), `psycopg[binary]` 3.3.10 (PostgreSQL v3 / Supabase), SQLite default for local development/tests
- **Security & Config:** bcrypt 5.1.0, PyJWT 2.15.1 (HS256), python-dotenv 1.2.4
- **Frontend:** Plain HTML5, modular CSS3, Vanilla ES6+ JavaScript (zero frameworks, zero bundlers, zero inline styles/handlers)
- **AI / Assistant:** `mock_llm.py` (`mock_parse_trip_request`, `mock_embed`) and `advisories.py` by default; optional `google-genai` when `LLM_MODE=gemini`
- **Deployment & Testing:** Render (Backend), Vercel (Frontend), Supabase (PostgreSQL), `pytest` 9.2.0, `httpx` 0.29.0 (`FastAPI TestClient`)

## 4. Folder Structure
```text
SeatDesk/
├── backend/
│   ├── main.py                  # FastAPI app, lifespan validation, DB error handler, timing/logging, CORS
│   ├── config.py                # Centralized .env settings, CORS_ORIGINS parser, production secret guard
│   ├── db.py                    # SQLAlchemy engine (Postgres/Supabase SSL & pooling + SQLite fallback), init_schema()
│   ├── models.py                # ORM models: User, Route, Trip, Booking, Ledger
│   ├── schemas.py               # Pydantic v2 request/response schemas & TripQuery
│   ├── security.py              # bcrypt hashing, JWT HS256, RBAC dependencies, Firebase provider check
│   ├── load_seed.py             # Safe schema/if-empty CLI (--schema-only, --if-empty) + deterministic reset load()
│   ├── seed_data.py             # Supplied deterministic synthetic data generator
│   ├── mock_llm.py              # Supplied offline LLM & embedding stand-ins
│   ├── advisories.py            # Supplied 8 passenger advisories
│   ├── algo.py                  # 5 standard-library algorithms (merge_sorted, second_highest_fare, etc.)
│   ├── llm_client.py            # Trip query extractor (mock/gemini) and hand-written cosine_similarity
│   ├── requirements.txt         # Pinned Python dependencies including psycopg[binary]
│   ├── .python-version          # Python 3.11.9 runtime pin for Render
│   ├── .env.example             # Development environment template
│   ├── sql/reports.sql          # Analytical SQL reports R1-R5
│   ├── services/                # Business logic: trips, bookings, refunds, seat, boarding, payment, disruption, intelligence, notifications
│   ├── routers/                 # FastAPI routers: auth, profile, trips, bookings, operator, assistant
│   └── tests/                   # Automated pytest suites (DB, W01-W28, Part C, security, deployment)
├── frontend/
│   ├── index.html               # Multi-role SPA markup (Passenger, Operator, Conductor)
│   ├── vercel.json              # Vercel static deployment headers
│   ├── css/                     # Modular CSS (variables, reset, themes, layout, components, animations, responsive)
│   ├── js/                      # config.js, theme-init.js, ui.js, api.js, theme.js, language.js, navigation.js, auth.js, seatmap.js, dashboard.js, app.js
│   └── assets/icons/            # SVG logo mark
├── docs/
│   ├── ARCHITECTURE.md          # System design & architecture decisions
│   ├── DEPLOYMENT.md            # Supabase, Render, Vercel & CORS setup guide
│   └── DEMO_SCRIPT.md           # 5-minute demonstration walkthrough
├── .env.example                 # Root environment template mirror
├── .gitignore                   # Excludes .env, *.db, notifications.log, __pycache__, .venv, .vercel
└── README.md                    # Complete project manual & verification logs
```

## 5. Database Design & Relationships
SeatDesk preserves the five normalized Part-A tables (`users`, `routes`, `trips`, `bookings`, `ledger`) and extends `backend/models.py` with seven non-breaking product tables:
1. **`users`**: `id` (PK), `email` (`String(255)`, unique, not null), `password_hash` (`String(255)`, not null), `full_name` (`String(100)`, not null), `role` (`String(20)`, default `'passenger'`, checked `passenger | operator | conductor`).
2. **`routes`**: `id` (PK), `origin` (`String(50)`), `destination` (`String(50)`), `distance_km` (`Integer`).
3. **`trips`**: `id` (PK), `route_id` (FK -> `routes.id`), `operator` (`String(50)`), `departure_at` (`String(19)`, `YYYY-MM-DD HH:MM:SS`), `bus_type` (`String(20)`), `fare_inr` (`Integer`), `total_seats` (`Integer`).
4. **`bookings`**: `id` (PK), `trip_id` (FK -> `trips.id`), `passenger_id` (FK -> `users.id`), `seats` (`Integer`), `amount_inr` (`Integer`), `status` (`String(20)`, default `'held'`), `created_at` (`String(19)`).
5. **`ledger`**: `id` (PK), `booking_id` (FK -> `bookings.id`), `entry_type` (`String(10)`, `charge | refund`), `amount_inr` (`Integer`).
6. **`passenger_preferences`** (`user_id` PK/FK), **`operator_profiles`** (synthetic fleet metadata), **`seat_allocations`** (seat-level reservations preventing double booking), **`booking_metadata`** (itemized fare breakdown, boarding/dropping stops, passenger manifest JSON, HMAC boarding token), **`disruption_events`** (simulated/operator advisories), **`payment_transactions`** (mock payment channel audit trail), and **`support_tickets`** (Help Centre inquiries/feedback).

**Seat Availability Rule:** `seats_left = total_seats - SUM(seats)` across bookings where `status != 'cancelled'`.

**Why `LEFT JOIN` + `COUNT(b.id)` matters in Report R3:**
An `INNER JOIN` between `trips` and `bookings` returns only the 46 trips that have at least one booking, dropping the 4 empty trips (IDs 13, 17, 20, 50). Using `LEFT JOIN` keeps those 4 trips in the result with `NULL` values on the booking columns; `COUNT(*)` would wrongly count those `NULL`-padded rows as `1`, whereas `COUNT(b.id)` ignores `NULL` booking IDs and correctly reports `0`.

## 6. Key Architecture & Deployment Decisions
- **Supabase PostgreSQL Compatibility (`backend/db.py`):** Normalizes `postgres://` and `postgresql://` URLs to `postgresql+psycopg://`, attaches `sslmode=require` for non-local hosts, configures `NullPool` + `prepare_threshold=None` when targeting Supabase Transaction Pooler (`:6543`), and uses `QueuePool` (`pool_pre_ping=True`, `pool_recycle=300`) for Session Pooler (`:5432`) and direct connections.
- **PostgreSQL Row-Level Locking (`backend/services/booking_service.py`):** Acquires `SELECT ... FOR UPDATE` locks on `Trip` during `create_booking` and on `Booking` during `pay_booking`, `update_booking_status`, and `cancel_booking` when executing against PostgreSQL, preventing concurrent overbooking or duplicate ledger entries while keeping SQLite behavior unchanged.
- **Non-Destructive Startup:** The FastAPI `lifespan` validates production configuration (`JWT_SECRET`, `CORS_ORIGINS`) without ever dropping or overwriting database tables. Schema setup uses explicit CLI flags (`--schema-only`, `--if-empty`).
- **Fixed Desk Clock (`DESK_NOW`):** All booking cutoffs, upcoming-trip filters, stale-hold age checks, and refund hours compare against `DESK_NOW = "2026-12-01 09:00:00"` stored as lexicographically sortable `YYYY-MM-DD HH:MM:SS` text. JWT `exp` claims use the real UTC wall clock (`datetime.now(timezone.utc)`).
- **Zero-Framework Frontend (`frontend/`):** Renders all API data using `document.createElement`, `textContent`, and `appendChild` (never `innerHTML`), isolates environment API targeting into `frontend/js/config.js`, prevents theme flash via `js/theme-init.js`, and centralizes English/Hindi translations in `js/language.js`.

## 7. Security Principles
- **Production Secret Enforcement:** When `ENVIRONMENT=production`, startup fails fast if `JWT_SECRET` is missing, shorter than 32 characters, or uses the development placeholder.
- **Password Hygiene:** `bcrypt` hashing with per-user salts; passwords over 72 bytes return `422` on registration and safely evaluate as `401 Wrong email or password` on login.
- **JWT & RBAC:** HS256 tokens carry string `sub` (`user.id`), `role`, and `exp`; `require_roles(...)` enforces server-side `403` boundaries. Response models (`UserOut`) never expose `password_hash`.
- **Safe Error Handling & CORS:** `SQLAlchemyError` handler returns `503` without leaking DB URLs; `CORS_ORIGINS` parses explicit comma-separated origins (rejecting wildcard `*`).
