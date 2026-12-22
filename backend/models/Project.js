const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: { type: Date, default: null, index: true },
  projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  teamMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
  deal: { type: mongoose.Schema.Types.ObjectId, ref: "Deal", default: null },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  code: { type: String, required: true, trim: true, maxlength: 40 },
  budget: { type: Number, default: 0, min: 0 },
  currency: { type: String, uppercase: true, match: /^[A-Z]{3}$/, default: "USD" },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  status: { type: String, enum: ["planned", "active", "on_hold", "completed", "cancelled"], default: "planned" },
  description: { type: String, maxlength: 3000, default: "" },
  documents: [{
    name: { type: String, required: true, maxlength: 200 },
    url: { type: String, required: true, maxlength: 1000 },
    publicId: { type: String, required: true, maxlength: 300 },
    resourceType: { type: String, default: "raw", maxlength: 20 },
  }],
  milestones: [{
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, maxlength: 1000, default: "" },
    dueDate: { type: Date, default: null },
    status: { type: String, enum: ["pending", "in_progress", "completed"], default: "pending" },
    completedAt: { type: Date, default: null },
  }],
}, { timestamps: true });

projectSchema.index({ organizationId: 1, code: 1 }, { unique: true });
projectSchema.index({ organizationId: 1, deal: 1 }, { unique: true, partialFilterExpression: { deal: { $type: "objectId" } } });
module.exports = mongoose.model("Project", projectSchema);
