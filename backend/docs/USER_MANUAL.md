# User manual

1. An administrator creates the first organization account with the bootstrap script, then signs in and completes email OTP verification.
2. To explore sample records locally, follow the "Demo data for local testing" steps in the root README. Demo records are marked `[DEMO]`; then use the sidebar modules to inspect leads, customers, opportunities, quotations, contracts, projects, tickets, and communications. List pages support search, status filtering, and pagination.
3. Lead actions support assignment, qualification/disqualification, follow-up scheduling, and conversion. Conversion copies customer information and prevents duplicate source-lead records.
4. Quotations can be built with line items, reviewed by an authorized manager, exported to PDF, emailed, and accepted. Acceptance enables contract creation.
5. Won deals can be handed over to an existing project manager and team. Milestones determine project progress.
6. Customer details display related business records, contacts, activities, protected documents, and recorded payments. Uploads require Cloudinary configuration.
7. Support agents can work their assigned tickets, add comments, and record resolution notes. Ticket SLA due dates are calculated from priority; overdue state is shown when the due date passes.
8. Use the notification bell for persisted alerts. Use Reports to preview and download date-filtered CSV, Excel, and PDF files.

For live email and protected file upload, configure SMTP and Cloudinary in `backend/.env`. Check `PROJECT_PROGRESS.md` and `TESTING_REPORT.md` for current implementation status, provider blockers, and browser/runtime checks that have not been verified.
