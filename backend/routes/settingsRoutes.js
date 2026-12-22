const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/settingsController");
const asyncHandler = require("../utils/asyncHandler");
const { validateBody } = require("../middleware/validate");
const { authenticateUser } = require("../middleware/authenticateUser");
const { authorizeRoles, validateOrganization } = require("../middleware/authorize");
const { ROLES } = require("../constants/roles");

const router = express.Router();
const strict = { strict: true };
const notificationPreferences = z.object({
  assignments: z.boolean(),
  reminders: z.boolean(),
  approvals: z.boolean(),
  activity: z.boolean(),
}, strict);

router.use(authenticateUser, validateOrganization);
router.get("/", asyncHandler(controller.getSettings));
router.patch(
  "/profile",
  validateBody(z.object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(40).optional(),
  }, strict)),
  asyncHandler(controller.updateProfile),
);
router.patch(
  "/notifications",
  validateBody(notificationPreferences),
  asyncHandler(controller.updateNotificationPreferences),
);
router.patch(
  "/organization",
  authorizeRoles(ROLES.ADMIN),
  validateBody(z.object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.union([z.string().email().max(254), z.literal("")]).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(500).optional(),
    defaultCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
  }, strict).refine((value) => Object.keys(value).length > 0, "Provide at least one organization setting")),
  asyncHandler(controller.updateOrganization),
);

module.exports = router;
