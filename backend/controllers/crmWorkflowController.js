const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const Customer = require("../models/Customer");
const Deal = require("../models/Deal");
const Quotation = require("../models/Quotation");
const Contract = require("../models/Contract");
const Project = require("../models/Project");
const SupportTicket = require("../models/SupportTicket");
const Communication = require("../models/Communication");
const CRMActivity = require("../models/CRMActivity");
const Payment = require("../models/Payment");
const EmailLog = require("../models/EmailLog");
const Notification = require("../models/Notification");
const User = require("../models/User");
const ContractTemplate = require("../models/ContractTemplate");
const AppError = require("../utils/appError");
const { success } = require("../utils/response");
const { recordActivity } = require("../services/activityService");
const { createNotification, notifyAssigned } = require("../services/notificationService");
const { uploadDocument, createSignedUrl } = require("../services/documentService");
const emailService = require("../services/emailService");
const { createPdfBuffer, addBrandHeader, safeText } = require("../utils/pdf");
const { calculateQuotation } = require("../utils/quotationTotals");
const { invalidateDashboardCache } = require("../config/redis");
const { z } = require("zod");
const { getDefaultCurrency, currencyOrDefault } = require("../utils/currency");

const orgId = (req) => req.auth.organizationId;
const actorId = (req) => req.auth.userId;
const validId = (value) => mongoose.Types.ObjectId.isValid(value);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
}[character]));

async function findOrg(Model, req, id) {
  const filter = { _id: id, organizationId: orgId(req), archivedAt: null };
  if (req.user.role === "SALES_EXECUTIVE" && ["Lead", "Customer", "Deal"].includes(Model.modelName)) {
    filter.assignedTo = actorId(req);
  } else if (req.user.role === "PROJECT_MANAGER" && Model.modelName === "Project") {
    filter.$or = [{ projectManager: actorId(req) }, { teamMembers: actorId(req) }];
  } else if (req.user.role === "SUPPORT_AGENT" && Model.modelName === "SupportTicket") {
    filter.assignedTo = actorId(req);
  }
  const record = await Model.findOne(filter);
  if (!record) throw new AppError(404, "CRM record not found", "CRM_RECORD_NOT_FOUND");
  return record;
}

async function ensureRelevantCustomer(req, customerId) {
  if (req.user.role === "SUPPORT_AGENT" && !(await SupportTicket.exists({
    organizationId: orgId(req), customer: customerId, assignedTo: actorId(req), archivedAt: null,
  }))) {
    throw new AppError(404, "Customer record not found", "CRM_RECORD_NOT_FOUND");
  }
}

async function requireOrgUser(req, id, allowedRoles = []) {
  if (!id || !validId(id)) throw new AppError(400, "A valid employee is required", "INVALID_EMPLOYEE");
  const user = await User.findOne({ _id: id, organizationId: orgId(req), status: "active" }).select("_id role");
  if (!user || (allowedRoles.length && !allowedRoles.includes(user.role))) {
    throw new AppError(400, "Employee is not active in this organization or has an invalid role", "INVALID_EMPLOYEE");
  }
  return user;
}

async function addHistory(record, action, note, req) {
  record.history.push({ action, note: note || "", userId: actorId(req) });
  await record.save();
}

async function assignLead(req, res) {
  const lead = await findOrg(Lead, req, req.params.id);
  const employee = await requireOrgUser(req, req.body.assignedTo);
  lead.assignedTo = employee._id;
  lead.history.push({ action: "assigned", note: req.body.note || "", userId: actorId(req) });
  await lead.save();
  await notifyAssigned({ organizationId: orgId(req), userId: employee._id, type: "lead.assigned", title: "Lead assigned", message: `${lead.name} was assigned to you`, resourceType: "leads", resourceId: lead._id });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), lead: lead._id, type: "assignment", summary: `Lead assigned to employee`, resourceType: "leads", resourceId: lead._id });
  return success(res, "Lead assigned", { item: lead });
}

async function assignTicket(req, res) {
  const ticket = await findOrg(SupportTicket, req, req.params.id);
  const employee = await requireOrgUser(req, req.body.assignedTo);
  ticket.assignedTo = employee._id;
  ticket.history.push({ action: "assigned", note: req.body.note || "", userId: actorId(req) });
  await ticket.save();
  await notifyAssigned({ organizationId: orgId(req), userId: employee._id, type: "ticket.assigned", title: "Support ticket assigned", message: ticket.subject, resourceType: "tickets", resourceId: ticket._id });
  return success(res, "Support ticket assigned", { item: ticket });
}

async function listAssignableEmployees(req, res) {
  const items = await User.find({ organizationId: orgId(req), status: "active" })
    .select("firstName lastName email role")
    .sort({ firstName: 1, lastName: 1 })
    .limit(500)
    .lean();
  return success(res, "Active organization employees", { items });
}

async function qualifyLead(req, res) {
  const lead = await findOrg(Lead, req, req.params.id);
  if (lead.convertedCustomer) throw new AppError(409, "Converted leads cannot change qualification", "LEAD_ALREADY_CONVERTED");
  if (req.body.qualified) {
    lead.status = "qualified";
    lead.qualifiedAt = new Date();
    lead.qualificationNote = req.body.note || "";
    lead.disqualificationReason = "";
    lead.history.push({ action: "qualified", note: lead.qualificationNote, userId: actorId(req) });
  } else {
    if (!req.body.note?.trim()) throw new AppError(400, "A disqualification reason is required", "DISQUALIFICATION_REASON_REQUIRED");
    lead.status = "lost";
    lead.disqualificationReason = req.body.note.trim();
    lead.history.push({ action: "disqualified", note: lead.disqualificationReason, userId: actorId(req) });
  }
  await lead.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), lead: lead._id, type: "status", summary: `Lead ${req.body.qualified ? "qualified" : "disqualified"}`, details: req.body.note || "", resourceType: "leads", resourceId: lead._id });
  return success(res, `Lead ${req.body.qualified ? "qualified" : "disqualified"}`, { item: lead });
}

async function scheduleFollowUp(req, res) {
  const when = new Date(req.body.followUpAt);
  if (!Number.isFinite(when.getTime()) || when <= new Date()) throw new AppError(400, "Follow-up time must be in the future", "INVALID_FOLLOW_UP");
  const lead = await findOrg(Lead, req, req.params.id);
  lead.followUpAt = when;
  lead.followUpNotifiedAt = null;
  lead.history.push({ action: "follow_up_scheduled", note: req.body.note || when.toISOString(), userId: actorId(req) });
  await lead.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), lead: lead._id, type: "follow_up", summary: "Lead follow-up scheduled", details: when.toISOString(), resourceType: "leads", resourceId: lead._id });
  return success(res, "Follow-up scheduled", { item: lead });
}

async function convertLead(req, res) {
  const lead = await findOrg(Lead, req, req.params.id);
  if (lead.status !== "qualified") throw new AppError(409, "Only qualified leads can be converted", "LEAD_NOT_QUALIFIED");
  if (lead.convertedCustomer) throw new AppError(409, "Lead has already been converted", "LEAD_ALREADY_CONVERTED");
  let customer;
  try {
    customer = await Customer.create({
      organizationId: orgId(req), createdBy: actorId(req), assignedTo: lead.assignedTo,
      name: lead.name, company: lead.company, email: lead.email, phone: lead.phone,
      type: "customer", status: "active", notes: lead.notes, sourceLead: lead._id,
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, "Lead has already been converted", "LEAD_ALREADY_CONVERTED");
    throw error;
  }
  lead.convertedCustomer = customer._id;
  lead.status = "converted";
  lead.history.push({ action: "converted", note: `Customer ${customer._id} created`, userId: actorId(req) });
  await lead.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, lead: lead._id, type: "conversion", summary: `Lead ${lead.name} converted to customer`, resourceType: "customers", resourceId: customer._id });
  await invalidateDashboardCache(orgId(req));
  return success(res, "Lead converted to customer", { item: customer, lead }, 201);
}

async function updateContacts(req, res) {
  const customer = await findOrg(Customer, req, req.params.id);
  const contacts = req.body.contacts.map((contact) => ({
    name: contact.name.trim(), email: contact.email || "", phone: contact.phone || "",
    title: contact.title || "", isPrimary: Boolean(contact.isPrimary),
  }));
  if (contacts.filter((contact) => contact.isPrimary).length > 1) {
    throw new AppError(400, "Only one customer contact can be primary", "MULTIPLE_PRIMARY_CONTACTS");
  }
  customer.contacts = contacts;
  await customer.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, type: "note", summary: "Customer contacts updated", resourceType: "customers", resourceId: customer._id });
  return success(res, "Customer contacts updated", { item: customer });
}

async function uploadCustomerDocument(req, res) {
  const customer = await findOrg(Customer, req, req.params.id);
  const document = await uploadDocument(req.file, `customers/${customer._id}`);
  customer.documents.push({ ...document, uploadedBy: actorId(req), uploadedAt: new Date() });
  await customer.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, type: "document", summary: `Document uploaded: ${document.name}`, resourceType: "customers", resourceId: customer._id });
  return success(res, "Document uploaded", { document }, 201);
}

async function customerDocumentUrl(req, res) {
  const customer = await findOrg(Customer, req, req.params.id);
  await ensureRelevantCustomer(req, customer._id);
  const document = customer.documents.id(req.params.documentId);
  if (!document) throw new AppError(404, "Customer document not found", "DOCUMENT_NOT_FOUND");
  return success(res, "Protected document URL", { url: createSignedUrl(document.publicId, document.resourceType) });
}

async function timeline(req, res) {
  if (req.params.resource === "customers") {
    await findOrg(Customer, req, req.params.id);
    if (req.user.role === "SUPPORT_AGENT" && !(await SupportTicket.exists({ organizationId: orgId(req), customer: req.params.id, assignedTo: actorId(req), archivedAt: null }))) {
      throw new AppError(404, "Customer record not found", "CRM_RECORD_NOT_FOUND");
    }
  } else {
    await findOrg(Lead, req, req.params.id);
  }
  const filter = { organizationId: orgId(req) };
  if (req.params.resource === "customers") filter.customer = req.params.id;
  else filter.lead = req.params.id;
  const items = await CRMActivity.find(filter).populate("userId", "firstName lastName").sort({ createdAt: -1 }).limit(200);
  return success(res, "Activity timeline", { items });
}

async function customerRelated(req, res) {
  const customer = await findOrg(Customer, req, req.params.id);
  if (req.user.role === "SUPPORT_AGENT") {
    await ensureRelevantCustomer(req, customer._id);
    const tickets = await SupportTicket.find({ organizationId: orgId(req), customer: customer._id, assignedTo: actorId(req), archivedAt: null }).sort({ createdAt: -1 }).limit(50);
    if (!tickets.length) throw new AppError(404, "Customer record not found", "CRM_RECORD_NOT_FOUND");
    return success(res, "Customer details", { customer, quotations: [], contracts: [], projects: [], tickets, communications: [], activities: [] });
  }
  const filter = { organizationId: orgId(req), customer: customer._id, archivedAt: null };
  const [quotations, contracts, projects, tickets, communications, activities] = await Promise.all([
    Quotation.find(filter).sort({ createdAt: -1 }).limit(50),
    Contract.find(filter).sort({ createdAt: -1 }).limit(50),
    Project.find(filter).sort({ createdAt: -1 }).limit(50),
    SupportTicket.find(filter).sort({ createdAt: -1 }).limit(50),
    Communication.find(filter).sort({ createdAt: -1 }).limit(100),
    CRMActivity.find(filter).populate("userId", "firstName lastName").sort({ createdAt: -1 }).limit(100),
  ]);
  return success(res, "Customer details", { customer, quotations, contracts, projects, tickets, communications, activities });
}

async function setDealStage(req, res) {
  const deal = await findOrg(Deal, req, req.params.id);
  const { stage, lostReason } = req.body;
  if (stage === "lost" && !lostReason?.trim()) throw new AppError(400, "A reason is required for lost deals", "LOST_REASON_REQUIRED");
  if (deal.stage === "won" || deal.stage === "lost") throw new AppError(409, "Closed deals cannot be moved to another stage", "DEAL_CLOSED");
  deal.stage = stage;
  deal.probability = stage === "won" ? 100 : stage === "lost" ? 0 : req.body.probability;
  if (stage === "lost") deal.lostReason = lostReason.trim();
  if (stage === "won") deal.wonAt = new Date();
  await deal.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: deal.customer, type: "status", summary: `Deal moved to ${stage}`, details: lostReason || "", resourceType: "deals", resourceId: deal._id });
  await invalidateDashboardCache(orgId(req));
  return success(res, "Opportunity stage updated", { item: deal });
}

async function createQuotation(req, res) {
  const customer = await findOrg(Customer, req, req.body.customer);
  const totals = calculateQuotation(req.body.items, req.body.discountPercent, req.body.taxPercent);
  const quotationNumber = `QT-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const currency = req.body.currency || await getDefaultCurrency(orgId(req));
  const quotation = await Quotation.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: customer._id,
    quotationNumber, title: req.body.title, currency,
    validUntil: req.body.validUntil || null, notes: req.body.notes || "",
    approvalStatus: req.user.role === "ADMIN" ? "approved" : "pending",
    approvedBy: req.user.role === "ADMIN" ? actorId(req) : null,
    approvedAt: req.user.role === "ADMIN" ? new Date() : null,
    ...totals,
    versionHistory: [],
  });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, type: "quotation", summary: `Quotation ${quotation.quotationNumber} created`, resourceType: "quotations", resourceId: quotation._id });
  return success(res, "Quotation created", { item: quotation }, 201);
}

async function updateQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  if (quotation.status !== "draft") throw new AppError(409, "Only draft quotations can be edited", "QUOTATION_NOT_EDITABLE");
  const next = calculateQuotation(req.body.items, req.body.discountPercent, req.body.taxPercent);
  quotation.versionHistory.push({ version: quotation.version, snapshot: quotation.toObject(), changedBy: actorId(req) });
  quotation.version += 1;
  quotation.items = next.items;
  quotation.subtotal = next.subtotal;
  quotation.discountPercent = next.discountPercent;
  quotation.taxPercent = next.taxPercent;
  quotation.total = next.total;
  quotation.amount = next.amount;
  if (req.body.title) quotation.title = req.body.title;
  if (req.body.notes !== undefined) quotation.notes = req.body.notes;
  quotation.approvalStatus = req.user.role === "ADMIN" ? "approved" : "pending";
  quotation.approvedBy = req.user.role === "ADMIN" ? actorId(req) : null;
  quotation.approvedAt = req.user.role === "ADMIN" ? new Date() : null;
  await quotation.save();
  return success(res, "Quotation updated", { item: quotation });
}

async function reviewQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  if (quotation.approvalStatus !== "pending") throw new AppError(409, "Quotation is not awaiting approval", "QUOTATION_NOT_PENDING");
  quotation.approvalStatus = req.body.decision;
  quotation.approvedBy = actorId(req);
  quotation.approvedAt = new Date();
  if (req.body.decision === "rejected") quotation.status = "rejected";
  await quotation.save();
  await createNotification({ organizationId: orgId(req), userId: quotation.createdBy, type: `quotation.${req.body.decision}`, title: `Quotation ${req.body.decision}`, message: `${quotation.quotationNumber} was ${req.body.decision}`, resourceType: "quotations", resourceId: quotation._id });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: quotation.customer, type: "quotation", summary: `Quotation ${quotation.quotationNumber} ${req.body.decision}`, resourceType: "quotations", resourceId: quotation._id });
  return success(res, `Quotation ${req.body.decision}`, { item: quotation });
}

function quotationPdf(quotation, customer) {
  return createPdfBuffer((doc) => {
    addBrandHeader(doc, "Quotation", quotation.quotationNumber);
    doc.fontSize(11).fillColor("#172b4d").text(`Customer: ${safeText(customer?.name)}`);
    doc.text(`Title: ${safeText(quotation.title)}`);
    doc.text(`Valid until: ${quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString() : "—"}`);
    doc.moveDown();
    quotation.items.forEach((item, index) => {
      doc.fontSize(10).fillColor("#334155").text(`${index + 1}. ${safeText(item.description)}  |  ${item.quantity} x ${item.unitPrice.toFixed(2)} = ${item.lineTotal.toFixed(2)}`);
    });
    doc.moveDown().fontSize(11).fillColor("#172b4d").text(`Subtotal: ${quotation.subtotal.toFixed(2)}`);
    doc.text(`Discount: ${quotation.discountPercent}%  |  Tax: ${quotation.taxPercent}%`);
    doc.fontSize(15).fillColor("#246be0").text(`Total: ${quotation.currency} ${quotation.total.toFixed(2)}`);
    if (quotation.notes) doc.moveDown().fontSize(10).fillColor("#64748b").text(safeText(quotation.notes));
  });
}

async function downloadQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  const customer = quotation.customer ? await Customer.findOne({ _id: quotation.customer, organizationId: orgId(req) }) : null;
  const pdf = await quotationPdf(quotation, customer);
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${quotation.quotationNumber}.pdf"` });
  return res.send(pdf);
}

async function emailQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  if (quotation.approvalStatus !== "approved") throw new AppError(409, "Quotation must be approved before emailing", "QUOTATION_NOT_APPROVED");
  const customer = await Customer.findOne({ _id: quotation.customer, organizationId: orgId(req) });
  const to = req.body.to || customer?.email;
  if (!to) throw new AppError(400, "Customer email address is required", "CUSTOMER_EMAIL_REQUIRED");
  const pdf = await quotationPdf(quotation, customer);
  const emailLog = await EmailLog.create({ organizationId: orgId(req), userId: actorId(req), recipient: to, subject: `Quotation ${quotation.quotationNumber}`, status: "pending", resourceType: "quotations", resourceId: quotation._id });
  try {
    const result = await emailService.sendCrmEmail(to, `Quotation ${quotation.quotationNumber}`, `Please find quotation ${quotation.quotationNumber} attached.`, [{ filename: `${quotation.quotationNumber}.pdf`, content: pdf }]);
    emailLog.status = "sent";
    emailLog.providerMessageId = result.messageId || "";
    emailLog.sentAt = new Date();
    await emailLog.save();
    quotation.status = "sent";
    await quotation.save();
    return success(res, "Quotation emailed", { emailLog });
  } catch (error) {
    emailLog.status = "failed";
    emailLog.error = String(error.message || "Email delivery failed").slice(0, 500);
    await emailLog.save();
    throw error;
  }
}

async function acceptQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  if (quotation.approvalStatus !== "approved" || quotation.status === "rejected") throw new AppError(409, "Only approved quotations can be accepted", "QUOTATION_NOT_APPROVED");
  if (quotation.status === "accepted") throw new AppError(409, "Quotation is already accepted", "QUOTATION_ALREADY_ACCEPTED");
  quotation.status = "accepted";
  quotation.acceptedAt = new Date();
  await quotation.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: quotation.customer, type: "quotation", summary: `Quotation ${quotation.quotationNumber} accepted`, resourceType: "quotations", resourceId: quotation._id });
  return success(res, "Quotation accepted", { item: quotation });
}

async function createContractFromQuotation(req, res) {
  const quotation = await findOrg(Quotation, req, req.params.id);
  if (quotation.status !== "accepted") throw new AppError(409, "Accept the quotation before creating a contract", "QUOTATION_NOT_ACCEPTED");
  const existing = await Contract.findOne({ organizationId: orgId(req), quotation: quotation._id });
  if (existing) throw new AppError(409, "A contract already exists for this quotation", "CONTRACT_ALREADY_EXISTS");
  const contractNumber = `CT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const contract = await Contract.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: quotation.customer,
    quotation: quotation._id, contractNumber, title: quotation.title,
    value: quotation.total, currency: quotation.currency, startDate: new Date(), status: "draft", notes: quotation.notes,
  });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: quotation.customer, type: "contract", summary: `Contract ${contract.contractNumber} created from quotation`, resourceType: "contracts", resourceId: contract._id });
  return success(res, "Contract created from accepted quotation", { item: contract }, 201);
}

async function listContractTemplates(req, res) {
  const items = await ContractTemplate.find({ organizationId: orgId(req), isActive: true }).sort({ name: 1 });
  return success(res, "Contract templates", { items });
}

async function createContractTemplate(req, res) {
  const item = await ContractTemplate.create({
    organizationId: orgId(req), createdBy: actorId(req), name: req.body.name.trim(), body: req.body.body,
  });
  return success(res, "Contract template created", { item }, 201);
}

async function updateContractTemplate(req, res) {
  const item = await ContractTemplate.findOneAndUpdate(
    { _id: req.params.id, organizationId: orgId(req) },
    { $set: { name: req.body.name.trim(), body: req.body.body, isActive: req.body.isActive } },
    { new: true, runValidators: true },
  );
  if (!item) throw new AppError(404, "Contract template not found", "CONTRACT_TEMPLATE_NOT_FOUND");
  return success(res, "Contract template updated", { item });
}

async function contractPdf(req, res) {
  const contract = await findOrg(Contract, req, req.params.id);
  const customer = contract.customer ? await Customer.findOne({ _id: contract.customer, organizationId: orgId(req) }) : null;
  const template = contract.template ? await ContractTemplate.findOne({ organizationId: orgId(req), name: contract.template, isActive: true }) : null;
  const body = template?.body || [
    "This agreement is between Ezitech and {{customer}}.",
    "Contract: {{contractNumber}}",
    "Title: {{title}}",
    "Value: {{value}}",
    "Start date: {{startDate}}",
    "Expiry date: {{endDate}}",
    "Notes: {{notes}}",
  ].join("\n\n");
  const fields = {
    customer: customer?.name || "Customer",
    contractNumber: contract.contractNumber,
    title: contract.title,
    value: `${contract.value} ${contract.currency || ""}`.trim(),
    startDate: contract.startDate ? new Date(contract.startDate).toLocaleDateString() : "",
    endDate: contract.endDate ? new Date(contract.endDate).toLocaleDateString() : "",
    notes: contract.notes || "",
  };
  const rendered = body.replace(/\{\{(\w+)\}\}/g, (_match, field) => safeText(fields[field] || ""));
  const pdf = await createPdfBuffer((doc) => {
    addBrandHeader(doc, "Contract", contract.contractNumber);
    doc.fontSize(11).fillColor("#334155").text(rendered, { lineGap: 6 });
  });
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${contract.contractNumber}.pdf"` });
  return res.send(pdf);
}

async function uploadContractDocument(req, res) {
  const contract = await findOrg(Contract, req, req.params.id);
  const document = await uploadDocument(req.file, `contracts/${contract._id}`);
  contract.documents.push({ ...document, signed: req.body.signed === "true", uploadedBy: actorId(req), uploadedAt: new Date() });
  await contract.save();
  return success(res, "Contract document uploaded", { document }, 201);
}

async function contractDocumentUrl(req, res) {
  const contract = await findOrg(Contract, req, req.params.id);
  const document = contract.documents.id(req.params.documentId);
  if (!document) throw new AppError(404, "Contract document not found", "DOCUMENT_NOT_FOUND");
  return success(res, "Protected document URL", { url: createSignedUrl(document.publicId, document.resourceType) });
}

async function renewContract(req, res) {
  const previous = await findOrg(Contract, req, req.params.id);
  const startDate = req.body.startDate ? new Date(req.body.startDate) : previous.endDate || new Date();
  const endDate = req.body.endDate ? new Date(req.body.endDate) : new Date(startDate);
  if (!req.body.endDate) endDate.setFullYear(endDate.getFullYear() + 1);
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate <= startDate) {
    throw new AppError(400, "Renewal end date must be after its start date", "INVALID_RENEWAL_DATES");
  }
  const contract = await Contract.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: previous.customer,
    title: req.body.title || previous.title,
    contractNumber: `CT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    value: req.body.value ?? previous.value, currency: previous.currency, startDate, endDate, status: "draft",
    renewedFrom: previous._id, template: previous.template, notes: req.body.notes || previous.notes,
  });
  return success(res, "Contract renewal created", { item: contract }, 201);
}

async function markDealWon(req, res) {
  const deal = await findOrg(Deal, req, req.params.id);
  if (deal.stage === "lost") throw new AppError(409, "Lost deals cannot be marked won", "DEAL_CLOSED");
  deal.stage = "won";
  deal.probability = 100;
  deal.wonAt = new Date();
  await deal.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: deal.customer, type: "status", summary: `Deal ${deal.title} marked won`, resourceType: "deals", resourceId: deal._id });
  await invalidateDashboardCache(orgId(req));
  return success(res, "Deal marked won", { item: deal });
}

async function handoverProject(req, res) {
  const deal = await findOrg(Deal, req, req.params.id);
  if (deal.stage !== "won") throw new AppError(409, "Only won deals can be handed over to projects", "DEAL_NOT_WON");
  const existing = await Project.findOne({ organizationId: orgId(req), deal: deal._id });
  if (existing) throw new AppError(409, "Project already exists for this deal", "PROJECT_ALREADY_EXISTS");
  const manager = await requireOrgUser(req, req.body.projectManager, ["ADMIN", "PROJECT_MANAGER"]);
  const team = [];
  for (const id of req.body.teamMembers || []) {
    const user = await requireOrgUser(req, id);
    team.push(user._id);
  }
  const customer = await findOrg(Customer, req, deal.customer);
  const project = await Project.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: customer._id,
    deal: deal._id, name: req.body.name || deal.title,
    code: req.body.code || `PR-${Date.now()}`, budget: deal.value, currency: currencyOrDefault(deal.currency, await getDefaultCurrency(orgId(req))),
    projectManager: manager._id, teamMembers: team, status: "planned",
    documents: customer.documents.map((document) => ({
      name: document.name, url: document.url, publicId: document.publicId, resourceType: document.resourceType,
    })),
  });
  deal.project = project._id;
  await deal.save();
  await notifyAssigned({ organizationId: orgId(req), userId: manager._id, type: "project.assigned", title: "Project assigned", message: `${project.name} was assigned to you`, resourceType: "projects", resourceId: project._id });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, type: "project", summary: `Project ${project.name} handed over`, resourceType: "projects", resourceId: project._id });
  return success(res, "Won deal handed over to project", { item: project }, 201);
}

async function projectMilestones(req, res) {
  const project = await findOrg(Project, req, req.params.id);
  project.milestones.push({ title: req.body.title.trim(), description: req.body.description || "", dueDate: req.body.dueDate || null, status: "pending" });
  await project.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: project.customer, type: "project", summary: `Milestone added to ${project.name}`, resourceType: "projects", resourceId: project._id });
  return success(res, "Project milestone created", { item: project });
}

async function updateMilestone(req, res) {
  const project = await findOrg(Project, req, req.params.id);
  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError(404, "Milestone not found", "MILESTONE_NOT_FOUND");
  if (req.body.status) milestone.status = req.body.status;
  if (req.body.status === "completed") milestone.completedAt = new Date();
  else if (req.body.status === "in_progress" || req.body.status === "pending") milestone.completedAt = null;
  if (req.body.title) milestone.title = req.body.title.trim();
  if (req.body.dueDate !== undefined) milestone.dueDate = req.body.dueDate || null;
  const completed = project.milestones.filter((item) => item.status === "completed").length;
  project.progress = project.milestones.length ? Math.round((completed / project.milestones.length) * 100) : 0;
  await project.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: project.customer, type: "project", summary: `Milestone ${milestone.title} marked ${milestone.status}`, resourceType: "projects", resourceId: project._id });
  return success(res, "Milestone updated", { item: project });
}

async function addTicketComment(req, res) {
  const ticket = await findOrg(SupportTicket, req, req.params.id);
  ticket.comments.push({ userId: actorId(req), message: req.body.message.trim(), internal: Boolean(req.body.internal) });
  ticket.history.push({ action: "commented", note: req.body.message.trim(), userId: actorId(req) });
  await ticket.save();
  return success(res, "Ticket comment added", { item: ticket });
}

async function updateTicketResolution(req, res) {
  const ticket = await findOrg(SupportTicket, req, req.params.id);
  if (req.body.status === "resolved" && !req.body.resolutionNote?.trim()) throw new AppError(400, "Resolution notes are required", "RESOLUTION_NOTE_REQUIRED");
  ticket.status = req.body.status;
  if (req.body.status === "resolved") {
    ticket.resolutionNotes = req.body.resolutionNote.trim();
    ticket.resolvedAt = new Date();
    ticket.resolutionHistory.push({ note: ticket.resolutionNotes, resolvedBy: actorId(req), resolvedAt: ticket.resolvedAt });
  }
  ticket.history.push({ action: `status_${req.body.status}`, note: req.body.resolutionNote || "", userId: actorId(req) });
  await ticket.save();
  return success(res, "Ticket updated", { item: ticket });
}

async function recordPayment(req, res) {
  const customer = await findOrg(Customer, req, req.body.customer);
  if (req.body.deal) await findOrg(Deal, req, req.body.deal);
  const currency = req.body.currency || await getDefaultCurrency(orgId(req));
  const payment = await Payment.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: customer._id,
    deal: req.body.deal || null, amount: req.body.amount, currency,
    paymentDate: req.body.paidAt || new Date(), method: req.body.method, reference: req.body.reference || "",
    notes: req.body.notes || "",
  });
  customer.purchaseHistory.push({ payment: payment._id, amount: payment.amount, currency: payment.currency, purchasedAt: payment.paymentDate, description: payment.notes });
  await customer.save();
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer._id, type: "payment", summary: `Payment recorded: ${payment.currency} ${payment.amount}`, resourceType: "payments", resourceId: payment._id });
  await invalidateDashboardCache(orgId(req));
  return success(res, "Payment recorded", { item: payment }, 201);
}

async function createCommunication(req, res) {
  if (req.user.role === "SUPPORT_AGENT" && req.body.lead) {
    throw new AppError(403, "Support agents cannot create lead communications", "FORBIDDEN");
  }
  const customer = req.body.customer ? await findOrg(Customer, req, req.body.customer) : null;
  if (customer) await ensureRelevantCustomer(req, customer._id);
  const lead = req.body.lead ? await findOrg(Lead, req, req.body.lead) : null;
  const recipientEmail = req.body.recipient || customer?.email || lead?.email || "";
  if (req.body.scheduledAt && req.body.type !== "meeting") {
    throw new AppError(400, "Only meetings can be scheduled in the communication center", "SCHEDULED_COMMUNICATION_TYPE_INVALID");
  }
  if (req.body.type === "email" && !req.body.scheduledAt && !req.body.internal && !recipientEmail) {
    throw new AppError(400, "Email recipient is required", "EMAIL_RECIPIENT_REQUIRED");
  }
  if (req.body.scheduledAt && new Date(req.body.scheduledAt) <= new Date()) {
    throw new AppError(400, "Scheduled time must be in the future", "INVALID_SCHEDULED_TIME");
  }
  const communication = await Communication.create({
    organizationId: orgId(req), createdBy: actorId(req), customer: customer?._id || null, lead: lead?._id || null,
    subject: req.body.subject, message: req.body.message, type: req.body.type,
    recipientEmail,
    scheduledAt: req.body.scheduledAt || null, status: req.body.scheduledAt ? "scheduled" : "completed",
    internal: req.body.internal === true,
  });
  await recordActivity({ organizationId: orgId(req), userId: actorId(req), customer: customer?._id, lead: lead?._id, type: req.body.type, summary: req.body.subject, details: req.body.message, resourceType: "communications", resourceId: communication._id });
  if (req.body.type === "email" && !req.body.scheduledAt && !req.body.internal) {
    const log = await EmailLog.create({ organizationId: orgId(req), userId: actorId(req), recipient: communication.recipientEmail, subject: communication.subject, status: "pending", resourceType: "communications", resourceId: communication._id });
    try {
      const sent = await emailService.sendCrmEmail(communication.recipientEmail, communication.subject, communication.message);
      log.status = "sent";
      log.providerMessageId = sent.messageId || "";
      log.sentAt = new Date();
      communication.emailStatus = "sent";
      communication.sentAt = log.sentAt;
    } catch (error) {
      log.status = "failed";
      log.error = String(error.message || "Email delivery failed").slice(0, 500);
      communication.emailStatus = "failed";
      await log.save();
      await communication.save();
      throw error;
    }
    await Promise.all([log.save(), communication.save()]);
  }
  return success(res, "Communication saved", { item: communication }, 201);
}

async function notifications(req, res) {
  const parsed = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    readStatus: z.enum(["all", "read", "unread"]).default("all"),
  }).strict().safeParse(req.query);
  if (!parsed.success) throw new AppError(400, "Invalid notification filters", "INVALID_NOTIFICATION_FILTER");
  const { page, limit, readStatus } = parsed.data;
  const filter = { organizationId: orgId(req), userId: actorId(req) };
  if (readStatus === "read") filter.readAt = { $ne: null };
  if (readStatus === "unread") filter.readAt = null;
  const unreadFilter = { organizationId: orgId(req), userId: actorId(req), readAt: null };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments(unreadFilter),
  ]);
  return success(res, "Notifications", { items, total, unreadCount, page, limit, pages: Math.ceil(total / limit) });
}

async function markNotificationRead(req, res) {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, organizationId: orgId(req), userId: actorId(req) },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!item) throw new AppError(404, "Notification not found", "NOTIFICATION_NOT_FOUND");
  return success(res, "Notification marked as read", { item });
}

async function markAllNotificationsRead(req, res) {
  const result = await Notification.updateMany(
    { organizationId: orgId(req), userId: actorId(req), readAt: null },
    { $set: { readAt: new Date() } },
  );
  return success(res, "All notifications marked as read", { updatedCount: result.modifiedCount });
}

async function report(req, res) {
  const { type, format } = req.params;
  const managerReports = new Set(["sales", "leads", "revenue", "customers", "team"]);
  if (req.user.role === "SALES_MANAGER" && !managerReports.has(type)) {
    throw new AppError(403, "This role cannot access the selected report", "FORBIDDEN");
  }
  const start = req.query.startDate ? new Date(req.query.startDate) : new Date(0);
  const end = req.query.endDate ? new Date(req.query.endDate) : new Date();
  if (req.query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)) end.setUTCHours(23, 59, 59, 999);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) throw new AppError(400, "Select a valid report date range", "INVALID_DATE_RANGE");
  const dateFilter = { organizationId: orgId(req), archivedAt: null, createdAt: { $gte: start, $lte: end } };
  const fallbackCurrency = await getDefaultCurrency(orgId(req));
  const monetaryReports = new Set(["sales", "leads", "revenue", "contracts", "team"]);
  const sources = {
    leads: [Lead, "Lead"], customers: [Customer, "Customer"], sales: [Deal, "Deal"],
    revenue: [Payment, "Payment"], contracts: [Contract, "Contract"],
    tickets: [SupportTicket, "Support Ticket"], team: [Deal, "Deal"],
  };
  const [Model] = sources[type] || [];
  if (!Model) throw new AppError(404, "Report type not found", "REPORT_NOT_FOUND");
  const reportTitle = {
    sales: "Sales",
    leads: "Leads",
    revenue: "Revenue",
    contracts: "Contracts",
    customers: "Customers",
    tickets: "Support Tickets",
    team: "Team Performance",
  }[type];
  let rows;
  if (type === "team") {
    const performance = await Deal.aggregate([
      { $match: { organizationId: new mongoose.Types.ObjectId(orgId(req)), archivedAt: null, createdAt: { $gte: start, $lte: end } } },
      { $group: { _id: { owner: "$assignedTo", currency: { $ifNull: ["$currency", fallbackCurrency] } }, deals: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } }, wonValue: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, "$value", 0] } } } },
      { $sort: { won: -1, deals: -1 } },
    ]);
    const members = await User.find({ _id: { $in: performance.map((item) => item._id.owner).filter(Boolean) }, organizationId: orgId(req) }).select("firstName lastName").lean();
    const memberNames = new Map(members.map((member) => [String(member._id), `${member.firstName} ${member.lastName}`]));
    rows = performance.map((item) => ({
      id: `${item._id.owner ? String(item._id.owner) : "unassigned"}-${item._id.currency}`,
      name: item._id.owner ? memberNames.get(String(item._id.owner)) || "Employee" : "Unassigned",
      status: `${item.won} won / ${item.deals} total`,
      amount: item.wonValue,
      currency: item._id.currency,
      createdAt: null,
    }));
  } else {
    const records = await Model.find(dateFilter).limit(10000).lean();
    rows = records.map((record) => ({
      id: String(record._id),
      name: record.name || record.title || record.subject || record.contractNumber || record.quotationNumber || (type === "revenue" ? "Payment" : "Record"),
      status: record.status || record.stage || "",
      amount: record.amount ?? record.value ?? record.total ?? "",
      currency: monetaryReports.has(type) ? currencyOrDefault(record.currency, fallbackCurrency) : "",
      createdAt: record.createdAt,
    }));
  }
  const totalsByCurrency = [...rows.reduce((totals, row) => {
    const amount = Number(row.amount);
    if (row.currency && Number.isFinite(amount)) totals.set(row.currency, (totals.get(row.currency) || 0) + amount);
    return totals;
  }, new Map())].map(([currency, amount]) => ({ currency, amount }));
  const baseName = `${type}-report-${start.toISOString().slice(0, 10)}-${end.toISOString().slice(0, 10)}`;
  if (format === "json") return success(res, `${reportTitle} report`, { items: rows, total: rows.length, totalsByCurrency, dateRange: { start, end } });
  if (format === "csv") {
    const csvRows = [
      [`${reportTitle} report`],
      ["id", "name", "status", "amount", "currency", "createdAt"],
      ...rows.map((row) => [row.id, row.name, row.status, row.amount, row.currency, row.createdAt?.toISOString?.() || ""]),
    ];
    if (totalsByCurrency.length) {
      csvRows.push([], ["Totals by currency"], ...totalsByCurrency.map((item) => ["TOTAL", "", "", item.amount, item.currency, ""]));
    }
    const csv = csvRows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${baseName}.csv"` });
    return res.send(csv);
  }
  if (format === "xlsx") {
    const ExcelJS = require("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(reportTitle);
    sheet.columns = [{ width: 28 }, { width: 32 }, { width: 22 }, { width: 18 }, { width: 12 }, { width: 24 }];
    sheet.addRow([`${reportTitle} report`]);
    sheet.mergeCells(1, 1, 1, 6);
    sheet.addRow(["ID", "Name", "Status", "Amount", "Currency", "Created At"]);
    rows.forEach((row) => sheet.addRow([row.id, row.name, row.status, row.amount, row.currency, row.createdAt || ""]));
    if (totalsByCurrency.length) {
      sheet.addRow([]);
      sheet.addRow(["Totals by currency"]);
      totalsByCurrency.forEach((item) => sheet.addRow(["TOTAL", "", "", item.amount, item.currency, ""]));
    }
    const buffer = await workbook.xlsx.writeBuffer();
    res.set({ "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${baseName}.xlsx"` });
    return res.send(Buffer.from(buffer));
  }
  if (format === "pdf") {
    const pdf = await createPdfBuffer((doc) => {
      addBrandHeader(doc, `${reportTitle} report`, `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`);
      doc.fontSize(9).fillColor("#334155").text(`${rows.length} records`);
      rows.forEach((row) => doc.moveDown(0.5).text(`${safeText(row.name)} | ${safeText(row.status)} | ${safeText(row.amount)} ${safeText(row.currency)} | ${row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "—"}`));
      if (totalsByCurrency.length) {
        doc.moveDown().fontSize(10).fillColor("#172b4d").text("Totals by currency");
        totalsByCurrency.forEach((item) => doc.moveDown(0.35).fontSize(9).fillColor("#334155").text(`${item.currency}: ${item.amount}`));
      }
    });
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${baseName}.pdf"` });
    return res.send(pdf);
  }
  throw new AppError(400, "Unsupported report format", "REPORT_FORMAT_NOT_SUPPORTED");
}

module.exports = {
  assignLead, assignTicket, listAssignableEmployees, qualifyLead, scheduleFollowUp, convertLead, updateContacts, uploadCustomerDocument, timeline,
  customerRelated,
  setDealStage, createQuotation, updateQuotation, reviewQuotation, downloadQuotation, emailQuotation, acceptQuotation,
  createContractFromQuotation, markDealWon, handoverProject, projectMilestones, updateMilestone,
  addTicketComment, updateTicketResolution, recordPayment, createCommunication, notifications,
  markNotificationRead, markAllNotificationsRead, report, listContractTemplates, createContractTemplate,
  updateContractTemplate, contractPdf, uploadContractDocument, renewContract,
  customerDocumentUrl, contractDocumentUrl,
};
