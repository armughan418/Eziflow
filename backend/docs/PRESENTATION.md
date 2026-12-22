# Technical presentation outline

1. **Problem and product:** one organization-scoped workspace for sales, customer delivery, and support.
2. **Architecture:** React/React Query, versioned Express API, MongoDB, cookie JWT/MFA, optional Redis, SMTP, Cloudinary, and Socket.IO.
3. **Security:** HTTP-only cookies, CSRF, OTP MFA, active sessions, organization validation, role permissions, and signed document access.
4. **Lead-to-customer workflow:** automatic lead score, employee assignment, qualification, reminders, conversion, and preserved source history.
5. **Quote-to-project workflow:** server-calculated quotation, review, PDF/email, accepted contract, won-deal project handover, milestones.
6. **Operations and insight:** ticket SLA/resolution, activities, notifications, payment records, live dashboard, and exports.
7. **Verification and known gaps:** 15 backend tests passed, including an isolated authenticated MongoDB CRM workflow with MFA. Two authenticated Socket.IO clients, notification room isolation, reconnect delivery, all report formats, and frontend lint/build were verified. SMTP, Cloudinary, Redis, browser visual checks, and Docker image execution still require their respective configuration or runtime.

Do not present sample or unverified statistics as real company results.
