const mongoose = require("mongoose");
const env = require("../config/env");
const connectDB = require("../config/db");
const User = require("../models/User");
const Lead = require("../models/Lead");
const Customer = require("../models/Customer");
const Deal = require("../models/Deal");
const Quotation = require("../models/Quotation");
const Contract = require("../models/Contract");
const ContractTemplate = require("../models/ContractTemplate");
const Project = require("../models/Project");
const SupportTicket = require("../models/SupportTicket");
const Communication = require("../models/Communication");
const Payment = require("../models/Payment");
const CRMActivity = require("../models/CRMActivity");
const Notification = require("../models/Notification");

function assertDemoSeedAllowed({ nodeEnv = env.NODE_ENV, confirmation = process.env.SEED_DEMO_DATA } = {}) {
  if (nodeEnv === "production") {
    throw new Error("Demo data cannot be seeded when NODE_ENV is production");
  }
  if (confirmation !== "true") {
    throw new Error("Set SEED_DEMO_DATA=true to confirm that this database is for local demo data");
  }
}

async function createOnce(Model, filter, data) {
  const existing = await Model.findOne(filter);
  if (existing) return { item: existing, created: false };

  try {
    return { item: await Model.create(data), created: true };
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await Model.findOne(filter);
      if (duplicate) return { item: duplicate, created: false };
    }
    throw error;
  }
}

async function seedDemoData(options) {
  assertDemoSeedAllowed(options);

  if (!env.ADMIN_EMAIL) {
    throw new Error("Set ADMIN_EMAIL in backend/.env to select the organization for demo data");
  }
  const admin = await User.findOne({
    email: env.ADMIN_EMAIL.toLowerCase(),
    role: "ADMIN",
    status: "active",
  }).populate("organizationId", "name");
  if (!admin || !admin.organizationId) {
    throw new Error("No active admin found for ADMIN_EMAIL; run npm run bootstrap:admin first");
  }

  const now = new Date();
  const daysFromNow = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const organizationId = admin.organizationId._id;
  const createdBy = admin._id;
  const assignedTo = admin._id;
  const created = [];
  const add = async (Model, filter, data) => {
    const result = await createOnce(Model, filter, data);
    if (result.created) created.push(result.item);
    return result.item;
  };

  await add(Lead, {
    organizationId,
    email: "demo.lead@ezitech-workflow.example",
  }, {
    organizationId,
    createdBy,
    assignedTo,
    name: "[DEMO] Amina Shah",
    company: "Northwind Studio",
    email: "demo.lead@ezitech-workflow.example",
    phone: "+1 555 010 2001",
    source: "referral",
    status: "qualified",
    value: 18000,
    currency: "USD",
    qualificationNote: "Interested in a website redesign and analytics setup.",
    notes: "[DEMO] Sample qualified lead for local testing.",
    followUpAt: daysFromNow(2),
    history: [{ action: "created", note: "Added by the demo data seeder.", userId: createdBy }],
  });

  const customer = await add(Customer, {
    organizationId,
    email: "demo.customer@ezitech-workflow.example",
  }, {
    organizationId,
    createdBy,
    assignedTo,
    name: "[DEMO] Cedar & Stone",
    company: "Cedar & Stone",
    email: "demo.customer@ezitech-workflow.example",
    phone: "+1 555 010 2002",
    address: "42 Example Avenue, Portland",
    type: "customer",
    status: "active",
    notes: "[DEMO] Sample customer with linked project, deal, and activity.",
    contacts: [{
      name: "Jordan Lee",
      title: "Operations Director",
      email: "jordan.lee@cedar-stone.example",
      phone: "+1 555 010 2003",
      isPrimary: true,
    }],
  });

  const deal = await add(Deal, {
    organizationId,
    title: "[DEMO] Website redesign opportunity",
  }, {
    organizationId,
    createdBy,
    assignedTo,
    customer: customer._id,
    title: "[DEMO] Website redesign opportunity",
    value: 24000,
    currency: "USD",
    probability: 65,
    stage: "proposal",
    expectedCloseDate: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
    notes: "[DEMO] Sample open opportunity for the sales pipeline.",
  });

  await add(Quotation, {
    organizationId,
    quotationNumber: "DEMO-QT-0001",
  }, {
    organizationId,
    createdBy,
    customer: customer._id,
    deal: deal._id,
    quotationNumber: "DEMO-QT-0001",
    title: "[DEMO] Website redesign proposal",
    items: [
      { description: "Website design and development", quantity: 1, unitPrice: 18000, lineTotal: 18000 },
      { description: "Analytics setup", quantity: 1, unitPrice: 6000, lineTotal: 6000 },
    ],
    subtotal: 24000,
    discountPercent: 0,
    taxPercent: 0,
    total: 24000,
    amount: 24000,
    currency: "USD",
    validUntil: daysFromNow(30),
    status: "sent",
    approvalStatus: "pending",
    version: 1,
    notes: "[DEMO] Sample quotation; no email has been sent.",
  });

  await add(ContractTemplate, {
    organizationId,
    name: "[DEMO] Standard services agreement",
  }, {
    organizationId,
    createdBy,
    name: "[DEMO] Standard services agreement",
    body: "This agreement is between Ezitech Workflow and {{customer}}. Services: {{services}}. Effective date: {{startDate}}.",
    isActive: true,
  });

  await add(Contract, {
    organizationId,
    contractNumber: "DEMO-CON-0001",
  }, {
    organizationId,
    createdBy,
    customer: customer._id,
    title: "[DEMO] Analytics services agreement",
    contractNumber: "DEMO-CON-0001",
    value: 6000,
    currency: "USD",
    startDate: daysFromNow(-10),
    endDate: daysFromNow(80),
    status: "active",
    template: "[DEMO] Standard services agreement",
    notes: "[DEMO] Sample active contract.",
  });

  await add(Project, {
    organizationId,
    code: "DEMO-PRJ-001",
  }, {
    organizationId,
    createdBy,
    projectManager: assignedTo,
    teamMembers: [assignedTo],
    customer: customer._id,
    deal: deal._id,
    name: "[DEMO] Cedar & Stone website",
    code: "DEMO-PRJ-001",
    budget: 24000,
    currency: "USD",
    progress: 45,
    startDate: daysFromNow(-7),
    endDate: daysFromNow(60),
    status: "active",
    description: "[DEMO] Active project with milestones for workflow testing.",
    milestones: [
      { title: "Discovery and project kickoff", status: "completed", dueDate: daysFromNow(-2), completedAt: daysFromNow(-2) },
      { title: "Design review", status: "in_progress", dueDate: daysFromNow(7) },
      { title: "Launch", status: "pending", dueDate: daysFromNow(45) },
    ],
  });

  const ticket = await add(SupportTicket, {
    organizationId,
    subject: "[DEMO] Customer portal access",
  }, {
    organizationId,
    createdBy,
    assignedTo,
    customer: customer._id,
    subject: "[DEMO] Customer portal access",
    description: "[DEMO] Customer needs help accessing the new project portal.",
    priority: "high",
    status: "open",
    category: "technical",
    slaDueAt: daysFromNow(1),
    history: [{ action: "created", note: "Added by the demo data seeder.", userId: createdBy }],
  });

  await add(Communication, {
    organizationId,
    subject: "[DEMO] Project kickoff meeting",
  }, {
    organizationId,
    createdBy,
    customer: customer._id,
    subject: "[DEMO] Project kickoff meeting",
    message: "[DEMO] Reviewed project goals, milestones, and next steps.",
    type: "meeting",
    status: "completed",
    scheduledAt: daysFromNow(-1),
    internal: false,
  });

  await add(Payment, {
    organizationId,
    reference: "DEMO-PAY-0001",
  }, {
    organizationId,
    createdBy,
    customer: customer._id,
    deal: deal._id,
    amount: 2500,
    currency: "USD",
    paymentDate: daysFromNow(-1),
    method: "bank_transfer",
    reference: "DEMO-PAY-0001",
    notes: "[DEMO] Sample payment for dashboard and reports.",
  });

  await add(CRMActivity, {
    organizationId,
    summary: "[DEMO] Demo customer onboarded",
    resourceId: customer._id,
  }, {
    organizationId,
    userId: createdBy,
    customer: customer._id,
    type: "customer",
    summary: "[DEMO] Demo customer onboarded",
    details: "[DEMO] Sample activity for the customer timeline.",
    resourceType: "customers",
    resourceId: customer._id,
  });

  await add(Notification, {
    organizationId,
    userId: createdBy,
    dedupeKey: "ezitech-workflow-demo-seed",
  }, {
    organizationId,
    userId: createdBy,
    type: "assignment",
    title: "[DEMO] Sample notification",
    message: "Demo data is ready to explore in Ezitech Workflow.",
    resourceType: "tickets",
    resourceId: ticket._id,
    dedupeKey: "ezitech-workflow-demo-seed",
  });

  return {
    organizationName: admin.organizationId.name,
    createdCount: created.length,
    totalCount: 12,
  };
}

if (require.main === module) {
  Promise.resolve()
    .then(() => assertDemoSeedAllowed())
    .then(() => connectDB())
    .then(() => seedDemoData())
    .then(({ organizationName, createdCount, totalCount }) => {
      console.info(`Demo data ready for ${organizationName}: ${createdCount} created, ${totalCount - createdCount} already existed.`);
    })
    .catch((error) => {
      console.error("Demo data seed failed:", error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { assertDemoSeedAllowed, seedDemoData };
