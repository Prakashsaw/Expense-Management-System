const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");

const adminLoginOtpEmail = ({
  name = "Admin",
  otp,
  expiresMinutes = 5,
  ipAddress = "Unknown",
  userAgent = "Unknown",
  timestampIST = "",
}) => {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);
  const safeIp = escapeHtml(ipAddress);
  const safeUa = escapeHtml(String(userAgent).slice(0, 120));
  const safeTime = escapeHtml(timestampIST);

  const bodyHtml = `
    <p style="margin:0 0 14px;">Hello <strong>${safeName}</strong>,</p>
    <p style="margin:0 0 18px;">
      Use the one-time verification code below to complete your <strong>ExpensePro Admin Console</strong> sign-in:
    </p>

    <div style="text-align:center;margin:22px 0;">
      <div style="display:inline-block;padding:16px 32px;background:#f8fafc;border:2px solid #2563eb;border-radius:12px;font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">
        ${safeOtp}
      </div>
      <p style="margin:10px 0 0;font-size:13px;color:#64748b;">
        This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used once.
      </p>
    </div>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin:20px 0;font-size:13px;color:#475569;">
      <p style="margin:0 0 6px;font-weight:700;color:#0f172a;">Sign-in attempt details</p>
      <p style="margin:0 0 3px;"><strong>Time (IST):</strong> ${safeTime || "Just now"}</p>
      <p style="margin:0 0 3px;"><strong>IP Address:</strong> ${safeIp}</p>
      <p style="margin:0;"><strong>Device / Browser:</strong> ${safeUa}</p>
    </div>

    <div style="background:#fef2f2;border-left:4px solid #dc2626;border-radius:8px;padding:12px 15px;font-size:13px;color:#991b1b;">
      <strong>Didn't try to sign in?</strong> Do not share this code with anyone. Your admin key may have been exposed — contact a Super Admin immediately to deactivate or rotate your key.
    </div>

    <p style="margin:18px 0 0;font-size:13px;color:#64748b;">
      Tip: For stronger offline protection (even if your email inbox is compromised), enable <strong>Authenticator App (TOTP)</strong> inside Admin Profile &rarr; Two-Factor Authentication.
    </p>
  `;

  return wrapEmailTemplate({
    title: "Admin Login Verification Code",
    headerBg: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
    headerTitle: "Admin Verification Code",
    bodyHtml,
  });
};

module.exports = adminLoginOtpEmail;
