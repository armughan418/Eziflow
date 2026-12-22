const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
  deal: { type: mongoose.Schema.Types.ObjectId, ref: "Deal", default: null },
  amount: { type: Number, required: true, min: 0.01 },
  currency: { type: String, default: "USD", maxlength: 8 },
  paymentDate: { type: Date, required: true, default: Date.now },
  method: { type: String, enum: ["cash", "bank_transfer", "card", "check", "other"], default: "other" },
  reference: { type: String, trim: true, maxlength: 120, default: "" },
  notes: { type: String, maxlength: 1000, default: "" },
}, { timestamps: true });

paymentSchema.index({ organizationId: 1, paymentDate: -1 });
module.exports = mongoose.model("Payment", paymentSchema);
