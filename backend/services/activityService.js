const CRMActivity = require("../models/CRMActivity");
const { notifyAssigned } = require("./notificationService");
const { invalidateDashboardCache } = require("../config/redis");

async function recordActivity({ organizationId, userId, customer = null, lead = null, type, summary, details = "", resourceType = "", resourceId = null }) {
  const activity = await CRMActivity.create({
    organizationId,
    userId,
    customer,
    lead,
    type,
    summary,
    details,
    resourceType,
    resourceId,
  });

  const customerId = customer?._id || customer;
  const leadId = lead?._id || lead;
  if (customerId) {
    const Customer = require("../models/Customer");
    const record = await Customer.findOne({ _id: customerId, organizationId, archivedAt: null }).select("assignedTo createdBy");
    if (record && String(record.createdBy) !== String(userId)) {
      await notifyAssigned({
        organizationId,
        userId: record.assignedTo || record.createdBy,
        type: "customer.activity",
        title: "Customer activity updated",
        message: summary,
        resourceType: "customers",
        resourceId: customerId,
      });
    }
  } else if (leadId) {
    const Lead = require("../models/Lead");
    const record = await Lead.findOne({ _id: leadId, organizationId, archivedAt: null }).select("assignedTo createdBy");
    if (record && String(record.createdBy) !== String(userId)) {
      await notifyAssigned({
        organizationId,
        userId: record.assignedTo || record.createdBy,
        type: "lead.activity",
        title: "Lead activity updated",
        message: summary,
        resourceType: "leads",
        resourceId: leadId,
      });
    }
  }

  await invalidateDashboardCache(organizationId);
  return activity;
}

module.exports = { recordActivity };
