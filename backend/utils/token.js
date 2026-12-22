const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const Bowser = require("bowser");
const env = require("../config/env");
const Session = require("../models/Session");
const AppError = require("./appError");

const SESSION_LENGTH_MS = 24 * 60 * 60 * 1000;
const MFA_LENGTH_MS = 5 * 60 * 1000;
const authCookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  path: "/api/v1",
};
const mfaCookieOptions = {
  ...authCookieOptions,
  path: "/api/v1/auth/mfa",
  maxAge: MFA_LENGTH_MS,
};

function hashOneTimeToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function parseDevice(req) {
  const userAgent = (req.get("user-agent") || "").slice(0, 512);
  const parsed = Bowser.getParser(userAgent).getResult();
  const browser = parsed.browser.name || "Unknown browser";
  const operatingSystem = parsed.os.name || "Unknown operating system";
  const deviceType = parsed.platform.type || "desktop";

  return {
    deviceName: `${browser} on ${operatingSystem}`.slice(0, 120),
    deviceType,
    browser: browser.slice(0, 120),
    operatingSystem: operatingSystem.slice(0, 120),
    ipAddress: (req.ip || "").slice(0, 64),
  };
}

async function createAuthenticatedSession({ user, req }) {
  const session = await Session.create({
    userId: user._id,
    organizationId: user.organizationId,
    ...parseDevice(req),
    lastActivity: new Date(),
    expiresAt: new Date(Date.now() + SESSION_LENGTH_MS),
  });
  return session;
}

function createAuthToken(user, session) {
  return jwt.sign(
    { orgId: String(user.organizationId), sid: String(session._id) },
    env.JWT_SECRET,
    {
      algorithm: "HS256",
      subject: String(user._id),
      expiresIn: "24h",
    },
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
}

function setAuthCookie(res, token) {
  res.cookie("authToken", token, {
    ...authCookieOptions,
    maxAge: SESSION_LENGTH_MS,
  });
}

function setMfaChallengeCookie(res, challengeToken) {
  res.cookie("mfaChallenge", challengeToken, mfaCookieOptions);
}

function readMfaChallengeCookie(req) {
  const challengeToken = req.cookies?.mfaChallenge;
  if (!challengeToken) {
    throw new AppError(401, "Verification challenge expired", "MFA_CHALLENGE_EXPIRED");
  }
  return challengeToken;
}

function clearAuthCookies(res) {
  res.clearCookie("authToken", authCookieOptions);
  clearMfaChallengeCookie(res);
}

function clearMfaChallengeCookie(res) {
  res.clearCookie("mfaChallenge", { ...mfaCookieOptions, maxAge: undefined });
}

module.exports = {
  SESSION_LENGTH_MS,
  MFA_LENGTH_MS,
  authCookieOptions,
  createAuthenticatedSession,
  createAuthToken,
  verifyAuthToken,
  setAuthCookie,
  setMfaChallengeCookie,
  readMfaChallengeCookie,
  clearAuthCookies,
  clearMfaChallengeCookie,
  hashOneTimeToken,
};
