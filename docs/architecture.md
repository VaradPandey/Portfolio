# DevHut Portfolio Architecture (Fresh Tree-sitter Analysis)

This document captures the clean, updated architecture of the `Potfolio` project indexed via the `tree-sitter` MCP after removing all legacy backend/PDF/admin/resume-parsing layers and building the decoupled email microservice.

---

## 1. High-Level Overview

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 8, Lenis, GSAP, Three.js / R3F | 100% hardcoded portfolio data in `src/data/*.js` + simplified Contact form (`senderEmail`, `content`, Submit). |
| **Backend Microservice** | Node.js (ESM), Express 4, MongoDB Driver 6, Resend SDK | Decoupled email-only microservice (`router/` → `controller/` → `service/` → `repository/` + `middleware/`). |
| **Database** | MongoDB Atlas (`portfolio` database, `emails` collection) | Tracks `senderEmail`, `content`, `submittedAt`, `status`, and `deliveredAt`. |
| **Email Provider** | Resend (`resend` SDK) | Sends messages to `varad0404@gmail.com` and provides delivery log reconciliation (`emails.get`, `emails.list`, signed webhooks). |
| **Hosting Target** | Render (Backend) + Vite SPA Frontend | Configured with `app.set('trust proxy', 1)`, bounded rate-limit memory stores for 512 MB RAM, and `/health` + `/ping` bypasses. |

---

## 2. Frontend Architecture (`src/`)

All portfolio sections now read purely from manually maintained JavaScript modules in `src/data/`—no runtime database fetching, resume upload, PDF parsing, or Admin Portal exists.

### Hardcoded Data Modules (`src/data/`)
- `src/data/siteConfig.js` — Brand name (`DevHut`), hero subtitle/tagline, social links (`github`, `linkedin`, `leetcode`), and contact target metadata (`varad0404@gmail.com`).
- `src/data/experience.js` — Hardcoded `experienceData` array (currently `[]`, ready for manual entries).
- `src/data/projects.js` — Hardcoded project entries rendered by `Projects.jsx` / `ProjectCard.jsx`.
- `src/data/skills.js` — Hardcoded `skillCategories` rendered by `Skills.jsx`.
- `src/data/labNotes.js` — Hardcoded research/lab notes rendered by `LabNotes.jsx`.
- `src/data/floatingKeywords.js` & `src/data/techLogos.js` — Decorative runes and orbiting technology logos.

### UI Composition & Contact Wiring
- `src/App.jsx` — Root layout composing `CursorSparkleTrail`, `FloatingRunes`, `Navbar`, `ScrollWizard`, `Hero`, `About`, `Skills`, `Projects`, `Experience`, `LabNotes`, `Contact`, and `Footer`.
- `src/sections/Navbar.jsx` — Conditionally renders the Experience link only when `experienceData.length > 0`.
- `src/sections/Contact.jsx` & `src/api/client.js`:
  - Initializes an anonymous HTTP-only JWT cookie session on mount via `initContactSession()` (`GET /api/v1/contact/session`, `credentials: 'include'`).
  - Collects only `senderEmail` (visitor's email), `content` (textarea), a hidden anti-bot `hp_field`, and submits via `sendContactMessage()`.
  - Polls `fetchContactStatus(submissionId)` (`GET /api/v1/contact/:id/status`) 4.5s after sending to display live Resend delivery status (`sent` → `delivered`).

---

## 3. Decoupled Backend Email Microservice (`server/`)

The backend lives in `server/` as a clean, layered microservice designed for both local development (`http://localhost:5000`) and Render deployment (`512 MB` RAM tier behind Render's reverse proxy).

```
server/src/
├── server.js                      # Connects MongoDB Atlas & starts Express HTTP server
├── app.js                         # Trust proxy, Helmet, CORS, raw webhook body, rate limits, routes
├── config/
│   ├── env.js                     # Validated environment config (PORT, MONGODB_URI, RESEND_API_KEY, etc.)
│   ├── database.js                # MongoDB Atlas client targeting DB "portfolio" & indexing "emails"
│   └── resend.js                  # Shared Resend SDK client instance
├── middleware/
│   ├── cors.middleware.js         # Credentialed CORS (cookies + Authorization Bearer JWT)
│   ├── jwt.middleware.js          # HTTP-only cookie + Bearer JWT session issue/verify helpers
│   ├── rateLimit.middleware.js    # BoundedMemoryStore + globalBurstLimiter + generalApiLimiter + /health skip
│   └── errorHandler.middleware.js # Standardized JSON error mapping (Zod, JWT, 404, 5xx)
├── router/
│   ├── index.route.js             # Mounts /health, /ping, and /contact under /api/v1
│   ├── health.route.js            # GET /health and GET /ping
│   └── contact.route.js           # Contact session, submit, status, log sync, and Resend webhook routes
├── controller/
│   ├── health.controller.js       # DB readiness & lightweight uptime ping responses
│   └── contact.controller.js      # Zod validation, transformation, & HTTP-only JWT cookies only (zero business logic)
├── service/
│   ├── email.service.js           # Resend send, email log fetch/list, and webhook signature verification
│   └── contact.service.js         # Core business logic orchestrating DB records + Resend dispatch & log sync
├── repository/
│   └── email.repository.js        # MongoDB Atlas data access for portfolio.emails
└── utils/
    ├── ApiError.js                # Operational HTTP error helper
    └── asyncHandler.js            # Express async error forwarding
```

### API Endpoints

| Method | Path | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health`, `/api/v1/health` | **Bypasses rate limiters** | Reports server status and MongoDB Atlas connectivity. |
| `GET` | `/ping`, `/api/v1/ping` | **Bypasses rate limiters** | Lightweight Render uptime keepalive (`200 ok`). |
| `GET` | `/api/v1/contact/session` | `globalBurstLimiter`, `generalApiLimiter`, `attachSessionToken` | Issues/refreshes signed HTTP-only JWT session cookie + token. |
| `POST` | `/api/v1/contact` | `globalBurstLimiter`, `generalApiLimiter`, `attachSessionToken` | Validates `senderEmail` + `content`, stores record in `portfolio.emails`, sends email via Resend to `varad0404@gmail.com`, schedules deferred log checks, updates JWT cookie. |
| `GET` | `/api/v1/contact/:id/status` | `globalBurstLimiter`, `generalApiLimiter`, `requireSessionToken` | Authorizes submission ownership via JWT session and reconciles status + `deliveredAt` with Resend (`emails.get`). |
| `POST` | `/api/v1/contact/sync-logs` | `globalBurstLimiter`, `generalApiLimiter`, `requireSessionToken` | Batch-reconciles pending/sent submissions against Resend email logs (`emails.list`). |
| `POST` | `/api/v1/contact/webhook` | `express.raw`, `globalBurstLimiter`, `generalApiLimiter` | Verifies Svix signatures and updates `status` + `deliveredAt` on Resend events (e.g. `email.delivered`). |

---

## 4. Rate Limiting & Render Deployment Guarantees

Implemented in `server/src/app.js` and `server/src/middleware/rateLimit.middleware.js`:
1. **Reverse Proxy Trust**: `app.set('trust proxy', 1)` ensures `express-rate-limit` reads each visitor's real IP from `X-Forwarded-For` behind Render's proxy instead of throttling all users behind one load balancer IP.
2. **Dual Limiters**:
   - **Global Burst Cap (`globalBurstLimiter`)**: `30 requests / 10 seconds` across the app to absorb spikes or accidental `useEffect` loops.
   - **General API / Read (`generalApiLimiter`)**: `60 requests / 1 minute` across `/api/*`.
3. **Bounded Memory Store (`BoundedMemoryStore`)**: Uses a strict `Map` with periodic expired-key cleanup timers (`15s` burst / `30s` API, `.unref()` enabled) plus a `10,000`-entry hard ceiling to prevent unbounded heap growth on Render's `512 MB` tier.
4. **Health Check Exclusion**: `isHealthCheckRequest` skips `/health`, `/ping`, `/api/v1/health`, and `/api/v1/ping` so monitoring probes never receive `429 Too Many Requests`.

---

## 5. MongoDB Atlas Schema (`portfolio.emails`)

Managed by `server/src/config/database.js` and `server/src/repository/email.repository.js` in the `portfolio` database (`emails` collection), with indexes on `submittedAt`, `resendEmailId`, and `status`:

| Field | Type | Description |
| :--- | :--- | :--- |
| `senderEmail` | `string` | Normalized lowercase email entered by the visitor. |
| `content` | `string` | Trimmed message body (5–5000 chars). |
| `submittedAt` | `Date` | Timestamp when the form submission was recorded. |
| `status` | `string` | Delivery lifecycle (`pending` → `sent` → `delivered` / `delivery_delayed` / `bounced` / `failed`). |
| `deliveredAt` | `Date \| null` | Timestamp populated when Resend confirms delivery via `emails.get` / `emails.list` / webhook. |
| `resendEmailId` | `string \| null` | Resend message identifier used for log correlation. |
| `lastResendEvent` | `string \| null` | Latest event name reported by Resend (`sent`, `delivered`, etc.). |
| `lastCheckedAt` | `Date \| null` | Timestamp of the most recent Resend log sync check. |
| `errorDetails` | `string \| null` | Error message if Resend dispatch failed. |

All credentials (`MONGODB_URI`, `RESEND_API_KEY`, `JWT_SECRET`, `RESEND_WEBHOOK_SECRET`) are stored strictly in gitignored `server/.env` (see `server/.env.example` for template variable names).
