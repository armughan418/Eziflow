const test = require("node:test");
const assert = require("node:assert/strict");
const { assertDemoSeedAllowed } = require("../scripts/seedDemoData");

test("demo seeding requires explicit confirmation", () => {
  assert.throws(
    () => assertDemoSeedAllowed({ nodeEnv: "development", confirmation: undefined }),
    /Set SEED_DEMO_DATA=true/,
  );
});

test("demo seeding is blocked in production even when confirmed", () => {
  assert.throws(
    () => assertDemoSeedAllowed({ nodeEnv: "production", confirmation: "true" }),
    /cannot be seeded when NODE_ENV is production/,
  );
});

test("demo seeding is allowed in a confirmed non-production environment", () => {
  assert.doesNotThrow(() => assertDemoSeedAllowed({ nodeEnv: "development", confirmation: "true" }));
});
