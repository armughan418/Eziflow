const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true, maxlength: 40 },
    address: { type: String, trim: true, maxlength: 500 },
    logo: { type: String, trim: true, maxlength: 500 },
    defaultCurrency: { type: String, trim: true, uppercase: true, match: /^[A-Z]{3}$/, default: "USD" },
    status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
  },
  { timestamps: true, minimize: false },
);

module.exports = mongoose.model("Organization", organizationSchema);
