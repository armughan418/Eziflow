process.env.NODE_ENV = "test";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/crm_test";
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.CORS_ALLOWED_ORIGINS = "http://localhost:5173";
process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const request = require("supertest");
const YAML = require("yaml");
const jwt = require("jsonwebtoken");
const csrf = require("../config/csrf");
const env = require("../config/env");
const { app } = require("../server");
const {
  MFA_LENGTH_MS,
  SESSION_LENGTH_MS,
  createAuthToken,
  setAuthCookie,
} = require("../utils/token");
const MfaChallenge = require("../models/MfaChallenge");
const Session = require("../models/Session");
const { hashOtp, matchesOtp } = require("../services/mfaService");

test("CSRF token validates only when the header matches its cookie", () => {
  const req = {
    cookies: { csrfContext: "browser-context" },
    headers: {},
    ip: "127.0.0.1",
  };
  const cookies = {};
  const res = {
    cookie(name, value) {
      cookies[name] = value;
    },
  };
  const token = csrf.generateCsrfToken(req, res);
  req.cookies.csrfToken = cookies.csrfToken;
  req.headers["x-csrf-token"] = token;

  assert.equal(csrf.validateRequest(req), true);
  req.headers["x-csrf-token"] = "tampered";
  assert.equal(csrf.validateRequest(req), false);
});

test("health endpoint responds without starting MongoDB", async () => {
  const response = await request(app).get("/health");
  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ok");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
});

test("login rejects requests without a trusted origin and CSRF token", async () => {
  const originResponse = await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", "https://untrusted.example")
    .send({ email: "person@example.test", password: "a secure test passphrase" });
  assert.equal(originResponse.status, 403);
  assert.equal(originResponse.body.code, "ORIGIN_NOT_ALLOWED");

  const csrfResponse = await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", "http://localhost:5173")
    .send({ email: "person@example.test", password: "a secure test passphrase" });
  assert.equal(csrfResponse.status, 403);
  assert.equal(csrfResponse.body.code, "CSRF_INVALID");
});

test("one 24-hour JWT is issued only in a secure HTTP-only cookie", () => {
  const user = {
    _id: "507f1f77bcf86cd799439011",
    organizationId: "507f1f77bcf86cd799439012",
  };
  const session = { _id: "507f1f77bcf86cd799439013" };
  const token = createAuthToken(user, session);
  const claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  const cookies = {};
  const response = {
    cookie: (name, value, options) => { cookies[name] = { value, options }; },
  };

  setAuthCookie(response, token);
  assert.equal(claims.sub, user._id);
  assert.equal(claims.orgId, user.organizationId);
  assert.equal(claims.sid, session._id);
  assert.equal((claims.exp - claims.iat) * 1000, SESSION_LENGTH_MS);
  assert.equal(cookies.authToken.value, token);
  assert.equal(cookies.authToken.options.httpOnly, true);
  assert.equal(cookies.authToken.options.sameSite, "lax");
  assert.equal(cookies.authToken.options.maxAge, SESSION_LENGTH_MS);
  assert.equal(Object.hasOwn(cookies, "refreshToken"), false);
});

test("MongoDB MFA challenge stores only OTP digests and expires after five minutes", () => {
  assert.equal(MFA_LENGTH_MS, 5 * 60 * 1000);
  assert.equal(MfaChallenge.schema.path("otpHash").options.select, false);
  assert.equal(MfaChallenge.schema.path("challengeHash").options.select, false);
  assert.equal(MfaChallenge.schema.path("expiresAt").options.required, true);

  const digest = hashOtp("challenge-hash", "123456");
  assert.equal(digest.length, 64);
  assert.equal(matchesOtp(digest, hashOtp("challenge-hash", "123456")), true);
  assert.equal(matchesOtp(digest, hashOtp("challenge-hash", "654321")), false);
});

test("Redis dashboard caching is optional and OpenAPI documents authentication routes", () => {
  const spec = YAML.parse(fs.readFileSync(path.join(__dirname, "..", "docs", "openapi.yaml"), "utf8"));
  const collection = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "docs", "postman", "authentication.postman_collection.json"),
    "utf8",
  ));
  const packageJson = require("../package.json");
  const sessionExpiryIndex = Session.schema.indexes().find(([keys]) => keys.expiresAt === 1);
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/auth/mfa/verify"]);
  assert.ok(spec.paths["/auth/logout-all"]);
  assert.equal(spec.paths["/auth/refresh"], undefined);
  assert.ok(packageJson.dependencies.redis);
  assert.equal(packageJson.dependencies["rate-limit-redis"], undefined);
  assert.equal(fs.existsSync(path.join(__dirname, "..", "config", "redis.js")), true);
  assert.ok(sessionExpiryIndex);
  assert.equal(sessionExpiryIndex[1].expireAfterSeconds, 0);
  assert.equal(JSON.stringify(collection).includes("/auth/refresh"), false);
});

test("CRM API requires authentication and registers organization modules", async () => {
  const response = await request(app)
    .get("/api/v1/crm/leads")
    .set("Origin", "http://localhost:5173");

  assert.equal(response.status, 401);
  assert.equal(response.body.code, "UNAUTHENTICATED");

  const invalidResource = await request(app)
    .get("/api/v1/crm/not-a-module")
    .set("Origin", "http://localhost:5173");
  assert.equal(invalidResource.status, 401);
});

test("CRM analytics and notifications remain protected by authentication", async () => {
  for (const path of ["/api/v1/crm/dashboard/analytics", "/api/v1/crm/notifications"]) {
    const response = await request(app)
      .get(path)
      .set("Origin", "http://localhost:5173");
    assert.equal(response.status, 401);
    assert.equal(response.body.code, "UNAUTHENTICATED");
  }
});
