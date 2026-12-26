const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const adminAccountDeactivatedEmail = ({ adminName, reason = "", approvedRequest = false }) => {
  const safeReason = escapeHtml(reason.trim());
  const reasonBlock = safeReason
    ? `<div style="background:#fef2f2;border-left:4px solid #ef4444;border-radius:8px;padding:14px 16px;margin:18px 0;">
         <strong style="color:#991b1b;font-size:13px;">Super Admin Note:</strong>
         <p style="margin:6px 0 0;color:#7f1d1d;font-size:14px;white-space:pre-wrap;">${safeReason}</p>
       </div>`
    : "";

  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(adminName)}</strong>,</p>
    <p>${
      approvedRequest
        ? "Your request to deactivate your administrator account has been <strong style='color:#dc2626;'>approved</strong> by a Super Admin. Your admin account is now deactivated."
        : "Your administrator account for the <strong>Expense Management System</strong> has been <strong style='color:#dc2626;'>deactivated</strong> by a Super Admin."
    }</p>
    ${reasonBlock}
    <p>You will no longer be able to access the Admin Console using your previous admin key. If you believe this was in error or need reactivation, please reach out via our support page.</p>
    <p style="text-align:center;margin:24px 0;">
      <a href="${CLIENT_URL}/contact-us" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:600;">Contact Support</a>
    </p>`;

  return wrapEmailTemplate({
    title: "Admin Account Deactivated",
    headerBg: "linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)",
    headerTitle: "Admin Account Deactivated",
    bodyHtml,
  });
};

module.exports = adminAccountDeactivatedEmail;
