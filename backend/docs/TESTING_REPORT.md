# Testing report

## Verified

- Backend `npm test`: **20 passed, 0 failed, 0 skipped**. This includes unit tests, authentication/security tests, an isolated MongoDB workflow, CORS preflight coverage, and optional Redis fallback/URL validation.
- `tests/crmWorkflow.integration.test.js` connected to a uniquely named `ezitech_crm_integration_*` database and drops only that database in cleanup. It authenticates through password and OTP MFA with a test mail adapter; MFA, cookie auth, CSRF, trusted Origin, session revocation, and logout are exercised rather than bypassed.
- The authenticated workflow verifies lead scoring/assignment/qualification/follow-up/conversion and duplicate rejection; customer contacts, communications, timeline, related records and payment history; deal forecasting/stages/lost reasons; quotation totals/versioning/approval/acceptance/PDF; contract renewal/PDF; project handover/team/milestones; ticket assignment/SLA/overdue/comments/resolution; notification persistence/read/reminders; dashboard metrics; role denial; organization isolation; persistence; soft archive; and logout.
- Two authenticated Socket.IO clients verify recipient-room isolation, lead-assignment delivery, reconnect, and post-reconnect delivery.
- Global search is checked for organization and assignment scope, literal handling of regex metacharacters, and exclusion of another organization’s records.
- Admin role updates, employee profile and notification preferences, administrator-only organization settings, default currency, and use of that currency for new quotations/payments are exercised with authenticated clients.
- CORS preflight is tested for the frontend-origin JSON `PUT` request used to update customer contacts.
- Employee query coverage creates 60 fixtures and checks backend-applied search, role/status filters, pagination, and total counts beyond the first API page.
- Each of seven report types (`sales`, `leads`, `revenue`, `contracts`, `customers`, `tickets`, `team`) is exercised in JSON, CSV, XLSX, and PDF, including empty date-filtered results. CSV headers and rows are parsed, XLSX workbooks are reopened with ExcelJS and inspected, and PDF text streams are decompressed/extracted to verify report titles, records, currency, and revenue totals.
- Frontend `npm run lint` and `npm run build` pass.
- Backend `npm audit` and frontend `npm audit` each report **0 vulnerabilities**. ExcelJS dependency overrides remain compatible, and XLSX report content is read back in the authenticated integration test.
- OpenAPI YAML and Postman JSON parse; OpenAPI has 68 paths and the collection contains 23 requests.
- Existing local frontend `/` and backend `/health`, `/api-docs/`, and `/api-docs/openapi.yaml` endpoints returned HTTP 200.
- `docker compose config --quiet` succeeds.

## Not verified or blocked

- **SMTP:** No real email was sent in the integration workflow; test mail adapters are used and the CRM failure-logging path is covered. Live delivery and provider callbacks remain unverified.
- **Cloudinary:** Protected upload and signed-URL retrieval were not performed against the provider.
- **Redis:** A live Redis cache connection was not exercised. URL validation, bounded connection failure, and MongoDB fallback behavior are tested.
- **Browser and responsive UX:** Integrated browser reads timed out while connecting over CDP. Authenticated click-through, browser console review, and visual checks at 375/768/1024/1366/1440/1920 px remain unverified.
- **Docker runtime:** Compose configuration parses, but the Docker daemon is unavailable, so image builds and containers could not be run.
- **Multi-instance behavior:** Socket.IO delivery across multiple server instances and multi-instance scheduled reminder execution are not covered.

## Reproduction

Run `cd backend; npm test` with local MongoDB available. The integration test skips itself if MongoDB is unavailable. Then run `cd frontend; npm run lint` and `npm run build`. Run `npm audit` under both `backend` and `frontend`. Use provider credentials only in a local, non-committed `.env`; do not commit actual credentials or send test emails/uploads without an isolated provider account.
