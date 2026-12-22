const crypto = require("node:crypto");
const { after, test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const zlib = require("node:zlib");
const ExcelJS = require("exceljs");

const origin = "http://localhost:5173";
const databaseName = `ezitech_crm_integration_${process.pid}_${Date.now()}`;
process.env.NODE_ENV = "test";
process.env.MONGO_URI = `mongodb://127.0.0.1:27017/${databaseName}`;
process.env.FRONTEND_URL = origin;
process.env.CORS_ALLOWED_ORIGINS = origin;
process.env.JWT_SECRET = "isolated-integration-test-secret-over-32-characters";
process.env.EMAIL_USER = "";
process.env.EMAIL_PASS = "";

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const { io: connectSocket } = require("socket.io-client");
const { app, configureSocketIO } = require("../server");
const emailService = require("../services/emailService");
const Organization = require("../models/Organization");
const User = require("../models/User");
const Lead = require("../models/Lead");
const Customer = require("../models/Customer");
const Deal = require("../models/Deal");
const Quotation = require("../models/Quotation");
const Contract = require("../models/Contract");
const Project = require("../models/Project");
const Payment = require("../models/Payment");
const SupportTicket = require("../models/SupportTicket");
const Notification = require("../models/Notification");
const Communication = require("../models/Communication");
const EmailLog = require("../models/EmailLog");
const { deliverDueReminders } = require("../services/crmReminderService");
const { createNotification } = require("../services/notificationService");
const { bootstrapAdmin } = require("../scripts/bootstrapAdmin");

const password = "CRM integration passphrase 2026!";
const otpByEmail = new Map();
const originalSendOtp = emailService.sendOtp;
const originalSendInvitation = emailService.sendInvitation;
const originalSendVerification = emailService.sendVerification;
let organization;
let users;
let databaseAvailable = false;
let originalSocket;
let socketServer;
let socketIo;
let socketClients = [];
let invitationUrl;
let verificationUrl;

emailService.sendOtp = async (email, code) => {
  otpByEmail.set(email, code);
  return { messageId: "isolated-test-mail" };
};
emailService.sendInvitation = async (_email, _name, url) => {
  invitationUrl = url;
  return { messageId: "isolated-test-invitation" };
};
emailService.sendVerification = async (_email, _name, url) => {
  verificationUrl = url;
  return { messageId: "isolated-test-verification" };
};

test("CORS preflight allows authenticated customer contact PUT requests", async () => {
  const response = await request(app)
    .options("/api/v1/crm/customers/000000000000000000000000/contacts")
    .set("Origin", origin)
    .set("Access-Control-Request-Method", "PUT")
    .set("Access-Control-Request-Headers", "content-type,x-csrf-token");

  assert.equal(response.status, 204);
  assert.equal(response.headers["access-control-allow-origin"], origin);
  assert.equal(response.headers["access-control-allow-credentials"], "true");
  assert.match(response.headers["access-control-allow-methods"], /\bPUT\b/);
  assert.match(response.headers["access-control-allow-headers"], /X-CSRF-Token/i);
});

async function signIn(user) {
  const agent = request.agent(app);
  const csrfResponse = await agent.get("/api/v1/auth/csrf-token");
  assert.equal(csrfResponse.status, 200);
  const csrfToken = csrfResponse.body.data.csrfToken;
  const headers = {
    Origin: origin,
    "X-CSRF-Token": csrfToken,
    "User-Agent": "Ezitech CRM isolated integration test",
  };
  const loginResponse = await agent.post("/api/v1/auth/login")
    .set(headers)
    .send({ email: user.email, password });
  assert.equal(loginResponse.status, 200, loginResponse.text);
  assert.equal(loginResponse.body.data.mfaRequired, true);

  const otp = otpByEmail.get(user.email);
  assert.match(otp || "", /^\d{6}$/);
  const verifyResponse = await agent.post("/api/v1/auth/mfa/verify")
    .set(headers)
    .send({ otp });
  assert.equal(verifyResponse.status, 200, verifyResponse.text);
  const cookie = (verifyResponse.headers["set-cookie"] || [])
    .map((item) => item.split(";")[0])
    .join("; ");
  assert.match(cookie, /authToken=/);
  return { agent, headers, cookie };
}

async function call(actor, method, path, body) {
  const response = await actor.agent[method](path)
    .set(actor.headers)
    .send(body);
  return response;
}

function downloadBinary(agent, path, headers) {
  return agent.get(path).set(headers).buffer(true).parse((response, callback) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    response.on("end", () => callback(null, Buffer.concat(chunks)));
  });
}

function parseCsv(source) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === "\"" && quoted && source[index + 1] === "\"") {
      value += "\"";
      index += 1;
    } else if (character === "\"") {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if (character === "\n" && !quoted) {
      row.push(value.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (value || row.length) {
    row.push(value.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

function extractPdfText(buffer) {
  const source = buffer.toString("latin1");
  const text = [];
  const streamPattern = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  for (const match of source.matchAll(streamPattern)) {
    const contents = match[1].includes("FlateDecode")
      ? zlib.inflateSync(Buffer.from(match[2], "latin1")).toString("latin1")
      : match[2];
    const textOperators = /\[((?:<[\da-fA-F]+>|-?\d+(?:\.\d+)?|\s)*)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*Tj/g;
    for (const token of contents.matchAll(textOperators)) {
      if (token[1] !== undefined) {
        const hexStrings = [...token[1].matchAll(/<([\da-fA-F]+)>/g)];
        text.push(hexStrings.map((hex) => Buffer.from(hex[1], "hex").toString("utf8")).join(""));
      } else {
        text.push(token[2]
          .replace(/\\([\\()])/g, "$1")
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\t/g, "\t"));
      }
    }
  }
  return text.join(" ");
}

function listenOnRandomPort(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function connectAuthenticatedSocket(actor, port) {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(`http://127.0.0.1:${port}`, {
      path: "/api/v1/socket.io",
      transports: ["websocket"],
      extraHeaders: { Cookie: actor.cookie, Origin: origin },
      reconnection: false,
      timeout: 5000,
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out connecting authenticated Socket.IO client"));
    }, 6000);
    socket.once("connect", () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      reject(error);
    });
  });
}

function waitForSocketNotification(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off("notification:new", onNotification);
      reject(new Error("Timed out waiting for a Socket.IO notification"));
    }, 5000);
    const onNotification = (notification) => {
      if (!predicate(notification)) return;
      clearTimeout(timeout);
      socket.off("notification:new", onNotification);
      resolve(notification);
    };
    socket.on("notification:new", onNotification);
  });
}

function waitForSocketConnect(socket) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Timed out waiting for Socket.IO reconnection")), 5000);
    socket.once("connect", () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function closeSocketTestServer() {
  socketClients.forEach((socket) => socket.disconnect());
  socketClients = [];
  const io = socketIo;
  socketIo = null;
  if (io) {
    await new Promise((resolve) => io.close(resolve));
  } else if (socketServer?.listening) {
    await new Promise((resolve) => socketServer.close(resolve));
  }
  socketServer = null;
}

test("authenticated CRM workflow persists records, enforces scope, and exports reports", async (t) => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 2000 });
    databaseAvailable = true;
  } catch {
    t.skip("A local MongoDB server is required for isolated CRM integration tests.");
    return;
  }

  try {
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    organization = await Organization.create({
      name: "Isolated CRM Workflow",
      slug: `crm-integration-${crypto.randomBytes(6).toString("hex")}`,
    });
    const passwordHash = await bcrypt.hash(password, 10);
    const identities = [
      ["admin", "ADMIN"],
      ["manager", "SALES_MANAGER"],
      ["sales", "SALES_EXECUTIVE"],
      ["pm", "PROJECT_MANAGER"],
      ["support", "SUPPORT_AGENT"],
      ["roleTarget", "SUPPORT_AGENT"],
    ];
    const createdUsers = await User.insertMany(identities.map(([name, role]) => ({
      firstName: name,
      lastName: "Tester",
      email: `${name}-${databaseName}@example.test`,
      password: passwordHash,
      role,
      organizationId: organization._id,
      isEmailVerified: true,
      status: "active",
    })));
    users = Object.fromEntries(identities.map(([name], index) => [name, createdUsers[index]]));

    const [admin, manager, sales, projectManager, support] = await Promise.all([
      signIn(users.admin),
      signIn(users.manager),
      signIn(users.sales),
      signIn(users.pm),
      signIn(users.support),
    ]);
    const rolesResponse = await admin.agent.get("/api/v1/users/roles").set(admin.headers);
    assert.equal(rolesResponse.status, 200, rolesResponse.text);
    assert.ok(rolesResponse.body.data.items.some((item) => item.role === "ADMIN" && item.permissions.includes("crm:*")));
    const forbiddenRolesResponse = await manager.agent.get("/api/v1/users/roles").set(manager.headers);
    assert.equal(forbiddenRolesResponse.status, 403);
    const employeeRoleResponse = await call(admin, "patch", `/api/v1/users/${users.roleTarget._id}/role`, { role: "PROJECT_MANAGER" });
    assert.equal(employeeRoleResponse.status, 200, employeeRoleResponse.text);
    assert.equal(employeeRoleResponse.body.data.user.role, "PROJECT_MANAGER");

    const bootstrapPassword = "Bootstrap test passphrase 2026!";
    const bootstrapped = await bootstrapAdmin({
      email: `bootstrap-${databaseName}@example.test`,
      password: bootstrapPassword,
      organizationName: `Isolated Bootstrap ${databaseName}`,
    });
    assert.equal(bootstrapped.user.role, "ADMIN");
    assert.equal(bootstrapped.user.isEmailVerified, true);
    await assert.rejects(() => bootstrapAdmin({
      email: `bootstrap-${databaseName}@example.test`,
      password: bootstrapPassword,
      organizationName: `Unused ${databaseName}`,
    }), /account already exists/i);

    const employeeFixtures = Array.from({ length: 60 }, (_item, index) => ({
      firstName: `PaginationFixture${String(index).padStart(3, "0")}`,
      lastName: "Employee",
      email: `pagination-${databaseName}-${String(index).padStart(3, "0")}@example.test`,
      password: passwordHash,
      role: "SALES_EXECUTIVE",
      organizationId: organization._id,
      isEmailVerified: true,
      status: index % 2 === 0 ? "active" : "inactive",
    }));
    await User.insertMany(employeeFixtures);
    const employeePage = await admin.agent.get("/api/v1/users?page=1&limit=8&role=SALES_EXECUTIVE&status=active").set(admin.headers);
    assert.equal(employeePage.status, 200, employeePage.text);
    assert.equal(employeePage.body.data.users.length, 8);
    assert.ok(employeePage.body.data.total >= 30);
    assert.equal(employeePage.body.data.pages, Math.ceil(employeePage.body.data.total / 8));
    assert.ok(employeePage.body.data.users.every((employee) => employee.role === "SALES_EXECUTIVE" && employee.status === "active"));
    const lastEmployee = await admin.agent.get(`/api/v1/users?search=PaginationFixture059&limit=8`).set(admin.headers);
    assert.equal(lastEmployee.status, 200, lastEmployee.text);
    assert.equal(lastEmployee.body.data.users.length, 1);
    const lastEmployeeId = lastEmployee.body.data.users[0]._id;
    const employeeDetails = await admin.agent.get(`/api/v1/users/${lastEmployeeId}`).set(admin.headers);
    assert.equal(employeeDetails.status, 200, employeeDetails.text);
    const pagedEmployeeRole = await call(admin, "patch", `/api/v1/users/${lastEmployeeId}/role`, { role: "SUPPORT_AGENT" });
    assert.equal(pagedEmployeeRole.status, 200, pagedEmployeeRole.text);
    const pagedEmployeeStatus = await call(admin, "patch", `/api/v1/users/${lastEmployeeId}/status`, { status: "inactive" });
    assert.equal(pagedEmployeeStatus.status, 200, pagedEmployeeStatus.text);
    const updatedEmployeeSearch = await admin.agent.get(`/api/v1/users?search=PaginationFixture059&role=SUPPORT_AGENT&status=inactive`).set(admin.headers);
    assert.equal(updatedEmployeeSearch.body.data.users.length, 1);

    const invitationResponse = await call(admin, "post", "/api/v1/auth/invite", {
      email: `invited-${databaseName}@example.test`,
      firstName: "Invited",
      lastName: "Employee",
      role: "SALES_EXECUTIVE",
    });
    assert.equal(invitationResponse.status, 201, invitationResponse.text);
    const inviteToken = new URL(invitationUrl).searchParams.get("token");
    assert.ok(inviteToken);
    const guest = request.agent(app);
    const guestCsrfResponse = await guest.get("/api/v1/auth/csrf-token");
    assert.equal(guestCsrfResponse.status, 200);
    const guestHeaders = {
      Origin: origin,
      "X-CSRF-Token": guestCsrfResponse.body.data.csrfToken,
      "User-Agent": "Ezitech CRM isolated invitation test",
    };
    const acceptInvitation = await guest.post("/api/v1/auth/accept-invitation")
      .set(guestHeaders)
      .send({ token: inviteToken, password: "Invited employee passphrase 2026!" });
    assert.equal(acceptInvitation.status, 201, acceptInvitation.text);
    const invitedUser = await User.findOne({ email: `invited-${databaseName}@example.test` });
    assert.equal(invitedUser.isEmailVerified, false);
    const emailVerificationToken = new URL(verificationUrl).searchParams.get("token");
    const verifyEmail = await guest.post("/api/v1/auth/verify-email")
      .set(guestHeaders)
      .send({ token: emailVerificationToken });
    assert.equal(verifyEmail.status, 200, verifyEmail.text);
    assert.equal((await User.findById(invitedUser._id)).isEmailVerified, true);
    const reusedVerification = await guest.post("/api/v1/auth/verify-email")
      .set(guestHeaders)
      .send({ token: emailVerificationToken });
    assert.equal(reusedVerification.status, 400);

    const settingsResponse = await sales.agent.get("/api/v1/settings").set(sales.headers);
    assert.equal(settingsResponse.status, 200, settingsResponse.text);
    assert.equal(settingsResponse.body.data.user.notificationPreferences.assignments, true);
    assert.equal(settingsResponse.body.data.organization.defaultCurrency, "USD");
    const profileResponse = await call(sales, "patch", "/api/v1/settings/profile", {
      firstName: users.sales.firstName,
      lastName: users.sales.lastName,
      phone: "555-0102",
    });
    assert.equal(profileResponse.status, 200, profileResponse.text);
    assert.equal((await User.findById(users.sales._id)).phone, "555-0102");
    const organizationSettingsResponse = await call(admin, "patch", "/api/v1/settings/organization", { defaultCurrency: "EUR" });
    assert.equal(organizationSettingsResponse.status, 200, organizationSettingsResponse.text);
    assert.equal(organizationSettingsResponse.body.data.organization.defaultCurrency, "EUR");
    const forbiddenOrganizationUpdate = await call(manager, "patch", "/api/v1/settings/organization", { defaultCurrency: "GBP" });
    assert.equal(forbiddenOrganizationUpdate.status, 403);

    originalSocket = global.crmSocket;
    socketServer = http.createServer(app);
    socketIo = configureSocketIO(socketServer);
    const socketPort = await listenOnRandomPort(socketServer);
    const salesSocket = await connectAuthenticatedSocket(sales, socketPort);
    socketClients.push(salesSocket);
    const supportSocket = await connectAuthenticatedSocket(support, socketPort);
    socketClients.push(supportSocket);
    const salesSocketNotifications = [];
    const supportSocketNotifications = [];
    salesSocket.on("notification:new", (notification) => salesSocketNotifications.push(notification));
    supportSocket.on("notification:new", (notification) => supportSocketNotifications.push(notification));
    const templateResponse = await call(admin, "post", "/api/v1/crm/contracts/templates", {
      name: "Workflow template",
      body: "Agreement for {{customer}}: {{title}}. Contract {{contractNumber}}.",
    });
    assert.equal(templateResponse.status, 201, templateResponse.text);

    const leadResponse = await call(admin, "post", "/api/v1/crm/leads", {
      name: "Isolated Workflow Lead",
      company: "Example Industries",
      email: `lead-${databaseName}@example.test`,
      phone: "555-0101",
      source: "referral",
      value: 15000,
    });
    assert.equal(leadResponse.status, 201, leadResponse.text);
    assert.equal(leadResponse.body.data.item.currency, "EUR");
    const leadId = leadResponse.body.data.item._id;
    const searchResponse = await manager.agent.get("/api/v1/crm/search?q=Workflow").set(manager.headers);
    assert.equal(searchResponse.status, 200, searchResponse.text);
    assert.ok(searchResponse.body.data.items.some((item) => item.resource === "leads" && item.id === leadId));
    const literalRegexSearch = await manager.agent.get("/api/v1/crm/search?q=.%2A").set(manager.headers);
    assert.equal(literalRegexSearch.status, 200, literalRegexSearch.text);
    assert.equal(literalRegexSearch.body.data.items.length, 0);

    const assignedNotificationPromise = waitForSocketNotification(salesSocket, (notification) => notification.type === "lead.assigned");
    const assignResponse = await call(manager, "post", `/api/v1/crm/leads/${leadId}/assign`, {
      assignedTo: String(users.sales._id),
    });
    assert.equal(assignResponse.status, 200, assignResponse.text);
    assert.equal(String(assignResponse.body.data.item.assignedTo), String(users.sales._id));
    const assignedNotification = await assignedNotificationPromise;
    assert.equal(String(assignedNotification.resourceId), String(leadId));
    assert.equal(supportSocketNotifications.length, 0);
    salesSocket.disconnect();
    const reconnectPromise = waitForSocketConnect(salesSocket);
    salesSocket.connect();
    await reconnectPromise;
    const reconnectNotification = waitForSocketNotification(salesSocket, (notification) => notification.type === "socket.reconnected");
    await createNotification({
      organizationId: organization._id,
      userId: users.sales._id,
      type: "socket.reconnected",
      title: "Socket reconnect verification",
      message: "Notification delivered after reconnect",
    });
    await reconnectNotification;
    assert.equal(supportSocketNotifications.length, 0);
    const preferenceResponse = await call(sales, "patch", "/api/v1/settings/notifications", {
      assignments: false,
      reminders: true,
      approvals: true,
      activity: true,
    });
    assert.equal(preferenceResponse.status, 200, preferenceResponse.text);
    const mutedLead = await call(manager, "post", "/api/v1/crm/leads", { name: "Muted assignment lead" });
    assert.equal(mutedLead.status, 201, mutedLead.text);
    const notificationCountBeforeMutedAssignment = salesSocketNotifications.length;
    const mutedAssignment = await call(manager, "post", `/api/v1/crm/leads/${mutedLead.body.data.item._id}/assign`, {
      assignedTo: String(users.sales._id),
    });
    assert.equal(mutedAssignment.status, 200, mutedAssignment.text);
    assert.equal(salesSocketNotifications.length, notificationCountBeforeMutedAssignment);
    assert.equal(await Notification.exists({ resourceId: mutedLead.body.data.item._id, userId: users.sales._id }), null);
    await call(sales, "patch", "/api/v1/settings/notifications", {
      assignments: true,
      reminders: true,
      approvals: true,
      activity: true,
    });
    const followUpResponse = await call(manager, "post", `/api/v1/crm/leads/${leadId}/follow-up`, {
      followUpAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      note: "Review proposal",
    });
    assert.equal(followUpResponse.status, 200, followUpResponse.text);
    assert.ok(followUpResponse.body.data.item.history.some((entry) => entry.action === "follow_up_scheduled"));

    const qualifyResponse = await call(manager, "post", `/api/v1/crm/leads/${leadId}/qualification`, {
      qualified: true,
      note: "Budget and purchasing authority confirmed",
    });
    assert.equal(qualifyResponse.status, 200, qualifyResponse.text);
    const conversionResponse = await call(manager, "post", `/api/v1/crm/leads/${leadId}/convert`, {});
    assert.equal(conversionResponse.status, 201, conversionResponse.text);
    const customerId = conversionResponse.body.data.item._id;
    assert.equal(conversionResponse.body.data.item.name, "Isolated Workflow Lead");
    assert.equal(conversionResponse.body.data.item.email, `lead-${databaseName}@example.test`);
    assert.equal(String(conversionResponse.body.data.item.sourceLead), String(leadId));
    const inactiveCustomer = await Customer.create({
      organizationId: organization._id,
      createdBy: users.admin._id,
      name: "Previously inactive customer",
      status: "inactive",
    });
    await Customer.collection.updateOne(
      { _id: inactiveCustomer._id },
      { $set: { createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } },
    );
    const retainedCustomer = await Customer.create({
      organizationId: organization._id,
      createdBy: users.admin._id,
      name: "Previously retained customer",
      status: "active",
    });
    await Customer.collection.updateOne(
      { _id: retainedCustomer._id },
      { $set: { createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } },
    );
    const duplicateConversion = await call(manager, "post", `/api/v1/crm/leads/${leadId}/convert`, {});
    assert.equal(duplicateConversion.status, 409);
    const refreshedLead = await manager.agent.get(`/api/v1/crm/leads/${leadId}`).set(manager.headers);
    assert.equal(refreshedLead.status, 200, refreshedLead.text);
    assert.equal(refreshedLead.body.data.item.status, "converted");
    assert.ok(refreshedLead.body.data.item.history.some((entry) => entry.action === "converted"));
    const disqualifiedLead = await call(manager, "post", "/api/v1/crm/leads", {
      name: "Disqualified workflow lead",
      email: `disqualified-${databaseName}@example.test`,
    });
    assert.equal(disqualifiedLead.status, 201, disqualifiedLead.text);
    const missingDisqualificationReason = await call(manager, "post", `/api/v1/crm/leads/${disqualifiedLead.body.data.item._id}/qualification`, {
      qualified: false,
    });
    assert.equal(missingDisqualificationReason.status, 400);
    const disqualificationResponse = await call(manager, "post", `/api/v1/crm/leads/${disqualifiedLead.body.data.item._id}/qualification`, {
      qualified: false,
      note: "No purchasing budget",
    });
    assert.equal(disqualificationResponse.status, 200, disqualificationResponse.text);
    assert.equal(disqualificationResponse.body.data.item.disqualificationReason, "No purchasing budget");

    const contactResponse = await call(admin, "put", `/api/v1/crm/customers/${customerId}/contacts`, {
      contacts: [
        { name: "Primary Contact", email: "contact@example.test", isPrimary: true },
        { name: "Billing Contact", email: "billing@example.test", isPrimary: false },
      ],
    });
    assert.equal(contactResponse.status, 200, contactResponse.text);
    assert.equal(contactResponse.body.data.item.contacts.length, 2);
    const persistedContacts = await Customer.findById(customerId).select("contacts").lean();
    assert.equal(persistedContacts.contacts.length, 2);

    const meetingResponse = await call(manager, "post", "/api/v1/crm/communications/workflow", {
      type: "meeting",
      subject: "Implementation planning",
      message: "Discuss delivery requirements",
      customer: customerId,
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    assert.equal(meetingResponse.status, 201, meetingResponse.text);
    const internalNoteResponse = await call(manager, "post", "/api/v1/crm/communications/workflow", {
      type: "note",
      subject: "Internal implementation note",
      message: "Confirm the migration checklist with the team.",
      customer: customerId,
      internal: true,
    });
    assert.equal(internalNoteResponse.status, 201, internalNoteResponse.text);
    await Customer.updateOne({ _id: customerId, organizationId: organization._id }, {
      $push: {
        documents: {
          name: "Isolated handover reference",
          url: "https://documents.example.test/isolation/reference",
          publicId: "isolated/handover-reference",
          resourceType: "raw",
          uploadedBy: users.admin._id,
          uploadedAt: new Date(),
        },
      },
    });

    const dealResponse = await call(manager, "post", "/api/v1/crm/deals", {
      title: "Workflow opportunity",
      value: 15000,
      probability: 60,
      expectedCloseDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      customer: customerId,
      assignedTo: String(users.sales._id),
    });
    assert.equal(dealResponse.status, 201, dealResponse.text);
    assert.equal(dealResponse.body.data.item.currency, "EUR");
    const forecastDealResponse = await call(manager, "post", "/api/v1/crm/deals", {
      title: "USD forecast opportunity",
      value: 2000,
      currency: "USD",
      probability: 50,
      expectedCloseDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      customer: customerId,
      assignedTo: String(users.sales._id),
    });
    assert.equal(forecastDealResponse.status, 201, forecastDealResponse.text);
    const dealId = dealResponse.body.data.item._id;
    const forecastResponse = await manager.agent.get("/api/v1/crm/dashboard/analytics?range=30d").set(manager.headers);
    assert.equal(forecastResponse.status, 200, forecastResponse.text);
    assert.deepEqual(
      forecastResponse.body.data.forecast.sort((left, right) => left.currency.localeCompare(right.currency)),
      [{ currency: "EUR", amount: 9000 }, { currency: "USD", amount: 1000 }],
    );
    const wonDealsFilter = await manager.agent.get("/api/v1/crm/deals?status=prospecting").set(manager.headers);
    assert.equal(wonDealsFilter.status, 200, wonDealsFilter.text);
    assert.ok(wonDealsFilter.body.data.items.some((item) => String(item._id) === String(dealId)));
    const lostDealResponse = await call(manager, "post", "/api/v1/crm/deals", {
      title: "Workflow lost opportunity",
      value: 5000,
      customer: customerId,
    });
    assert.equal(lostDealResponse.status, 201, lostDealResponse.text);
    const missingLostReason = await call(manager, "patch", `/api/v1/crm/deals/${lostDealResponse.body.data.item._id}/stage`, { stage: "lost" });
    assert.equal(missingLostReason.status, 400);
    const lostStageResponse = await call(manager, "patch", `/api/v1/crm/deals/${lostDealResponse.body.data.item._id}/stage`, {
      stage: "lost",
      lostReason: "Budget deferred",
    });
    assert.equal(lostStageResponse.status, 200, lostStageResponse.text);

    const quotationResponse = await call(manager, "post", "/api/v1/crm/quotations/workflow", {
      customer: customerId,
      title: "Workflow quotation",
      items: [
        { description: "CRM implementation", quantity: 1, unitPrice: 15000 },
        { description: "Team onboarding", quantity: 1, unitPrice: 1000 },
      ],
      discountPercent: 5,
      taxPercent: 10,
    });
    assert.equal(quotationResponse.status, 201, quotationResponse.text);
    assert.equal(quotationResponse.body.data.item.currency, "EUR");
    const quotationId = quotationResponse.body.data.item._id;
    assert.equal(quotationResponse.body.data.item.currency, "EUR");
    assert.equal(quotationResponse.body.data.item.approvalStatus, "pending");
    const quotationUpdate = await call(manager, "patch", `/api/v1/crm/quotations/${quotationId}/workflow`, {
      items: [
        { description: "CRM implementation", quantity: 1, unitPrice: 15000 },
        { description: "Team onboarding", quantity: 1, unitPrice: 1000 },
      ],
      discountPercent: 5,
      taxPercent: 10,
      notes: "Updated scope",
    });
    assert.equal(quotationUpdate.status, 200, quotationUpdate.text);
    assert.equal(quotationUpdate.body.data.item.version, 2);
    assert.equal(quotationUpdate.body.data.item.versionHistory.length, 1);
    assert.equal(quotationUpdate.body.data.item.total, 16720);
    const secondQuotation = await call(manager, "post", "/api/v1/crm/quotations/workflow", {
      customer: customerId,
      title: "Second quotation",
      items: [{ description: "Support", quantity: 1, unitPrice: 100 }],
    });
    assert.equal(secondQuotation.status, 201, secondQuotation.text);
    assert.notEqual(secondQuotation.body.data.item.quotationNumber, quotationResponse.body.data.item.quotationNumber);

    const unauthorizedApproval = await call(sales, "post", `/api/v1/crm/quotations/${quotationId}/review`, { decision: "approved" });
    assert.equal(unauthorizedApproval.status, 403);
    const approvalResponse = await call(admin, "post", `/api/v1/crm/quotations/${quotationId}/review`, { decision: "approved" });
    assert.equal(approvalResponse.status, 200, approvalResponse.text);
    const quotationEmailFailure = await call(manager, "post", `/api/v1/crm/quotations/${quotationId}/email`, {
      to: users.admin.email,
    });
    assert.equal(quotationEmailFailure.status, 503);
    assert.ok(await EmailLog.exists({
      organizationId: organization._id,
      resourceType: "quotations",
      resourceId: quotationId,
      status: "failed",
    }));
    const acceptanceResponse = await call(manager, "post", `/api/v1/crm/quotations/${quotationId}/accept`, {});
    assert.equal(acceptanceResponse.status, 200, acceptanceResponse.text);
    const contractResponse = await call(manager, "post", `/api/v1/crm/quotations/${quotationId}/contract`, {});
    assert.equal(contractResponse.status, 201, contractResponse.text);
    const contractId = contractResponse.body.data.item._id;
    assert.equal(contractResponse.body.data.item.currency, "EUR");
    const contractTemplateResponse = await call(admin, "patch", `/api/v1/crm/contracts/${contractId}`, { template: "Workflow template" });
    assert.equal(contractTemplateResponse.status, 200, contractTemplateResponse.text);
    const renewalResponse = await call(admin, "post", `/api/v1/crm/contracts/${contractId}/renew`, {});
    assert.equal(renewalResponse.status, 201, renewalResponse.text);
    assert.equal(String(renewalResponse.body.data.item.renewedFrom), String(contractId));

    const quotationPdf = await downloadBinary(admin.agent, `/api/v1/crm/quotations/${quotationId}/pdf`, admin.headers);
    assert.equal(quotationPdf.status, 200);
    assert.match(quotationPdf.headers["content-type"], /application\/pdf/);
    assert.match(quotationPdf.body.toString("utf8", 0, 5), /%PDF-/);
    const contractPdf = await downloadBinary(admin.agent, `/api/v1/crm/contracts/${contractId}/pdf`, admin.headers);
    assert.equal(contractPdf.status, 200);
    assert.match(contractPdf.headers["content-type"], /application\/pdf/);
    assert.match(contractPdf.body.toString("utf8", 0, 5), /%PDF-/);
    const templateList = await admin.agent.get("/api/v1/crm/contracts/templates").set(admin.headers);
    assert.equal(templateList.status, 200);
    assert.ok(templateList.body.data.items.some((template) => template.name === "Workflow template"));
    const archiveTemplateResponse = await call(admin, "patch", `/api/v1/crm/contracts/templates/${templateResponse.body.data.item._id}`, {
      name: "Workflow template",
      body: "Agreement for {{customer}}: {{title}}. Contract {{contractNumber}}.",
      isActive: false,
    });
    assert.equal(archiveTemplateResponse.status, 200, archiveTemplateResponse.text);

    const wonResponse = await call(manager, "post", `/api/v1/crm/deals/${dealId}/won`, {});
    assert.equal(wonResponse.status, 200, wonResponse.text);
    const handoverResponse = await call(manager, "post", `/api/v1/crm/deals/${dealId}/project-handover`, {
      projectManager: String(users.pm._id),
      teamMembers: [String(users.sales._id), String(users.support._id)],
    });
    assert.equal(handoverResponse.status, 201, handoverResponse.text);
    const projectId = handoverResponse.body.data.item._id;
    assert.equal(handoverResponse.body.data.item.currency, "EUR");
    assert.equal(handoverResponse.body.data.item.documents[0].publicId, "isolated/handover-reference");
    const duplicateHandover = await call(manager, "post", `/api/v1/crm/deals/${dealId}/project-handover`, {
      projectManager: String(users.pm._id),
    });
    assert.equal(duplicateHandover.status, 409);

    const milestoneResponse = await call(projectManager, "post", `/api/v1/crm/projects/${projectId}/milestones`, {
      title: "Discovery complete",
    });
    assert.equal(milestoneResponse.status, 200, milestoneResponse.text);
    const milestoneId = milestoneResponse.body.data.item.milestones[0]._id;
    const updateMilestoneResponse = await call(projectManager, "patch", `/api/v1/crm/projects/${projectId}/milestones/${milestoneId}`, {
      status: "completed",
    });
    assert.equal(updateMilestoneResponse.status, 200, updateMilestoneResponse.text);
    assert.equal(updateMilestoneResponse.body.data.item.progress, 100);

    const paymentResponse = await call(manager, "post", "/api/v1/crm/payments", {
      customer: customerId,
      deal: dealId,
      amount: 15000,
      method: "bank_transfer",
      notes: "Initial payment",
    });
    assert.equal(paymentResponse.status, 201, paymentResponse.text);
    assert.equal(paymentResponse.body.data.item.currency, "EUR");
    const usdPaymentResponse = await call(manager, "post", "/api/v1/crm/payments", {
      customer: customerId,
      deal: dealId,
      amount: 450,
      currency: "USD",
      method: "card",
      notes: "USD installment",
    });
    assert.equal(usdPaymentResponse.status, 201, usdPaymentResponse.text);
    assert.equal(usdPaymentResponse.body.data.item.currency, "USD");
    const legacyPayment = await Payment.collection.insertOne({
      organizationId: organization._id,
      createdBy: users.admin._id,
      customer: new mongoose.Types.ObjectId(customerId),
      amount: 100,
      paymentDate: new Date(),
      method: "cash",
      notes: "Legacy record without stored currency",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const ticketResponse = await call(admin, "post", "/api/v1/crm/tickets", {
      subject: "Workflow support request",
      description: "Help with account setup",
      customer: customerId,
      assignedTo: String(users.support._id),
      priority: "high",
    });
    assert.equal(ticketResponse.status, 201, ticketResponse.text);
    const ticketId = ticketResponse.body.data.item._id;
    assert.ok(ticketResponse.body.data.item.slaDueAt);
    await SupportTicket.updateOne({ _id: ticketId }, { $set: { slaDueAt: new Date(Date.now() - 60_000) } });
    const overdueTicket = await support.agent.get(`/api/v1/crm/tickets/${ticketId}`).set(support.headers);
    assert.equal(overdueTicket.status, 200, overdueTicket.text);
    assert.equal(overdueTicket.body.data.item.isOverdue, true);
    const commentResponse = await call(support, "post", `/api/v1/crm/tickets/${ticketId}/comments`, {
      message: "Investigating account setup",
    });
    assert.equal(commentResponse.status, 200, commentResponse.text);
    const resolveResponse = await call(support, "patch", `/api/v1/crm/tickets/${ticketId}/resolution`, {
      status: "resolved",
      resolutionNote: "Account setup guide provided",
    });
    assert.equal(resolveResponse.status, 200, resolveResponse.text);

    const notificationResponse = await support.agent.get("/api/v1/crm/notifications").set(support.headers);
    assert.equal(notificationResponse.status, 200, notificationResponse.text);
    assert.ok(notificationResponse.body.data.items.some((item) => item.type === "ticket.assigned"));
    assert.ok(await Notification.exists({ organizationId: organization._id, userId: users.sales._id, type: "lead.assigned" }));
    assert.ok(await Notification.exists({ organizationId: organization._id, userId: users.manager._id, type: "quotation.approved" }));
    assert.ok(await Notification.exists({ organizationId: organization._id, userId: users.pm._id, type: "project.assigned" }));
    const notification = notificationResponse.body.data.items.find((item) => item.type === "ticket.assigned");
    const readResponse = await call(support, "patch", `/api/v1/crm/notifications/${notification._id}/read`, {});
    assert.equal(readResponse.status, 200, readResponse.text);
    assert.ok(readResponse.body.data.item.readAt);

    const customerDetails = await admin.agent.get(`/api/v1/crm/customers/${customerId}/related`).set(admin.headers);
    assert.equal(customerDetails.status, 200, customerDetails.text);
    assert.equal(customerDetails.body.data.communications.length, 2);
    assert.ok(customerDetails.body.data.quotations.some((item) => String(item._id) === String(quotationId)));
    assert.ok(customerDetails.body.data.contracts.some((item) => String(item._id) === String(contractId)));
    assert.ok(customerDetails.body.data.projects.some((item) => String(item._id) === String(projectId)));
    assert.ok(customerDetails.body.data.tickets.some((item) => String(item._id) === String(ticketId)));
    assert.equal(customerDetails.body.data.customer.purchaseHistory.length, 2);
    const customerTimeline = await admin.agent.get(`/api/v1/crm/customers/${customerId}/timeline`).set(admin.headers);
    assert.equal(customerTimeline.status, 200, customerTimeline.text);
    assert.ok(customerTimeline.body.data.items.some((item) => item.summary === "Customer contacts updated"));
    const salesNotifications = await sales.agent.get("/api/v1/crm/notifications").set(sales.headers);
    assert.ok(salesNotifications.body.data.items.some((item) => item.type === "customer.activity"));

    const reminderLeadResponse = await call(manager, "post", "/api/v1/crm/leads", {
      name: "Due reminder workflow lead",
      assignedTo: String(users.sales._id),
    });
    assert.equal(reminderLeadResponse.status, 201, reminderLeadResponse.text);
    const reminderLeadId = reminderLeadResponse.body.data.item._id;
    const reminderSchedule = await call(manager, "post", `/api/v1/crm/leads/${reminderLeadId}/follow-up`, {
      followUpAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    assert.equal(reminderSchedule.status, 200, reminderSchedule.text);
    await Lead.updateOne({ _id: reminderLeadId, organizationId: organization._id }, {
      $set: { followUpAt: new Date(Date.now() - 60 * 1000), followUpNotifiedAt: null },
    });
    await Contract.updateOne(
      { _id: contractId, organizationId: organization._id },
      { $set: { status: "active", endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), expiryNotifiedAt: null } },
    );
    await Communication.updateOne(
      { organizationId: organization._id, customer: customerId, type: "meeting" },
      { $set: { scheduledAt: new Date(Date.now() - 60 * 1000), reminderNotifiedAt: null } },
    );
    const notificationCountBeforeReminders = await Notification.countDocuments({ organizationId: organization._id });
    await deliverDueReminders();
    const notificationCountAfterFirstReminders = await Notification.countDocuments({ organizationId: organization._id });
    assert.ok(notificationCountAfterFirstReminders > notificationCountBeforeReminders);
    await deliverDueReminders();
    assert.equal(await Notification.countDocuments({ organizationId: organization._id }), notificationCountAfterFirstReminders);
    for (const [type, userId] of [
      ["followup.reminder", users.sales._id],
      ["contract.expiry", users.sales._id],
      ["communication.reminder", users.manager._id],
    ]) {
      assert.ok(await Notification.exists({ organizationId: organization._id, userId, type }));
    }
    assert.ok(salesSocketNotifications.some((notification) => notification.type === "followup.reminder"));
    assert.ok(supportSocketNotifications.some((notification) => notification.type === "ticket.assigned"));
    assert.ok(await Lead.exists({ _id: reminderLeadId, followUpNotifiedAt: { $ne: null } }));

    const supportTestNotification = await createNotification({
      organizationId: organization._id,
      userId: users.support._id,
      type: "test.history",
      title: "History test",
      message: "Scoped notification history test",
      resourceType: "tickets",
      resourceId: ticketId,
    });
    const salesTestNotification = await createNotification({
      organizationId: organization._id,
      userId: users.sales._id,
      type: "test.history",
      title: "Other recipient test",
      message: "Must remain unread for the other recipient",
    });
    const supportUnread = await support.agent.get("/api/v1/crm/notifications?readStatus=unread&limit=1").set(support.headers);
    assert.equal(supportUnread.status, 200, supportUnread.text);
    assert.ok(supportUnread.body.data.total >= 1);
    assert.ok(supportUnread.body.data.items.every((item) => !item.readAt));
    const supportCannotReadSalesNotification = await call(support, "patch", `/api/v1/crm/notifications/${salesTestNotification._id}/read`, {});
    assert.equal(supportCannotReadSalesNotification.status, 404);
    const markedAllNotifications = await call(support, "patch", "/api/v1/crm/notifications/read-all", {});
    assert.equal(markedAllNotifications.status, 200, markedAllNotifications.text);
    assert.ok(markedAllNotifications.body.data.updatedCount >= 1);
    assert.ok(await Notification.exists({ _id: supportTestNotification._id, readAt: { $ne: null } }));
    assert.ok(await Notification.exists({ _id: salesTestNotification._id, readAt: null }));
    const noSupportUnread = await support.agent.get("/api/v1/crm/notifications?readStatus=unread").set(support.headers);
    assert.equal(noSupportUnread.body.data.total, 0);

    const reportTypes = ["sales", "leads", "revenue", "contracts", "customers", "tickets", "team"];
    const reportLabels = {
      sales: "Sales",
      leads: "Leads",
      revenue: "Revenue",
      contracts: "Contracts",
      customers: "Customers",
      tickets: "Support Tickets",
      team: "Team Performance",
    };
    const expectedReportRecords = {
      sales: { id: dealId, name: "Workflow opportunity", amount: 15000, currency: "EUR" },
      leads: { id: leadId, name: "Isolated Workflow Lead", amount: 15000, currency: "EUR" },
      revenue: { id: String(paymentResponse.body.data.item._id), name: "Payment", amount: 15000, currency: "EUR" },
      contracts: { id: String(contractId), name: "Workflow quotation", amount: 16720, currency: "EUR" },
      customers: { id: String(customerId), name: "Isolated Workflow Lead", amount: "", currency: "" },
      tickets: { id: String(ticketId), name: "Workflow support request", amount: "", currency: "" },
      team: { id: `${users.sales._id}-EUR`, name: `${users.sales.firstName} ${users.sales.lastName}`, amount: 15000, currency: "EUR" },
    };
    for (const type of reportTypes) {
      const reportActor = ["contracts", "tickets"].includes(type) ? admin : manager;
      for (const format of ["json", "csv", "xlsx", "pdf"]) {
        const reportUrl = `/api/v1/crm/reports/${type}/${format}?startDate=2000-01-01&endDate=2099-12-31`;
        const response = format === "xlsx" || format === "pdf"
          ? await downloadBinary(reportActor.agent, reportUrl, reportActor.headers)
          : await reportActor.agent.get(reportUrl).set(reportActor.headers);
        assert.equal(response.status, 200, `${type}/${format}: ${response.text}`);
        let reportItems;
        let reportTotals;
        if (format === "json") {
          reportItems = response.body.data.items;
          reportTotals = response.body.data.totalsByCurrency;
          assert.ok(Array.isArray(reportItems));
        }
        if (format === "csv") {
          assert.match(response.headers["content-type"], /text\/csv/);
          const csvRows = parseCsv(response.text);
          assert.equal(csvRows[0][0], `${reportLabels[type]} report`);
          assert.deepEqual(csvRows[1], ["id", "name", "status", "amount", "currency", "createdAt"]);
          reportItems = csvRows.slice(2).filter((row) => row[0] !== "TOTAL" && row[0] && row[0] !== "Totals by currency").map((row) => ({
            id: row[0], name: row[1], status: row[2], amount: row[3], currency: row[4],
          }));
          reportTotals = csvRows.filter((row) => row[0] === "TOTAL").map((row) => ({ currency: row[4], amount: Number(row[3]) }));
        }
        if (format === "xlsx") {
          assert.equal(response.body.subarray(0, 2).toString("ascii"), "PK");
          const workbook = new ExcelJS.Workbook();
          await workbook.xlsx.load(response.body);
          const sheet = workbook.getWorksheet(reportLabels[type]);
          assert.ok(sheet, `${type} workbook must have a report sheet`);
          assert.equal(sheet.getCell("A1").value, `${reportLabels[type]} report`);
          assert.deepEqual(sheet.getRow(2).values.slice(1), ["ID", "Name", "Status", "Amount", "Currency", "Created At"]);
          const workbookRows = Array.from({ length: Math.max(0, sheet.rowCount - 2) }, (_item, index) => sheet.getRow(index + 3).values.slice(1));
          reportItems = workbookRows.filter((row) => row[0] && row[0] !== "TOTAL" && row[0] !== "Totals by currency").map((row) => ({
            id: String(row[0]), name: row[1], status: row[2], amount: row[3], currency: row[4],
          }));
          reportTotals = workbookRows.filter((row) => row[0] === "TOTAL").map((row) => ({ currency: row[4], amount: Number(row[3]) }));
        }
        if (format === "pdf") {
          assert.match(response.headers["content-type"], /application\/pdf/);
          assert.match(response.body.toString("utf8", 0, 5), /%PDF-/);
          const text = extractPdfText(response.body);
          assert.match(text, new RegExp(`${reportLabels[type]} report`));
          assert.match(text, /records/);
          const expected = expectedReportRecords[type];
          assert.ok(text.includes(expected.name), `${type} PDF should include the report record name`);
          if (expected.currency) assert.ok(text.includes(expected.currency), `${type} PDF should include the record currency`);
          if (type === "revenue") {
            assert.ok(text.includes("USD: 450"), "revenue PDF should include the USD total");
            assert.ok(text.includes("EUR: 15100"), "revenue PDF should include the EUR total including legacy currency fallback");
          }
          continue;
        }
        const expected = expectedReportRecords[type];
        const found = reportItems.find((item) => item.id === expected.id);
        assert.ok(found, `${type}/${format} should include the expected record`);
        assert.equal(found.name, expected.name);
        assert.equal(Number(found.amount), Number(expected.amount));
        assert.equal(found.currency || "", expected.currency);
        const calculatedTotals = [...reportItems.reduce((totals, row) => {
          const amount = Number(row.amount);
          if (row.currency && Number.isFinite(amount)) totals.set(row.currency, (totals.get(row.currency) || 0) + amount);
          return totals;
        }, new Map())].map(([currency, amount]) => ({ currency, amount })).sort((left, right) => left.currency.localeCompare(right.currency));
        assert.deepEqual(reportTotals.sort((left, right) => left.currency.localeCompare(right.currency)), calculatedTotals);
      }
      const emptyBase = `/api/v1/crm/reports/${type}`;
      const emptyJson = await reportActor.agent.get(`${emptyBase}/json?startDate=2099-01-01&endDate=2099-12-31`).set(reportActor.headers);
      assert.equal(emptyJson.status, 200, emptyJson.text);
      assert.equal(emptyJson.body.data.items.length, 0);
      assert.deepEqual(emptyJson.body.data.totalsByCurrency, []);
      const emptyCsv = await reportActor.agent.get(`${emptyBase}/csv?startDate=2099-01-01&endDate=2099-12-31`).set(reportActor.headers);
      assert.equal(emptyCsv.status, 200, emptyCsv.text);
      assert.deepEqual(parseCsv(emptyCsv.text)[1], ["id", "name", "status", "amount", "currency", "createdAt"]);
      const emptyXlsx = await downloadBinary(reportActor.agent, `${emptyBase}/xlsx?startDate=2099-01-01&endDate=2099-12-31`, reportActor.headers);
      const emptyWorkbook = new ExcelJS.Workbook();
      await emptyWorkbook.xlsx.load(emptyXlsx.body);
      assert.equal(emptyWorkbook.getWorksheet(reportLabels[type]).getRow(2).getCell(1).value, "ID");
      const emptyPdf = await downloadBinary(reportActor.agent, `${emptyBase}/pdf?startDate=2099-01-01&endDate=2099-12-31`, reportActor.headers);
      assert.ok(extractPdfText(emptyPdf.body).includes(`${reportLabels[type]} report`));
    }

    const analyticsResponse = await manager.agent.get("/api/v1/crm/dashboard/analytics").set(manager.headers);
    assert.equal(analyticsResponse.status, 200, analyticsResponse.text);
    const revenueMetric = analyticsResponse.body.data.metrics.find((metric) => metric.title === "Recorded revenue");
    assert.ok(revenueMetric.value.some((item) => item.currency === "EUR" && item.amount === 15100));
    assert.ok(revenueMetric.value.some((item) => item.currency === "USD" && item.amount === 450));
    assert.deepEqual(analyticsResponse.body.data.forecast, [{ currency: "USD", amount: 1000 }]);
    assert.ok(analyticsResponse.body.data.revenue.find((item) => item.currency === "EUR").points.some((point) => point.amount === 15100));
    assert.ok(analyticsResponse.body.data.revenue.find((item) => item.currency === "USD").points.some((point) => point.amount === 450));
    assert.equal(analyticsResponse.body.data.leadConversionRate, 25);
    assert.equal(analyticsResponse.body.data.customerRetentionRate, 50);
    assert.equal(analyticsResponse.body.data.funnel.find((stage) => stage.stage === "Won").value, 1);
    const summaryResponse = await manager.agent.get("/api/v1/crm/dashboard/summary").set(manager.headers);
    assert.equal(summaryResponse.status, 200, summaryResponse.text);
    assert.equal(summaryResponse.body.data.metrics.revenue, null);
    assert.deepEqual(
      summaryResponse.body.data.metrics.revenueByCurrency.map(({ currency, amount }) => ({ currency, amount })).sort((left, right) => left.currency.localeCompare(right.currency)),
      [{ currency: "EUR", amount: 15100 }, { currency: "USD", amount: 450 }],
    );

    const deniedTicketCreate = await call(sales, "post", "/api/v1/crm/tickets", {
      subject: "Unauthorized ticket",
      description: "Permission check",
    });
    assert.equal(deniedTicketCreate.status, 403);
    const salesOwnCustomers = await sales.agent.get("/api/v1/crm/customers").set(sales.headers);
    assert.equal(salesOwnCustomers.status, 200);
    assert.ok(salesOwnCustomers.body.data.items.some((item) => String(item._id) === String(customerId)));

    const otherOrganization = await Organization.create({
      name: "Isolated Other Organization",
      slug: `crm-other-${crypto.randomBytes(6).toString("hex")}`,
    });
    const otherLead = await Lead.create({
      organizationId: otherOrganization._id,
      createdBy: users.admin._id,
      name: "Other organization lead",
    });
    const crossOrganizationRead = await admin.agent.get(`/api/v1/crm/leads/${otherLead._id}`).set(admin.headers);
    assert.equal(crossOrganizationRead.status, 404);
    const crossOrganizationSearch = await admin.agent.get("/api/v1/crm/search?q=Other%20organization%20lead").set(admin.headers);
    assert.equal(crossOrganizationSearch.status, 200, crossOrganizationSearch.text);
    assert.ok(!crossOrganizationSearch.body.data.items.some((item) => item.id === String(otherLead._id)));
    const archiveTarget = await call(admin, "post", "/api/v1/crm/leads", { name: "Archived workflow lead" });
    assert.equal(archiveTarget.status, 201, archiveTarget.text);
    const archiveResponse = await call(admin, "delete", `/api/v1/crm/leads/${archiveTarget.body.data.item._id}`, {});
    assert.equal(archiveResponse.status, 200, archiveResponse.text);
    assert.ok(archiveResponse.body.data.item.archivedAt);
    const archivedRead = await admin.agent.get(`/api/v1/crm/leads/${archiveTarget.body.data.item._id}`).set(admin.headers);
    assert.equal(archivedRead.status, 404);
    assert.ok(await Lead.exists({ _id: archiveTarget.body.data.item._id, archivedAt: { $ne: null } }));
    const activeLeads = await admin.agent.get("/api/v1/crm/leads").set(admin.headers);
    assert.equal(activeLeads.status, 200);
    assert.ok(!activeLeads.body.data.items.some((item) => String(item._id) === String(archiveTarget.body.data.item._id)));

    assert.equal(String((await Lead.findById(leadId)).convertedCustomer), String(customerId));
    assert.equal(await Deal.countDocuments({ _id: dealId, organizationId: organization._id, stage: "won" }), 1);
    assert.equal(await Project.countDocuments({ _id: projectId, deal: dealId }), 1);
    assert.equal(await Quotation.countDocuments({ _id: quotationId, status: "accepted" }), 1);
    assert.equal(await Contract.countDocuments({ _id: contractId, quotation: quotationId }), 1);
    assert.equal(await Payment.countDocuments({ customer: customerId }), 3);
    assert.equal(await SupportTicket.countDocuments({ _id: ticketId, status: "resolved" }), 1);
    assert.ok(await Notification.exists({ userId: users.support._id, resourceId: ticketId }));

    const logoutResponse = await call(manager, "post", "/api/v1/auth/logout", {});
    assert.equal(logoutResponse.status, 200, logoutResponse.text);
    const afterLogout = await manager.agent.get("/api/v1/auth/me").set(manager.headers);
    assert.equal(afterLogout.status, 401);
  } finally {
    emailService.sendOtp = originalSendOtp;
    emailService.sendInvitation = originalSendInvitation;
    emailService.sendVerification = originalSendVerification;
    await closeSocketTestServer();
    if (originalSocket === undefined) delete global.crmSocket;
    else global.crmSocket = originalSocket;
  }
});

after(async () => {
  emailService.sendOtp = originalSendOtp;
  emailService.sendInvitation = originalSendInvitation;
  emailService.sendVerification = originalSendVerification;
  await closeSocketTestServer();
  if (originalSocket === undefined) delete global.crmSocket;
  else global.crmSocket = originalSocket;
  if (databaseAvailable) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
