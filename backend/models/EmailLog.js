const mongoose = require("mongoose");

const emailLogSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recipient: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
  subject: { type: String, required: true, maxlength: 200 },
  status: { type: String, enum: ["pending", "sent", "failed"], required: true, default: "pending" },
  error: { type: String, maxlength: 500, default: "" },
  sentAt: { type: Date, default: null },
  resourceType: { type: String, maxlength: 40, default: "" },
  resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  providerMessageId: { type: String, maxlength: 300, default: "" },
}, { timestamps: true });

emailLogSchema.index({ organizationId: 1, createdAt: -1 });
module.exports = mongoose.model("EmailLog", emailLogSchema);
