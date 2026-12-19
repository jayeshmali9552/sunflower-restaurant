# Sunflower Restaurant — Full-Stack Ordering & Restaurant Management System

A complete full-stack web application built with **React + Vite + Tailwind CSS**, **Node.js + Express + Socket.IO**, **PostgreSQL + Drizzle ORM**, **Razorpay** (optional online payments), and **PDFKit** invoice generation.

Includes:
- Customer Website & Mobile App View (menu browsing, search/filters, cart, Cash & Razorpay checkout, live order tracking, 20-table QR ordering, reservations, reviews)
- Owner & Manager Dashboard (analytics, billing ledger, refunds, CSV/PDF reports, menu & category management, table & QR generator, staff accounts & granular permissions, branding, Payment Gateway Settings, ZIP archive export)
- Kitchen Display System (live order queue with stage transitions and real-time audio alerts)
- Automatic PostgreSQL schema initialization (`drizzle/0000_init.sql` + auto-run `ensureTablesExist()` on startup)

---

## Project Structure

- `server.ts` — Express + Socket.IO API server (supports both full-stack and `BACKEND_ONLY=true` API mode)
- `src/` — React frontend, shared types, middleware, Razorpay/PDF/Firebase helpers, and Drizzle schema
- `drizzle/0000_init.sql` — Idempotent PostgreSQL schema creation script for all 17 tables + indexes
- `public/` — Logos, PWA icons, manifest, and dish image assets
- `render.yaml` — Render Blueprint (Node Web Service + managed PostgreSQL)
- `vercel.json` — Vercel SPA rewrite & caching rules
- `API_DOCS.md` — Complete REST API & Socket.IO documentation
- `.env.example` — Environment variables template (no secrets included)

---

## Option A: Run Locally on Windows 11 (or macOS / Linux)

1. Install **Node.js 20+** and **PostgreSQL 15+**.
2. Create an empty PostgreSQL database named `sunflower_db` (via pgAdmin or `psql`):
   ```sql
   CREATE DATABASE sunflower_db;
   ```
3. Open a terminal inside the project folder and install dependencies:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env` and fill in your PostgreSQL credentials (either `DATABASE_URL` or `SQL_HOST` / `SQL_PORT` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB_NAME`) and a random `JWT_SECRET` (32+ characters).
5. Start the app (tables and sample Sunflower Restaurant data initialize automatically on first request!):
   ```bash
   npm run dev
   ```
   *(Optional manual schema push/init commands: `npm run db:push` or `npm run db:init`.)*
6. Open `http://localhost:3000` in your browser.
7. Sign in or claim the initial Owner/Manager account from the Sign In button (`?view=manager` for dashboard, `?view=kitchen` for kitchen display, `?table=T-01` for QR table ordering).

---

## Option B: Deploy Live (Render Backend + PostgreSQL + Vercel Frontend)

### Step 1: Deploy Database & Backend on Render
1. Push this project (or extract `Sunflower_Backend.zip`) to a GitHub repository.
2. In [Render](https://render.com), click **New + → Blueprint** (uses `render.yaml`), OR create manually:
   - **PostgreSQL** service named `sunflower-db`.
   - **Web Service** (`sunflower-backend`):
     - Runtime: `Node`
     - Build Command: `npm install`
     - Start Command: `npm run start:render` (or `npm start` if using `Sunflower_Backend.zip`)
     - Health Check Path: `/healthz`
3. Add these **Environment Variables** in Render:
   - `NODE_ENV=production`
   - `BACKEND_ONLY=true`
   - `DATABASE_URL` = *(copy the **Internal Database URL** from your Render PostgreSQL service)*
   - `DATABASE_SSL=true` *(set `false` only if your internal Postgres rejects TLS)*
   - `JWT_SECRET` = *(generate a strong 32+ char random string)*
   - `CORS_ORIGIN` = *(your Vercel URL once created, e.g. `https://sunflower-restaurant.vercel.app`)*
   - `FRONTEND_URL` = *(same Vercel URL)*
   - `APP_URL` = *(your Render backend URL, e.g. `https://sunflower-backend.onrender.com`)*
   - *(Optional)* `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - *(Optional)* `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
4. Verify your backend is healthy by visiting:
   - `https://<your-render-url>.onrender.com/healthz`
   - `https://<your-render-url>.onrender.com/api/health`
   - `https://<your-render-url>.onrender.com/api/payments/health`

### Step 2: Deploy Frontend on Vercel
1. Import the full project repository into [Vercel](https://vercel.com) (`vercel.json` is pre-configured).
2. Framework Preset: **Vite** | Build Command: `npm run build` | Output Directory: `dist`.
3. Add Environment Variable in Vercel:
   - `VITE_API_URL` = `https://<your-render-url>.onrender.com` *(no trailing slash)*
4. Deploy Vercel, copy your live Vercel URL, and paste it into `CORS_ORIGIN` and `FRONTEND_URL` on Render, then redeploy Render.

---

## Option C: Deploy Both Frontend & Backend Together on Render
Set `BACKEND_ONLY=false`, Build Command `npm install && npm run build`, Start Command `npm run start:render`, and leave `VITE_API_URL` empty. Render serves both the API and the built React frontend from the same URL.

---

## Enabling Razorpay Online Payments (Optional)
Online payments remain safely disabled until valid Razorpay credentials are provided — Cash / Pay at Counter always works.
You can enable Razorpay either via:
1. Server environment variables (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, optional `RAZORPAY_WEBHOOK_SECRET`), OR
2. Inside the app: **Owner Dashboard → Branding & Settings → Payment Gateway Settings** (keys are encrypted with AES-256-GCM before saving in PostgreSQL and tested against Razorpay's live API).

---

## Scripts Reference

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start dev server with Vite middleware + Express + Socket.IO |
| `npm run build` | Build production frontend into `dist/` |
| `npm run start:render` | Start production server via `tsx server.ts` (recommended for Render) |
| `npm run start` | Default start command (`node server.ts`) |
| `npm run lint` | Type-check the codebase with `tsc --noEmit` |
| `npm run db:push` | Push Drizzle schema to PostgreSQL |
| `npm run db:init` | Run idempotent table creation and initial seeding |

For full endpoint documentation, see `API_DOCS.md`.
