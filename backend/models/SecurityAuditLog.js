const mongoose = require("mongoose");

const securityAuditLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    action: {
      type: String,
      enum: [
        "login.success", "login.failed", "logout", "password.changed", "password.reset",
        "mfa.enabled", "mfa.disabled", "session.revoked", "role.changed",
        "account.deactivated", "account.activated", "device.new", "profile.updated",
      ],
      required: true,
      index: true,
    },
    ipAddress: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 512 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

module.exports = mongoose.model("SecurityAuditLog", securityAuditLogSchema);
