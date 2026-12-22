const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/authController");
const asyncHandler = require("../utils/asyncHandler");
const { validateBody, validateParams } = require("../middleware/validate");
const { authenticateUser } = require("../middleware/authenticateUser");
const { authorizeRoles } = require("../middleware/authorize");
const { ROLES } = require("../constants/roles");
const { loginLimiter, otpLimiter, passwordLimiter } = require("../middleware/rateLimiter");

const router = express.Router();
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(12).refine((value) => Buffer.byteLength(value, "utf8") <= 72);
const otp = z.string().regex(/^\d{6}$/);
const strict = { strict: true };

router.post(
  "/login",
  loginLimiter,
  validateBody(z.object({ email, password: z.string().min(1) }, strict)),
  asyncHandler(controller.login),
);
router.post(
  "/mfa/verify",
  otpLimiter,
  validateBody(z.object({ otp }, strict)),
  asyncHandler(controller.verifyMfa),
);
router.post("/mfa/resend", otpLimiter, asyncHandler(controller.resendMfa));
router.post("/logout", authenticateUser, asyncHandler(controller.logout));
router.post("/logout-all", authenticateUser, asyncHandler(controller.logoutAll));
router.post("/logout-others", authenticateUser, asyncHandler(controller.logoutOthers));
router.get("/me", authenticateUser, asyncHandler(controller.me));

router.post(
  "/invite",
  authenticateUser,
  authorizeRoles(ROLES.ADMIN),
  validateBody(z.object({
    email,
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    role: z.enum(Object.values(ROLES)),
  }, strict)),
  asyncHandler(controller.invite),
);
router.post(
  "/accept-invitation",
  validateBody(z.object({ token: z.string().min(20).max(256), password }, strict)),
  asyncHandler(controller.acceptInvitation),
);
router.post(
  "/verify-email",
  validateBody(z.object({ token: z.string().min(20).max(256) }, strict)),
  asyncHandler(controller.verifyEmail),
);
router.post(
  "/resend-verification",
  passwordLimiter,
  validateBody(z.object({ email }, strict)),
  asyncHandler(controller.resendVerification),
);
router.post(
  "/forgot-password",
  passwordLimiter,
  validateBody(z.object({ email }, strict)),
  asyncHandler(controller.forgotPassword),
);
router.post(
  "/reset-password",
  passwordLimiter,
  validateBody(z.object({ token: z.string().min(20).max(256), password }, strict)),
  asyncHandler(controller.resetPassword),
);
router.patch(
  "/change-password",
  authenticateUser,
  validateBody(z.object({
    currentPassword: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
    password,
  }, strict)),
  asyncHandler(controller.changePassword),
);

router.get("/sessions", authenticateUser, asyncHandler(controller.sessions));
router.delete(
  "/sessions/:sessionId",
  authenticateUser,
  validateParams(z.object({ sessionId: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  asyncHandler(controller.revokeSession),
);
router.get(
  "/security-logs",
  authenticateUser,
  authorizeRoles(ROLES.ADMIN),
  asyncHandler(controller.securityLogs),
);

module.exports = router;
