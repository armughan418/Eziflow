const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, required: true, maxlength: 60 },
  title: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 500 },
  resourceType: { type: String, maxlength: 40, default: "" },
  resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  dedupeKey: { type: String, maxlength: 200, default: null },
  readAt: { type: Date, default: null, index: true },
}, { timestamps: true });

notificationSchema.index({ organizationId: 1, userId: 1, createdAt: -1 });
notificationSchema.index(
  { organizationId: 1, userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } },
);

module.exports = mongoose.model("Notification", notificationSchema);
