# SmartLedger JavaScript Backend — Implementation Status

**Assessment date:** 13 December 2026

This document describes the state of the JavaScript backend in `smartledger-back`, compared with the original TypeScript backend in `smartledger-backend`. It distinguishes application features that are implemented and verified locally from external integrations and production concerns that are not complete.

## Executive summary

- The JavaScript port has implemented the main SmartLedger API route families.
- The local Express, authentication, business, CRM, inventory, transaction, tax, reporting, notification, subscription, sync, archive, and WhatsApp adapter areas are working in development/test use.
- Database migrations and the demo seed have been carried over and verified locally.
- The automated JavaScript suite currently passes **18 of 18 tests**.
- Real SMS, WhatsApp provider delivery, phone OTP delivery, hosted AI, payment collection, cloud file storage, and complete production hardening are **not implemented**.
- The original TypeScript project remains separate and unchanged.

## Verification status

| Check | Status | Evidence |
|---|---|---|
| JavaScript test suite | **Passing** | `npm test`: 18 tests passed, 0 failed |
| Local PostgreSQL connection | **Implemented** | `npm run db:check` configured and documented |
| Prisma migrations | **Implemented** | Migration history preserved; clean-database verification available |
| Repeatable demo seed | **Implemented** | Idempotent seed workflow documented and present |
| SMTP email delivery | **Partially implemented** | Nodemailer works when a real SMTP server is configured; integration test uses a local SMTP mock |
| External SMS/WhatsApp | **Not implemented** | Local adapters/logging only |
| Production deployment | **Not production-ready** | Shared rate-limit store, HTTPS, trusted proxies, secrets, token revocation, and provider operations still need production review |

Run verification with:

```sh
npm run db:check
npx prisma migrate status --schema prisma/schema.prisma
npm test
npm run db:verify-clean
npm run smtp:check
```

Run the test suite only against a local development/test database; integration fixtures create temporary records and clean them up afterward.

## Working and implemented features

### Shared API and platform foundations

- [x] Express application with Helmet, CORS, JSON parsing, and Morgan logging.
- [x] Root `GET /health` and `GET /api/health` endpoints.
- [x] Consistent JSON success/error handling and structured validation errors.
- [x] Request-ID middleware and 404/not-found handling.
- [x] JWT authentication and owner/staff role authorization.
- [x] Database-refreshed current account role and active-account checks.
- [x] Authentication attempt rate limits.
- [x] Bounded pagination and allowlisted search/filter parameters.
- [x] Cross-business tenant isolation is covered by integration tests.
- [x] Local PostgreSQL/Prisma setup and migration parity.
- [x] Repeatable, opt-in, idempotent demo seed.

### Authentication and account access

- [x] Owner signup.
- [x] Password login with bcrypt hashes.
- [x] JWT session issuance.
- [x] Automatic free-trial subscription creation during signup.
- [x] Immediate blocking of inactive accounts.
- [x] Email signup-verification-code request flow.
- [x] Local-development verification codes for console/test use.
- [x] SMTP/Nodemailer email delivery for signup verification when configured.
- [x] Ephemeral development phone OTP request and one-time verification.
- [x] Verification channel status endpoint.
- [x] In-memory authentication throttling.

### Business profile

- [x] Authenticated business profile read.
- [x] Owner-only business profile update.
- [x] Business name, shop type, currency, and tax settings.

### Staff and role management

- [x] Owner-only staff listing.
- [x] Staff account creation.
- [x] Staff profile updates.
- [x] Staff role changes.
- [x] Staff soft-deactivation/removal.
- [x] Staff sales performance and target calculation.
- [x] OWNER, CASHIER, and ACCOUNTANT role enforcement.

### Platform administration

- [x] Separate `SUPERADMIN` plus `platformAdmin` guard.
- [x] Platform dashboard statistics.
- [x] Business listing and detail views.
- [x] User listing.
- [x] User activation/deactivation operations.
- [x] Subscription extension operations.
- [x] Platform WhatsApp inbox listing, unread counts, thread views, and replies.
- [x] Local `npm run admin:promote -- <phone-or-email>` promotion script.
- [x] Platform-admin routes reject ordinary users.

### Inventory

- [x] Business-scoped product CRUD.
- [x] SKU and category support.
- [x] Bounded stock adjustments.
- [x] Reorder thresholds.
- [x] Low-stock filtering.
- [x] In-app low-stock notifications/alerts.
- [x] Overselling prevention.
- [x] Stock audit logging.
- [x] Tenant isolation.

### Customers

- [x] Business-scoped customer CRUD.
- [x] Customer balances.
- [x] Transaction associations.
- [x] Search and pagination.

### Suppliers

- [x] Business-scoped supplier CRUD.
- [x] Supplier balances.
- [x] Search and pagination.

### Transactions

- [x] Income and expense recording.
- [x] Transaction line items.
- [x] VAT calculation.
- [x] Customer and staff association.
- [x] Stock decrement on sales.
- [x] Stock restoration when transactions are deleted or updated.
- [x] Prisma database transactions for related writes.
- [x] Duplicate product-line prevention.
- [x] Transaction listing, detail, update, and delete operations.
- [x] Business-scoped access and tenant isolation.

### Tax and VAT

- [x] Tax/VAT ledger summary.
- [x] Filing-period summaries.
- [x] Filing status tracking.
- [x] Due-date tracking.
- [x] Duplicate-period protection.
- [x] Submitted and paid filing transitions.

### Reports

- [x] Dashboard totals and trends.
- [x] Income/expense summaries.
- [x] Profit-and-loss report.
- [x] Balance-sheet estimate.
- [x] CSV transaction export.
- [x] Spreadsheet-formula escaping in CSV exports.
- [x] OWNER/ACCOUNTANT report authorization.

### Notifications

- [x] Business-scoped notification listing.
- [x] Unread notification count.
- [x] Mark-one-read.
- [x] Mark-all-read.
- [x] Unread and pagination filters.

### Subscriptions

- [x] Free-trial support.
- [x] Plan catalog.
- [x] Current subscription status.
- [x] Monthly and annual dates.
- [x] Local paid-plan selection.
- [x] Local owner start-trial operation.
- [x] Platform-administrator subscription extensions.

### Advisor

- [x] Business-scoped rules-based insights.
- [x] Offline chat summary.
- [x] Insight and chat authorization.

### Document archive

- [x] Authenticated private local PDF, JPG, PNG, WEBP, and CSV uploads.
- [x] Document metadata and transaction association.
- [x] Authenticated private download.
- [x] Safe filenames and file validation.
- [x] Delete cleanup.
- [x] Business-scoped access.

### Offline synchronization

- [x] Authenticated push/pull synchronization.
- [x] Products, customers, suppliers, and transactions.
- [x] Offline UUID support.
- [x] Per-record last-write-wins conflict handling.
- [x] Tenant scoping.
- [x] Sync payload validation.
- [x] Audit entries.
- [x] Delete tombstones.
- [x] Invalid sync-data handling.

### WhatsApp and communications foundation

- [x] Signed inbound and status webhook handling.
- [x] Webhook verification endpoint.
- [x] Text and template message records.
- [x] Business-scoped conversations and threads.
- [x] Read tracking and unread counts.
- [x] Reply and send endpoints.
- [x] Local development WhatsApp adapter that logs accepted messages.
- [x] Daily-summary settings.
- [x] Daily-summary test endpoint.
- [x] Opt-in timezone-aware daily-summary scheduler.
- [x] Platform-admin inbox routes.

## Working but incomplete features

These features have working local behavior but are not production integrations:

### Signup email verification

- **Working:** Branded HTML/plain-text templates, development console codes, SMTP/Nodemailer delivery, SMTP startup validation, persistent verification challenges, hashed codes, resend cooldown, bounded incorrect attempts, persistent destination/IP abuse windows, provider message IDs, signed bounce webhooks, and a durable database-backed email outbox with retries.
- **Incomplete:** Hosted-provider-specific bounce configuration, shared Redis deployment controls, and provider-domain reputation operations.

### Phone OTP

- **Working:** Ephemeral in-memory OTP request/verification for development/testing.
- **Incomplete:** Real SMS delivery and persistent/production OTP lifecycle.

### WhatsApp

- **Working:** Local conversation storage, inbound/status webhooks, signed webhook validation, and local log-adapter outbound behavior.
- **Incomplete:** Real provider delivery, provider-specific template management, media handling, and external webhook configuration.

### Daily sales summary

- **Working:** Scheduler configuration, timezone-aware cron parsing, summary calculation, and test route.
- **Incomplete:** Sending real summaries through a configured SMS/WhatsApp/email provider.

### Subscriptions

- **Working:** Plan catalog, status, trial, local plan selection, and admin extension.
- **Incomplete:** Payment collection, billing webhooks, renewal charges, failed-payment handling, and invoice management.

### Advisor

- **Working:** Rules-based insights and offline chat-style summary.
- **Incomplete:** Hosted Anthropic/LLM integration and AI response delivery.

## Not implemented or missing

### External integrations

- [ ] Real SMS provider integration.
- [ ] Real WhatsApp Business/Meta provider integration.
- [ ] WhatsApp template provider delivery.
- [ ] Baileys pairing/session setup.
- [ ] Real phone OTP delivery.
- [ ] Hosted LLM/Anthropic integration.
- [ ] Payment-provider integration.
- [ ] Subscription billing webhooks and recurring renewal collection.
- [ ] Cloud object storage for uploaded documents.

### Production hardening

- [ ] Shared/distributed rate-limit store, such as Redis.
- [ ] HTTPS/TLS termination and deployment configuration.
- [ ] Deliberate trusted-proxy configuration.
- [ ] Multi-instance-safe authentication throttling.
- [ ] Reviewed JWT revocation and session policy.
- [ ] Secrets management for hosted environments.
- [ ] Provider retry, replay, idempotency, and failure-runbook policies.
- [ ] External webhook monitoring and alerting.
- [ ] Structured production logging and metrics.
- [ ] Production backup/restore automation and restore testing schedule.
- [ ] Full security/dependency review and release hardening.

### Not verified as complete

The following items may require additional implementation or product decisions before the API can be called production-complete:

- Multi-instance deployment behavior.
- Real provider credential and secret rotation.
- Account recovery flows beyond the current verification/OTP foundations.
- Full billing lifecycle and tax invoicing.
- Cloud document durability and lifecycle management.
- Production notification delivery for low stock and daily summaries.

## Route-family implementation matrix

| Route family | JavaScript implementation | Status |
|---|---|---|
| `/api/health` | `src/routes/api.routes.js` | Implemented |
| `/api/auth` | Signup, login, verification, OTP, channels | Implemented locally |
| `/api/business` | Read and owner update | Implemented |
| `/api/staff` | Staff CRUD, roles, performance | Implemented |
| `/api/admin` | Dashboard, businesses, users, subscriptions, inbox | Implemented locally |
| `/api/inventory` | CRUD and stock adjustment | Implemented |
| `/api/customers` | CRUD and search | Implemented |
| `/api/suppliers` | CRUD and search | Implemented |
| `/api/transactions` | CRUD and atomic stock workflow | Implemented |
| `/api/tax` | Ledger, filings, status transitions | Implemented |
| `/api/reports` | Dashboard, P&L, balance sheet, CSV | Implemented |
| `/api/notifications` | Listing and read lifecycle | Implemented |
| `/api/subscriptions` | Plans, trial, local selection | Implemented locally |
| `/api/advisor` | Rules-based insights/chat summary | Implemented locally |
| `/api/archive` | Private local upload/download/delete | Implemented locally |
| `/api/sync` | Push/pull, conflict handling, tombstones | Implemented |
| `/api/whatsapp` | Status, messages, conversations, webhooks, summaries | Local adapter implemented |

## Automated test coverage

The current suite contains 18 tests in six areas:

1. Shared API foundations.
2. Authentication, staff, and platform administration.
3. Signup verification, resend limits, attempt limits, hashed challenges, and phone OTP development behavior.
4. SMTP/Nodemailer delivery and signed bounce webhook handling using a local mock SMTP server.
5. Inventory, CRM, and atomic transaction stock workflows.
6. Tax, reports, notifications, subscriptions, advisor, archive, sync, WhatsApp, and daily summaries.

The suite passed all 18 tests on 13 December 2026 with no failures.

## Comparison with the TypeScript backend

The JavaScript port covers the TypeScript project's main route families and database models. It is not a drop-in production replacement because the TypeScript project contains or expects more external integrations than the JavaScript port.

Key intentional differences:

- The JavaScript project is separate and does not replace the TypeScript project.
- Both projects currently use the same local database when configured together.
- JavaScript SMS and WhatsApp provider integrations are intentionally absent or adapter-only.
- JavaScript email delivery supports SMTP only; this is not the same as end-to-end delivery infrastructure.
- JavaScript subscriptions activate/select plans locally but do not collect payments.
- JavaScript advisor behavior is rules-based/offline rather than hosted-LLM based.
- JavaScript document storage is private local disk storage rather than cloud object storage.
- JavaScript production hardening is not complete.

## Current overall status

**Development status: implemented and locally verified.**

**Production status: not ready.**

The JavaScript backend can be used for local development and integration testing across the major application modules. Before a production release, the team must implement or explicitly remove the missing provider integrations, add shared/hosted infrastructure for security and delivery, and complete an operational, security, and disaster-recovery review.
