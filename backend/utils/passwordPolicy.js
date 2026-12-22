const AppError = require("./appError");

function assertPasswordPolicy(password) {
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new AppError(
      400,
      "Password must be at least 12 characters and no more than 72 UTF-8 bytes",
      "PASSWORD_POLICY_VIOLATION",
    );
  }
}

module.exports = { assertPasswordPolicy };
