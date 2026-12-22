const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateRedisUrl } = require("../utils/redisUrl");

test("Redis URL validation accepts redis and TLS Redis protocols", () => {
  assert.equal(validateRedisUrl("redis://localhost:6379").protocol, "redis:");
  assert.equal(validateRedisUrl("rediss://cache.example.test:6380").protocol, "rediss:");
});

test("Redis URL validation rejects malformed or unrelated protocols", () => {
  for (const value of ["not-a-url", "http://localhost:6379", "redis:///missing-host"]) {
    assert.throws(() => validateRedisUrl(value), { code: "REDIS_URL_INVALID" });
  }
});
