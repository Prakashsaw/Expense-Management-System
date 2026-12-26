const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");

const adminDeactivationRejectedEmail = ({ adminName, reason = "" }) => {
  const safeReason = escapeHtml(reason.trim());
  const reasonBlock = safeReason
    ? `<div style="background:#f1f5f9;border-left:4px solid #6366f1;border-radius:8px;padding:14px 16px;margin:18px 0;">
         <strong style="color:#312e81;font-size:13px;">Super Admin Note:</strong>
         <p style="margin:6px 0 0;color:#334155;font-size:14px;white-space:pre-wrap;">${safeReason}</p>
       </div>`
    : "";

  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(adminName)}</strong>,</p>
    <p>A Super Admin has <strong style="color:#4f46e5;">declined</strong> your request to deactivate your administrator account. Your account remains <strong>active</strong> and unchanged.</p>
    ${reasonBlock}
    <p>If you still need assistance, please contact the Super Admin directly.</p>`;

  return wrapEmailTemplate({
    title: "Deactivation Request Declined",
    headerBg: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
    headerTitle: "Deactivation Request Declined",
    bodyHtml,
  });
};

module.exports = adminDeactivationRejectedEmail;
