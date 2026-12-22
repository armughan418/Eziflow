const crypto = require("crypto");
const { success } = require("../utils/response");
const authService = require("../services/authService");
const csrf = require("../config/csrf");
const env = require("../config/env");

function csrfToken(req, res) {
  if (!req.cookies.csrfContext) {
    const context = crypto.randomBytes(24).toString("base64url");
    req.cookies.csrfContext = context;
    res.cookie("csrfContext", context, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: "lax",
      path: "/api/v1",
      maxAge: 24 * 60 * 60 * 1000,
    });
  }
  return success(res, "CSRF token issued", { csrfToken: csrf.generateCsrfToken(req, res) });
}

async function login(req, res) {
  const result = await authService.login({ ...req.body, req, res });
  return success(res, "Verification code sent", {
    mfaRequired: true,
    expiresIn: result.expiresIn,
    resendAfter: result.resendAfter,
  });
}

async function verifyMfa(req, res) {
  const result = await authService.completeMfaLogin({ otp: req.body.otp, req, res });
  return success(res, "Login successful", result);
}

async function resendMfa(req, res) {
  const result = await authService.resendMfaCode({ req, res });
  return success(res, "Verification code sent", result);
}

async function logout(req, res) {
  await authService.logout({ req, res });
  return success(res, "Logged out successfully");
}

async function logoutAll(req, res) {
  await authService.logoutAll({ req, res });
  return success(res, "All sessions have been logged out");
}

async function logoutOthers(req, res) {
  await authService.logoutOthers({ req });
  return success(res, "Other sessions have been logged out");
}

async function me(req, res) {
  return success(res, "Current user", { user: req.user });
}

async function invite(req, res) {
  await authService.inviteEmployee({ input: req.body, req });
  return success(res, "Invitation sent", {}, 201);
}

async function acceptInvitation(req, res) {
  await authService.acceptInvitation(req.body);
  return success(res, "Account created. Check your email to verify your address.", {}, 201);
}

async function verifyEmail(req, res) {
  await authService.verifyEmail(req.body.token);
  return success(res, "Email verified successfully");
}

async function resendVerification(req, res) {
  await authService.resendEmailVerification(req.body.email);
  return success(res, "If an eligible account exists, a verification email has been sent");
}

async function forgotPassword(req, res) {
  await authService.forgotPassword(req.body.email);
  return success(res, "If an eligible account exists, password reset instructions have been sent");
}

async function resetPassword(req, res) {
  await authService.resetPassword({ ...req.body, req });
  return success(res, "Password reset successfully. Please sign in again.");
}

async function changePassword(req, res) {
  await authService.changePassword({ ...req.body, req });
  return success(res, "Password changed successfully");
}

async function sessions(req, res) {
  return success(res, "Active sessions", { sessions: await authService.getSessions({ req }) });
}

async function revokeSession(req, res) {
  await authService.revokeSession({ sessionId: req.params.sessionId, req, res });
  return success(res, "Session revoked");
}

async function securityLogs(req, res) {
  const pageValue = Number(req.query.page);
  const limitValue = Number(req.query.limit);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const limit = Number.isSafeInteger(limitValue) && limitValue > 0 ? limitValue : 50;
  return success(res, "Security activity", await authService.getSecurityLogs({ req, page, limit }));
}

module.exports = {
  csrfToken,
  login,
  verifyMfa,
  resendMfa,
  logout,
  logoutAll,
  logoutOthers,
  me,
  invite,
  acceptInvitation,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  sessions,
  revokeSession,
  securityLogs,
};
