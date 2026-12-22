const cron = require("node-cron");
const Lead = require("../models/Lead");
const Contract = require("../models/Contract");
const Customer = require("../models/Customer");
const Communication = require("../models/Communication");
const { createNotification } = require("./notificationService");
const logger = require("../utils/logger");

let task;

async function deliverDueReminders() {
  const now = new Date();
  const [leads, contracts, communications] = await Promise.all([
    Lead.find({ archivedAt: null, followUpAt: { $lte: now }, followUpNotifiedAt: null, status: { $nin: ["converted", "lost"] } }).limit(200),
    Contract.find({ archivedAt: null, endDate: { $gt: now, $lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) }, expiryNotifiedAt: null, status: "active" }).limit(200),
    Communication.find({ archivedAt: null, scheduledAt: { $lte: now }, reminderNotifiedAt: null, status: "scheduled" }).limit(200),
  ]);
  for (const lead of leads) {
    const recipient = lead.assignedTo || lead.createdBy;
    await createNotification({
      organizationId: lead.organizationId, userId: recipient, type: "followup.reminder",
      title: "Lead follow-up due", message: `Follow up with ${lead.name}`,
      resourceType: "leads", resourceId: lead._id, dedupeKey: `lead-followup:${lead._id}:${lead.followUpAt.getTime()}`,
    });
    await Lead.updateOne({ _id: lead._id, organizationId: lead.organizationId, archivedAt: null, followUpNotifiedAt: null }, { $set: { followUpNotifiedAt: now } });
  }
  for (const contract of contracts) {
    const customer = contract.customer ? await Customer.findOne({ _id: contract.customer, organizationId: contract.organizationId }).select("assignedTo") : null;
    await createNotification({
      organizationId: contract.organizationId, userId: customer?.assignedTo || contract.createdBy,
      type: "contract.expiry", title: "Contract expiry approaching",
      message: `${contract.contractNumber} expires on ${contract.endDate.toLocaleDateString()}`,
      resourceType: "contracts", resourceId: contract._id,
      dedupeKey: `contract-expiry:${contract._id}:${contract.endDate.getTime()}`,
    });
    await Contract.updateOne({ _id: contract._id, organizationId: contract.organizationId, archivedAt: null, expiryNotifiedAt: null }, { $set: { expiryNotifiedAt: now } });
  }
  for (const communication of communications) {
    await createNotification({
      organizationId: communication.organizationId, userId: communication.createdBy,
      type: "communication.reminder", title: `${communication.type} is due`,
      message: communication.subject, resourceType: "communications", resourceId: communication._id,
      dedupeKey: `communication-reminder:${communication._id}:${communication.scheduledAt.getTime()}`,
    });
    await Communication.updateOne({ _id: communication._id, organizationId: communication.organizationId, archivedAt: null, reminderNotifiedAt: null }, { $set: { reminderNotifiedAt: now } });
  }
}

function startCrmReminders() {
  if (task) return;
  task = cron.schedule("*/5 * * * *", () => {
    deliverDueReminders().catch((error) => logger.error({ err: error }, "CRM reminder job failed"));
  });
}

function stopCrmReminders() {
  if (task) task.stop();
  task = null;
}

module.exports = { deliverDueReminders, startCrmReminders, stopCrmReminders };
