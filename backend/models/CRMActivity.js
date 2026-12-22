const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
  lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null, index: true },
  type: { type: String, required: true, maxlength: 60 },
  summary: { type: String, required: true, maxlength: 300 },
  details: { type: String, maxlength: 3000, default: "" },
  resourceType: { type: String, maxlength: 40, default: "" },
  resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
}, { timestamps: true });

activitySchema.index({ organizationId: 1, customer: 1, createdAt: -1 });
activitySchema.index({ organizationId: 1, lead: 1, createdAt: -1 });
module.exports = mongoose.model("CRMActivity", activitySchema);
