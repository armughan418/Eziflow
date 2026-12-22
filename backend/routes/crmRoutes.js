const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/crmController");
const asyncHandler = require("../utils/asyncHandler");
const { authenticateUser } = require("../middleware/authenticateUser");
const { checkAnyPermission, validateOrganization } = require("../middleware/authorize");
const { validateBody, validateParams } = require("../middleware/validate");
const workflow = require("../controllers/crmWorkflowController");
const multer = require("multer");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const strict = { strict: true };
const objectId = z.string().regex(/^[a-f\d]{24}$/i).optional();
const currencyCode = z.string().regex(/^[A-Z]{3}$/);

const bodySchemas = {
  leads: z.object({
    name: z.string().trim().min(1).max(120),
    company: z.string().trim().max(120).optional(),
    email: z.union([z.string().email(), z.literal("")]).optional(),
    phone: z.string().trim().max(40).optional(),
    source: z.enum(["website", "referral", "campaign", "social", "manual", "other"]).optional(),
    status: z.enum(["new", "contacted", "qualified", "proposal", "converted", "lost"]).optional(),
    value: z.coerce.number().min(0).optional(),
    currency: currencyCode.optional(),
    notes: z.string().max(3000).optional(),
    followUpAt: z.union([z.string().datetime(), z.literal("")]).optional(),
    assignedTo: objectId,
  }, strict),
  customers: z.object({
    name: z.string().trim().min(1).max(120),
    company: z.string().trim().max(120).optional(),
    email: z.union([z.string().email(), z.literal("")]).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    type: z.enum(["lead", "prospect", "customer", "partner"]).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    notes: z.string().max(3000).optional(),
    assignedTo: objectId,
  }, strict),
  deals: z.object({
    title: z.string().trim().min(1).max(160),
    value: z.coerce.number().min(0),
    currency: currencyCode.optional(),
    probability: z.coerce.number().min(0).max(100).optional(),
    stage: z.enum(["prospecting", "qualification", "proposal", "negotiation", "won", "lost"]).optional(),
    expectedCloseDate: z.union([z.string().datetime(), z.literal("")]).optional(),
    notes: z.string().max(3000).optional(),
    customer: objectId,
    assignedTo: objectId,
  }, strict),
  quotations: z.object({
    quotationNumber: z.string().trim().min(1).max(40),
    title: z.string().trim().min(1).max(160),
    amount: z.coerce.number().min(0),
    currency: z.string().trim().min(1).max(8).optional(),
    validUntil: z.union([z.string().datetime(), z.literal("")]).optional(),
    status: z.enum(["draft", "sent", "accepted", "rejected", "expired"]).optional(),
    notes: z.string().max(3000).optional(),
    customer: objectId,
  }, strict),
  contracts: z.object({
    contractNumber: z.string().trim().min(1).max(40),
    title: z.string().trim().min(1).max(160),
    value: z.coerce.number().min(0),
    currency: currencyCode.optional(),
    startDate: z.union([z.string().datetime(), z.literal("")]).optional(),
    endDate: z.union([z.string().datetime(), z.literal("")]).optional(),
    status: z.enum(["draft", "active", "completed", "terminated", "expired"]).optional(),
    notes: z.string().max(3000).optional(),
    customer: objectId,
    template: z.string().trim().max(120).optional(),
  }, strict),
  projects: z.object({
    name: z.string().trim().min(1).max(160),
    code: z.string().trim().min(1).max(40),
    budget: z.coerce.number().min(0).optional(),
    currency: currencyCode.optional(),
    progress: z.coerce.number().min(0).max(100).optional(),
    startDate: z.union([z.string().datetime(), z.literal("")]).optional(),
    endDate: z.union([z.string().datetime(), z.literal("")]).optional(),
    status: z.enum(["planned", "active", "on_hold", "completed", "cancelled"]).optional(),
    description: z.string().max(3000).optional(),
    customer: objectId,
    projectManager: objectId,
    teamMembers: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(50).optional(),
  }, strict),
  tickets: z.object({
    subject: z.string().trim().min(1).max(160),
    description: z.string().trim().min(1).max(5000),
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
    status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
    category: z.enum(["technical", "billing", "account", "product", "other"]).optional(),
    customer: objectId,
    assignedTo: objectId,
  }, strict),
  communications: z.object({
    subject: z.string().trim().min(1).max(160),
    message: z.string().trim().min(1).max(5000),
    type: z.enum(["email", "call", "meeting", "note"]).optional(),
    scheduledAt: z.union([z.string().datetime(), z.literal("")]).optional(),
    status: z.enum(["draft", "scheduled", "completed", "cancelled"]).optional(),
    customer: objectId,
    lead: objectId,
  }, strict),
};

function bodyForResource(req, res, next) {
  const schema = bodySchemas[req.params.resource];
  if (!schema) return next(new (require("../utils/appError"))(404, "CRM module not found", "CRM_MODULE_NOT_FOUND"));
  const validationSchema = req.method === "PATCH" ? schema.partial() : schema;
  return validateBody(validationSchema)(req, res, next);
}

const resourcePermissions = {
  leads: ["leads:read", "leads:manage", "leads:assigned:manage"],
  customers: ["customers:read", "customers:manage", "customers:assigned:manage", "customers:relevant:read"],
  deals: ["opportunities:manage", "opportunities:assigned:manage", "sales-reports:read"],
  quotations: ["quotations:approve", "quotations:create", "sales-reports:read"],
  contracts: ["crm:*"],
  projects: ["projects:assigned:manage", "project-team:manage", "milestones:manage"],
  tickets: ["tickets:assigned:manage", "tickets:resolve"],
  communications: ["crm:*", "communications:manage", "customers:relevant:read", "tickets:assigned:manage"],
};

const writePermissions = {
  leads: ["leads:manage", "leads:assigned:manage"],
  customers: ["customers:manage", "customers:assigned:manage"],
  deals: ["opportunities:manage", "opportunities:assigned:manage"],
  quotations: ["quotations:approve", "quotations:create"],
  contracts: ["crm:*"],
  projects: ["projects:assigned:manage", "project-team:manage", "milestones:manage"],
  tickets: ["tickets:assigned:manage"],
  communications: ["crm:*"],
};

function resourcePermission(req, res, next) {
  const permissions = ["GET", "HEAD"].includes(req.method)
    ? resourcePermissions[req.params.resource] || ["crm:*"]
    : req.method === "DELETE"
      ? ["crm:*", ...(writePermissions[req.params.resource] || []).filter((permission) => permission.endsWith(":manage"))]
      : writePermissions[req.params.resource] || ["crm:*"];
  return checkAnyPermission(...permissions)(req, res, next);
}

router.use(authenticateUser, validateOrganization);

const idParams = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }, strict);
const workflowSchemas = {
  assignLead: z.object({ assignedTo: z.string().regex(/^[a-f\d]{24}$/i), note: z.string().max(1000).optional() }, strict),
  qualifyLead: z.object({ qualified: z.boolean(), note: z.string().max(1000).optional() }, strict),
  followUp: z.object({ followUpAt: z.string().datetime(), note: z.string().max(1000).optional() }, strict),
  contacts: z.object({ contacts: z.array(z.object({
    name: z.string().trim().min(1).max(120), title: z.string().max(100).optional(),
    email: z.union([z.string().email(), z.literal("")]).optional(), phone: z.string().max(40).optional(),
    isPrimary: z.boolean().optional(),
  }, strict)).max(50) }, strict),
  dealStage: z.object({ stage: z.enum(["prospecting", "qualification", "proposal", "negotiation", "won", "lost"]), probability: z.number().min(0).max(100).optional(), lostReason: z.string().max(1000).optional() }, strict),
  quotation: z.object({
    customer: z.string().regex(/^[a-f\d]{24}$/i), title: z.string().trim().min(1).max(160),
    items: z.array(z.object({ description: z.string().trim().min(1).max(300), quantity: z.coerce.number().positive(), unitPrice: z.coerce.number().min(0) }, strict)).min(1).max(100),
    discountPercent: z.coerce.number().min(0).max(100).optional(), taxPercent: z.coerce.number().min(0).max(100).optional(),
    currency: currencyCode.optional(), validUntil: z.string().datetime().optional(), notes: z.string().max(3000).optional(),
  }, strict),
  quotationUpdate: z.object({
    title: z.string().trim().min(1).max(160).optional(),
    items: z.array(z.object({ description: z.string().trim().min(1).max(300), quantity: z.coerce.number().positive(), unitPrice: z.coerce.number().min(0) }, strict)).min(1).max(100),
    discountPercent: z.coerce.number().min(0).max(100).optional(), taxPercent: z.coerce.number().min(0).max(100).optional(),
    notes: z.string().max(3000).optional(),
  }, strict),
  review: z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().max(1000).optional() }, strict),
  email: z.object({ to: z.string().email().optional() }, strict),
  handover: z.object({
    projectManager: z.string().regex(/^[a-f\d]{24}$/i),
    teamMembers: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(50).optional(),
    name: z.string().trim().min(1).max(160).optional(), code: z.string().trim().min(1).max(40).optional(),
  }, strict),
  milestone: z.object({ title: z.string().trim().min(1).max(160), description: z.string().max(1000).optional(), dueDate: z.string().datetime().optional() }, strict),
  milestoneUpdate: z.object({ title: z.string().trim().min(1).max(160).optional(), status: z.enum(["pending", "in_progress", "completed"]).optional(), dueDate: z.union([z.string().datetime(), z.literal("")]).optional() }, strict),
  ticketComment: z.object({ message: z.string().trim().min(1).max(2000), internal: z.boolean().optional() }, strict),
  ticketUpdate: z.object({ status: z.enum(["open", "pending", "resolved", "closed"]), resolutionNote: z.string().max(3000).optional() }, strict),
  payment: z.object({
    customer: z.string().regex(/^[a-f\d]{24}$/i), deal: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    amount: z.coerce.number().positive(), currency: currencyCode.optional(),
    paidAt: z.string().datetime().optional(), method: z.enum(["cash", "bank_transfer", "card", "check", "other"]).optional(),
    reference: z.string().max(120).optional(), notes: z.string().max(1000).optional(),
  }, strict),
  communication: z.object({
    subject: z.string().trim().min(1).max(160), message: z.string().trim().min(1).max(5000),
    type: z.enum(["email", "call", "meeting", "note"]), customer: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    lead: z.string().regex(/^[a-f\d]{24}$/i).optional(), recipient: z.string().email().optional(),
    scheduledAt: z.string().datetime().optional(), internal: z.boolean().optional(),
  }, strict),
  contractTemplate: z.object({ name: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(12000) }, strict),
  contractTemplateUpdate: z.object({ name: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(12000), isActive: z.boolean() }, strict),
  contractRenewal: z.object({
    title: z.string().trim().min(1).max(160).optional(), value: z.coerce.number().min(0).optional(),
    startDate: z.string().datetime().optional(), endDate: z.string().datetime().optional(), notes: z.string().max(3000).optional(),
  }, strict),
};
const validateWorkflowBody = (key) => validateBody(workflowSchemas[key]);
const allow = (...permissions) => checkAnyPermission(...permissions);

router.get("/search",
  allow(
    "leads:read", "leads:assigned:manage",
    "customers:read", "customers:assigned:manage", "customers:relevant:read",
    "opportunities:manage", "opportunities:assigned:manage", "sales-reports:read",
    "quotations:approve", "quotations:create", "projects:assigned:manage",
    "tickets:assigned:manage", "tickets:resolve", "communications:manage",
  ),
  asyncHandler(controller.globalSearch),
);
router.post("/leads/:id/assign", validateParams(idParams), allow("leads:manage", "leads:assigned:manage"), validateWorkflowBody("assignLead"), asyncHandler(workflow.assignLead));
router.get("/employees/assignable", allow("crm:*", "leads:manage", "tickets:assigned:manage", "project-team:manage"), asyncHandler(workflow.listAssignableEmployees));
router.post("/tickets/:id/assign", validateParams(idParams), allow("crm:*", "tickets:assigned:manage"), validateWorkflowBody("assignLead"), asyncHandler(workflow.assignTicket));
router.post("/leads/:id/qualification", validateParams(idParams), allow("leads:manage", "leads:assigned:manage"), validateWorkflowBody("qualifyLead"), asyncHandler(workflow.qualifyLead));
router.post("/leads/:id/follow-up", validateParams(idParams), allow("followups:manage", "leads:manage"), validateWorkflowBody("followUp"), asyncHandler(workflow.scheduleFollowUp));
router.post("/leads/:id/convert", validateParams(idParams), allow("leads:manage"), asyncHandler(workflow.convertLead));
router.put("/customers/:id/contacts", validateParams(idParams), allow("customers:manage", "customers:assigned:manage"), validateWorkflowBody("contacts"), asyncHandler(workflow.updateContacts));
router.post("/customers/:id/documents", validateParams(idParams), allow("customers:manage", "customers:assigned:manage"), upload.single("document"), asyncHandler(workflow.uploadCustomerDocument));
router.get("/customers/:id/documents/:documentId", validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i), documentId: z.string().regex(/^[a-f\d]{24}$/i) }, strict)), allow("crm:*", "customers:read", "customers:assigned:manage", "customers:relevant:read"), asyncHandler(workflow.customerDocumentUrl));
router.get("/customers/:id/related", validateParams(idParams), allow("crm:*", "customers:read", "customers:manage", "customers:assigned:manage", "customers:relevant:read"), asyncHandler(workflow.customerRelated));
router.get("/:resource/:id/timeline", validateParams(z.object({ resource: z.enum(["customers", "leads"]), id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)), allow("crm:*", "customers:read", "customers:assigned:manage", "leads:read", "leads:assigned:manage"), asyncHandler(workflow.timeline));
router.patch("/deals/:id/stage", validateParams(idParams), allow("opportunities:manage", "opportunities:assigned:manage"), validateWorkflowBody("dealStage"), asyncHandler(workflow.setDealStage));
router.post("/quotations/workflow", allow("quotations:create", "quotations:approve"), validateWorkflowBody("quotation"), asyncHandler(workflow.createQuotation));
router.patch("/quotations/:id/workflow", validateParams(idParams), allow("quotations:create", "quotations:approve"), validateWorkflowBody("quotationUpdate"), asyncHandler(workflow.updateQuotation));
router.post("/quotations/:id/review", validateParams(idParams), allow("quotations:approve"), validateWorkflowBody("review"), asyncHandler(workflow.reviewQuotation));
router.get("/quotations/:id/pdf", validateParams(idParams), allow("crm:*", "quotations:create", "quotations:approve", "sales-reports:read"), asyncHandler(workflow.downloadQuotation));
router.post("/quotations/:id/email", validateParams(idParams), allow("crm:*", "quotations:create", "quotations:approve"), validateWorkflowBody("email"), asyncHandler(workflow.emailQuotation));
router.post("/quotations/:id/accept", validateParams(idParams), allow("crm:*", "quotations:approve"), asyncHandler(workflow.acceptQuotation));
router.post("/quotations/:id/contract", validateParams(idParams), allow("crm:*", "quotations:approve"), asyncHandler(workflow.createContractFromQuotation));
router.get("/contracts/templates", allow("crm:*"), asyncHandler(workflow.listContractTemplates));
router.post("/contracts/templates", allow("crm:*"), validateWorkflowBody("contractTemplate"), asyncHandler(workflow.createContractTemplate));
router.patch("/contracts/templates/:id", validateParams(idParams), allow("crm:*"), validateWorkflowBody("contractTemplateUpdate"), asyncHandler(workflow.updateContractTemplate));
router.get("/contracts/:id/pdf", validateParams(idParams), allow("crm:*", "reports:read"), asyncHandler(workflow.contractPdf));
router.post("/contracts/:id/documents", validateParams(idParams), allow("crm:*"), upload.single("document"), asyncHandler(workflow.uploadContractDocument));
router.get("/contracts/:id/documents/:documentId", validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i), documentId: z.string().regex(/^[a-f\d]{24}$/i) }, strict)), allow("crm:*"), asyncHandler(workflow.contractDocumentUrl));
router.post("/contracts/:id/renew", validateParams(idParams), allow("crm:*"), validateWorkflowBody("contractRenewal"), asyncHandler(workflow.renewContract));
router.post("/deals/:id/won", validateParams(idParams), allow("opportunities:manage", "opportunities:assigned:manage"), asyncHandler(workflow.markDealWon));
router.post("/deals/:id/project-handover", validateParams(idParams), allow("crm:*", "opportunities:manage"), validateWorkflowBody("handover"), asyncHandler(workflow.handoverProject));
router.post("/projects/:id/milestones", validateParams(idParams), allow("crm:*", "projects:assigned:manage", "milestones:manage"), validateWorkflowBody("milestone"), asyncHandler(workflow.projectMilestones));
router.patch("/projects/:id/milestones/:milestoneId", validateParams(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i), milestoneId: z.string().regex(/^[a-f\d]{24}$/i) }, strict)), allow("crm:*", "projects:assigned:manage", "milestones:manage"), validateWorkflowBody("milestoneUpdate"), asyncHandler(workflow.updateMilestone));
router.post("/tickets/:id/comments", validateParams(idParams), allow("crm:*", "tickets:assigned:manage"), validateWorkflowBody("ticketComment"), asyncHandler(workflow.addTicketComment));
router.patch("/tickets/:id/resolution", validateParams(idParams), allow("crm:*", "tickets:assigned:manage", "tickets:resolve"), validateWorkflowBody("ticketUpdate"), asyncHandler(workflow.updateTicketResolution));
router.post("/payments", allow("crm:*", "opportunities:manage"), validateWorkflowBody("payment"), asyncHandler(workflow.recordPayment));
router.post("/communications/workflow", allow("crm:*", "communications:manage", "customers:relevant:read", "followups:manage"), validateWorkflowBody("communication"), asyncHandler(workflow.createCommunication));
router.get("/notifications", asyncHandler(workflow.notifications));
router.patch("/notifications/read-all", asyncHandler(workflow.markAllNotificationsRead));
router.patch("/notifications/:id/read", validateParams(idParams), asyncHandler(workflow.markNotificationRead));
router.get("/reports/:type/:format", validateParams(z.object({
  type: z.enum(["sales", "leads", "revenue", "contracts", "customers", "tickets", "team"]),
  format: z.enum(["json", "csv", "xlsx", "pdf"]),
}, strict)), allow("crm:*", "sales-reports:read", "reports:read"), asyncHandler(workflow.report));
router.get(
  "/dashboard/summary",
  checkAnyPermission("crm:*", "sales-reports:read", "leads:read", "leads:assigned:manage", "customers:assigned:manage", "opportunities:assigned:manage", "projects:assigned:manage", "tickets:assigned:manage", "tickets:resolve"),
  asyncHandler(controller.summary),
);
router.get(
  "/dashboard/analytics",
  checkAnyPermission("crm:*", "sales-reports:read", "leads:read", "leads:assigned:manage", "customers:assigned:manage", "opportunities:assigned:manage", "projects:assigned:manage", "tickets:assigned:manage", "tickets:resolve"),
  asyncHandler(controller.analytics),
);
router.get("/:resource",
  validateParams(z.object({ resource: z.enum(Object.keys(bodySchemas)) }, strict)),
  (req, res, next) => resourcePermission(req, res, next),
  asyncHandler(controller.list),
);
router.post("/:resource",
  validateParams(z.object({ resource: z.enum(Object.keys(bodySchemas)) }, strict)),
  (req, res, next) => resourcePermission(req, res, next),
  bodyForResource,
  asyncHandler(controller.create),
);
router.get("/:resource/:id",
  validateParams(z.object({ resource: z.enum(Object.keys(bodySchemas)), id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  (req, res, next) => resourcePermission(req, res, next),
  asyncHandler(controller.get),
);
router.patch("/:resource/:id",
  validateParams(z.object({ resource: z.enum(Object.keys(bodySchemas)), id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  (req, res, next) => resourcePermission(req, res, next),
  bodyForResource,
  asyncHandler(controller.update),
);
router.delete("/:resource/:id",
  validateParams(z.object({ resource: z.enum(Object.keys(bodySchemas)), id: z.string().regex(/^[a-f\d]{24}$/i) }, strict)),
  (req, res, next) => resourcePermission(req, res, next),
  asyncHandler(controller.remove),
);

module.exports = router;
