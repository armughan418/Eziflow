const mongoose = require("mongoose");

const communicationSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },
  type: { type: String, enum: ["email", "call", "meeting", "note"], default: "note" },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 5000 },
  scheduledAt: { type: Date, default: null },
  status: { type: String, enum: ["draft", "scheduled", "completed", "cancelled"], default: "completed" },
  recipientEmail: { type: String, trim: true, lowercase: true, maxlength: 160, default: "" },
  emailStatus: { type: String, enum: ["not_sent", "queued", "sent", "failed"], default: "not_sent" },
  sentAt: { type: Date, default: null },
  reminderNotifiedAt: { type: Date, default: null },
  internal: { type: Boolean, default: false },
}, { timestamps: true });

communicationSchema.index({ organizationId: 1, type: 1, createdAt: -1 });
module.exports = mongoose.model("Communication", communicationSchema);
