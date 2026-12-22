# Ezitech Enterprise CRM frontend

The frontend is a React JavaScript/JSX application built with Vite, Tailwind CSS v4, React Router, Context API authentication, React Query, and Recharts.

## Run locally

```powershell
npm install
npm run dev
```

The Vite server defaults to `http://localhost:5173`. The API defaults to `http://localhost:5000/api/v1`. To use another API base URL, set `VITE_API_BASE_URL` when running or building the frontend. This variable is public client configuration; never put backend secrets in it.

## Checks

```powershell
npm run lint
npm run build
```

Authentication uses the backend's HTTP-only cookie and CSRF flow. Start the backend and configure email OTP delivery before signing in; see the root [README](../README.md) and backend [deployment guide](../backend/docs/DEPLOYMENT.md).
