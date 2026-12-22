const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const env = require("../config/env");
const { ROLES } = require("../constants/roles");
const User = require("../models/User");
const Organization = require("../models/Organization");
const Session = require("../models/Session");
const Invitation = require("../models/Invitation");
const PasswordResetToken = require("../models/PasswordResetToken");
const EmailVerificationToken = require("../models/EmailVerificationToken");
const SecurityAuditLog = require("../models/SecurityAuditLog");
const AppError = require("../utils/appError");
const logger = require("../utils/logger");
const emailService = require("./emailService");
const { recordSecurityEvent } = require("./auditService");
const { createOtpChallenge, resendOtp, verifyOtp } = require("./mfaService");
const { assertPasswordPolicy } = require("../utils/passwordPolicy");
const {
  SESSION_LENGTH_MS,
  createAuthenticatedSession,
  createAuthToken,
  setAuthCookie,
  readMfaChallengeCookie,
  clearAuthCookies,
  clearMfaChallengeCookie,
  hashOneTimeToken,
} = require("../utils/token");

const genericLoginError = () => new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
const dummyHashPromise = bcrypt.hash(crypto.randomBytes(32).toString("hex"), env.BCRYPT_SALT_ROUNDS);

function oneTimeToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function verificationUrl(token) {
  return `${env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}`;
}

function passwordResetUrl(token) {
  return `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}`;
}

async function createEmailVerification(user) {
  const token = oneTimeToken();
  await EmailVerificationToken.deleteMany({ userId: user._id, usedAt: null });
  await EmailVerificationToken.create({
    userId: user._id,
    tokenHash: hashOneTimeToken(token),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  await emailService.sendVerification(user.email, user.firstName, verificationUrl(token));
}

async function recordLoginFailure(user, req) {
  const updatedUser = await User.findByIdAndUpdate(
    user._id,
    { $inc: { failedLoginAttempts: 1 } },
    { new: true },
  ).select("+failedLoginAttempts");

  if (updatedUser.failedLoginAttempts >= 5) {
    await User.updateOne(
      { _id: user._id },
      { $set: { lockUntil: new Date(Date.now() + 15 * 60 * 1000) } },
    );
  }

  await recordSecurityEvent({
    userId: user._id,
    organizationId: user.organizationId,
    action: "login.failed",
    req,
    metadata: { reason: "invalid_credentials" },
  });
}

async function login({ email, password, req, res }) {
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw genericLoginError();
  }

  const user = await User.findOne({ email: email.toLowerCase() })
    .select("+password +failedLoginAttempts +lockUntil");
  if (!user) {
    await bcrypt.compare(password, await dummyHashPromise);
    throw genericLoginError();
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw genericLoginError();
  }

  if (!(await bcrypt.compare(password, user.password))) {
    await recordLoginFailure(user, req);
    throw genericLoginError();
  }

  const organization = await Organization.findOne({
    _id: user.organizationId,
    status: "active",
  });
  if (!organization || user.status !== "active" || !user.isEmailVerified) {
    await recordSecurityEvent({
      userId: user._id,
      organizationId: user.organizationId,
      action: "login.failed",
      req,
      metadata: { reason: "inactive_or_unverified" },
    });
    throw genericLoginError();
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0 }, $unset: { lockUntil: 1 } },
  );
  const challenge = await createOtpChallenge({ user, res });
  return { mfaRequired: true, ...challenge };
}

async function completeMfaLogin({ otp, req, res }) {
  const challengeToken = readMfaChallengeCookie(req);
  let challenge;
  try {
    challenge = await verifyOtp({ challengeToken, otp });
  } catch (error) {
    if (["MFA_CHALLENGE_EXPIRED", "OTP_ATTEMPTS_EXCEEDED"].includes(error.code)) {
      clearMfaChallengeCookie(res);
    }
    throw error;
  }
  const [user, organization] = await Promise.all([
    User.findOne({
      _id: challenge.userId,
      organizationId: challenge.organizationId,
      status: "active",
      isEmailVerified: true,
    }),
    Organization.findOne({ _id: challenge.organizationId, status: "active" }),
  ]);

  clearMfaChallengeCookie(res);
  if (!user || !organization) {
    throw genericLoginError();
  }

  const session = await createAuthenticatedSession({ user, req });
  const token = createAuthToken(user, session);
  setAuthCookie(res, token);
  await User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date() } });
  await recordSecurityEvent({
    userId: user._id,
    organizationId: user.organizationId,
    action: "login.success",
    req,
    metadata: { sessionId: String(session._id) },
  });

  return { user: user.toJSON() };
}

async function resendMfaCode({ req, res }) {
  const challengeToken = readMfaChallengeCookie(req);
  try {
    return await resendOtp({ challengeToken, res });
  } catch (error) {
    if (error.code === "MFA_CHALLENGE_EXPIRED") {
      clearMfaChallengeCookie(res);
    }
    throw error;
  }
}

async function logout({ req, res }) {
  await Session.updateOne(
    { _id: req.auth.sessionId, userId: req.auth.userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revocationReason: "logout" } },
  );
  clearAuthCookies(res);
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: "logout",
    req,
    metadata: { sessionId: req.auth.sessionId },
  });
}

async function logoutAll({ req, res }) {
  await Session.updateMany(
    { userId: req.user._id, organizationId: req.auth.organizationId, revokedAt: null },
    { $set: { revokedAt: new Date(), revocationReason: "logout_all" } },
  );
  clearAuthCookies(res);
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: "logout",
    req,
    metadata: { scope: "all_sessions" },
  });
}

async function logoutOthers({ req }) {
  await Session.updateMany(
    {
      userId: req.user._id,
      organizationId: req.auth.organizationId,
      _id: { $ne: req.auth.sessionId },
      revokedAt: null,
    },
    { $set: { revokedAt: new Date(), revocationReason: "logout_other_sessions" } },
  );
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: "logout",
    req,
    metadata: { scope: "other_sessions" },
  });
}

async function inviteEmployee({ input, req }) {
  const email = input.email.toLowerCase();
  if (await User.exists({ email })) {
    throw new AppError(409, "An employee with this email already exists", "EMPLOYEE_EXISTS");
  }

  const token = oneTimeToken();
  await Invitation.deleteMany({ email, organizationId: req.user.organizationId, acceptedAt: null });
  await Invitation.create({
    email,
    firstName: input.firstName,
    lastName: input.lastName,
    role: input.role,
    organizationId: req.user.organizationId,
    invitedBy: req.user._id,
    tokenHash: hashOneTimeToken(token),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  const invitationUrl = `${env.FRONTEND_URL}/accept-invitation?token=${encodeURIComponent(token)}`;
  await emailService.sendInvitation(email, input.firstName, invitationUrl);
}

async function acceptInvitation({ token, password }) {
  assertPasswordPolicy(password);
  const invitation = await Invitation.findOneAndUpdate(
    { tokenHash: hashOneTimeToken(token), acceptedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { acceptedAt: new Date() } },
    { new: true },
  );
  if (!invitation) {
    throw new AppError(400, "Invitation is invalid or expired", "INVITATION_INVALID");
  }

  const organization = await Organization.findOne({ _id: invitation.organizationId, status: "active" });
  if (!organization) {
    throw new AppError(400, "Invitation is invalid or expired", "INVITATION_INVALID");
  }

  try {
    const user = await User.create({
      firstName: invitation.firstName,
      lastName: invitation.lastName,
      email: invitation.email,
      password: await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS),
      role: invitation.role,
      organizationId: invitation.organizationId,
      status: "active",
      isEmailVerified: false,
    });
    await createEmailVerification(user);
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError(409, "An employee with this email already exists", "EMPLOYEE_EXISTS");
    }
    throw error;
  }
}

async function verifyEmail(token) {
  const record = await EmailVerificationToken.findOneAndUpdate(
    { tokenHash: hashOneTimeToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
  if (!record) {
    throw new AppError(400, "Verification link is invalid or expired", "EMAIL_VERIFICATION_INVALID");
  }
  await User.updateOne({ _id: record.userId }, { $set: { isEmailVerified: true } });
}

async function resendEmailVerification(email) {
  const user = await User.findOne({ email: email.toLowerCase(), isEmailVerified: false, status: "active" });
  if (!user) return;

  try {
    await createEmailVerification(user);
  } catch (error) {
    logger.warn({ err: error, userId: String(user._id) }, "Email verification could not be delivered");
  }
}

async function forgotPassword(email) {
  const user = await User.findOne({ email: email.toLowerCase(), status: "active" });
  if (!user) return;

  const token = oneTimeToken();
  await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null });
  await PasswordResetToken.create({
    userId: user._id,
    tokenHash: hashOneTimeToken(token),
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });

  try {
    await emailService.sendPasswordReset(user.email, passwordResetUrl(token));
  } catch (error) {
    logger.warn({ err: error, userId: String(user._id) }, "Password reset email could not be delivered");
  }
}

async function resetPassword({ token, password, req }) {
  assertPasswordPolicy(password);
  const record = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: hashOneTimeToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
  if (!record) {
    throw new AppError(400, "Password reset link is invalid or expired", "PASSWORD_RESET_INVALID");
  }

  const user = await User.findByIdAndUpdate(
    record.userId,
    { $set: { password: await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS) } },
    { new: true },
  );
  if (!user) {
    throw new AppError(404, "Account not found", "ACCOUNT_NOT_FOUND");
  }

  await Session.updateMany(
    { userId: user._id, organizationId: user.organizationId, revokedAt: null },
    { $set: { revokedAt: new Date(), revocationReason: "password_reset" } },
  );
  await recordSecurityEvent({
    userId: user._id,
    organizationId: user.organizationId,
    action: "password.reset",
    req,
  });
  try {
    await emailService.sendPasswordChanged(user.email, user.firstName);
  } catch (error) {
    logger.warn({ err: error, userId: String(user._id) }, "Password reset notification could not be delivered");
  }
}

async function changePassword({ currentPassword, password, req }) {
  assertPasswordPolicy(password);
  const user = await User.findOne({ _id: req.user._id, organizationId: req.auth.organizationId })
    .select("+password");
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError(400, "Current password is incorrect", "CURRENT_PASSWORD_INVALID");
  }
  if (await bcrypt.compare(password, user.password)) {
    throw new AppError(400, "Choose a password different from your current password", "PASSWORD_UNCHANGED");
  }

  user.password = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  await user.save();
  await Session.updateMany(
    {
      userId: user._id,
      organizationId: req.auth.organizationId,
      _id: { $ne: req.auth.sessionId },
      revokedAt: null,
    },
    { $set: { revokedAt: new Date(), revocationReason: "password_changed" } },
  );
  await recordSecurityEvent({
    userId: user._id,
    organizationId: user.organizationId,
    action: "password.changed",
    req,
  });

  try {
    await emailService.sendPasswordChanged(user.email, user.firstName);
  } catch (error) {
    logger.warn({ err: error, userId: String(user._id) }, "Password change notification could not be delivered");
  }

  return { user: user.toJSON() };
}

async function getSessions({ req }) {
  const now = new Date();
  const sessions = await Session.find({
    userId: req.user._id,
    organizationId: req.auth.organizationId,
    revokedAt: null,
    expiresAt: { $gt: now },
  })
    .sort({ createdAt: -1 })
    .select("deviceName deviceType browser operatingSystem ipAddress createdAt lastActivity expiresAt")
    .lean();

  return sessions.map((session) => ({
    ...session,
    current: String(session._id) === req.auth.sessionId,
  }));
}

async function revokeSession({ sessionId, req, res }) {
  const targetSession = await Session.findOne({
    _id: sessionId,
    organizationId: req.auth.organizationId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
  if (!targetSession) {
    throw new AppError(404, "Session not found", "SESSION_NOT_FOUND");
  }

  const isAnotherUser = String(targetSession.userId) !== req.auth.userId;
  if (isAnotherUser && req.user.role !== ROLES.ADMIN) {
    throw new AppError(403, "You cannot revoke another employee's session", "FORBIDDEN");
  }

  await Session.updateOne(
    { _id: targetSession._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revocationReason: "revoked_by_user" } },
  );
  if (String(targetSession._id) === req.auth.sessionId) {
    clearAuthCookies(res);
  }
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: "session.revoked",
    req,
    metadata: { targetSessionId: String(targetSession._id) },
  });
}

async function listEmployees({ req, page = 1, limit = 25, search = "", role, status }) {
  const safeLimit = Math.min(limit, 100);
  const filter = { organizationId: req.auth.organizationId };
  if (role) filter.role = role;
  if (status) filter.status = status;
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escapedSearch, "i");
    filter.$or = [
      { firstName: expression },
      { lastName: expression },
      { email: expression },
    ];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit),
    User.countDocuments(filter),
  ]);
  return { users, total, page, limit: safeLimit, pages: Math.ceil(total / safeLimit) };
}

async function getEmployee({ id, req }) {
  const user = await User.findOne({ _id: id, organizationId: req.auth.organizationId });
  if (!user) {
    throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  }
  return user;
}

async function updateEmployeeRole({ id, role, req }) {
  if (String(id) === req.auth.userId) {
    throw new AppError(403, "You cannot change your own role", "SELF_ROLE_CHANGE_FORBIDDEN");
  }

  const existingUser = await User.findOne({ _id: id, organizationId: req.auth.organizationId });
  if (!existingUser) {
    throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  }
  if (existingUser.role === ROLES.ADMIN && role !== ROLES.ADMIN) {
    const activeAdmins = await User.countDocuments({
      organizationId: req.auth.organizationId,
      role: ROLES.ADMIN,
      status: "active",
    });
    if (activeAdmins <= 1) {
      throw new AppError(409, "The organization must retain an active administrator", "LAST_ADMIN_REQUIRED");
    }
  }

  const user = await User.findOneAndUpdate(
    { _id: id, organizationId: req.auth.organizationId },
    { $set: { role } },
    { new: true, runValidators: true },
  );
  if (!user) {
    throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  }

  await Session.updateMany(
    { userId: user._id, organizationId: user.organizationId, revokedAt: null },
    { $set: { revokedAt: new Date(), revocationReason: "role_changed" } },
  );
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: "role.changed",
    req,
    metadata: { targetUserId: String(user._id), role },
  });
  return user;
}

async function updateEmployeeStatus({ id, status, req }) {
  if (String(id) === req.auth.userId && status === "inactive") {
    throw new AppError(403, "You cannot deactivate your own account", "SELF_DEACTIVATION_FORBIDDEN");
  }

  const existingUser = await User.findOne({ _id: id, organizationId: req.auth.organizationId });
  if (!existingUser) {
    throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  }
  if (existingUser.role === ROLES.ADMIN && existingUser.status === "active" && status === "inactive") {
    const activeAdmins = await User.countDocuments({
      organizationId: req.auth.organizationId,
      role: ROLES.ADMIN,
      status: "active",
    });
    if (activeAdmins <= 1) {
      throw new AppError(409, "The organization must retain an active administrator", "LAST_ADMIN_REQUIRED");
    }
  }

  const user = await User.findOneAndUpdate(
    { _id: id, organizationId: req.auth.organizationId },
    { $set: { status } },
    { new: true, runValidators: true },
  );
  if (!user) {
    throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  }

  if (status === "inactive") {
    await Session.updateMany(
      { userId: user._id, organizationId: user.organizationId, revokedAt: null },
      { $set: { revokedAt: new Date(), revocationReason: "account_deactivated" } },
    );
  }
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.user.organizationId,
    action: status === "inactive" ? "account.deactivated" : "account.activated",
    req,
    metadata: { targetUserId: String(user._id) },
  });
  return user;
}

async function getSecurityLogs({ req, page = 1, limit = 50 }) {
  const safeLimit = Math.min(limit, 100);
  const filter = { organizationId: req.auth.organizationId };
  const [logs, total] = await Promise.all([
    SecurityAuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean(),
    SecurityAuditLog.countDocuments(filter),
  ]);
  return { logs, total, page, limit: safeLimit };
}

module.exports = {
  login,
  completeMfaLogin,
  resendMfaCode,
  logout,
  logoutAll,
  logoutOthers,
  inviteEmployee,
  acceptInvitation,
  verifyEmail,
  resendEmailVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  getSessions,
  revokeSession,
  listEmployees,
  getEmployee,
  updateEmployeeRole,
  updateEmployeeStatus,
  getSecurityLogs,
};
