const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    deviceName: { type: String, maxlength: 120 },
    deviceType: { type: String, maxlength: 60 },
    browser: { type: String, maxlength: 120 },
    operatingSystem: { type: String, maxlength: 120 },
    ipAddress: { type: String, maxlength: 64 },
    lastActivity: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null, index: true },
    revocationReason: { type: String, maxlength: 120 },
  },
  { timestamps: true },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1, organizationId: 1, revokedAt: 1 });

module.exports = mongoose.model("Session", sessionSchema);
