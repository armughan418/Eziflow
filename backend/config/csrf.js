const { doubleCsrf } = require("csrf-csrf");
const crypto = require("crypto");
const env = require("./env");

const csrfSecret = crypto.createHmac("sha256", env.JWT_SECRET).update("csrf-signing-key").digest("hex");
const csrf = doubleCsrf({
  getSecret: () => csrfSecret,
  getSessionIdentifier: (req) => req.cookies.csrfContext || req.ip || "anonymous",
  cookieName: env.COOKIE_SECURE ? "__Secure-csrfToken" : "csrfToken",
  cookieOptions: {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/api/v1",
  },
  getCsrfTokenFromRequest: (req) => req.headers["x-csrf-token"],
  errorConfig: {
    statusCode: 403,
    message: "Invalid CSRF token",
    code: "CSRF_INVALID",
  },
});

module.exports = csrf;
