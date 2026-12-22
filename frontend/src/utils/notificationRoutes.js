const resourcePaths = {
  leads: "leads",
  customers: "customers",
  deals: "sales-pipeline",
  quotations: "quotations",
  contracts: "contracts",
  projects: "projects",
  tickets: "tickets",
  communications: "communications",
};

export function getNotificationPath(notification) {
  const module = resourcePaths[notification.resourceType];
  if (!module) return null;
  const query = notification.resourceId
    ? `?recordId=${encodeURIComponent(notification.resourceId)}`
    : "";
  return `/crm/${module}${query}`;
}
