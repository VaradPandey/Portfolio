# DevHut — Full-Stack Developer Portfolio & Arcane Workshop

A production-minded developer portfolio crafted with **React, Vite, Three.js / React Three Fiber, GSAP, and Lenis**, powered by a robust **Node.js, Express, MongoDB, and Mongoose** backend.

---

## ✦ System Architecture

```
Potfolio/
├── src/                          # Frontend (React 19, Vite, R3F, GSAP, Lenis)
│   ├── api/                      # Reusable API Client (/api/v1)
│   ├── components/               # 3D Scene (Spaceship & Wizard Pilot), Admin Portal, UI
│   ├── context/                  # ProfileContext (Dynamic profile with safe fallbacks)
│   ├── data/                     # Baseline static configuration & content
│   ├── sections/                 # Hero, About, Projects, Skills, Contact, Footer
│   └── styles/                   # Custom CSS tokens & aesthetic theme
│
├── server/                       # Backend (Node.js ES Modules)
│   ├── src/
│   │   ├── config/               # Database, Environment (Zod), Mail configuration
│   │   ├── controllers/          # HTTP request/response handlers
│   │   ├── middleware/           # Auth, RBAC, Zod validation, Multer upload, Rate limiting, Error handler
│   │   ├── models/               # Mongoose schemas (User, Resume, Profile, ContactMessage, AuditLog)
│   │   ├── repositories/         # Database abstraction layer
│   │   ├── routes/               # Modular Express routes (/api/v1)
│   │   ├── scripts/              # Initial admin seeding script
│   │   ├── services/             # Core business logic (Storage, Parser, Auth, Profile, Email, Contact)
│   │   ├── utils/                # ApiError, Async handler, Sensitive logger
│   │   ├── app.js                # Express app setup (Helmet, CORS, rate limits)
│   │   └── server.js             # Server entry point & graceful shutdown
│   ├── tests/                    # Automated test suite (Validation, Parser, Storage, Auth, Integration)
│   ├── uploads/resumes/          # Private local storage for uploaded resumes
│   └── package.json
└── package.json                  # Root orchestration scripts
```

---

## ✦ Key Features

1. **Deterministic Resume Parsing & Versioning**:
   - Upload PDF or Word (`.docx`) documents through the Admin Portal.
   - Deterministic extraction of candidate name, professional headline, biography, categorized skills, work history, education, and social links.
   - Safe versioning: every upload creates an isolated version and an editable profile draft.
   - Uploading never mutates the live portfolio until you explicitly approve the changes.

2. **Protected Admin Portal**:
   - Built to match the DevHut dark-purple pixel-art wizard theme.
   - Secure login via HTTP-only session cookies and JWT.
   - Side-by-side draft comparison (Draft vs Currently Live Profile).
   - Inline field editing before approval.
   - One-click approval publishes changes live across the portfolio without rebuilding or redeploying the frontend.
   - Toggle resume public downloadability and manage previous versions.
   - Accessible via **Ctrl + Shift + A** or the footer link.

3. **Inbound Contact System & Direct Email Routing**:
   - Rate-limited and honeypot-protected submission form.
   - All messages persisted in MongoDB with delivery state tracking.
   - Automatic email notifications dispatched to `vrad0404@gmail.com`.
   - Visitor's email is set as `Reply-To` for one-click direct email replies.
   - Admin tools to view submissions, mark read/handled, and retry failed email deliveries.

4. **Zero-Downtime Resilience**:
   - The frontend gracefully falls back to baseline `siteConfig.js` when the backend is loading, offline, or temporarily unreachable, preventing blank screens.

---

## ✦ Getting Started

### 1. Prerequisites
- **Node.js**: v18+ (tested on Node.js v24)
- **MongoDB**: Local MongoDB instance (`mongodb://localhost:27017/devhut`), Docker container, or MongoDB Atlas connection string.

---

### 2. Environment Configuration

Copy the example environment template inside `server/`:

```bash
cd server
cp .env.example .env
```

Key configuration variables in `server/.env`:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Backend server port | `5000` |
| `NODE_ENV` | Environment mode | `development` |
| `MONGODB_URI` | MongoDB connection URI | `mongodb://localhost:27017/devhut` |
| `FRONTEND_ORIGIN` | Allowed CORS origin | `http://localhost:5173` |
| `JWT_SECRET` | Secret key for signing tokens | (32+ chars random string) |
| `ADMIN_EMAIL` | Administrator login email | `vrad0404@gmail.com` |
| `ADMIN_PASSWORD` | Administrator seed password | `DevHutAdmin2026!#Secure` |
| `CONTACT_NOTIFICATION_EMAIL`| Destination for contact notifications | `vrad0404@gmail.com` |
| `SMTP_HOST` | SMTP server (`mock` logs emails to console) | `mock` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_USER` | SMTP username | (Optional in mock mode) |
| `SMTP_PASS` | SMTP password / App password | (Optional in mock mode) |
| `SMTP_FROM` | Sender display name & address | `"DevHut Workshop" <vrad0404@gmail.com>` |
| `MAX_RESUME_SIZE_MB` | Maximum allowed resume file size | `10` |
| `RESUME_STORAGE_DIR` | Private storage folder | `./uploads/resumes` |

---

### 3. Bootstrap Administrator Account

Run the bootstrap seed script from the root directory:

```bash
npm run server:seed
```

Or from inside `server/`:

```bash
npm run seed:admin
```

This creates the administrative user configured in `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

---

### 4. Running Locally

You can run both the frontend and backend concurrently:

**Terminal 1 — Backend Server:**
```bash
npm run server
# Starts backend server at http://localhost:5000 (with hot reloading via node --watch)
```

**Terminal 2 — Frontend Application:**
```bash
npm run dev
# Starts Vite dev server at http://localhost:5173
```

The Vite dev server automatically proxies `/api` calls directly to `http://localhost:5000/api`.

---

## ✦ Running Automated Tests

Run the automated test suite covering validation schemas, resume parsing, storage security, token management, and service workflows:

```bash
npm run server:test
```

All tests execute with zero external network or database requirements using Node's native test runner (`node:test`).

---

## ✦ API Reference (`/api/v1`)

### Public Endpoints
- `GET /api/v1/health` — Service health & database connectivity status.
- `GET /api/v1/profile` — Retrieves the currently approved public profile.
- `GET /api/v1/resumes/latest` — Retrieves metadata for the published resume (if publication is active).
- `GET /api/v1/resumes/latest/download` — Downloads the approved public resume file.
- `POST /api/v1/contact` — Submits a contact inquiry (rate-limited, sanitized, dispatches email notification).

### Authentication Endpoints
- `POST /api/v1/auth/login` — Administrator login (sets secure HTTP-only cookie + returns JWT).
- `POST /api/v1/auth/logout` — Clears authentication cookie.
- `GET /api/v1/auth/me` — Retrieves authenticated admin session information.

### Protected Admin Endpoints (`Bearer <token>` or HTTP-only Cookie)
- `GET /api/v1/admin/dashboard` — Overview statistics (resumes, messages, unread count, live profile status).
- `POST /api/v1/admin/resumes` — Uploads a new PDF/DOCX resume file, parses text, and creates a draft profile.
- `GET /api/v1/admin/resumes` — Paginated list of all resume versions.
- `GET /api/v1/admin/resumes/:id` — Inspects resume details and parsing errors.
- `GET /api/v1/admin/resumes/:id/download` — Downloads a specific resume version.
- `PATCH /api/v1/admin/resumes/:id/publish` — Toggles public download availability for a resume version.
- `PATCH /api/v1/admin/resumes/:id/deactivate` — Deactivates a resume version.
- `DELETE /api/v1/admin/resumes/:id` — Permanently removes a resume version and deletes the physical file.
- `GET /api/v1/admin/profile/draft` — Retrieves the latest extracted draft and current public profile for review.
- `PATCH /api/v1/admin/profile/draft/:id` — Updates draft profile fields before publishing.
- `POST /api/v1/admin/profile/draft/:id/approve` — Publishes the draft as the live approved portfolio profile.
- `POST /api/v1/admin/profile/draft/:id/reject` — Rejects the draft.
- `GET /api/v1/admin/contacts` — Lists visitor contact inquiries.
- `PATCH /api/v1/admin/contacts/:id` — Marks inquiries as read or resolved.
- `POST /api/v1/admin/contacts/:id/retry-email` — Retries failed email notifications.
- `GET /api/v1/admin/audit-logs` — Administrative audit history log.

---

## ✦ Production Deployment Checklist

1. **Environment Variables**:
   - Set `NODE_ENV=production`.
   - Generate a strong, random `JWT_SECRET` (at least 32 characters).
   - Configure a production MongoDB connection string (e.g. MongoDB Atlas).
   - Set `FRONTEND_ORIGIN` to your production domain (e.g. `https://devhut.example.com`).
   - Configure real SMTP credentials (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`).
   - Ensure `COOKIE_SECURE=true` for HTTPS.

2. **Reverse Proxy & HTTPS**:
   - Serve over HTTPS with valid SSL/TLS certificates.
   - The backend includes `app.set('trust proxy', 1)` to handle reverse proxies (Nginx / Caddy / Cloudflare).

3. **Storage & Backups**:
   - Ensure the `./uploads/resumes` volume is mounted persistently if using Docker or containerized environments.
   - Schedule periodic MongoDB backups (`mongodump`).
