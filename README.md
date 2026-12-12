# SmartLedger Backend — JavaScript version

This is a separate, incremental JavaScript implementation. The existing TypeScript backend remains unchanged while this version is built and checked piece by piece.

## Database decision: local PostgreSQL

Development and testing use the existing local PostgreSQL `smartledger` database and `smartledger_dev` role. The private `.env` file contains the connection URL; keep it untracked and do not put credentials in `.env.example`. The local PostgreSQL connection and role permissions are configured, and the original migration history has been carried forward. All nine migrations have been applied successfully without resetting the database. Hosted services such as email, SMS, WhatsApp, and AI remain optional and can be disabled or mocked during local development.

## Current state

- [x] Separate JavaScript project created; TypeScript version is preserved.
- [x] Express app with Helmet, CORS, JSON parsing, and Morgan logging.
- [x] `GET /health` endpoint.
- [x] Development server uses Node's built-in watch mode and defaults to port `4001` so it can run beside the original API.
- [x] Prisma and Prisma Client installed in the JavaScript project; schema validated and client generated.
- [x] JavaScript Prisma schema added for all current backend data models and enums.
- [x] Existing TypeScript Prisma migration history copied into the JavaScript project to keep both versions aligned.
- [x] Local PostgreSQL URL example and database connectivity check added.
- [x] Local PostgreSQL connection verified successfully.
- [x] Prisma recognizes all nine migrations; all are applied and the database schema is up to date.
- [x] Transfer ownership of the existing `users` table and `Role` enum.
- [x] Applied all nine migrations; Prisma reports the database schema is up to date.
- [x] Implement an opt-in, repeatable demo seed for a business, owner, subscription, products, and customer.
- [x] Run the seed twice and verify it remains idempotent: 1 business, 1 owner, 1 subscription, 3 products, and 1 customer.

## Implementation roadmap

We will take these phases one at a time. A phase is checked only after it has been implemented and verified; later phases are not being built yet.

### 1. Local database and project foundations

- [x] Confirm local PostgreSQL is installed/running. (It accepts connections on `localhost:5432`.)
- [x] Confirm the existing `smartledger` database. (It is owned by PostgreSQL role `postgres`.)
- [x] Grant the existing `smartledger_dev` role access to the `smartledger` database, schema, and migration history.
- [x] Add local `.env.example` values and dotenv loading; add a database connectivity check.
- [x] Add Prisma to this JavaScript project and generate the Prisma Client; schema validation passes.
- [x] Recreate the data model and enums: businesses, subscriptions, users/roles, products, customers, suppliers, transactions/items, documents, tax filings, notifications, audit logs, and WhatsApp messages.
- [x] Preserve the existing migration history from the TypeScript project.
- [x] Transfer ownership of objects required by the migrations and apply them without resetting the existing database.
- [x] Implement and verify a repeatable, non-destructive local seed workflow.

### 2. Shared API foundations

- [x] Add consistent response/error handling, request validation, request-ID logging, and not-found handling.
- [x] Add JWT security, DB-refreshed current role/active-account checks, role authorization, auth-request rate limits, bounded pagination/allowlisted filters, and automated API tests.
- [x] Preserve the current health endpoint and add `/api/health` under a predictable `/api` route structure.

### 3. Accounts, business, and access control

- [x] Authentication: signup/login, bcrypt password hashes, JWT sessions, OTP and signup-verification routes, rate limits, and immediate inactive-account blocking. Verification delivery is local-console-only; real providers remain pending.
- [x] Business profile: authenticated read/update endpoints for name, shop type, currency, and tax settings.
- [x] Staff/users: owner-only staff listing, creation, updates, role changes, soft-deactivation, and sales performance/targets.
- [x] Authorization: authenticated business/staff routes enforce role checks and business-scoped data access; integration tests cover cross-business isolation.
- [x] Platform admin: separate `SUPERADMIN` + `platformAdmin` guard, dashboard/business/user operations, account activation, subscription extensions, and a local promotion script (`npm run admin:promote -- <phone-or-email>`).

### 4. Core business records

- [x] Inventory: business-scoped product CRUD, SKU/category, bounded stock adjustments, reorder thresholds, low-stock filters, and in-app alerts.
- [x] Customers: business-scoped records, balances, transaction links, search, and CRUD.
- [x] Suppliers: business-scoped records, balances, search, and CRUD.
- [x] Transactions: income/expense recording, line items, VAT calculation, customer/staff association, and stock updates/restoration.
- [x] Use database transactions for related writes; test overselling, duplicate product lines, concurrent sales, tenant isolation, and stock audit logging.

### 5. Finance, reports, and notifications

- [x] Tax/VAT ledger, filing-period summaries, filing status, due-date tracking, duplicate-period protection, and submitted/paid status transitions.
- [x] Reports: dashboard totals/trends, income/expense summaries, profit-and-loss, balance-sheet estimates, and CSV export with spreadsheet-formula escaping.
- [x] Notifications: business-scoped in-app listing, unread counts, mark-one-read, and mark-all-read.
- [x] Subscriptions: free trial, plan catalog, current status, and monthly/annual dates. Selecting a paid plan only activates it locally; payment collection/provider integration is not implemented.
- [x] Advisor: business-scoped rules-based insights and offline chat summary. Hosted LLM integration is optional and not enabled in the JavaScript port yet.

### 6. Documents, offline sync, and communications

- [x] Archive: private local PDF/JPG/PNG/WEBP/CSV upload, metadata, transaction association, authenticated download, safe filenames, file validation, and delete cleanup. Cloud object storage remains optional.
- [x] Offline sync: authenticated push/pull for products, customers, suppliers, and transactions; UUIDs, per-record last-write-wins, tenant scoping, validation, audit entries, and delete tombstones.
- [x] WhatsApp inbox/messaging foundation: business-scoped conversations/threads, read tracking, text/template message records, signed inbound/status webhooks, platform-admin inbox routes, and explicit local log adapter.
- [x] Add optional Nodemailer SMTP delivery for signup email verification; SMTP remains disabled until configured in private `.env`.
- [ ] Configure real SMS/WhatsApp delivery providers. These are disabled by default; the local WhatsApp adapter accepts/logs locally and does not send externally.
- [x] Add an opt-in timezone-aware daily sales summary scheduler and local summary calculation; outbound delivery requires a configured real provider.

### 7. Final verification and migration parity

- [x] Unit and integration tests cover API foundations, authentication, SMTP email delivery, authorization, business rules, sync/archive/communications, and PostgreSQL persistence (16 tests in the complete suite).
- [x] Verify all 9 migrations and seed against a temporary clean localhost database using `npm run db:verify-clean`; the temporary database is removed afterward and the shared database is untouched.
- [x] Compare route coverage with the TypeScript implementation and list remaining external-provider differences below.
- [x] Document local setup, secret generation, test safety, and non-destructive backup/restore steps.
- [ ] Complete SMS/WhatsApp provider integrations and remaining production-hardening work before calling the entire port production-ready.

## Local setup and verification

Use Node.js 20 LTS (Node 18.11+ is the minimum for the current starter) and the existing local PostgreSQL database. The JavaScript project currently connects to the same `smartledger` database as the TypeScript project, so both versions see the same local records and migration history.

1. From this folder, install dependencies with `npm install`.
2. Create `.env` from `.env.example` only if you do not already have a private `.env`; do not overwrite an existing one.
3. Generate a JWT secret locally with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Put the result in private `.env` as `JWT_SECRET=...`. Never put the generated value in `.env.example` or chat.
4. Set `DATABASE_URL` in private `.env` for the local `smartledger` database and `smartledger_dev` role. URL-encode special characters in the password.
5. Verify the setup with `npm run db:check`, `npx prisma migrate status --schema prisma/schema.prisma`, `npm test`, and (when PostgreSQL `createdb`/`dropdb` are available) `npm run db:verify-clean`. The latter creates and removes only a uniquely named temporary database on localhost.
6. Start the server with `npm run dev`; the API listens on port `4001` by default. `GET /health` and `GET /api/health` are health checks.

### Optional signup verification email (Nodemailer)

The JavaScript backend sends signup verification emails through Nodemailer and standard SMTP when configured. In private `.env`, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM`. Set `SMTP_SECURE=true` for implicit TLS (usually port 465); port 587 normally uses `SMTP_SECURE=false` with STARTTLS. Some providers require an app password or SMTP-specific credentials. Run `npm run smtp:check` to verify SMTP connectivity/authentication without sending an email. To test actual delivery, enable `SIGNUP_VERIFICATION_REQUIRED=true`, start the API, then request email signup verification at `POST /api/auth/verification/request`; use the received code to complete signup. Never commit or paste SMTP credentials. Without SMTP, email codes are logged only in development; production requests fail instead of pretending an email was sent. Phone OTP and WhatsApp/SMS delivery are still local-only/unavailable.

The test suite uses the configured database and creates temporary integration records; its fixtures are cleaned up afterward. Run it only against a local development/test database, never production.

## Local PostgreSQL backup and restore check

Before changing data models or testing a risky migration, create a custom-format backup. `pg_dump` prompts for the PostgreSQL role password; do not put it directly in command history:

```sh
mkdir -p backups
pg_dump -Fc -h localhost -U smartledger_dev -d smartledger -f backups/smartledger-before-change.dump
```

To verify a backup without replacing the existing database, restore it into a separate scratch database (choose a database name that does not already exist):

```sh
createdb -h localhost -U postgres smartledger_restore_check
pg_restore -h localhost -U postgres --no-owner -d smartledger_restore_check backups/smartledger-before-change.dump
```

Inspect the restored scratch database before relying on the backup. Do not run restore against `smartledger` unless intentionally recovering it and you have confirmed the target and backup.

## Route parity and known gaps

The JavaScript port implements the main TypeScript route families: auth/OTP (signup email can use configured Nodemailer SMTP; phone OTP remains local-only), business, staff, admin (including platform inbox), inventory, customers, suppliers, transactions, tax, reports, notifications, subscriptions, advisor, archive, sync, and WhatsApp conversation/settings routes. OTP request/verify, verification channels, admin inbox, webhook delivery-status updates, and daily-summary test routes are also present. The JavaScript archive adds authenticated private file downloads; sync adds validation and deletion tombstones.

Still intentionally incomplete compared with production integrations in the TypeScript version:

- Nodemailer signup-verification email is supported over configured SMTP. SMS and real WhatsApp sending providers are not connected. `WHATSAPP_DEV_LOG=true` only accepts messages into the local database/log adapter; it does not deliver them externally.
- Phone OTP delivery, Baileys pairing, and provider-specific WhatsApp template delivery are not available yet. Development signup-email codes are logged only when SMTP is not configured.
- Hosted advisor LLM support and payment collection for subscriptions are not wired into this JavaScript port.
- Cloud object storage is not configured; uploaded documents are stored privately under ignored `uploads-local/` on this machine.

Do not treat this local port as production-ready until these gaps are either implemented or explicitly removed from the product requirements and reviewed.

Authentication throttles currently use an in-memory store suited to a single local instance. A multi-instance/production deployment needs a shared rate-limit store (such as Redis), HTTPS, deliberate trusted-proxy configuration, and a reviewed token revocation/session policy.

## Run the current starter

Requires Node.js 18.11 or newer. See the complete [local setup and verification](#local-setup-and-verification) above. To seed demo data, add `SEED_DEMO_DATA=true`, a unique `SEED_OWNER_PHONE`, and a strong `SEED_OWNER_PASSWORD` (at least 12 characters) to private `.env`; `SEED_OWNER_EMAIL` is optional but must be unique if set. Then run `npm run seed`. The seed refuses to run in production, requires explicit opt-in, and never resets existing records. Do not put credentials in `.env.example` or commit `.env`.

1. Run `npm install` in this folder.
2. Copy `.env.example` to `.env` if you want to change the port.
3. Run `npm run dev`.
4. Open `http://localhost:4001/health`.

## Working agreement

We will implement and verify one small phase or feature at a time, update this checklist as we go, and keep the original TypeScript project intact. Local PostgreSQL, clean migration/seed verification, route parity additions, and all 16 automated tests are verified. Real SMS/WhatsApp provider integrations and multi-instance production hardening remain outstanding; Nodemailer email requires private SMTP configuration.
