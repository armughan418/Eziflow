process.env.EMAIL_USER = "crm-mail-test@example.test";
process.env.EMAIL_PASS = "test-only-not-a-real-password";
process.env.JWT_SECRET = "unit-test-email-secret-with-at-least-32-characters";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const nodemailer = require("nodemailer");
const originalCreateTransport = nodemailer.createTransport;
const messages = [];

nodemailer.createTransport = () => ({
  sendMail: async (message) => {
    messages.push(message);
    return { messageId: "isolated-email-template-test" };
  },
});

const emailService = require("../services/emailService");

test("email service embeds the logo for account and customer CRM emails", async () => {
  await emailService.sendOtp("user@example.test", "246810");
  await emailService.sendCrmEmail(
    "customer@example.test",
    "Quotation details",
    "Your quotation is attached.",
    [{ filename: "quotation.pdf", content: Buffer.from("%PDF-test") }],
  );

  assert.equal(messages.length, 2);
  for (const message of messages) {
    assert.match(message.html, /src="cid:ezitech-logo"/);
    assert.equal(message.attachments[0].cid, "ezitech-logo");
    assert.equal(message.attachments[0].contentType, "image/jpeg");
    assert.equal(message.attachments[0].contentDisposition, "inline");
    assert.ok(fs.existsSync(message.attachments[0].path));
  }
  assert.equal(messages[1].attachments[1].filename, "quotation.pdf");
});

test.after(() => {
  nodemailer.createTransport = originalCreateTransport;
});
