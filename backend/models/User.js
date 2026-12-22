const mongoose = require("mongoose");
const { ROLES } = require("../constants/roles");

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: { type: String, required: true, select: false },
    phone: { type: String, trim: true, maxlength: 40 },
    profileImage: { type: String, trim: true, maxlength: 500 },
    role: { type: String, enum: Object.values(ROLES), required: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    isEmailVerified: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
    notificationPreferences: {
      assignments: { type: Boolean, default: true },
      reminders: { type: Boolean, default: true },
      approvals: { type: Boolean, default: true },
      activity: { type: Boolean, default: true },
    },
    lastLogin: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
  },
  { timestamps: true, toJSON: { transform: omitSecrets } },
);

function omitSecrets(_document, value) {
  delete value.password;
  delete value.failedLoginAttempts;
  delete value.lockUntil;
  delete value.__v;
  return value;
}

userSchema.index({ organizationId: 1, email: 1 }, { unique: true });

module.exports = mongoose.model("User", userSchema);
