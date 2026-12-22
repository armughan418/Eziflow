const mongoose = require("mongoose");

const quotationSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  quotationNumber: { type: String, required: true, trim: true, maxlength: 40 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  items: [{
    description: { type: String, required: true, trim: true, maxlength: 300 },
    quantity: { type: Number, required: true, min: 0.01 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  }],
  subtotal: { type: Number, required: true, min: 0, default: 0 },
  discountPercent: { type: Number, min: 0, max: 100, default: 0 },
  taxPercent: { type: Number, min: 0, max: 100, default: 0 },
  total: { type: Number, required: true, min: 0, default: 0 },
  amount: { type: Number, required: true, min: 0 },
  currency: { type: String, default: "USD", maxlength: 8 },
  validUntil: { type: Date, default: null },
  status: { type: String, enum: ["draft", "sent", "accepted", "rejected", "expired"], default: "draft" },
  approvalStatus: { type: String, enum: ["not_required", "pending", "approved", "rejected"], default: "pending" },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  approvedAt: { type: Date, default: null },
  acceptedAt: { type: Date, default: null },
  deal: { type: mongoose.Schema.Types.ObjectId, ref: "Deal", default: null },
  version: { type: Number, default: 1, min: 1 },
  versionHistory: [{
    version: { type: Number, required: true },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, default: Date.now },
  }],
  notes: { type: String, maxlength: 3000, default: "" },
}, { timestamps: true });

quotationSchema.index({ organizationId: 1, quotationNumber: 1 }, { unique: true });
module.exports = mongoose.model("Quotation", quotationSchema);
