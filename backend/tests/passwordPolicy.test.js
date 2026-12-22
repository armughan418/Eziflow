const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { assertPasswordPolicy } = require("../utils/passwordPolicy");

test("password policy accepts a 12-character passphrase", () => {
  assert.doesNotThrow(() => assertPasswordPolicy("correct horse battery"));
});

test("password policy rejects short and over-72-byte UTF-8 passwords", () => {
  assert.throws(() => assertPasswordPolicy("short"), { code: "PASSWORD_POLICY_VIOLATION" });
  assert.throws(() => assertPasswordPolicy("é".repeat(37)), { code: "PASSWORD_POLICY_VIOLATION" });
});

test("bcryptjs asynchronously hashes and verifies the password", async () => {
  const password = "a secure unique test passphrase";
  const hash = await bcrypt.hash(password, 12);
  assert.notEqual(hash, password);
  assert.equal(await bcrypt.compare(password, hash), true);
  assert.equal(await bcrypt.compare("a different passphrase", hash), false);
});
