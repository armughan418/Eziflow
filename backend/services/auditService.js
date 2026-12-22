const SecurityAuditLog = require("../models/SecurityAuditLog");

async function recordSecurityEvent({ userId, organizationId, action, req, metadata = {} }) {
  return SecurityAuditLog.create({
    userId,
    organizationId,
    action,
    ipAddress: (req?.ip || "").slice(0, 64),
    userAgent: (req?.get("user-agent") || "").slice(0, 512),
    metadata,
  });
}

module.exports = { recordSecurityEvent };
