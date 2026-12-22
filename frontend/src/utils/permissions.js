const permissions = {
    ADMIN: ['*'],
    SALES_MANAGER: [
        'leads:read', 'leads:manage', 'customers:read', 'customers:manage',
        'quotations:approve', 'opportunities:manage', 'sales-reports:read',
    ],
    SALES_EXECUTIVE: [
        'leads:assigned:manage', 'customers:assigned:manage', 'quotations:create',
        'followups:manage', 'opportunities:assigned:manage',
    ],
    PROJECT_MANAGER: [
        'projects:assigned:manage', 'project-team:manage', 'milestones:manage',
        'customer-documents:read',
    ],
    SUPPORT_AGENT: ['tickets:assigned:manage', 'customers:relevant:read', 'tickets:resolve'],
};
export function hasPermission(role, permission) {
    if (!role)
        return false;
    const granted = permissions[role];
    return granted.includes('*') || granted.includes(permission);
}
