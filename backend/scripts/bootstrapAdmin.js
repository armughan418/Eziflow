require("../config/env");

const bcrypt = require("bcryptjs");
const Organization = require("../models/Organization");
const User = require("../models/User");
const env = require("../config/env");
const connectDB = require("../config/db");
const { assertPasswordPolicy } = require("../utils/passwordPolicy");

async function bootstrapAdmin({
  email: adminEmail = env.ADMIN_EMAIL,
  password: adminPassword = env.ADMIN_PASSWORD,
  organizationName = env.ORGANIZATION_NAME,
} = {}) {
  if (!adminEmail || !adminPassword || !organizationName) {
    throw new Error("Set ADMIN_EMAIL, ADMIN_PASSWORD, and ORGANIZATION_NAME before bootstrapping");
  }
  assertPasswordPolicy(adminPassword);
  const email = adminEmail.toLowerCase();
  if (await User.exists({ email })) {
    throw new Error("An account already exists for ADMIN_EMAIL");
  }
  const slug = organizationName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  if (!slug) {
    throw new Error("ORGANIZATION_NAME must contain letters or numbers");
  }

  const organization = await Organization.create({
    name: organizationName,
    slug,
    status: "active",
  });
  const password = await bcrypt.hash(adminPassword, env.BCRYPT_SALT_ROUNDS);
  try {
    await User.create({
      firstName: "Organization",
      lastName: "Administrator",
      email,
      password,
      role: "ADMIN",
      organizationId: organization._id,
      isEmailVerified: true,
      status: "active",
    });
  } catch (error) {
    await Organization.deleteOne({ _id: organization._id });
    throw error;
  }
  return { organization, user: await User.findOne({ email }) };
}

if (require.main === module) {
  connectDB()
    .then(bootstrapAdmin)
    .then(() => {
      console.info("Initial organization administrator created.");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Admin bootstrap failed:", error.message);
      process.exitCode = 1;
    });
}

module.exports = { bootstrapAdmin };
