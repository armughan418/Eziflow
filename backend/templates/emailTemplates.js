const LOGO_CID = "ezitech-logo";
const BRAND_BLUE = "#246BE0";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function emailLayout(title, content, preview = title) {
  const safeTitle = escapeHtml(title);
  const safePreview = escapeHtml(preview);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${safePreview}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f6fb">
      <tr>
        <td align="center" style="padding:32px 16px">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
            <tr>
              <td style="padding:22px 30px;background:${BRAND_BLUE}">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding-right:14px">
                      <img src="cid:${LOGO_CID}" width="54" height="54" alt="Ezitech Workflow" style="display:block;width:54px;height:54px;border:0;border-radius:8px">
                    </td>
                    <td style="color:#ffffff">
                      <div style="font-size:18px;font-weight:700;letter-spacing:1px">EZITECH</div>
                      <div style="padding-top:4px;font-size:11px;letter-spacing:1.6px">WORKFLOW</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 30px 28px">
                <h1 style="margin:0 0 18px;font-size:23px;line-height:1.35;color:#172b4d">${safeTitle}</h1>
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 30px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:1.6">
                <p style="margin:0 0 6px">This is an automated message from Ezitech Workflow.</p>
                <p style="margin:0">If you did not request this, contact your organization administrator. Please do not reply to this email.</p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0;color:#94a3b8;font-size:11px">© Ezitech Workflow</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function actionButton(url, label) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0">
    <tr>
      <td align="center" bgcolor="${BRAND_BLUE}" style="border-radius:8px">
        <a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

function messageTemplate(title, body, actionUrl, actionLabel) {
  const safeBody = escapeHtml(body).replace(/\r?\n/g, "<br>");
  const action = actionUrl ? actionButton(actionUrl, actionLabel) : "";
  const content = `<p style="margin:0;font-size:15px;line-height:1.7;color:#475569">${safeBody}</p>${action}
    <p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#64748b">For your security, only use links you expected to receive.</p>`;
  return emailLayout(title, content);
}

function otp(code) {
  const content = `<p style="margin:0;font-size:15px;line-height:1.7;color:#475569">Use this one-time code to finish signing in to your Ezitech Workflow account.</p>
    <div style="margin:24px 0;padding:18px;text-align:center;background:#eff6ff;border:1px solid #dbeafe;border-radius:8px">
      <span style="font-size:30px;font-weight:700;letter-spacing:8px;color:${BRAND_BLUE}">${escapeHtml(code)}</span>
    </div>
    <p style="margin:0;font-size:14px;line-height:1.7;color:#475569">This code expires in 5 minutes. Never share it with anyone, including someone claiming to be from Ezitech.</p>`;
  return emailLayout("Your sign-in verification code", content, "Your secure Ezitech Workflow sign-in code.");
}

function crmMessage(subject, message) {
  const content = `<p style="margin:0;font-size:15px;line-height:1.7;color:#475569">${escapeHtml(message).replace(/\r?\n/g, "<br>")}</p>`;
  return emailLayout(subject, content);
}

module.exports = {
  LOGO_CID,
  invitation: (name, url) => messageTemplate("You are invited to Ezitech Workflow", `Hello ${name}, accept your employee invitation to set up your account.`, url, "Accept invitation"),
  verification: (name, url) => messageTemplate("Verify your email address", `Hello ${name}, verify your email address to activate your CRM account.`, url, "Verify email"),
  otp,
  passwordReset: (url) => messageTemplate("Reset your password", "Use the secure link below to choose a new password. The link expires in 15 minutes.", url, "Reset password"),
  passwordChanged: (name) => messageTemplate("Your password was changed", `Hello ${name}, your CRM password was changed. If this was not you, contact your administrator immediately.`, null, null),
  newDevice: (device) => messageTemplate("New sign-in detected", `A sign-in was detected from ${device}. Review your active sessions if this was not you.`, null, null),
  securityNotice: (body) => messageTemplate("Security notification", body, null, null),
  crmMessage,
};
