const cloudinary = require("cloudinary").v2;
const env = require("./env");
const AppError = require("../utils/appError");

function isConfigured() {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

function getCloudinary() {
  if (!isConfigured()) {
    throw new AppError(503, "Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to upload documents", "CLOUDINARY_NOT_CONFIGURED");
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
}

function createSignedUrl(publicId, resourceType = "raw") {
  return getCloudinary().url(publicId, {
    type: "authenticated",
    resource_type: resourceType,
    sign_url: true,
    secure: true,
    expires_at: Math.floor(Date.now() / 1000) + 10 * 60,
  });
}

module.exports = { getCloudinary, createSignedUrl, isConfigured };
