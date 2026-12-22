const env = require("../config/env");
const AppError = require("../utils/appError");

const trustedOrigins = new Set(
  env.CORS_ALLOWED_ORIGINS.map((value) => new URL(value).origin),
);

function validateOrigin(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  let requestOrigin = req.get("origin");
  if (!requestOrigin && req.get("referer")) {
    try {
      requestOrigin = new URL(req.get("referer")).origin;
    } catch {
      return next(new AppError(403, "Untrusted request origin", "ORIGIN_NOT_ALLOWED"));
    }
  }
  if (!requestOrigin || !trustedOrigins.has(requestOrigin)) {
    return next(new AppError(403, "Untrusted request origin", "ORIGIN_NOT_ALLOWED"));
  }

  return next();
}

module.exports = validateOrigin;
