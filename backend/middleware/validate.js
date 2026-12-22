const AppError = require("../utils/appError");

function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new AppError(400, "Invalid request data", "VALIDATION_ERROR"));
    }

    req.body = result.data;
    return next();
  };
}

function validateParams(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(new AppError(400, "Invalid route parameters", "VALIDATION_ERROR"));
    }

    req.params = result.data;
    return next();
  };
}

module.exports = { validateBody, validateParams };
