const pino = require("pino");

module.exports = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers.x-csrf-token",
      "res.headers.set-cookie",
      "password",
      "otp",
      "token",
      "refreshToken",
      "accessToken",
      "authToken",
      "mfaChallenge",
    ],
    censor: "[REDACTED]",
  },
});
