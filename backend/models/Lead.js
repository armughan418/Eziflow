const mongoose = require("mongoose");

function scoreLead(lead) {
  let score = 0;
  if (lead.name) score += 10;
  if (lead.email) score += 20;
  if (lead.phone) score += 15;
  if (lead.company) score += 15;
  if (lead.source && lead.source !== "other" && lead.source !== "manual") score += 10;
  if (Number(lead.value) > 0) score += 15;
  if (lead.followUpAt) score += 10;
  if (lead.notes?.trim()) score += 5;
  return Math.min(100, score);
}

const leadSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  company: { type: String, trim: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, maxlength: 160 },
  phone: { type: String, trim: true, maxlength: 40 },
  source: { type: String, enum: ["website", "referral", "campaign", "social", "manual", "other"], default: "manual" },
  status: { type: String, enum: ["new", "contacted", "qualified", "proposal", "converted", "lost"], default: "new" },
  value: { type: Number, default: 0, min: 0 },
  currency: { type: String, uppercase: true, match: /^[A-Z]{3}$/, default: "USD" },
  score: { type: Number, default: 0, min: 0, max: 100 },
  qualificationNote: { type: String, trim: true, maxlength: 1000, default: "" },
  disqualificationReason: { type: String, trim: true, maxlength: 1000, default: "" },
  qualifiedAt: { type: Date, default: null },
  convertedCustomer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  notes: { type: String, maxlength: 3000, default: "" },
  followUpAt: { type: Date, default: null },
  followUpNotifiedAt: { type: Date, default: null },
  history: [{
    action: { type: String, required: true, maxlength: 80 },
    note: { type: String, maxlength: 1000, default: "" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });

leadSchema.pre("validate", function updateLeadScore() {
  this.score = scoreLead(this);
});

leadSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model("Lead", leadSchema);
