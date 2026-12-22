const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, maxlength: 5000 },
  priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
  status: { type: String, enum: ["open", "pending", "resolved", "closed"], default: "open" },
  category: { type: String, enum: ["technical", "billing", "account", "product", "other"], default: "other" },
  slaDueAt: { type: Date, default: null },
  resolutionNotes: { type: String, maxlength: 3000, default: "" },
  resolvedAt: { type: Date, default: null },
  resolutionHistory: [{
    note: { type: String, required: true, maxlength: 3000 },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    resolvedAt: { type: Date, default: Date.now },
  }],
  history: [{
    action: { type: String, required: true, maxlength: 80 },
    note: { type: String, maxlength: 1000, default: "" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
  }],
  comments: [{
    message: { type: String, required: true, maxlength: 2000 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
    internal: { type: Boolean, default: false },
  }],
}, { timestamps: true });

ticketSchema.pre("validate", function setSlaDueAt() {
  if (!this.slaDueAt || this.isModified("priority")) {
    const hoursByPriority = { urgent: 4, high: 24, medium: 72, low: 120 };
    this.slaDueAt = new Date(Date.now() + hoursByPriority[this.priority || "medium"] * 60 * 60 * 1000);
  }
});

ticketSchema.virtual("isOverdue").get(function isOverdue() {
  return !["resolved", "closed"].includes(this.status) && this.slaDueAt && this.slaDueAt < new Date();
});

ticketSchema.set("toJSON", { virtuals: true });
ticketSchema.set("toObject", { virtuals: true });

ticketSchema.index({ organizationId: 1, status: 1, priority: 1, createdAt: -1 });
module.exports = mongoose.model("SupportTicket", ticketSchema);
