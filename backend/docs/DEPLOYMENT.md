# Deployment guide

## Environment

Copy `backend/.env.example` to `backend/.env`. Configure a production MongoDB URI, a strong `JWT_SECRET`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` if needed, SMTP credentials, and Cloudinary credentials when using uploads. Redis is optional. In local development, leaving `JWT_SECRET` blank makes the backend generate and persist a random value in `.env`; set a managed secret explicitly in production. Do not copy secret values into source control.

## Docker Compose starter

1. Create `backend/.env` from the example and supply deployment-specific values.
2. Run `docker compose up --build`.
3. In a separate shell, run `docker compose run --rm backend npm run bootstrap:admin`.
4. Visit `http://localhost:8080`; API and Swagger UI are at `http://localhost:5000` and `/api-docs`.

The compose file uses a persistent Mongo volume and an internal Redis service. It is not a hardened production topology: add TLS/reverse proxy, restricted network exposure, authentication/authorization for Mongo and Redis, monitoring, backups, and a tested restore process.

## Manual start

Start MongoDB, configure `backend/.env`, run `npm ci` and `npm start` under `backend`, and run `npm ci` then `npm run build` under `frontend`. Serve the built `frontend/dist` behind an HTTPS web server with SPA fallback. Build the frontend with a public `VITE_API_BASE_URL`; never place backend secrets in Vite variables.
