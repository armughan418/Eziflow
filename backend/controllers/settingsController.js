const Organization = require("../models/Organization");
const User = require("../models/User");
const { success } = require("../utils/response");
const { recordSecurityEvent } = require("../services/auditService");
const AppError = require("../utils/appError");

async function getSettings(req, res) {
  const [user, organization] = await Promise.all([
    User.findOne({ _id: req.auth.userId, organizationId: req.auth.organizationId })
      .select("firstName lastName email phone role notificationPreferences")
      .lean(),
    Organization.findOne({ _id: req.auth.organizationId })
      .select("name email phone address defaultCurrency")
      .lean(),
  ]);
  if (!user || !organization) throw new AppError(404, "Workspace settings were not found", "SETTINGS_NOT_FOUND");
  return success(res, "Workspace settings", { user, organization });
}

async function updateProfile(req, res) {
  const user = await User.findOneAndUpdate(
    { _id: req.auth.userId, organizationId: req.auth.organizationId },
    { $set: req.body },
    { returnDocument: "after", runValidators: true },
  ).select("firstName lastName email phone role notificationPreferences");
  if (!user) throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  await recordSecurityEvent({
    userId: req.user._id,
    organizationId: req.auth.organizationId,
    action: "profile.updated",
    req,
  });
  return success(res, "Profile updated", { user });
}

async function updateNotificationPreferences(req, res) {
  const user = await User.findOneAndUpdate(
    { _id: req.auth.userId, organizationId: req.auth.organizationId },
    { $set: { notificationPreferences: req.body } },
    { returnDocument: "after", runValidators: true },
  ).select("notificationPreferences");
  if (!user) throw new AppError(404, "Employee not found", "EMPLOYEE_NOT_FOUND");
  return success(res, "Notification preferences updated", { notificationPreferences: user.notificationPreferences });
}

async function updateOrganization(req, res) {
  const organization = await Organization.findOneAndUpdate(
    { _id: req.auth.organizationId },
    { $set: req.body },
    { returnDocument: "after", runValidators: true },
  ).select("name email phone address defaultCurrency");
  if (!organization) throw new AppError(404, "Organization not found", "ORGANIZATION_NOT_FOUND");
  return success(res, "Organization settings updated", { organization });
}

module.exports = { getSettings, updateProfile, updateNotificationPreferences, updateOrganization };
