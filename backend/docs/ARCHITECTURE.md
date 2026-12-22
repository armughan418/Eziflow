# System architecture

```mermaid
flowchart LR
  Browser[React + Vite + Tailwind] -->|Axios, credentials, CSRF| Express[Express API /api/v1]
  Browser <-->|Socket.IO, cookie-authenticated| Express
  Express --> Auth[JWT cookie + MFA + session + RBAC]
  Express --> CRM[CRM controllers and workflow validation]
  CRM --> Mongo[(MongoDB)]
  CRM -. optional cache .-> Redis[(Redis)]
  CRM --> SMTP[Nodemailer / Gmail SMTP]
  CRM --> Cloudinary[Authenticated Cloudinary documents]
  Cron[Reminder schedule] --> Mongo
  Cron --> Notification[Notification service]
  Notification --> Mongo
  Notification --> Socket.IO
```

Authentication and organization validation remain shared middleware. Workflow-specific actions use dedicated endpoints rather than trusting lifecycle state from generic CRUD payloads. Redis and Cloudinary are optional integrations; MongoDB remains the persistence source of truth.

The current deployment diagrams omit TLS termination, backups, alerting, and production secrets management; configure those before public deployment.
