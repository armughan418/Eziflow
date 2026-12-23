# Ezitech Workflow

Ezitech Workflow is a JavaScript/JSX React application backed by Express and MongoDB. Authentication uses HTTP-only JWT cookies, email OTP MFA, CSRF checks, organization-scoped records, and role-based permissions. The UI continues to use the existing Context API and React Query; TypeScript and Redux Toolkit were not introduced.

## Local development

Prerequisites: Node.js 22+, npm, and MongoDB.

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `MONGO_URI`, `FRONTEND_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ORGANIZATION_NAME`. If `JWT_SECRET` is blank, the backend generates a random secret and writes it to `backend/.env` on startup. Configure SMTP before signing in because login OTP is delivered by email.
3. Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ORGANIZATION_NAME` in `backend/.env`, then bootstrap the first administrator and start the API:

   ```powershell
   cd backend
   npm install
   npm run bootstrap:admin
   npm run dev
   ```

4. In a second terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

The API defaults to `http://localhost:5000`; Vite defaults to `http://localhost:5173`. The login flow requires reachable SMTP credentials to deliver the MFA code.

## Demo data for local testing

After creating the first administrator, run this from `backend` in PowerShell to add sample records to the organization selected by `ADMIN_EMAIL`:

```powershell
$env:SEED_DEMO_DATA = "true"
npm run seed:demo
Remove-Item Env:SEED_DEMO_DATA
```

The seeder refuses to run in production, requires the explicit confirmation above, is safe to run repeatedly, and does not overwrite existing records or create extra login accounts. Sample leads, customers, deals, quotations, contracts, projects, tickets, communications, payments, activity, and a notification are marked `[DEMO]` in the UI. Sign in with the admin account already configured for the organization.

For the local Docker Compose stack, run this from the repository root after bootstrapping its admin:

```powershell
docker compose run --rm -e NODE_ENV=development -e SEED_DEMO_DATA=true backend npm run seed:demo
```

## CRM capabilities and limitations

The existing application includes authenticated lead qualification/conversion and follow-ups, customers and contact persons, sales opportunities and forecasting, quotations with server-calculated totals/approval/version history/PDF, contracts and templates, project handover/milestones, communication records, support ticket lifecycle, persisted notifications/reminders, dashboard analytics, and date-filtered CSV/XLSX/PDF reports. CRM deletion is a soft archive.

SMTP delivery, protected Cloudinary document storage, and live Redis cache operation require external configuration. The authenticated integration workflow runs against a unique local MongoDB database and does not disable MFA. It verifies SMTP failure logging rather than sending external email. Browser-based visual workflows and Docker image execution have not been verified; see [TESTING_REPORT.md](./backend/docs/TESTING_REPORT.md) for precise results.

## Verification commands

```powershell
cd backend
npm test
```

```powershell
cd frontend
npm run lint
npm run build
```

The authenticated CRM integration test skips when local MongoDB is unavailable. It creates and drops only its uniquely named test database.

## Docker starter

Copy and configure `backend/.env.example` as `backend/.env`, then run `docker compose up --build`. Create the first admin with `docker compose run --rm backend npm run bootstrap:admin`. The compose file is a single-host starter, not a hardened production deployment.

## Backend environment variable names

`NODE_ENV`, `PORT`, `MONGO_URI` (aliases: `MONGODB_URI`, `DB_URL`), `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `JWT_SECRET`, `BCRYPT_SALT_ROUNDS`, `EMAIL_USER` and `EMAIL_PASS` (aliases: `SMTP_USER`, `SMTP_PASSWORD`), `REDIS_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CRM_REPORT_CURRENCY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ORGANIZATION_NAME`, and `LOG_LEVEL`.

The frontend build accepts `VITE_API_BASE_URL`. Never put backend secrets in Vite environment variables or commit real credentials.

## Documentation

- [API and workflow endpoints](./backend/docs/API.md)
- [OpenAPI source](./backend/docs/openapi.yaml), Swagger UI at `/api-docs`
- [Database schema](./backend/docs/SCHEMA.md)
- [System architecture](./backend/docs/ARCHITECTURE.md)
- [Deployment guide](./backend/docs/DEPLOYMENT.md)
- [User manual](./backend/docs/USER_MANUAL.md)
- [Presentation content](./backend/docs/PRESENTATION.md)
- [Live demonstration guide](./backend/docs/DEMO.md)
- [Testing report](./backend/docs/TESTING_REPORT.md)
- [Importable Postman collection](./backend/docs/postman/authentication.postman_collection.json)
- [Feature progress checklist](./PROJECT_PROGRESS.md)
