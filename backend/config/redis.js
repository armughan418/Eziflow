const { createClient } = require("redis");
const env = require("./env");
const logger = require("../utils/logger");
const { validateRedisUrl } = require("../utils/redisUrl");

let client = null;

async function connectRedis() {
  if (!env.REDIS_URL) {
    logger.info("REDIS_URL is not configured; dashboard reads will use MongoDB");
    return null;
  }

  try {
    validateRedisUrl(env.REDIS_URL);
  } catch {
    logger.warn({ code: "REDIS_URL_INVALID" }, "Redis URL is invalid; dashboard reads will use MongoDB");
    return null;
  }

  client = createClient({
    url: env.REDIS_URL,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: () => false,
    },
  });
  client.on("error", (error) => logger.warn(
    { code: error.code || error.name || "REDIS_ERROR" },
    "Redis connection error; MongoDB remains available",
  ));

  try {
    await client.connect();
    logger.info("Redis dashboard cache connected");
    return client;
  } catch (error) {
    logger.warn(
      { code: error.code || error.name || "REDIS_ERROR" },
      "Redis unavailable; dashboard reads will use MongoDB",
    );
    client = null;
    return null;
  }
}

async function getCache(key) {
  if (!client?.isReady) return null;
  try {
    return await client.get(key);
  } catch (error) {
    logger.warn({ code: error.code || error.name || "REDIS_ERROR" }, "Redis cache read failed");
    return null;
  }
}

async function setCache(key, value, seconds = 60) {
  if (!client?.isReady) return;
  try {
    await client.set(key, JSON.stringify(value), { EX: seconds });
  } catch (error) {
    logger.warn({ code: error.code || error.name || "REDIS_ERROR" }, "Redis cache write failed");
  }
}

async function invalidateDashboardCache(organizationId) {
  if (!client?.isReady) return;
  try {
    const keys = [];
    for await (const key of client.scanIterator({ MATCH: `crm:dashboard:${organizationId}:*`, COUNT: 100 })) keys.push(key);
    for await (const key of client.scanIterator({ MATCH: `crm:analytics:${organizationId}:*`, COUNT: 100 })) keys.push(key);
    if (keys.length) await client.del(keys);
  } catch (error) {
    logger.warn({ code: error.code || error.name || "REDIS_ERROR" }, "Redis dashboard cache invalidation failed");
  }
}

async function closeRedis() {
  if (client?.isOpen) await client.quit();
  client = null;
}

module.exports = { connectRedis, getCache, setCache, invalidateDashboardCache, closeRedis };
