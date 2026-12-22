const { rateLimit } = require("express-rate-limit");

function createRateLimiter(windowMs, limit) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again later.",
      code: "RATE_LIMITED",
    },
  });
}

module.exports = {
  loginLimiter: createRateLimiter(15 * 60 * 1000, 10),
  otpLimiter: createRateLimiter(15 * 60 * 1000, 8),
  passwordLimiter: createRateLimiter(60 * 60 * 1000, 8),
  generalLimiter: createRateLimiter(15 * 60 * 1000, 300),
};
