const mongoose = require("mongoose");

const contractSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  contractNumber: { type: String, required: true, trim: true, maxlength: 40 },
  value: { type: Number, required: true, min: 0 },
  currency: { type: String, uppercase: true, match: /^[A-Z]{3}$/, default: "USD" },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  status: { type: String, enum: ["draft", "active", "completed", "terminated", "expired"], default: "draft" },
  quotation: { type: mongoose.Schema.Types.ObjectId, ref: "Quotation", default: null },
  renewedFrom: { type: mongoose.Schema.Types.ObjectId, ref: "Contract", default: null },
  documents: [{
    name: { type: String, required: true, maxlength: 200 },
    url: { type: String, required: true, maxlength: 1000 },
    publicId: { type: String, required: true, maxlength: 300 },
    resourceType: { type: String, default: "raw", maxlength: 20 },
    signed: { type: Boolean, default: false },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    uploadedAt: { type: Date, default: Date.now },
  }],
  template: { type: String, trim: true, maxlength: 120, default: "" },
  expiryNotifiedAt: { type: Date, default: null },
  notes: { type: String, maxlength: 3000, default: "" },
}, { timestamps: true });

contractSchema.index({ organizationId: 1, contractNumber: 1 }, { unique: true });
module.exports = mongoose.model("Contract", contractSchema);
