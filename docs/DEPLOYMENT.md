# SeatDesk Deployment Guide (Supabase + Render + Vercel)

This guide describes how to deploy **SeatDesk** cleanly using **Supabase** (managed PostgreSQL), **Render** (FastAPI backend), and **Vercel** (static HTML/CSS/JS frontend). Replace every `<placeholder>` with your own live values—never commit real passwords, JWT secrets, or API keys to GitHub.

---

## A. Supabase (PostgreSQL Database)

1. **Create a Supabase Project:**
   - Sign in to Supabase and click **New Project**.
   - Choose an organization, set project name `seatdesk-prod`, generate a strong database password (save it securely—do not commit it), and select a region close to your Render service (e.g., Mumbai / Singapore / US East).
2. **Obtain the Connection String:**
   - Open **Project Settings -> Database** (or **Connect** dialog).
   - Select **Session pooler** (`port 5432`) for persistent FastAPI workers on Render, or **Transaction pooler** (`port 6543`) if connecting behind PgBouncer.
   - Example Session Pooler URI:
     ```text
     postgresql://postgres.<project-ref>:<DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
     ```
   - `backend/db.py` automatically normalizes `postgres://` and `postgresql://` to `postgresql+psycopg://`, enforces `sslmode=require` for remote hosts, and disables `psycopg` server-side prepared statements (`prepare_threshold=None`) on Supabase pooler hosts.
3. **Initialize Schema Safely (Manual One-Time Step):**
   - Never place `load_seed.py` (which executes `drop_all`) in Render's start command.
   - From your local terminal inside `backend/`, point `DATABASE_URL` temporarily at Supabase and choose one of the two safe provisioning options:
     - **Schema only (empty production tables):**
       ```powershell
       $env:DATABASE_URL="postgresql://postgres.<project-ref>:<DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require"
       python load_seed.py --schema-only
       ```
     - **Initial demo dataset on an empty database (safe if-empty check):**
       ```powershell
       python load_seed.py --if-empty
       ```
     - *(Destructive reset — wipes all rows and reloads deterministic demo data; use ONLY on disposable demo databases):*
       ```powershell
       python load_seed.py
       ```
4. **Verify Database Connectivity & Sequences:**
   - Confirm `load_seed.py` prints `loaded: users=20 routes=10 trips=50 bookings=110 ledger=102`.
   - `load_seed.py` automatically calls `setval(pg_get_serial_sequence(...))` across `users`, `routes`, `trips`, `bookings`, and `ledger` so subsequent passenger registrations and bookings do not collide on primary keys.
   - Clear the temporary terminal variable (`Remove-Item Env:DATABASE_URL`) when finished.

---

## B. Render (FastAPI Backend)

1. **Create a New Web Service:**
   - Sign in to Render -> **New +** -> **Web Service**.
   - Connect your GitHub repository containing SeatDesk on branch `main`.
2. **Configure Service Settings:**
   - **Root Directory:** `backend`
   - **Runtime:** Python 3 (Render reads `backend/.python-version` -> `3.11.9`)
   - **Build Command:**
     ```bash
     pip install -r requirements.txt
     ```
   - **Start Command:**
     ```bash
     uvicorn main:app --host 0.0.0.0 --port $PORT
     ```
3. **Configure Environment Variables on Render:**
   Set these under **Environment** in the Render dashboard:

   | Key | Value / Guidance |
   |---|---|
   | `ENVIRONMENT` | `production` |
   | `DATABASE_URL` | Your Supabase PostgreSQL URI (`?sslmode=require`) |
   | `JWT_SECRET` | A cryptographically random string of at least 32 characters (never reuse the dev `.env.example` secret) |
   | `JWT_EXPIRE_MINUTES` | `60` |
   | `CORS_ORIGINS` | `http://localhost:5500` initially; update to include your Vercel URL after Step C |
   | `LLM_MODE` | `mock` (or `gemini` if providing `GEMINI_API_KEY`) |
   | `GEMINI_API_KEY` | Optional; leave blank when `LLM_MODE=mock` |
   | `GEMINI_FALLBACK_TO_MOCK` | `true` (optional fallback if using Gemini) |

4. **Deploy and Verify Backend:**
   - Click **Create Web Service** and inspect the live build & startup logs (`validate_production_config()` verifies `JWT_SECRET` on boot).
   - Verify these endpoints in your browser or terminal (replacing `<render-url>` with your live Render URL):
     - `https://<render-url>/health` -> expects `{"status":"ok"}`
     - `https://<render-url>/docs` -> expects Swagger UI
     - `https://<render-url>/redoc` -> expects ReDoc UI
     - `https://<render-url>/trips` -> expects JSON page with seeded upcoming trips

---

## C. Vercel (Static Frontend)

Because SeatDesk uses pure HTML, CSS, and vanilla JavaScript with no bundler or npm build step, deploy `frontend/` directly as a static site.

1. **Configure the Production Backend URL:**
   - In `frontend/js/config.js`, set `API_BASE` to your live Render HTTPS URL (no trailing slash):
     ```javascript
     window.SEATDESK_CONFIG = {
       API_BASE: "https://<your-render-service>.onrender.com",
     };
     ```
   - Commit and push that update (or override `frontend/js/config.js` via Vercel's optional Build Command if injecting a Vercel env variable `SEATDESK_API_BASE`).
2. **Import Project on Vercel:**
   - Sign in to Vercel -> **Add New... -> Project** -> import your GitHub repo.
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Other`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.`
3. **Deploy and Verify Static Assets:**
   - Click **Deploy**.
   - Open `https://<your-vercel-app>.vercel.app`, confirm CSS stylesheets, SVG logo (`assets/icons/seatdesk-logo.svg`), theme switch, and Hindi/English switch load with HTTP `200`.

---

## D. Connect CORS Between Vercel and Render

1. Copy your exact Vercel origin (e.g., `https://seatdesk-app.vercel.app`, no trailing slash).
2. In Render -> **Environment**, update:
   ```text
   CORS_ORIGINS=https://seatdesk-app.vercel.app,http://localhost:5500
   ```
3. Save changes and trigger a manual restart/redeploy on Render.
4. Test CORS preflight from PowerShell or `curl`:
   ```powershell
   Invoke-WebRequest -Method Options -Uri "https://<render-url>/bookings" `
     -Headers @{ Origin = "https://seatdesk-app.vercel.app"; "Access-Control-Request-Method" = "POST" }
   ```
   Confirm `Access-Control-Allow-Origin` equals `https://seatdesk-app.vercel.app` and an unauthorized origin returns `400` without `Access-Control-Allow-Origin`.

---

## E. Post-Deployment Verification Checklist

Verify every flow manually against your live URLs after deployment:

- [ ] Frontend loads at `https://<vercel-url>` with zero console/mixed-content errors and footer displays the Render API URL.
- [ ] `GET https://<render-url>/health` returns `200 {"status":"ok"}`.
- [ ] `GET https://<render-url>/docs` loads interactive Swagger documentation.
- [ ] **Registration:** Register a brand-new passenger via the Sign Up tab and verify JWT sign-in.
- [ ] **Login:** Sign in as `diya@mail.test` (`SeatDesk@2026`).
- [ ] **Trip Search:** Filter `Pune` -> `Goa` and verify matching seeded trips load from Supabase.
- [ ] **Booking:** Hold 1 seat (`Book 1 Seat`) and confirm available seat count drops by 1.
- [ ] **Payment Confirmation:** Click **Pay (Dummy)** under My Bookings and verify status becomes `confirmed`.
- [ ] **Cancellation & Refund:** Cancel a held/confirmed reservation and confirm INR refund calculation.
- [ ] **Operator Dashboard:** Sign in as `ops.manager@seatdesk.test` (`SeatDesk@2026`), switch to **Operator Desk**, verify live KPIs, List/Map toggle, and booking filters.
- [ ] **Conductor Workflow:** Sign in as `conductor.one@seatdesk.test` (`SeatDesk@2026`), switch to **Conductor**, mark a confirmed passenger `boarded` then `completed`.
- [ ] **AI & Advisory Search:** Submit `"Pune to Goa under 800"` in AI Trip Search and `"refund for cancelling a ticket"` in Policy Search.
