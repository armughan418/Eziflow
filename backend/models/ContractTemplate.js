const mongoose = require("mongoose");

const contractTemplateSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 12000 },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

contractTemplateSchema.index({ organizationId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model("ContractTemplate", contractTemplateSchema);
