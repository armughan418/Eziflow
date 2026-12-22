const { PERMISSIONS } = require("../constants/roles");
const AppError = require("../utils/appError");

function authorizeRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, "You do not have permission to perform this action", "FORBIDDEN"));
    }
    return next();
  };
}

function checkPermission(permission) {
  return (req, _res, next) => {
    const granted = PERMISSIONS[req.user?.role] || [];
    if (!granted.includes(permission) && !granted.includes("crm:*")) {
      return next(new AppError(403, "You do not have permission to perform this action", "FORBIDDEN"));
    }
    return next();
  };
}

function checkAnyPermission(...permissions) {
  return (req, _res, next) => {
    const granted = PERMISSIONS[req.user?.role] || [];
    const allowed = granted.includes("crm:*") || permissions.some((permission) => granted.includes(permission));
    if (!allowed) {
      return next(new AppError(403, "You do not have permission to perform this action", "FORBIDDEN"));
    }
    return next();
  };
}

function validateOrganization(req, _res, next) {
  if (!req.auth || !req.user || String(req.user.organizationId) !== req.auth.organizationId) {
    return next(new AppError(403, "Organization access denied", "ORGANIZATION_ACCESS_DENIED"));
  }
  return next();
}

module.exports = { authorizeRoles, checkPermission, checkAnyPermission, validateOrganization };
