const Notification = require("../models/Notification");
const User = require("../models/User");
const logger = require("../utils/logger");

function preferenceForType(type) {
  if (type.endsWith(".assigned")) return "assignments";
  if (type.includes("reminder") || type === "contract.expiry") return "reminders";
  if (type.startsWith("quotation.")) return "approvals";
  return "activity";
}

async function createNotification({ organizationId, userId, type, title, message, resourceType = "", resourceId = null, dedupeKey = null }) {
  if (!userId) return null;
  const recipient = await User.findOne({ _id: userId, organizationId })
    .select("notificationPreferences")
    .lean();
  if (!recipient) return null;
  if (recipient.notificationPreferences?.[preferenceForType(type)] === false) return null;

  let notification;
  try {
    notification = await Notification.create({
      organizationId,
      userId,
      type,
      title,
      message,
      resourceType,
      resourceId,
      dedupeKey,
    });
  } catch (error) {
    if (error.code === 11000 && dedupeKey) {
      return Notification.findOne({ organizationId, userId, dedupeKey });
    }
    throw error;
  }

  const io = global.crmSocket;
  if (io) {
    io.to(`user:${userId}`).emit("notification:new", notification.toJSON());
  }
  return notification;
}

async function notifyAssigned({ organizationId, userId, type, title, message, resourceType, resourceId }) {
  try {
    return await createNotification({ organizationId, userId, type, title, message, resourceType, resourceId });
  } catch (error) {
    logger.error({ err: error, resourceType, resourceId }, "Unable to save CRM notification");
    throw error;
  }
}

module.exports = { createNotification, notifyAssigned };
