const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  company: { type: String, trim: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, maxlength: 160 },
  phone: { type: String, trim: true, maxlength: 40 },
  address: { type: String, trim: true, maxlength: 300 },
  type: { type: String, enum: ["lead", "prospect", "customer", "partner"], default: "customer" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  notes: { type: String, maxlength: 3000, default: "" },
  contacts: [{
    name: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 40 },
    isPrimary: { type: Boolean, default: false },
  }],
  purchaseHistory: [{
    payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD", maxlength: 8 },
    purchasedAt: { type: Date, required: true },
    description: { type: String, maxlength: 1000, default: "" },
  }],
  documents: [{
    name: { type: String, required: true, maxlength: 200 },
    url: { type: String, required: true, maxlength: 1000 },
    publicId: { type: String, required: true, maxlength: 300 },
    resourceType: { type: String, default: "raw", maxlength: 20 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    uploadedAt: { type: Date, default: Date.now },
  }],
  sourceLead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },
}, { timestamps: true });

customerSchema.index({ organizationId: 1, status: 1, name: 1 });
customerSchema.index({ sourceLead: 1 }, { unique: true, partialFilterExpression: { sourceLead: { $type: "objectId" } } });
module.exports = mongoose.model("Customer", customerSchema);
