const ROLES = Object.freeze({
  ADMIN: "ADMIN",
  SALES_MANAGER: "SALES_MANAGER",
  SALES_EXECUTIVE: "SALES_EXECUTIVE",
  PROJECT_MANAGER: "PROJECT_MANAGER",
  SUPPORT_AGENT: "SUPPORT_AGENT",
});

const PERMISSIONS = Object.freeze({
  [ROLES.ADMIN]: ["employees:read", "employees:manage", "roles:manage", "security:manage", "reports:read", "crm:*"],
  [ROLES.SALES_MANAGER]: ["leads:read", "leads:manage", "customers:read", "customers:manage", "quotations:approve", "opportunities:manage", "sales-reports:read", "communications:manage"],
  [ROLES.SALES_EXECUTIVE]: ["leads:assigned:manage", "customers:assigned:manage", "quotations:create", "followups:manage", "opportunities:assigned:manage", "communications:manage"],
  [ROLES.PROJECT_MANAGER]: ["projects:assigned:manage", "project-team:manage", "milestones:manage", "customer-documents:read"],
  [ROLES.SUPPORT_AGENT]: ["tickets:assigned:manage", "customers:relevant:read", "tickets:resolve"],
});

module.exports = { ROLES, PERMISSIONS };
