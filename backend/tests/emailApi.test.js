process.env.BREVO_API_KEY = "test-key";
process.env.EMAIL_FROM = "sender@example.test";
process.env.FRONTEND_URL = "https://app.example.test";
process.env.JWT_SECRET = "unit-test-email-secret-with-at-least-32-characters";

const test = require("node:test");
const assert = require("node:assert/strict");

const emailService = require("../services/emailService");
const originalFetch = global.fetch;

test("email is sent over the HTTPS API with attachments and a hosted logo", async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ messageId: "test" }), { status: 201 });
  };
  await emailService.sendCrmEmail("user@example.test", "Quote", "Attached.", [{ filename: "q.pdf", content: Buffer.from("%PDF") }]);
  const body = JSON.parse(request.options.body);
  assert.equal(request.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(body.sender.email, "sender@example.test");
  assert.match(body.htmlContent, /https:\/\/app\.example\.test\/email-logo\.jpg/);
  assert.deepEqual(body.attachment, [{ name: "q.pdf", content: Buffer.from("%PDF").toString("base64") }]);
});

test("an API rejection surfaces as an error", async () => {
  global.fetch = async () => new Response(JSON.stringify({ code: "unauthorized" }), { status: 401 });
  await assert.rejects(emailService.sendOtp("user@example.test", "123456"), { code: "EMAIL_SEND_FAILED" });
});

test.after(() => {
  global.fetch = originalFetch;
});
