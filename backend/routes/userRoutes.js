const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/userController");
const asyncHandler = require("../utils/asyncHandler");
const { validateBody, validateParams } = require("../middleware/validate");
const { authenticateUser } = require("../middleware/authenticateUser");
const { authorizeRoles } = require("../middleware/authorize");
const { ROLES } = require("../constants/roles");

const router = express.Router();
const strict = { strict: true };

router.use(authenticateUser, authorizeRoles(ROLES.ADMIN));
router.get("/", asyncHandler(controller.list));
router.get("/roles", asyncHandler(controller.roles));
router.get(
  "/:id",
  validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  asyncHandler(controller.get),
);
router.patch(
  "/:id/role",
  validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  validateBody(z.object({ role: z.enum(Object.values(ROLES)) }, strict)),
  asyncHandler(controller.updateRole),
);
router.patch(
  "/:id/status",
  validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  validateBody(z.object({ status: z.enum(["active", "inactive"]) }, strict)),
  asyncHandler(controller.updateStatus),
);

module.exports = router;
