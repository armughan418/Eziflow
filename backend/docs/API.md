# CRM API

All routes are under `/api/v1`. CRM records, reports, notifications, and uploads are scoped to the authenticated user's organization and role. Authentication uses the HTTP-only `authToken` cookie. Authenticated mutations require the CSRF token from `GET /auth/csrf-token` in `X-CSRF-Token` and the trusted frontend `Origin`.

## General CRM records

`GET/POST /crm/{leads|customers|deals|quotations|contracts|projects|tickets|communications}` provide organization-scoped lists and creation. Lists accept `search`, `status`, `page`, and `limit`. `GET/PATCH/DELETE /crm/{resource}/:id` reads, updates, or archives a record. DELETE sets `archivedAt`; archived records are excluded from normal reads, reports, reminders, and dashboard data. Organization IDs are derived from the session and must not be trusted from request bodies.

`GET /crm/search?q=...` searches records across modules available to the current role. Results are limited to the authenticated organization and existing ownership/assignment scope. Search terms are treated as literal text; terms shorter than two characters return no results.

## Roles and workspace settings

- `GET /users/roles` returns the built-in role definitions and permissions; it is administrator-only. Employee role assignments remain managed through `GET /users` and `PATCH /users/:id/role`, preserving the existing last-admin and session-revocation checks.
- `GET /users` accepts `search`, `role`, `status`, `page`, and `limit`; filtering and pagination are applied by the API before returning each page.
- `GET /settings` returns the signed-in employee profile, in-app notification preferences, and organization settings.
- `PATCH /settings/profile` updates the signed-in employee's name and phone. Email is intentionally read-only because changing it requires a separate verification flow.
- `PATCH /settings/notifications` persists assignment, reminder, quotation-approval, and activity preferences; disabled categories are not stored or emitted for future in-app notifications.
- `PATCH /settings/organization` updates organization details and the default currency; only an administrator may change it. The currency is used for new quotations and recorded payments unless they specify one explicitly.

## Business workflows

| Area | Routes |
|---|---|
| Employees for assignment | `GET /crm/employees/assignable` |
| Leads | `POST /crm/leads/:id/assign`, `/qualification`, `/follow-up`, `/convert`; `GET /crm/leads/:id/timeline` |
| Customers | `PUT /crm/customers/:id/contacts`, `GET /crm/customers/:id/related`, `GET /crm/customers/:id/timeline`, `POST /crm/customers/:id/documents`, `GET /crm/customers/:id/documents/:documentId` |
| Opportunities | `PATCH /crm/deals/:id/stage`, `POST /crm/deals/:id/won`, `POST /crm/deals/:id/project-handover` |
| Quotations | `POST /crm/quotations/workflow`, `PATCH /crm/quotations/:id/workflow`, `POST /crm/quotations/:id/review`, `/email`, `/accept`, `/contract`, `GET /crm/quotations/:id/pdf` |
| Contracts | `GET/POST /crm/contracts/templates`, `PATCH /crm/contracts/templates/:id`, `GET /crm/contracts/:id/pdf`, `POST /crm/contracts/:id/documents`, `GET /crm/contracts/:id/documents/:documentId`, `POST /crm/contracts/:id/renew` |
| Projects | `POST /crm/projects/:id/milestones`, `PATCH /crm/projects/:id/milestones/:milestoneId` |
| Support | `POST /crm/tickets/:id/assign`, `/comments`, `PATCH /crm/tickets/:id/resolution` |
| Activity and payments | `POST /crm/communications/workflow`, `POST /crm/payments` |
| Dashboard | `GET /crm/dashboard/summary`, `GET /crm/dashboard/analytics?range=7d|30d|90d` |
| Notifications | `GET /crm/notifications` (supports read-status filters and pagination), `PATCH /crm/notifications/:id/read`, `PATCH /crm/notifications/read-all`; Socket.IO emits `notification:new` to the recipient's user room |
| Reports | `GET /crm/reports/:type/:format?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`; types: `sales`, `leads`, `revenue`, `contracts`, `customers`, `tickets`, `team`; formats: `json`, `csv`, `xlsx`, `pdf` |

Quotation item totals are calculated and validated by the API. Lost opportunities require a reason. Lead conversion and deal handover reject duplicates. Accepted quotations may be converted into contracts. Contract templates are organization-scoped; uploaded files use protected, short-lived Cloudinary URLs. Dashboard revenue uses manually recorded payments, not inferred opportunity values.

## Integrations and errors

- Set `EMAIL_USER` and `EMAIL_PASS` (or `SMTP_USER` and `SMTP_PASSWORD`) to deliver OTP and CRM email. Failed CRM sends are stored in the email log and returned as explicit errors.
- Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for protected document uploads and signed URLs.
- Redis is optional. Dashboard analytics falls back to MongoDB if Redis is unavailable.
- Swagger UI: `/api-docs`; OpenAPI source: `/api-docs/openapi.yaml`.
- Import `backend/docs/postman/authentication.postman_collection.json` into Postman. Complete CSRF, password login, and MFA verification before running authenticated requests.
