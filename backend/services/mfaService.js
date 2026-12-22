const crypto = require("crypto");
const env = require("../config/env");
const MfaChallenge = require("../models/MfaChallenge");
const User = require("../models/User");
const emailService = require("./emailService");
const AppError = require("../utils/appError");
const {
  MFA_LENGTH_MS,
  hashOneTimeToken,
  setMfaChallengeCookie,
  clearMfaChallengeCookie,
} = require("../utils/token");

const OTP_EXPIRY_MS = MFA_LENGTH_MS;
const OTP_RESEND_DELAY_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(challengeHash, otp) {
  const otpKey = crypto.createHmac("sha256", env.JWT_SECRET).update("otp-hashing-key").digest();
  return crypto.createHmac("sha256", otpKey)
    .update(`${challengeHash}:${otp}`)
    .digest("hex");
}

function matchesOtp(expectedHash, providedHash) {
  const expected = Buffer.from(expectedHash, "hex");
  const provided = Buffer.from(providedHash, "hex");
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
}

async function createOtpChallenge({ user, res }) {
  const challengeToken = crypto.randomBytes(32).toString("base64url");
  const challengeHash = hashOneTimeToken(challengeToken);
  const otp = crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  const now = Date.now();

  await MfaChallenge.deleteMany({ userId: user._id });
  const challenge = await MfaChallenge.create({
    challengeHash,
    userId: user._id,
    organizationId: user.organizationId,
    otpHash: hashOtp(challengeHash, otp),
    expiresAt: new Date(now + OTP_EXPIRY_MS),
    resendAfter: new Date(now + OTP_RESEND_DELAY_MS),
  });

  try {
    await emailService.sendOtp(user.email, otp);
  } catch (error) {
    await MfaChallenge.deleteOne({ _id: challenge._id });
    throw error;
  }

  setMfaChallengeCookie(res, challengeToken);
  return { expiresIn: OTP_EXPIRY_MS / 1000, resendAfter: OTP_RESEND_DELAY_MS / 1000 };
}

async function findChallenge(challengeToken) {
  const challengeHash = hashOneTimeToken(challengeToken);
  const challenge = await MfaChallenge.findOne({
    challengeHash,
    expiresAt: { $gt: new Date() },
  }).select("+challengeHash +otpHash");

  if (!challenge) {
    throw new AppError(410, "Verification code expired. Sign in again.", "MFA_CHALLENGE_EXPIRED");
  }
  return challenge;
}

async function resendOtp({ challengeToken, res }) {
  const challenge = await findChallenge(challengeToken);
  const user = await User.findOne({
    _id: challenge.userId,
    organizationId: challenge.organizationId,
    status: "active",
    isEmailVerified: true,
  });
  if (!user) {
    await MfaChallenge.deleteOne({ _id: challenge._id });
    clearMfaChallengeCookie(res);
    throw new AppError(401, "Sign in again to request a verification code", "MFA_CHALLENGE_EXPIRED");
  }
  const now = new Date();
  if (challenge.resendAfter > now) {
    throw new AppError(429, "Please wait before requesting another code", "OTP_RESEND_COOLDOWN");
  }

  const otp = crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  const nextExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
  const updatedChallenge = await MfaChallenge.findOneAndUpdate(
    {
      _id: challenge._id,
      expiresAt: { $gt: now },
      resendAfter: { $lte: now },
    },
    {
      $set: {
        otpHash: hashOtp(challenge.challengeHash, otp),
        attempts: 0,
        expiresAt: nextExpiry,
        resendAfter: new Date(Date.now() + OTP_RESEND_DELAY_MS),
      },
    },
    { new: true },
  );

  if (!updatedChallenge) {
    throw new AppError(429, "Please wait before requesting another code", "OTP_RESEND_COOLDOWN");
  }

  try {
    await emailService.sendOtp(user.email, otp);
  } catch (error) {
    await MfaChallenge.deleteOne({ _id: updatedChallenge._id });
    clearMfaChallengeCookie(res);
    throw error;
  }

  setMfaChallengeCookie(res, challengeToken);
  return { expiresIn: OTP_EXPIRY_MS / 1000, resendAfter: OTP_RESEND_DELAY_MS / 1000 };
}

async function verifyOtp({ challengeToken, otp }) {
  if (!/^\d{6}$/.test(otp)) {
    throw new AppError(400, "Enter a valid six-digit code", "OTP_INVALID");
  }

  const challenge = await findChallenge(challengeToken);
  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    await MfaChallenge.deleteOne({ _id: challenge._id });
    throw new AppError(429, "Too many incorrect codes. Sign in again.", "OTP_ATTEMPTS_EXCEEDED");
  }

  const providedHash = hashOtp(challenge.challengeHash, otp);
  if (!matchesOtp(challenge.otpHash, providedHash)) {
    const updated = await MfaChallenge.findOneAndUpdate(
      { _id: challenge._id, attempts: { $lt: MAX_OTP_ATTEMPTS }, expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    if (!updated || updated.attempts >= MAX_OTP_ATTEMPTS) {
      await MfaChallenge.deleteOne({ _id: challenge._id });
      throw new AppError(429, "Too many incorrect codes. Sign in again.", "OTP_ATTEMPTS_EXCEEDED");
    }
    throw new AppError(400, "The verification code is incorrect", "OTP_INVALID");
  }

  const consumed = await MfaChallenge.deleteOne({
    _id: challenge._id,
    otpHash: challenge.otpHash,
    attempts: { $lt: MAX_OTP_ATTEMPTS },
    expiresAt: { $gt: new Date() },
  });
  if (consumed.deletedCount !== 1) {
    throw new AppError(410, "Verification code expired. Sign in again.", "MFA_CHALLENGE_EXPIRED");
  }

  return {
    userId: String(challenge.userId),
    organizationId: String(challenge.organizationId),
  };
}

module.exports = { createOtpChallenge, resendOtp, verifyOtp, hashOtp, matchesOtp };
