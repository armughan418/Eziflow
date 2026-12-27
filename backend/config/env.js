const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { z } = require("zod");

const envPath = path.join(__dirname, "..", ".env");
dotenv.config({ path: envPath });

function getOrCreateJwtSecret() {
  const fileContents = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const fileValues = dotenv.parse(fileContents);
  const existingSecret = process.env.JWT_SECRET || fileValues.JWT_SECRET;
  if (existingSecret) {
    process.env.JWT_SECRET = existingSecret;
    return existingSecret;
  }

  const generatedSecret = crypto.randomBytes(48).toString("base64url");
  const updatedContents = /^\s*JWT_SECRET\s*=.*$/m.test(fileContents)
    ? fileContents.replace(/^\s*JWT_SECRET\s*=.*$/m, `JWT_SECRET=${generatedSecret}`)
    : `${fileContents}${fileContents && !fileContents.endsWith("\n") ? "\n" : ""}JWT_SECRET=${generatedSecret}\n`;
  fs.writeFileSync(envPath, updatedContents, { mode: 0o600 });
  process.env.JWT_SECRET = generatedSecret;
  return generatedSecret;
}

const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || process.env.DB_URL;
const jwtSecret = getOrCreateJwtSecret();
const parsed = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  EMAIL_USER: z.string().optional(),
  EMAIL_PASS: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  EMAIL_FROM: z.union([z.string().email(), z.literal("")]).optional(),
  REDIS_URL: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CRM_REPORT_CURRENCY: z.string().min(3).max(8).default("USD"),
  ADMIN_EMAIL: z.union([z.string().email(), z.literal("")]).optional(),
  ADMIN_PASSWORD: z.string().optional(),
  ORGANIZATION_NAME: z.string().optional(),
}).safeParse({
  ...process.env,
  MONGO_URI: mongoUri,
  JWT_SECRET: jwtSecret,
  EMAIL_USER: process.env.EMAIL_USER || process.env.SMTP_USER,
  EMAIL_PASS: process.env.EMAIL_PASS || process.env.SMTP_PASSWORD,
});

if (!parsed.success) {
  const invalidKeys = parsed.error.issues.map((issue) => issue.path.join("."));
  throw new Error(`Invalid backend environment configuration: ${invalidKeys.join(", ")}`);
}

if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long");
}

const values = parsed.data;
const allowedOrigins = [
  values.FRONTEND_URL,
  ...(values.CORS_ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
].map((origin) => {
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTP(S) origins");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTP(S) origins");
  }
  return url.origin;
});

module.exports = Object.freeze({
  ...values,
  MONGO_URI: mongoUri || "mongodb://127.0.0.1:27017/ezitech_crm",
  JWT_SECRET: jwtSecret,
  EMAIL_USER: values.EMAIL_USER || "",
  EMAIL_PASS: values.EMAIL_PASS || "",
  REDIS_URL: values.REDIS_URL || "",
  CLOUDINARY_CLOUD_NAME: values.CLOUDINARY_CLOUD_NAME || "",
  CLOUDINARY_API_KEY: values.CLOUDINARY_API_KEY || "",
  CLOUDINARY_API_SECRET: values.CLOUDINARY_API_SECRET || "",
  CORS_ALLOWED_ORIGINS: [...new Set(allowedOrigins)],
  COOKIE_SECURE: values.NODE_ENV === "production",
});
