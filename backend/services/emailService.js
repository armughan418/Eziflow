const nodemailer = require("nodemailer");
const path = require("node:path");
const env = require("../config/env");
const AppError = require("../utils/appError");
const logger = require("../utils/logger");
const templates = require("../templates/emailTemplates");

let transporter;

// Render's free plan blocks SMTP ports, so production sends over Brevo's HTTPS API.
async function sendWithBrevo(to, subject, html, attachments) {
  const sender = env.EMAIL_FROM || env.EMAIL_USER;
  if (!sender) {
    throw new AppError(503, "Configure EMAIL_FROM for email delivery", "EMAIL_NOT_CONFIGURED");
  }

  const files = attachments.map((file) => ({
    name: file.filename,
    content: Buffer.from(file.content).toString("base64"),
  }));
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Ezitech Workflow", email: sender },
      to: [{ email: to }],
      subject,
      // The API has no inline (cid) images, so the logo is loaded from the frontend.
      htmlContent: html.replaceAll(`cid:${templates.LOGO_CID}`, `${env.FRONTEND_URL}/email-logo.jpg`),
      ...(files.length ? { attachment: files } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    logger.error({ status: response.status, providerCode: result.code }, "Email API request failed");
    throw new AppError(503, "Email could not be sent", "EMAIL_SEND_FAILED");
  }
  return { messageId: result.messageId };
}

function getTransporter() {
  if (!env.EMAIL_USER || !env.EMAIL_PASS) {
    throw new AppError(503, "Configure EMAIL_USER and EMAIL_PASS in backend/.env", "EMAIL_NOT_CONFIGURED");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    });
  }

  return transporter;
}

async function send(to, subject, html, attachments = []) {
  if (env.BREVO_API_KEY) return sendWithBrevo(to, subject, html, attachments);

  return getTransporter().sendMail({
    from: env.EMAIL_USER,
    to,
    subject,
    html,
    attachments: [
      {
        filename: "ezitech-logo.jpg",
        path: path.join(__dirname, "..", "email-assets", "logo.jpg"),
        cid: templates.LOGO_CID,
        contentType: "image/jpeg",
        contentDisposition: "inline",
      },
      ...attachments,
    ],
  });
}

module.exports = {
  sendInvitation: (to, name, url) => send(to, "Your Ezitech Workflow employee invitation", templates.invitation(name, url)),
  sendVerification: (to, name, url) => send(to, "Verify your Ezitech Workflow email", templates.verification(name, url)),
  sendOtp: (to, code) => send(to, "Your Ezitech Workflow verification code", templates.otp(code)),
  sendPasswordReset: (to, url) => send(to, "Reset your Ezitech Workflow password", templates.passwordReset(url)),
  sendPasswordChanged: (to, name) => send(to, "Your Ezitech Workflow password was changed", templates.passwordChanged(name)),
  sendNewDeviceNotice: (to, device) => send(to, "New Ezitech Workflow sign-in detected", templates.newDevice(device)),
  sendSecurityNotice: (to, body) => send(to, "Ezitech Workflow security notification", templates.securityNotice(body)),
  sendCrmEmail: (to, subject, message, attachments = []) => send(to, subject, templates.crmMessage(subject, message), attachments),
};
