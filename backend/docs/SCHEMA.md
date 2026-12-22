# Database schema

MongoDB stores one document per business record. Each CRM business document includes `organizationId`; references are checked against the same organization by workflow handlers.

```mermaid
erDiagram
  ORGANIZATION ||--o{ USER : employs
  ORGANIZATION ||--o{ LEAD : owns
  ORGANIZATION ||--o{ CUSTOMER : owns
  ORGANIZATION ||--o{ DEAL : owns
  ORGANIZATION ||--o{ QUOTATION : owns
  ORGANIZATION ||--o{ CONTRACT : owns
  ORGANIZATION ||--o{ PROJECT : owns
  ORGANIZATION ||--o{ SUPPORT_TICKET : owns
  ORGANIZATION ||--o{ COMMUNICATION : owns
  ORGANIZATION ||--o{ PAYMENT : owns
  ORGANIZATION ||--o{ CRM_ACTIVITY : owns
  ORGANIZATION ||--o{ NOTIFICATION : owns
  ORGANIZATION ||--o{ EMAIL_LOG : owns
  ORGANIZATION ||--o{ CONTRACT_TEMPLATE : configures
  LEAD }o--o| USER : assignedTo
  LEAD ||--o| CUSTOMER : convertsTo
  USER ||--o{ LEAD : assignedTo
  CUSTOMER ||--o{ DEAL : has
  CUSTOMER ||--o{ QUOTATION : receives
  QUOTATION ||--o| CONTRACT : acceptedAs
  CUSTOMER ||--o{ CONTRACT : signs
  CONTRACT ||--o{ CONTRACT : renewedAs
  DEAL ||--o| PROJECT : handsOverTo
  CUSTOMER ||--o{ PROJECT : sponsors
  CUSTOMER ||--o{ SUPPORT_TICKET : requests
  USER ||--o{ SUPPORT_TICKET : assignedTo
  CUSTOMER ||--o{ PAYMENT : pays
  DEAL ||--o{ PAYMENT : paidAgainst
  CUSTOMER ||--o{ COMMUNICATION : contacts
  LEAD ||--o{ COMMUNICATION : contacts
  USER ||--o{ COMMUNICATION : creates
  CUSTOMER ||--o{ CRM_ACTIVITY : records
  LEAD ||--o{ CRM_ACTIVITY : records
  USER ||--o{ CRM_ACTIVITY : performs
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ EMAIL_LOG : sends
  USER ||--o{ PROJECT : manages
  USER }o--o{ PROJECT : joins
```

Core schemas live in `backend/models/`. A lead carries score, qualification, conversion reference, follow-up, and history. Quotations persist item lines, computed totals, review state, and version snapshots. Projects store team members and milestones. Tickets store SLA, comments, and resolution history. Supporting collections include Payment, Notification, CRMActivity, EmailLog, and ContractTemplate. Organization-owned CRM records include an `archivedAt` field for soft deletion.

The authenticated isolated MongoDB integration test exercises the primary lead-to-customer, quotation-to-contract, deal-to-project, payment, ticket, notification, reporting, and organization-scope invariants. It does not replace production migration planning or provider-specific document/email testing.
