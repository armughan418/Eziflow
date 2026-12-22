# Authentication and security

This module uses Express, MongoDB/Mongoose, bcryptjs, one JSON Web Token, HTTP-only cookies, and optional Gmail SMTP. MongoDB stores users, one-time codes, active sessions, invitations, password tokens, and security events. Redis is used only as an optional dashboard cache; authentication and business records remain in MongoDB.

## Local setup

1. Start MongoDB.
2. Keep any existing `backend/.env` values. Add the keys shown in `.env.example`; `DB_URL` and `MONGODB_URI` remain supported as aliases for `MONGO_URI`.
3. If `JWT_SECRET` is empty or missing, the backend generates a cryptographically random secret and saves it in `backend/.env`. Keep this file private and do not commit it.
4. For email features, set `EMAIL_USER` to a Gmail address and `EMAIL_PASS` to that account's Gmail app password. The API can start without email credentials, but email-dependent actions return an explicit configuration error.
5. From `backend`, run `npm install`. To create the first organization administrator, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ORGANIZATION_NAME` locally, then run `npm run bootstrap:admin`.
6. Start the API with `npm run dev`. The server connects to MongoDB before it listens.
7. From `frontend`, run `npm install` and `npm run dev`. The frontend uses `http://localhost:5000/api/v1` unless `VITE_API_BASE_URL` is set.

The backend keeps old `SMTP_USER` and `SMTP_PASSWORD` values as aliases for `EMAIL_USER` and `EMAIL_PASS`. New setup should use the shorter names. The example file contains no credentials.

## Sign-in and cookies

1. An administrator invites an employee; public self-registration is not available. The employee accepts the invitation and verifies their email.
2. Login checks the bcryptjs password hash and account status, then emails a random six-digit OTP. No authenticated token is issued at this step.
3. The OTP is stored only as an HMAC digest in MongoDB, expires after five minutes, permits five attempts, and can be resent after a 60-second cooldown.
4. A correct OTP creates a MongoDB session and one HS256 JWT with a 24-hour expiry. The token is sent only in the `authToken` HTTP-only cookie.
5. Cookies are `SameSite=Lax`, path-scoped to `/api/v1`, and `Secure` in production. The browser never stores the JWT in local or session storage.
6. State-changing API calls require both an allow-listed `Origin`/`Referer` and the signed double-submit CSRF header. The CSRF signature uses the locally stored `JWT_SECRET`.
7. Logout revokes the MongoDB session and clears cookies. Session records expire after 24 hours; protected requests also check session status in MongoDB.

## Devices and roles

Each session records a basic browser, operating system, device type, IP address, and login/activity times parsed from the request. Users can revoke a device, sign out other devices, or sign out all devices. No device fingerprint is collected.

The existing roles and permission definitions remain in `constants/roles.js`. Admin-only API middleware protects employee management. Users cannot change their own role, and role changes invalidate that employee's sessions.

## Password, invitation, and employee flows

Invitations, email-verification links, and password-reset links are random one-time tokens whose hashes are stored in MongoDB. Passwords require at least 12 characters and are limited to bcrypt's 72-byte input maximum. Password reset revokes every active session; changing a password revokes other sessions.

## API reference and verification

OpenAPI is served at `/api-docs/openapi.yaml`; the maintained source is `docs/openapi.yaml`. The Postman collection is `docs/postman/authentication.postman_collection.json`. All API routes use `/api/v1`.

Run backend tests with `npm test`. The suite covers CSRF/origin enforcement, cookie-only 24-hour JWT issuance, hashed OTP storage, password policy, an authenticated isolated MongoDB CRM workflow, and the API specification. The workflow uses a test-only OTP capture adapter; live Gmail delivery still requires valid app-password settings.
