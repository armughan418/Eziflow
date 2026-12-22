const logger = require("../utils/logger");

function notFound(_req, res) {
  return res.status(404).json({
    success: false,
    message: "Route not found",
    code: "NOT_FOUND",
  });
}

function errorHandler(error, req, res, _next) {
  const isClientInputError = error.name === "CastError" || error.name === "ValidationError";
  const isDuplicate = error.code === 11000;
  const statusCode = isDuplicate ? 409 : isClientInputError ? 400 : error.statusCode || error.status || 500;
  const code = isDuplicate
    ? "DUPLICATE_RESOURCE"
    : isClientInputError
      ? "VALIDATION_ERROR"
      : error.code || "INTERNAL_SERVER_ERROR";

  if (statusCode >= 500) {
    logger.error({ err: error, method: req.method, path: req.path }, "Request failed");
  }

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "An unexpected error occurred" : error.message || "Invalid request",
    code,
  });
}

module.exports = { notFound, errorHandler };
