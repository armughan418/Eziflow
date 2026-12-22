function validateRedisUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    const error = new Error("REDIS_URL must be a valid redis:// or rediss:// URL");
    error.code = "REDIS_URL_INVALID";
    throw error;
  }
  if (!["redis:", "rediss:"].includes(url.protocol) || !url.hostname) {
    const error = new Error("REDIS_URL must be a valid redis:// or rediss:// URL");
    error.code = "REDIS_URL_INVALID";
    throw error;
  }
  return url;
}

module.exports = { validateRedisUrl };
