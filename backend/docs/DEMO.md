# Live demonstration guide

## Before the session

- Start MongoDB and the backend/frontend using the README.
- Configure and verify SMTP so login OTP and quote emails work. Without SMTP, the authenticated workflow test still covers the explicit send failure and persisted error log, but not live delivery.
- Configure Cloudinary only if demonstrating protected document uploads.
- Bootstrap an admin in a dedicated demo database. Do not use production customer data.
- Prepare an active employee in the same organization for assignment demonstrations.

## Suggested walkthrough

1. Login and complete email OTP.
2. Create and assign a lead, qualify it, add a follow-up, and convert it.
3. Open the customer profile, add contacts, record a payment, and inspect its timeline.
4. Create a multi-item quotation, approve it with a manager/admin, download the PDF, email it, accept it, and create its contract.
5. Move a deal to won, hand it over to a project manager, and complete a milestone.
6. Create/assign a ticket, add a comment, resolve with notes, and inspect its SLA.
7. Review notifications, dashboard analytics, and report exports.
8. Logout and verify protected pages require a new authenticated session.

The backend lifecycle, persistence, permissions, report exports, and logout sequence passed in an isolated authenticated integration test. The browser UI walkthrough and responsive visual checks remain unverified; SMTP and Cloudinary steps require live provider credentials.
