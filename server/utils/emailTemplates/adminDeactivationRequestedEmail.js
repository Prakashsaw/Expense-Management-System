const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const adminDeactivationRequestedEmail = ({
  recipientName,
  adminName,
  adminEmail,
  reason = "",
  isForSuperAdmin = false,
}) => {
  const safeReason = escapeHtml(reason.trim());
  const reasonBlock = safeReason
    ? `<div style="background:#fef3c7;border-left:4px solid #f59e0b;border-radius:8px;padding:14px 16px;margin:18px 0;">
         <strong style="color:#92400e;font-size:13px;">Reason Provided:</strong>
         <p style="margin:6px 0 0;color:#78350f;font-size:14px;white-space:pre-wrap;">${safeReason}</p>
       </div>`
    : "";

  const bodyHtml = isForSuperAdmin
    ? `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(recipientName || "Super Admin")}</strong>,</p>
       <p>Admin <strong>${escapeHtml(adminName)}</strong> (${escapeHtml(adminEmail)}) has requested deactivation of their administrator account.</p>
       ${reasonBlock}
       <p style="text-align:center;margin:26px 0;">
         <a href="${CLIENT_URL}/admin/login" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:600;">Review in Admin Console</a>
       </p>`
    : `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(adminName)}</strong>,</p>
       <p>We received your request to deactivate your administrator account (<strong>${escapeHtml(adminEmail)}</strong>). It has been sent to the Super Admin for review and approval.</p>
       ${reasonBlock}
       <p>Your account remains active until a Super Admin approves the request. You can cancel this request anytime from the Admin Console.</p>`;

  return wrapEmailTemplate({
    title: "Admin Deactivation Request",
    headerBg: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
    headerTitle: isForSuperAdmin
      ? "Action Required: Admin Deactivation Request"
      : "Deactivation Request Submitted",
    bodyHtml,
  });
};

module.exports = adminDeactivationRequestedEmail;
