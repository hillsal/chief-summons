# Chief Summons Management System

A secure, multi-palace web platform for traditional authorities. Community members submit complaints, petitions and summons requests online. Palace staff process them. Chiefs, or officers they delegate, approve and issue official summons. Everyone gets SMS, email, WhatsApp and in-app updates.

**Stack:** React 19 · TypeScript · Tailwind CSS 4 · Vite | Node.js 22 · Express 5 · Prisma 6 · PostgreSQL 16 | JWT auth · PDFKit · ExcelJS · Nodemailer · Twilio / Hubtel / Arkesel · S3-compatible storage

Design documentation (architecture, database schema, modules, navigation flow, UI/UX plan): **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

---

## Features

| Area | What's included |
|---|---|
| **Roles** | Super Administrator, Chief, Palace Staff, Community Member, each with its own dashboard and navigation |
| **Summons** | Prepare → approve & issue → deliver → acknowledge → reschedule → close. Unique reference + verification code, printable A4 PDF with QR code, public verification page. Only chiefs or staff with the delegated `SUMMONS_ISSUE` permission can issue. |
| **Cases** | Complaints, community, land, family and property disputes, mediation requests, petitions, chief intervention, summons requests. Unique reference per case, enforced status workflow (chief-only approve/reject/close), assignment, statements, evidence, hearings, outcomes, full history. |
| **Hearings** | Scheduling, rescheduling with reason, outcome recording (public summary + encrypted confidential notes), calendar view |
| **Recommendations** | Six categories; chief/staff review, approve, reject, respond; submitter notified |
| **Notifications** | In-app bell + email + SMS + WhatsApp, per-user channel preferences, delivery log with failure tracking |
| **Staff** | Register staff (invitation link to set password), titles, 9 fine-grained permissions, activate/deactivate, workload and activity log |
| **Dashboards** | KPI tiles, 12-month case trend, cases by status/type, summons by status, palace breakdown (admin), upcoming hearings, recent activity |
| **Reports** | Cases, summons, hearings, recommendations, staff, with date/status/palace filters → PDF or Excel, plus an on-screen preview |
| **Public site** | Landing page, services, track a case (reference + phone/email, no login), verify a summons, contact the palace, palace directory |
| **Security** | See [Security](#security) below |

## Quick start (local development)

Requirements: Node.js 20+ and PostgreSQL 14+.

```bash
npm run install:all
```

Create the database and the server environment file:

```bash
createdb chief_summons
```

```bash
cp server/.env.example server/.env
```

Edit `server/.env`: set `DATABASE_URL` and generate the three secrets as described in the file. Then run the migrations and load the demo data:

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

Start the API (port 4000) and the web app (port 5173) together:

```bash
npm run dev
```

Open http://localhost:5173.

### Demo accounts (password `Password123!`)

| Role | Email |
|---|---|
| Super administrator | `admin@csms.example` |
| Chief, Aburaso Royal Palace | `chief@aburaso.example` |
| Chief, Nkwanta Traditional Palace | `chief@nkwanta.example` |
| Palace Secretary (can assign, no issuing authority) | `secretary@aburaso.example` |
| Okyeame / Linguist (**delegated summons-issuing authority**) | `linguist@aburaso.example` |
| Registry Clerk, Nkwanta | `clerk@nkwanta.example` |
| Community member | `member@csms.example` |
| Community member | `kwabena@csms.example` |

The seed refuses to run when `NODE_ENV=production`.

In development, email/SMS/WhatsApp use the `log` driver: messages are recorded in the delivery log (System settings page) and printed to the server console. Password-reset and staff-invitation links are also printed there.

## Tests

The API test suite runs against a real PostgreSQL test database. It migrates and seeds the database itself.

```bash
createdb chief_summons_test
```

```bash
npm test
```

Set `DATABASE_URL_TEST` to point at a different test database. The 14 end-to-end tests cover authentication and password policy, RBAC, palace isolation, the case workflow (including chief-only decisions), encryption of statements at rest, the delegated summons-issuing rule, the summons lifecycle and PDF, public tracking and verification, staff permission delegation, recommendations, reports (PDF/XLSX), audit scoping, and refresh-token reuse detection.

## Production deployment

### Docker Compose

```bash
cp .env.docker.example .env.docker
```

Fill in `.env.docker` (database password, `CLIENT_URL`, the three secrets, providers), then:

```bash
docker compose --env-file .env.docker up -d --build
```

The container runs `prisma migrate deploy` on start and serves both the API and the built React app on port 4000. Put it behind a TLS-terminating reverse proxy (Nginx, Caddy, a cloud load balancer). The refresh cookie is `Secure` in production, so HTTPS is required.

Create the first super administrator (a strong temporary password is printed once; or set `ADMIN_PASSWORD`):

```bash
docker compose --env-file .env.docker exec app node dist/scripts/create-admin.js you@yourdomain.com Your Name
```

Sign in, change the password, then create palaces and chiefs from the UI.

### Without Docker

```bash
npm run build
```

```bash
npm --prefix server run db:deploy
```

```bash
NODE_ENV=production npm start
```

Create the first super administrator with `npm --prefix server run create-admin -- you@yourdomain.com Your Name`.

The server serves `client/dist` automatically when it exists.

### Configuring providers (`server/.env`)

| Capability | Variables |
|---|---|
| Email | `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` |
| SMS | `SMS_PROVIDER=twilio\|hubtel\|arkesel`, `SMS_SENDER_ID`, plus that provider's keys |
| WhatsApp | `WHATSAPP_PROVIDER=twilio`, `TWILIO_WHATSAPP_FROM` (Twilio-approved sender) |
| Cloud storage | `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, credentials. Set `S3_ENDPOINT` for Cloudflare R2, DigitalOcean Spaces or MinIO. |
| Phone numbers | `DEFAULT_COUNTRY_CODE` (default `233`) converts local numbers such as `0244…` to international format |

Outbound messages are sent asynchronously, and failures are recorded rather than blocking the user's request.

## Security

- **Authentication:** bcrypt (cost 12). Short-lived access JWT (15 min) held in memory. Rotating refresh token in an `httpOnly`, `SameSite=Strict` cookie, stored only as a SHA-256 hash. Reuse of a rotated token revokes all the user's sessions. Password reset tokens are hashed, single-use, and expire after 30 minutes. Login, registration and reset are rate-limited, and the responses don't reveal whether an account exists.
- **Authorization:** role and permission guards on every route. The user is re-loaded from the database on every request, so deactivation and permission changes take effect immediately. Row-level palace scoping is applied server-side to every query. Confidential cases are hidden from unassigned staff. Only a chief can delegate summons-issuing authority.
- **Data protection:** case statements, confidential hearing notes and national ID numbers are encrypted with AES-256-GCM. Documents get random storage keys, are validated by MIME type, extension and magic bytes, and are only served through an authorized, audited download endpoint (never a public URL).
- **Accountability:** every administrative action (logins and failures, case/summons/hearing changes, permission changes, document access, report generation) is written to the audit log with actor, IP and user agent. Each case and summons also has a human-readable timeline.
- **Hardening:** Helmet (CSP, HSTS, frame protection), CORS allow-list, JSON body size limits, global and per-route rate limits, zod validation on all input, honeypot on the public contact form, enumeration-safe public tracking and verification.

## Project structure

```
chief-summons/
├── docs/ARCHITECTURE.md        Design deliverables
├── server/                     Express API
│   ├── prisma/schema.prisma    Database schema (16 models)
│   ├── prisma/seed.ts          Demo data
│   ├── src/config/             Validated environment
│   ├── src/lib/                Crypto, JWT, references, HTTP helpers
│   ├── src/middleware/         Auth/RBAC, uploads, errors
│   ├── src/services/           Access policy, audit, notifications, storage, PDF/Excel
│   ├── src/routes/             17 route modules
│   └── test/api.test.ts        End-to-end API tests
├── client/                     React app
│   ├── src/components/         Layouts, UI kit, charts, documents/timeline
│   ├── src/pages/public/       Landing, auth, track, verify
│   └── src/pages/app/          Role-based application pages
├── Dockerfile
└── docker-compose.yml
```
