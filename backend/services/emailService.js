const nodemailer = require("nodemailer");
const path = require("node:path");
const env = require("../config/env");
const AppError = require("../utils/appError");
const templates = require("../templates/emailTemplates");

let transporter;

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
