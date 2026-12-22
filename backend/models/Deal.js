const mongoose = require("mongoose");

const dealSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  value: { type: Number, required: true, min: 0 },
  currency: { type: String, uppercase: true, match: /^[A-Z]{3}$/, default: "USD" },
  probability: { type: Number, default: 0, min: 0, max: 100 },
  stage: { type: String, enum: ["prospecting", "qualification", "proposal", "negotiation", "won", "lost"], default: "prospecting" },
  expectedCloseDate: { type: Date, default: null },
  lostReason: { type: String, trim: true, maxlength: 1000, default: "" },
  wonAt: { type: Date, default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  notes: { type: String, maxlength: 3000, default: "" },
}, { timestamps: true });

dealSchema.virtual("expectedRevenue").get(function expectedRevenue() {
  return Math.round(this.value * this.probability) / 100;
});

dealSchema.set("toJSON", { virtuals: true });
dealSchema.set("toObject", { virtuals: true });

dealSchema.index({ organizationId: 1, stage: 1, createdAt: -1 });
module.exports = mongoose.model("Deal", dealSchema);
