const mongoose = require("mongoose");

const mfaChallengeSchema = new mongoose.Schema(
  {
    challengeHash: { type: String, required: true, unique: true, select: false },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
    otpHash: { type: String, required: true, select: false },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    resendAfter: { type: Date, required: true },
  },
  { timestamps: true },
);

mfaChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
mfaChallengeSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("MfaChallenge", mfaChallengeSchema);
