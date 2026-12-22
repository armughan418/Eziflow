const { getCloudinary, createSignedUrl } = require("../config/cloudinary");
const AppError = require("../utils/appError");

const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const maximumSize = 10 * 1024 * 1024;

function validateDocument(file) {
  if (!file) throw new AppError(400, "Select a document to upload", "DOCUMENT_REQUIRED");
  if (!allowedTypes.has(file.mimetype)) {
    throw new AppError(400, "Upload a PDF, JPEG, PNG, or Word document", "DOCUMENT_TYPE_NOT_ALLOWED");
  }
  if (file.size > maximumSize) {
    throw new AppError(400, "Documents must be 10 MB or smaller", "DOCUMENT_TOO_LARGE");
  }
}

async function uploadDocument(file, folder) {
  validateDocument(file);
  const provider = getCloudinary();
  const result = await new Promise((resolve, reject) => {
    const stream = provider.uploader.upload_stream(
      { folder: `ezitech-crm/${folder}`, type: "authenticated", resource_type: "auto" },
      (error, uploaded) => (error ? reject(error) : resolve(uploaded)),
    );
    stream.end(file.buffer);
  });

  return {
    name: file.originalname.slice(0, 200),
    url: createSignedUrl(result.public_id, result.resource_type),
    publicId: result.public_id,
    resourceType: result.resource_type,
  };
}

module.exports = { uploadDocument, createSignedUrl };
