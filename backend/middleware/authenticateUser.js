const User = require("../models/User");
const Organization = require("../models/Organization");
const Session = require("../models/Session");
const AppError = require("../utils/appError");
const { verifyAuthToken, clearAuthCookies } = require("../utils/token");

async function authenticateUser(req, res, next) {
  const token = req.cookies?.authToken;
  if (!token) {
    return next(new AppError(401, "Authentication required", "UNAUTHENTICATED"));
  }

  let claims;
  try {
    claims = verifyAuthToken(token);
  } catch (error) {
    clearAuthCookies(res);
    const code = error.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "TOKEN_INVALID";
    return next(new AppError(401, "Your session has expired. Please sign in again.", code));
  }

  if (!claims.sub || !claims.orgId || !claims.sid) {
    clearAuthCookies(res);
    return next(new AppError(401, "Authentication required", "TOKEN_INVALID"));
  }

  try {
    const [session, user, organization] = await Promise.all([
      Session.findOne({
        _id: claims.sid,
        userId: claims.sub,
        organizationId: claims.orgId,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }),
      User.findOne({
        _id: claims.sub,
        organizationId: claims.orgId,
        status: "active",
      }),
      Organization.findOne({ _id: claims.orgId, status: "active" }),
    ]);

    if (!session || !user || !organization) {
      clearAuthCookies(res);
      return next(new AppError(401, "Your session is no longer active", "SESSION_REVOKED"));
    }

    req.auth = {
      userId: String(user._id),
      organizationId: String(organization._id),
      sessionId: String(session._id),
    };
    req.user = user;
    req.organization = organization;
    req.session = session;
    session.lastActivity = new Date();
    await session.save();
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { authenticateUser };
