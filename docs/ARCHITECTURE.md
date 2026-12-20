# Chief Summons Management System: Architecture & Design

This document covers the five design deliverables requested before implementation:

1. System architecture
2. Database schema and relationships
3. Complete list of modules
4. User navigation flow
5. UI/UX design plan

---

## 1. System Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                         CLIENT (Browser / Mobile)                         │
│  React 19 + TypeScript + Tailwind CSS 4 (Vite SPA)                        │
│  ├─ Public site: landing, track case, verify summons, contact, auth       │
│  ├─ Role dashboards: Super Admin · Chief · Palace Staff · Community       │
│  ├─ AuthContext: short-lived access JWT in memory, silent refresh         │
│  └─ API client (fetch) with automatic token refresh on 401                │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ HTTPS · JSON · multipart (uploads)
                                │ Authorization: Bearer <access JWT>
                                │ httpOnly SameSite cookie: refresh token
┌───────────────────────────────▼──────────────────────────────────────────┐
│                     API SERVER: Node.js 22 + Express 5 (TypeScript)       │
│  Middleware: helmet · CORS allow-list · rate limiting · JSON size limit   │
│              requestContext (IP / UA) · authenticate (JWT) · RBAC guards  │
│              zod validation · central error handler                        │
│                                                                            │
│  Modules (routes → services → Prisma)                                      │
│   auth · users · palaces · staff · cases · statements · documents          │
│   hearings · summons · recommendations · notifications · dashboard         │
│   reports · audit · contact · settings · public (track / verify)           │
│                                                                            │
│  Cross-cutting services                                                    │
│   ├─ Access policy (palace scoping + permission checks)                    │
│   ├─ Reference generator (atomic DB sequences → CASE/SUM/REC numbers)      │
│   ├─ Crypto (AES-256-GCM field encryption, SHA-256 token hashing)          │
│   ├─ Audit logger (every administrative mutation)                          │
│   ├─ Notification dispatcher → In-app · Email · SMS · WhatsApp             │
│   ├─ Storage driver → Local disk | S3-compatible cloud storage             │
│   └─ Document generation → PDFKit (summons, reports) · ExcelJS (reports)   │
└──────────┬──────────────────────┬───────────────────────┬────────────────┘
           │ Prisma ORM           │ Storage driver        │ Provider adapters
┌──────────▼─────────┐  ┌─────────▼──────────┐  ┌─────────▼──────────────────┐
│   PostgreSQL 16    │  │ Local /uploads  or │  │ SMTP (Nodemailer)          │
│   (single DB,      │  │ S3 / R2 / Spaces   │  │ SMS: Twilio · Hubtel ·     │
│   multi-palace     │  │ (private bucket,   │  │      Arkesel · log driver  │
│   via palaceId)    │  │  streamed via API) │  │ WhatsApp: Twilio           │
└────────────────────┘  └────────────────────┘  └────────────────────────────┘
```

### Key architectural decisions

| Concern | Decision |
|---|---|
| Multi-palace | Single database, row-level tenancy via `palaceId` on cases, summons, recommendations, staff. Every query for chiefs and staff is scoped to their palace by the access-policy layer, never by the client. |
| Authentication | Access JWT (15 min, in memory) + rotating refresh token (7 days, httpOnly cookie, stored **hashed** in DB, revocable). bcrypt (cost 12) for passwords. Lockout after repeated failures via rate limiting. |
| Authorization | Role (`SUPER_ADMIN`, `CHIEF`, `PALACE_STAFF`, `COMMUNITY_MEMBER`) + fine-grained permissions for staff (e.g. `SUMMONS_ISSUE` is a *delegated* authority). Only chiefs, or staff a chief explicitly delegated `SUMMONS_ISSUE` to, can issue summons. |
| Confidentiality | Statements, hearing outcome notes and national ID numbers are encrypted at rest (AES-256-GCM). Confidential cases are hidden from staff not assigned to them. Documents are never publicly addressable: they're streamed through an authorized endpoint. |
| Accountability | `AuditLog` records actor, action, entity, IP, user agent and metadata for every mutation. `ActivityEvent` gives each case and summons a human-readable history. |
| Notifications | Dispatcher writes a `Notification` row per channel, then delivers asynchronously; failures are recorded, never thrown back to the user request. Providers are swappable by env vars. |
| References | Atomic counters (`Sequence` table, `UPSERT … RETURNING`) give collision-free numbers: `CSM-<PALACE>-2026-000123`, `SUM-<PALACE>-2026-000045`, `REC-<PALACE>-2026-000007`. |
| Scalability | Stateless API (horizontally scalable behind a load balancer), DB indexes on all filter columns, paginated list endpoints, cloud object storage, Docker images. |

---

## 2. Database Schema & Relationships

Full schema: [`server/prisma/schema.prisma`](../server/prisma/schema.prisma).

```
Palace 1───* User (chiefs & staff; community members have palaceId = null)
Palace 1───* Case            Palace 1───* Summons          Palace 1───* Recommendation
Palace 1───* ContactMessage

User 1───* Case (complainant)      User 1───* Case (assignedTo)     User 1───* Case (createdBy)
User 1───* Summons (preparedBy / issuedBy / recipientUser)
User 1───* Recommendation (submittedBy / respondedBy)
User 1───* Notification     User 1───* AuditLog (actor)    User 1───* RefreshToken / PasswordResetToken

Case 1───* Statement   Case 1───* Document   Case 1───* Hearing   Case 1───* Summons
Case 1───* ActivityEvent       Summons 1───* ActivityEvent       Summons 1───* Document
```

| Table | Purpose | Key columns |
|---|---|---|
| `Palace` | A traditional authority / palace (tenant) | name, code (short, used in references), traditionalArea, region, contacts, isActive |
| `User` | Every account | email (unique), phone, passwordHash, role, permissions[], palaceId, staffTitle, nationalIdEnc, isActive |
| `RefreshToken` | Session tokens (hashed) | tokenHash, expiresAt, revokedAt, userAgent, ip |
| `PasswordResetToken` | Password recovery (hashed, single use, 30 min) | tokenHash, expiresAt, usedAt |
| `Case` | Complaints, disputes, petitions, mediation & summons requests | reference (unique), type, status, priority, complainant, respondent details, isConfidential, assignedTo |
| `Statement` | Statements from parties (encrypted) | partyName, partyRole, contentEnc, recordedBy |
| `Document` | Evidence & files (case or summons) | storageKey, storageDriver, mimeType, size, category |
| `Hearing` | Scheduled hearings | scheduledAt, location, status, previousScheduledAt, outcome, outcomeNotesEnc |
| `Summons` | Official summons | reference, verificationCode, recipient details, reason, hearingDate, location, status, preparedBy, issuedBy, timestamps per stage, recipient acknowledgement / response |
| `Recommendation` | Community suggestions | reference, category, status, response, respondedBy |
| `Notification` | In-app + outbound message log | channel, recipient, title, body, link, status, readAt, error |
| `ActivityEvent` | Case / summons timeline | caseId?, summonsId?, actorId, action, description |
| `AuditLog` | Security audit trail | actorId, action, entityType, entityId, palaceId, ip, userAgent, metadata (JSON) |
| `ContactMessage` | "Contact the palace" messages | palaceId, name, email, phone, subject, message, status |
| `Sequence` | Atomic reference counters | key, value |
| `SystemSetting` | Platform settings (key/value JSON) | key, value |

**Enumerations**

- `Role`: SUPER_ADMIN, CHIEF, PALACE_STAFF, COMMUNITY_MEMBER
- `Permission`: CASE_REGISTER, CASE_MANAGE, CASE_ASSIGN, SUMMONS_PREPARE, SUMMONS_ISSUE, HEARING_MANAGE, RECOMMENDATION_RESPOND, STAFF_MANAGE, REPORTS_VIEW
- `CaseType`: COMPLAINT, COMMUNITY_DISPUTE, LAND_DISPUTE, FAMILY_DISPUTE, PROPERTY_DISPUTE, MEDIATION_REQUEST, PETITION, CHIEF_INTERVENTION, SUMMONS_REQUEST
- `CaseStatus`: SUBMITTED, UNDER_REVIEW, ACCEPTED, REJECTED, HEARING_SCHEDULED, IN_MEDIATION, RESOLVED, CLOSED
- `SummonsStatus`: PENDING, ISSUED, DELIVERED, ACKNOWLEDGED, RESCHEDULED, CLOSED
- `HearingStatus`: SCHEDULED, RESCHEDULED, HELD, ADJOURNED, CANCELLED
- `RecommendationCategory`: NEW_SERVICE, SYSTEM_FEATURE, ADMINISTRATION, COMMUNITY_DEVELOPMENT, SUMMONS_REQUIREMENT, STAFF_OPERATIONS
- `RecommendationStatus`: PENDING, UNDER_REVIEW, APPROVED, REJECTED, IMPLEMENTED
- `NotificationChannel`: IN_APP, EMAIL, SMS, WHATSAPP

### Summons lifecycle

```
 staff prepares        chief / delegated officer      notification sent       recipient confirms
  ┌─────────┐  approve  ┌────────┐   deliver   ┌───────────┐  acknowledge ┌──────────────┐
  │ PENDING │──────────▶│ ISSUED │────────────▶│ DELIVERED │─────────────▶│ ACKNOWLEDGED │
  └────┬────┘           └───┬────┘             └─────┬─────┘              └──────┬───────┘
       │ reject             │        reschedule (any active state)               │
       ▼                    └────────────────▶ RESCHEDULED ◀─────────────────────┘
    CLOSED ◀────────────────────── close (hearing held / withdrawn) ─────────────────
```

### Case lifecycle

`SUBMITTED → UNDER_REVIEW → ACCEPTED | REJECTED → HEARING_SCHEDULED ↔ IN_MEDIATION → RESOLVED → CLOSED`

---

## 3. Complete List of Modules

| # | Module | Backend | Frontend |
|---|---|---|---|
| 1 | **Authentication** | register, login, refresh, logout, forgot/reset password, change password | Login, Register, Forgot / Reset password |
| 2 | **User & Profile** | profile CRUD, super-admin user management, activation | Profile page, Users admin |
| 3 | **Palace Management** | palace CRUD, register chiefs | Palaces admin |
| 4 | **Staff Management** | register staff, titles, permissions, activate/deactivate, activity | Staff page with permission editor & activity log |
| 5 | **Case Management** | submit, register, list/search/filter, assign, status workflow, history | Case list, New case, Case detail (tabs) |
| 6 | **Statements** | record encrypted statements | Case detail → Statements |
| 7 | **Documents & Evidence** | upload (type/size validated), authorized download, delete | Case / summons → Documents |
| 8 | **Hearings** | schedule, reschedule, record outcome, upcoming list | Hearings page, Case detail → Hearings |
| 9 | **Summons** | prepare, approve & issue, reject, deliver, acknowledge, respond, reschedule, close, PDF | Summons list, New summons, Summons detail, Print |
| 10 | **Recommendations** | submit, review, approve / reject / respond | Recommendations list & detail |
| 11 | **Notifications** | dispatcher (in-app, email, SMS, WhatsApp), read/unread | Bell menu, Notifications page |
| 12 | **Dashboard & Analytics** | role-scoped counts, trends, breakdowns | Stat tiles + charts |
| 13 | **Reports** | cases / summons / recommendations / staff in PDF & Excel | Reports page |
| 14 | **Audit Logs** | write on every mutation, filterable read | Audit log page |
| 15 | **Public Services** | track case, verify summons, palace directory, contact | Landing, Track, Verify, Contact |
| 16 | **System Settings** | key/value settings | Settings page |

---

## 4. User Navigation Flow

```
                              ┌──────────────┐
                              │ Landing page │──▶ Track case (ref + phone/email)
                              └──────┬───────┘──▶ Verify summons (ref + code)
                                     │        ──▶ Contact the palace
                       ┌─────────────┴─────────────┐
                    Register                     Login ──▶ Forgot password ──▶ Reset
                       │                           │
                       └──────────┬────────────────┘
                                  ▼  (role-based redirect to /app)
 ┌─────────────────┬──────────────────────┬───────────────────────┬────────────────────────┐
 │ SUPER ADMIN     │ CHIEF                │ PALACE STAFF          │ COMMUNITY MEMBER       │
 ├─────────────────┼──────────────────────┼───────────────────────┼────────────────────────┤
 │ Dashboard (all) │ Dashboard (palace)   │ Dashboard (palace)    │ My dashboard           │
 │ Palaces         │ Cases ─▶ detail:     │ Cases ─▶ register,    │ Submit complaint /     │
 │ Users           │  assign, approve/    │  process, statements, │  petition / request    │
 │ Cases (all)     │  reject, hearings    │  evidence, hearings   │  summons               │
 │ Summons (all)   │ Summons ─▶ approve & │ Summons ─▶ prepare,   │ My cases ─▶ track,     │
 │ Recommendations │  issue, reject       │  deliver, reschedule  │  upload evidence       │
 │ Reports         │ Hearings calendar    │ Hearings              │ My summons ─▶ view,    │
 │ Audit logs      │ Recommendations      │ Recommendations*      │  acknowledge, respond, │
 │ Contact inbox   │ Staff & permissions  │ Contact inbox         │  download PDF          │
 │ Settings        │ Reports · Audit log  │ Reports*              │ Recommendations        │
 │ Profile         │ Profile              │ Profile               │ Notifications · Profile│
 └─────────────────┴──────────────────────┴───────────────────────┴────────────────────────┘
                                                     * when the permission is granted
```

---

## 5. UI/UX Design Plan

**Identity.** Traditional authority meets modern digital service. A stool/crown motif in the logo, Kente-inspired geometric band as an accent divider, serif display type for headings (authority), clean sans for UI (clarity).

**Palette**

| Token | Hex | Use |
|---|---|---|
| Royal gold 500 | `#C9A227` | Primary accent, CTAs, active nav, highlights |
| Gold 100 / 700 | `#F6EDCC` / `#8A6D12` | Soft backgrounds, text on light gold |
| Deep green 800 | `#0F4D2E` | Brand surfaces: hero, sidebar, headers |
| Deep green 600 / 50 | `#16693F` / `#EAF4EE` | Hover, success states, tints |
| Charcoal 900 | `#1F2328` | Body text, dark surfaces |
| Charcoal 500 / 200 | `#5B636B` / `#E3E6E8` | Secondary text, borders |
| White / Ivory | `#FFFFFF` / `#FBFAF6` | Cards, page background |

**Typography.** Display: *Playfair Display* (headings, summons document title). UI: *Inter* (body, tables, forms).

**Layout.**
- Public: full-bleed green hero with gold CTA buttons, service cards grid, quick "Track a case" widget, palace directory, contact form, footer.
- App shell: collapsible deep-green sidebar (icons + labels, gold active indicator), top bar with search, notification bell and avatar menu. On mobile the sidebar becomes an off-canvas drawer.
- Dashboard: KPI tiles row → trends chart + status breakdown → upcoming hearings & recent activity.
- Lists: filter bar (search, status, type, date) → responsive table (cards on mobile) → pagination.
- Detail pages: header with reference number, status badge and primary actions → tabbed content → timeline sidebar.

**Status colours** (always paired with text labels for accessibility): pending = amber, issued/active = blue, delivered = indigo, acknowledged/resolved = green, rescheduled = purple, rejected = red, closed = grey.

**Responsiveness.** Mobile-first Tailwind breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Tables collapse to stacked cards below `md`; forms become single-column; touch targets ≥ 44 px.

**Accessibility.** WCAG AA contrast (gold is used on dark green or as a fill with charcoal text, never as small text on white), visible focus rings, labelled form controls, keyboard-navigable menus, status never conveyed by colour alone.

**Official summons document (PDF).** A4, green and gold border, palace name and crest area, reference number and verification code, recipient block, reason, hearing date/time/location, issuing authority's name and title, issue date, and a verification footer pointing to the public verify page.
