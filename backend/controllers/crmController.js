const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const Customer = require("../models/Customer");
const Deal = require("../models/Deal");
const Quotation = require("../models/Quotation");
const Contract = require("../models/Contract");
const Project = require("../models/Project");
const SupportTicket = require("../models/SupportTicket");
const Communication = require("../models/Communication");
const Payment = require("../models/Payment");
const CRMActivity = require("../models/CRMActivity");
const ContractTemplate = require("../models/ContractTemplate");
const AppError = require("../utils/appError");
const { success } = require("../utils/response");
const { getCache, setCache, invalidateDashboardCache } = require("../config/redis");
const User = require("../models/User");
const { notifyAssigned } = require("../services/notificationService");
const { PERMISSIONS } = require("../constants/roles");
const { getDefaultCurrency } = require("../utils/currency");

const models = {
  leads: Lead,
  customers: Customer,
  deals: Deal,
  quotations: Quotation,
  contracts: Contract,
  projects: Project,
  tickets: SupportTicket,
  communications: Communication,
};

const searchableResources = [
  { resource: "leads", label: "Lead", fields: ["name", "company", "email"], title: "name", details: ["company", "email"], permissions: ["leads:read", "leads:assigned:manage"] },
  { resource: "customers", label: "Customer", fields: ["name", "company", "email"], title: "name", details: ["company", "email"], permissions: ["customers:read", "customers:assigned:manage", "customers:relevant:read"] },
  { resource: "deals", label: "Deal", fields: ["title"], title: "title", details: ["stage"], permissions: ["opportunities:manage", "opportunities:assigned:manage", "sales-reports:read"] },
  { resource: "quotations", label: "Quotation", fields: ["title", "quotationNumber"], title: "title", details: ["quotationNumber", "status"], permissions: ["quotations:approve", "quotations:create", "sales-reports:read"] },
  { resource: "contracts", label: "Contract", fields: ["title", "contractNumber"], title: "title", details: ["contractNumber", "status"], permissions: ["crm:*"] },
  { resource: "projects", label: "Project", fields: ["name", "code"], title: "name", details: ["code", "status"], permissions: ["projects:assigned:manage"] },
  { resource: "tickets", label: "Support ticket", fields: ["subject", "description"], title: "subject", details: ["priority", "status"], permissions: ["tickets:assigned:manage", "tickets:resolve"] },
  { resource: "communications", label: "Communication", fields: ["subject", "message"], title: "subject", details: ["type", "status"], permissions: ["communications:manage"] },
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function canSearchResource(granted, permissions) {
  return granted.includes("crm:*") || permissions.some((permission) => granted.includes(permission));
}

async function globalSearch(req, res) {
  const term = String(req.query.q || "").trim();
  if (term.length < 2) return success(res, "CRM search results", { items: [] });
  if (term.length > 80) throw new AppError(400, "Search must be 80 characters or fewer", "SEARCH_QUERY_TOO_LONG");

  const expression = new RegExp(escapeRegex(term), "i");
  const granted = PERMISSIONS[req.user.role] || [];
  const resources = searchableResources.filter((entry) => canSearchResource(granted, entry.permissions));
  const groups = await Promise.all(resources.map(async (entry) => {
    const Model = getModel(entry.resource);
    const access = await accessFilter(req, entry.resource);
    const and = [...(access.$and || []), { $or: entry.fields.map((field) => ({ [field]: expression })) }];
    if (access.$or) and.unshift({ $or: access.$or });
    const filter = { ...access, $and: and };
    delete filter.$or;

    const projection = [...new Set(["_id", ...entry.fields, ...entry.details])].join(" ");
    const documents = await Model.find(filter).select(projection).sort({ updatedAt: -1 }).limit(5).lean();
    return documents.map((document) => ({
      id: String(document._id),
      resource: entry.resource,
      label: entry.label,
      title: String(document[entry.title] || "Untitled"),
      subtitle: entry.details.map((field) => document[field]).filter(Boolean).join(" · "),
    }));
  }));

  return success(res, "CRM search results", { items: groups.flat() });
}

function getModel(resource) {
  const Model = models[resource];
  if (!Model) throw new AppError(404, "CRM module not found", "CRM_MODULE_NOT_FOUND");
  return Model;
}

function populateCrmReferences(query, Model) {
  const references = {
    assignedTo: "firstName lastName email",
    projectManager: "firstName lastName email",
    customer: "name company email",
    lead: "name company email",
  };
  for (const [path, selection] of Object.entries(references)) {
    if (Model.schema.path(path)) query.populate(path, selection);
  }
  return query;
}

async function accessFilter(req, resource) {
  const filter = { organizationId: req.auth.organizationId, archivedAt: null };
  if (req.user.role === "SALES_EXECUTIVE" && ["leads", "customers", "deals"].includes(resource)) {
    filter.assignedTo = req.auth.userId;
  } else if (req.user.role === "PROJECT_MANAGER" && resource === "projects") {
    filter.$or = [{ projectManager: req.auth.userId }, { teamMembers: req.auth.userId }];
  } else if (req.user.role === "SUPPORT_AGENT" && resource === "tickets") {
    filter.assignedTo = req.auth.userId;
  } else if (req.user.role === "SUPPORT_AGENT" && resource === "customers") {
    const customerIds = await SupportTicket.distinct("customer", {
      organizationId: req.auth.organizationId,
      archivedAt: null,
      assignedTo: req.auth.userId,
    });
    filter._id = { $in: customerIds };
  }
  return filter;
}

async function list(req, res) {
  const Model = getModel(req.params.resource);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = String(req.query.search || "").trim();
  const filter = await accessFilter(req, req.params.resource);

  if (search) {
    const textFields = {
      leads: ["name", "company", "email"],
      customers: ["name", "company", "email"],
      deals: ["title"],
      quotations: ["title", "quotationNumber"],
      contracts: ["title", "contractNumber"],
      projects: ["name", "code"],
      tickets: ["subject", "description"],
      communications: ["subject", "message"],
    };
    const escapedSearch = escapeRegex(search);
    const searchFilter = (textFields[req.params.resource] || ["title", "name", "subject"])
      .map((field) => ({ [field]: { $regex: escapedSearch, $options: "i" } }));
    filter.$and = [...(filter.$and || []), { $or: searchFilter }];
  }

  if (req.query.status) {
    filter[req.params.resource === "deals" ? "stage" : "status"] = req.query.status;
  }
  if (req.query.assignedTo) filter.$and = [...(filter.$and || []), { assignedTo: req.query.assignedTo }];

  const [items, total] = await Promise.all([
    populateCrmReferences(Model.find(filter), Model)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Model.countDocuments(filter),
  ]);

  return success(res, "CRM records", { items, total, page, limit, pages: Math.ceil(total / limit) });
}

async function get(req, res) {
  const Model = getModel(req.params.resource);
  const item = await populateCrmReferences(Model.findOne({
    _id: req.params.id,
    ...(await accessFilter(req, req.params.resource)),
  }), Model);
  if (!item) throw new AppError(404, "CRM record not found", "CRM_RECORD_NOT_FOUND");
  return success(res, "CRM record", { item });
}

async function create(req, res) {
  const resource = req.params.resource;
  const Model = getModel(resource);
  if (resource === "quotations" || resource === "communications") {
    throw new AppError(400, `Use the ${resource} workflow endpoint`, "WORKFLOW_ENDPOINT_REQUIRED");
  }
  const payload = { ...req.body };
  if (["leads", "deals", "contracts", "projects"].includes(resource) && !payload.currency) {
    payload.currency = await getDefaultCurrency(req.auth.organizationId);
  }
  if (req.user.role === "SALES_EXECUTIVE" && ["leads", "customers", "deals"].includes(resource)) {
    payload.assignedTo = req.auth.userId;
  }
  if (req.user.role === "SUPPORT_AGENT" && resource === "tickets") {
    payload.assignedTo = req.auth.userId;
  }
  if (req.user.role === "PROJECT_MANAGER" && resource === "projects") {
    payload.projectManager = req.auth.userId;
  }
  if (payload.assignedTo) {
    const employee = await User.findOne({ _id: payload.assignedTo, organizationId: req.auth.organizationId, status: "active" }).select("_id");
    if (!employee) throw new AppError(400, "Assigned employee must be active in your organization", "INVALID_EMPLOYEE");
  }
  if (payload.projectManager) {
    const employee = await User.findOne({ _id: payload.projectManager, organizationId: req.auth.organizationId, status: "active", role: { $in: ["ADMIN", "PROJECT_MANAGER"] } }).select("_id");
    if (!employee) throw new AppError(400, "Project manager must be active in your organization", "INVALID_PROJECT_MANAGER");
  }
  if (payload.customer) {
    const customer = await Customer.findOne({ _id: payload.customer, organizationId: req.auth.organizationId, archivedAt: null }).select("_id");
    if (!customer) throw new AppError(400, "Customer must belong to your organization", "INVALID_CUSTOMER");
  }
  if (resource === "contracts" && payload.template) {
    const template = await ContractTemplate.findOne({ organizationId: req.auth.organizationId, name: payload.template, isActive: true }).select("_id");
    if (!template) throw new AppError(400, "Contract template must be active in your organization", "INVALID_CONTRACT_TEMPLATE");
  }
  if (resource === "leads") payload.status = "new";
  if (resource === "deals") payload.stage = "prospecting";
  if (resource === "tickets") payload.status = "open";
  const item = await Model.create({
    ...payload,
    organizationId: req.auth.organizationId,
    createdBy: req.auth.userId,
  });
  if (resource === "tickets" && item.assignedTo) {
    await notifyAssigned({ organizationId: req.auth.organizationId, userId: item.assignedTo, type: "ticket.assigned", title: "Support ticket assigned", message: item.subject, resourceType: "tickets", resourceId: item._id });
  }
  if (resource === "projects" && item.projectManager) {
    await notifyAssigned({ organizationId: req.auth.organizationId, userId: item.projectManager, type: "project.assigned", title: "Project assigned", message: item.name, resourceType: "projects", resourceId: item._id });
  }
  await invalidateDashboardCache(req.auth.organizationId);
  return success(res, "CRM record created", { item }, 201);
}

async function update(req, res) {
  const Model = getModel(req.params.resource);
  const lockedFields = {
    leads: ["status", "convertedCustomer", "score", "qualifiedAt"],
    deals: ["stage", "probability", "wonAt", "lostReason", "project"],
    quotations: ["status", "approvalStatus", "approvedBy", "total", "amount", "items"],
    tickets: ["status", "resolvedAt", "resolutionNotes"],
  };
  const protectedFields = lockedFields[req.params.resource] || [];
  if (protectedFields.some((field) => Object.prototype.hasOwnProperty.call(req.body, field))) {
    throw new AppError(400, "Use the module workflow endpoint for lifecycle changes", "WORKFLOW_ENDPOINT_REQUIRED");
  }
  if (req.body.assignedTo) {
    if (req.user.role === "SALES_EXECUTIVE" && ["leads", "customers", "deals"].includes(req.params.resource)) {
      req.body.assignedTo = req.auth.userId;
    }
    const employee = await User.findOne({ _id: req.body.assignedTo, organizationId: req.auth.organizationId, status: "active" }).select("_id");
    if (!employee) throw new AppError(400, "Assigned employee must be active in your organization", "INVALID_EMPLOYEE");
  }
  if (req.body.projectManager) {
    const employee = await User.findOne({ _id: req.body.projectManager, organizationId: req.auth.organizationId, status: "active", role: { $in: ["ADMIN", "PROJECT_MANAGER"] } }).select("_id");
    if (!employee) throw new AppError(400, "Project manager must be active in your organization", "INVALID_PROJECT_MANAGER");
  }
  if (req.body.customer) {
    const customer = await Customer.findOne({ _id: req.body.customer, organizationId: req.auth.organizationId, archivedAt: null }).select("_id");
    if (!customer) throw new AppError(400, "Customer must belong to your organization", "INVALID_CUSTOMER");
  }
  if (req.params.resource === "contracts" && req.body.template) {
    const template = await ContractTemplate.findOne({ organizationId: req.auth.organizationId, name: req.body.template, isActive: true }).select("_id");
    if (!template) throw new AppError(400, "Contract template must be active in your organization", "INVALID_CONTRACT_TEMPLATE");
  }
  if (req.body.lead) {
    const lead = await Lead.findOne({ _id: req.body.lead, organizationId: req.auth.organizationId, archivedAt: null }).select("_id");
    if (!lead) throw new AppError(400, "Lead must belong to your organization", "INVALID_LEAD");
  }
  if (req.body.teamMembers) {
    if (!Array.isArray(req.body.teamMembers)) throw new AppError(400, "Project team must be an array", "INVALID_PROJECT_TEAM");
    const members = await User.countDocuments({ _id: { $in: req.body.teamMembers }, organizationId: req.auth.organizationId, status: "active" });
    if (members !== new Set(req.body.teamMembers.map(String)).size) throw new AppError(400, "All project members must be active employees in your organization", "INVALID_PROJECT_TEAM");
  }
  if (req.params.resource === "leads") {
    const item = await Model.findOne({
      _id: req.params.id,
      ...(await accessFilter(req, req.params.resource)),
    });
    if (!item) throw new AppError(404, "CRM record not found", "CRM_RECORD_NOT_FOUND");
    item.set(req.body);
    item.history.push({
      action: "updated",
      note: "Lead information updated",
      userId: req.auth.userId,
    });
    await item.save();
    await invalidateDashboardCache(req.auth.organizationId);
    return success(res, "CRM record updated", { item });
  }
  const item = await Model.findOneAndUpdate(
    { _id: req.params.id, ...(await accessFilter(req, req.params.resource)) },
    { $set: req.body },
    { new: true, runValidators: true },
  );
  if (!item) throw new AppError(404, "CRM record not found", "CRM_RECORD_NOT_FOUND");
  await invalidateDashboardCache(req.auth.organizationId);
  return success(res, "CRM record updated", { item });
}

async function remove(req, res) {
  const Model = getModel(req.params.resource);
  const item = await Model.findOneAndUpdate({
    _id: req.params.id,
    ...(await accessFilter(req, req.params.resource)),
  }, { $set: { archivedAt: new Date() } }, { new: true });
  if (!item) throw new AppError(404, "CRM record not found", "CRM_RECORD_NOT_FOUND");
  await invalidateDashboardCache(req.auth.organizationId);
  return success(res, "CRM record archived", { item });
}

async function dashboardScope(req, organizationId) {
  const global = req.user.role === "ADMIN";
  const salesScope = global || req.user.role === "SALES_MANAGER";
  const noRecords = { _id: { $in: [] } };
  const leadFilter = salesScope
    ? { organizationId, archivedAt: null }
    : req.user.role === "SALES_EXECUTIVE"
      ? { organizationId, archivedAt: null, assignedTo: req.auth.userId }
      : noRecords;
  const dealFilter = salesScope
    ? { organizationId, archivedAt: null }
    : req.user.role === "SALES_EXECUTIVE"
      ? { organizationId, archivedAt: null, assignedTo: req.auth.userId }
      : noRecords;
  let ticketFilter = global ? { organizationId, archivedAt: null } : noRecords;
  let projectFilter = global ? { organizationId, archivedAt: null } : noRecords;
  let customerFilter = salesScope
    ? { organizationId, archivedAt: null }
    : req.user.role === "SALES_EXECUTIVE"
      ? { organizationId, archivedAt: null, assignedTo: req.auth.userId }
      : noRecords;

  if (req.user.role === "PROJECT_MANAGER") {
    projectFilter = { organizationId, archivedAt: null, $or: [{ projectManager: req.auth.userId }, { teamMembers: req.auth.userId }] };
  } else if (req.user.role === "SUPPORT_AGENT") {
    ticketFilter = { organizationId, archivedAt: null, assignedTo: req.auth.userId };
    const relatedCustomerIds = await SupportTicket.distinct("customer", ticketFilter);
    customerFilter = { organizationId, archivedAt: null, _id: { $in: relatedCustomerIds } };
  }
  const customerIds = await Customer.distinct("_id", customerFilter);
  const leadIds = await Lead.distinct("_id", leadFilter);
  const paymentFilter = salesScope
    ? { organizationId: new mongoose.Types.ObjectId(organizationId) }
    : req.user.role === "SALES_EXECUTIVE"
      ? { organizationId: new mongoose.Types.ObjectId(organizationId), customer: { $in: customerIds } }
      : noRecords;
  const activityFilter = salesScope
    ? { organizationId }
    : req.user.role === "SALES_EXECUTIVE"
      ? { organizationId, $or: [{ customer: { $in: customerIds } }, { lead: { $in: leadIds } }] }
      : noRecords;
  return {
    global, leadFilter, dealFilter, ticketFilter, projectFilter, customerFilter,
    paymentFilter, activityFilter,
  };
}

async function summary(req, res) {
  const organizationId = req.auth.organizationId;
  const cacheKey = `crm:dashboard:${organizationId}:${req.auth.userId}`;
  const cached = await getCache(cacheKey);
  if (cached) return success(res, "CRM dashboard summary", JSON.parse(cached));
  const fallbackCurrency = await getDefaultCurrency(organizationId);
  const scope = await dashboardScope(req, organizationId);
  const [leadCount, customerCount, activeDealCount, ticketCount, projectCount, revenue] = await Promise.all([
    Lead.countDocuments(scope.leadFilter),
    Customer.countDocuments({ ...scope.customerFilter, status: "active" }),
    Deal.countDocuments({ ...scope.dealFilter, stage: { $in: ["prospecting", "qualification", "proposal", "negotiation"] } }),
    SupportTicket.countDocuments({ ...scope.ticketFilter, status: { $in: ["open", "pending"] } }),
    Project.countDocuments({ ...scope.projectFilter, status: { $in: ["planned", "active", "on_hold"] } }),
    Payment.aggregate([
      { $match: scope.paymentFilter },
      { $group: { _id: { $ifNull: ["$currency", fallbackCurrency] }, total: { $sum: "$amount" } } },
    ]),
  ]);

  const [recentLeads, recentDeals, recentTickets] = await Promise.all([
    Lead.find(scope.leadFilter).sort({ createdAt: -1 }).limit(5).populate("assignedTo", "firstName lastName"),
    Deal.find(scope.dealFilter).sort({ createdAt: -1 }).limit(5).populate("customer", "name company"),
    SupportTicket.find(scope.ticketFilter).sort({ createdAt: -1 }).limit(5).populate("customer", "name company"),
  ]);

  const result = {
    metrics: {
      revenue: revenue.length === 1 ? revenue[0].total : null,
      revenueByCurrency: revenue.map((item) => ({ currency: item._id, amount: item.total })),
      leads: leadCount,
      customers: customerCount,
      activeDeals: activeDealCount,
      openTickets: ticketCount,
      activeProjects: projectCount,
    },
    recentLeads,
    recentDeals,
    recentTickets,
  };
  await setCache(cacheKey, result, 45);
  return success(res, "CRM dashboard summary", result);
}

async function analytics(req, res) {
  const organizationId = new mongoose.Types.ObjectId(req.auth.organizationId);
  const fallbackCurrency = await getDefaultCurrency(organizationId);
  const now = new Date();
  const range = ["7d", "30d", "90d"].includes(req.query.range) ? req.query.range : "30d";
  const cacheKey = `crm:analytics:${organizationId}:${req.auth.userId}:${range}`;
  const cached = await getCache(cacheKey);
  if (cached) return success(res, "CRM dashboard analytics", JSON.parse(cached));
  const days = Number(range.slice(0, -1)) * (range.endsWith("d") ? 1 : 30);
  const start = new Date();
  start.setDate(start.getDate() - days);
  const previousStart = new Date(start);
  previousStart.setDate(previousStart.getDate() - days);
  const scope = await dashboardScope(req, organizationId);
  const [currentPayments, previousPayments, leadCount, totalLeadCount, convertedLeads, retainedCustomers, eligibleRetentionCustomers, allCustomers, activeDeals, funnel, sources, wonByOwner, acquisitions, recentLeads, followUps, recentDeals, activities, monthlyForecast] = await Promise.all([
    Payment.aggregate([{ $match: { ...scope.paymentFilter, paymentDate: { $gte: start, $lte: now } } }, { $group: { _id: { date: { $dateToString: { format: "%Y-%m-%d", date: "$paymentDate" } }, currency: { $ifNull: ["$currency", fallbackCurrency] } }, amount: { $sum: "$amount" } } }]),
    Payment.aggregate([{ $match: { ...scope.paymentFilter, paymentDate: { $gte: previousStart, $lt: start } } }, { $group: { _id: { $ifNull: ["$currency", fallbackCurrency] }, amount: { $sum: "$amount" } } }]),
    Lead.countDocuments({ ...scope.leadFilter, createdAt: { $gte: start } }),
    Lead.countDocuments(scope.leadFilter),
    Lead.countDocuments({ ...scope.leadFilter, createdAt: { $gte: start }, status: "converted" }),
    Customer.countDocuments({ ...scope.customerFilter, status: "active", createdAt: { $lt: start } }),
    Customer.countDocuments({ ...scope.customerFilter, createdAt: { $lt: start } }),
    Customer.countDocuments(scope.customerFilter),
    Deal.countDocuments({ ...scope.dealFilter, stage: { $in: ["prospecting", "qualification", "proposal", "negotiation"] } }),
    Deal.aggregate([{ $match: scope.dealFilter }, { $group: { _id: "$stage", value: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: { ...scope.leadFilter, createdAt: { $gte: start } } }, { $group: { _id: "$source", value: { $sum: 1 } } }]),
    Deal.aggregate([{ $match: { ...scope.dealFilter, stage: "won", wonAt: { $gte: start } } }, { $group: { _id: "$assignedTo", won: { $sum: 1 }, values: { $push: { currency: { $ifNull: ["$currency", fallbackCurrency] }, amount: "$value" } } } }, { $sort: { won: -1 } }, { $limit: 8 }]),
    Customer.aggregate([{ $match: { ...scope.customerFilter, createdAt: { $gte: start, $lte: new Date() } } }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, value: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Lead.find(scope.leadFilter).sort({ createdAt: -1 }).limit(6).select("name company source status createdAt").lean(),
    Lead.find({ ...scope.leadFilter, followUpAt: { $gte: new Date() }, status: { $nin: ["converted", "lost"] } }).sort({ followUpAt: 1 }).limit(8).select("name company followUpAt assignedTo").lean(),
    Deal.find(scope.dealFilter).sort({ updatedAt: -1 }).limit(6).populate("customer", "name company").select("title value currency stage updatedAt customer").lean(),
    CRMActivity.find(scope.activityFilter).sort({ createdAt: -1 }).limit(8).populate("userId", "firstName lastName").select("summary createdAt userId").lean(),
    Deal.aggregate([{ $match: { ...scope.dealFilter, stage: { $nin: ["won", "lost"] }, expectedCloseDate: { $gte: now, $lt: new Date(now.getFullYear(), now.getMonth() + 1, 1) } } }, { $group: { _id: { $ifNull: ["$currency", fallbackCurrency] }, amount: { $sum: { $multiply: ["$value", { $divide: ["$probability", 100] }] } } } }]),
  ]);
  const daysToRender = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const revenueMap = new Map();
  const currentRevenueByCurrency = new Map();
  currentPayments.forEach((item) => {
    const { date, currency } = item._id;
    revenueMap.set(`${currency}:${date}`, item.amount);
    currentRevenueByCurrency.set(currency, (currentRevenueByCurrency.get(currency) || 0) + item.amount);
  });
  const previousRevenueByCurrency = new Map(previousPayments.map((item) => [item._id, item.amount]));
  const forecastByCurrency = new Map(monthlyForecast.map((item) => [item._id, item.amount]));
  const currencies = [...new Set([
    ...currentRevenueByCurrency.keys(),
    ...previousRevenueByCurrency.keys(),
    ...forecastByCurrency.keys(),
  ])].sort();
  const revenue = [];
  for (let offset = daysToRender - 1; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    const label = date.toISOString().slice(0, 10);
    const displayLabel = daysToRender > 30 ? label.slice(5) : date.toLocaleDateString("en", { month: "short", day: "numeric" });
    for (const currency of currencies) {
      let series = revenue.find((item) => item.currency === currency);
      if (!series) {
        series = { currency, points: [] };
        revenue.push(series);
      }
      series.points.push({ label: displayLabel, amount: revenueMap.get(`${currency}:${label}`) || 0 });
    }
  }
  const totalLeadsBySource = sources.reduce((sum, item) => sum + item.value, 0);
  const teamIds = wonByOwner.map((item) => item._id).filter(Boolean);
  const teamMembers = await require("../models/User").find({ _id: { $in: teamIds }, organizationId }).select("firstName lastName").lean();
  const namesById = new Map(teamMembers.map((member) => [String(member._id), `${member.firstName} ${member.lastName}`]));
  const acquisitionMap = new Map(acquisitions.map((item) => [item._id, item.value]));
  const acquisitionTrends = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    acquisitionTrends.push({ month: date.toLocaleDateString("en", { month: "short", year: "2-digit" }), customers: acquisitionMap.get(key) || 0 });
  }
  const stages = ["prospecting", "qualification", "proposal", "negotiation", "won", "lost"];
  const stageMap = new Map(funnel.map((item) => [item._id, item.value]));
  const teamValuesByCurrency = (values) => {
    const totals = new Map();
    values.forEach(({ currency, amount }) => totals.set(currency, (totals.get(currency) || 0) + amount));
    return [...totals.entries()].map(([currency, amount]) => ({ currency, amount }));
  };
  const result = {
    metrics: [
      {
        title: "Recorded revenue",
        value: currencies.map((currency) => ({ currency, amount: currentRevenueByCurrency.get(currency) || 0 })),
        comparison: currencies.map((currency) => ({ currency, amount: previousRevenueByCurrency.get(currency) || 0 })),
      },
      { title: "Total leads", value: totalLeadCount },
      { title: "Total customers", value: allCustomers },
      { title: "Active deals", value: activeDeals },
    ],
    revenue,
    funnel: stages.map((stage) => ({ stage: stage[0].toUpperCase() + stage.slice(1), value: stageMap.get(stage) || 0 })),
    leadSources: sources.map((item) => ({ name: item._id || "Other", value: totalLeadsBySource ? Math.round((item.value / totalLeadsBySource) * 100) : 0 })),
    teamPerformance: wonByOwner.map((item) => ({
      name: item._id ? namesById.get(String(item._id)) || "Employee" : "Unassigned",
      won: item.won,
      valueByCurrency: teamValuesByCurrency(item.values),
    })),
    recentLeads: recentLeads.map((lead) => ({ id: String(lead._id), name: lead.name, company: lead.company || "", source: lead.source, status: lead.status, date: new Date(lead.createdAt).toLocaleDateString() })),
    followUps: followUps.map((lead) => ({ id: String(lead._id), name: lead.name, company: lead.company || "", task: "Scheduled follow-up", time: new Date(lead.followUpAt).toLocaleString() })),
    recentDeals: recentDeals.map((deal) => ({ id: String(deal._id), title: deal.title, company: deal.customer?.company || deal.customer?.name || "Customer not linked", owner: "", stage: deal.stage, value: deal.value, currency: deal.currency || fallbackCurrency })),
    activities: activities.map((activity) => ({ id: String(activity._id), actor: activity.userId ? `${activity.userId.firstName} ${activity.userId.lastName}` : "Team member", action: activity.summary, target: "", time: new Date(activity.createdAt).toLocaleString() })),
    forecast: monthlyForecast.map((item) => ({ currency: item._id, amount: item.amount })),
    leadConversionRate: leadCount ? Math.round((convertedLeads / leadCount) * 100) : 0,
    customerRetentionRate: eligibleRetentionCustomers ? Math.round((retainedCustomers / eligibleRetentionCustomers) * 100) : 0,
    acquisitionTrends,
  };
  await setCache(cacheKey, result, 45);
  return success(res, "CRM dashboard analytics", result);
}

module.exports = { globalSearch, list, get, create, update, remove, summary, analytics };
