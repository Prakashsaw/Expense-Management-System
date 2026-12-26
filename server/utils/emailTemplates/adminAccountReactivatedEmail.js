const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const adminAccountReactivatedEmail = ({ adminName, newAdminKey }) => {
  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(adminName)}</strong>,</p>
    <p>Great news! Your administrator account has been <strong style="color:#10b981;">reactivated</strong> by a Super Admin. A brand-new 16-character security key has been generated for you (your previous key is no longer valid):</p>
    <div style="background:rgba(16,185,129,0.1);border:2px solid rgba(16,185,129,0.3);border-radius:12px;padding:20px;text-align:center;margin:22px 0;">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#059669;letter-spacing:1px;margin-bottom:8px;">New Admin Security Key</div>
      <div style="font-family:'Courier New',monospace;font-size:26px;font-weight:800;letter-spacing:3px;color:#065f46;">${escapeHtml(newAdminKey)}</div>
    </div>
    <p style="text-align:center;margin:24px 0;">
      <a href="${CLIENT_URL}/admin/login" style="display:inline-block;background:#10b981;color:#fff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:600;">Login to Admin Console</a>
    </p>`;

  return wrapEmailTemplate({
    title: "Admin Account Reactivated",
    headerBg: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    headerTitle: "Admin Account Reactivated",
    bodyHtml,
  });
};

module.exports = adminAccountReactivatedEmail;
