const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const templates = require("../templates/emailTemplates");

const logoPath = path.join(__dirname, "..", "email-assets", "logo.jpg");

test("all account and security emails use the Ezitech branded layout and inline logo", () => {
  const samples = [
    templates.invitation("Sam", "https://crm.example.test/invite?token=abc"),
    templates.verification("Sam", "https://crm.example.test/verify?token=abc"),
    templates.otp("123456"),
    templates.passwordReset("https://crm.example.test/reset?token=abc"),
    templates.passwordChanged("Sam"),
    templates.newDevice("Chrome on Windows"),
    templates.securityNotice("Review your active sessions."),
    templates.crmMessage("Quotation update", "Your quotation is ready."),
  ];

  assert.ok(fs.existsSync(logoPath), "email logo asset must exist in the backend deployment");
  for (const html of samples) {
    assert.match(html, /src="cid:ezitech-logo"/);
    assert.match(html, /EZITECH/);
    assert.match(html, /WORKFLOW/);
    assert.match(html, /Ezitech Workflow/);
    assert.match(html, /#246BE0/);
    assert.match(html, /viewport/);
  }
});

test("email templates safely escape dynamic content and links", () => {
  const html = templates.invitation('<img src=x onerror="alert(1)">', "https://crm.example.test/invite?a=1&b=2");

  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /href="https:\/\/crm\.example\.test\/invite\?a=1&amp;b=2"/);
  assert.doesNotMatch(html, /<img src=x onerror=/);
});

test("OTP email highlights its code and states expiry and handling guidance", () => {
  const html = templates.otp("123456");

  assert.match(html, /letter-spacing:8px/);
  assert.match(html, />123456</);
  assert.match(html, /expires in 5 minutes/);
  assert.match(html, /Never share it/);
});

test("CRM messages escape user-provided text within the shared branded template", () => {
  const html = templates.crmMessage("<Quotation>", "Please review <script>alert(1)</script>");

  assert.match(html, /&lt;Quotation&gt;/);
  assert.match(html, /Please review &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});
