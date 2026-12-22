const { test } = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "isolated-redis-fallback-test-secret-32-characters";
process.env.REDIS_URL = "redis://127.0.0.1:1";

const redis = require("../config/redis");

test("unavailable Redis falls back without blocking dashboard cache access", async () => {
  assert.equal(await redis.connectRedis(), null);
  assert.equal(await redis.getCache("crm:test"), null);
  await redis.setCache("crm:test", { value: 1 });
  await redis.invalidateDashboardCache("isolated-organization");
  await redis.closeRedis();
});
