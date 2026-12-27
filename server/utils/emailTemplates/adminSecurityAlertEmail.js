const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");

const EVENT_COPY = {
  TOTP_ENABLED: {
    subjectTitle: "Authenticator App (2FA) Enabled",
    headerBg: "linear-gradient(135deg, #059669 0%, #047857 100%)",
    badgeBg: "#ecfdf5",
    badgeColor: "#065f46",
    badgeBorder: "#a7f3d0",
    intro:
      "Authenticator App (TOTP) Two-Factor Authentication has been enabled on your ExpensePro Admin account. Future sign-ins will require your 6-digit authenticator code or a single-use backup recovery code.",
  },
  TOTP_DISABLED: {
    subjectTitle: "Authenticator App (2FA) Disabled",
    headerBg: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
    badgeBg: "#fffbeb",
    badgeColor: "#92400e",
    badgeBorder: "#fcd34d",
    intro:
      "Authenticator App (TOTP) has been disabled on your ExpensePro Admin account. Your account will now fall back to Email OTP verification on sign-in. We strongly recommend keeping TOTP enabled.",
  },
  TOTP_RESET_BY_SUPER_ADMIN: {
    subjectTitle: "Two-Factor Authentication Reset",
    headerBg: "linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 100%)",
    badgeBg: "#eff6ff",
    badgeColor: "#1e40af",
    badgeBorder: "#93c5fd",
    intro:
      "A Super Admin has reset Two-Factor Authentication (Authenticator App & backup codes) on your ExpensePro Admin account. On your next login, you will verify via Email OTP and can re-enroll a new Authenticator App.",
  },
  BACKUP_CODE_USED: {
    subjectTitle: "Backup Recovery Code Used",
    headerBg: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
    badgeBg: "#fffbeb",
    badgeColor: "#92400e",
    badgeBorder: "#fcd34d",
    intro:
      "A single-use backup recovery code was just used to sign in to your ExpensePro Admin account. That code is now permanently invalidated.",
  },
  BACKUP_CODES_REGENERATED: {
    subjectTitle: "Backup Recovery Codes Regenerated",
    headerBg: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
    badgeBg: "#f8fafc",
    badgeColor: "#334155",
    badgeBorder: "#cbd5e1",
    intro:
      "A fresh set of backup recovery codes was generated for your ExpensePro Admin account. All previous backup codes are now invalid.",
  },
  ACCOUNT_LOCKED: {
    subjectTitle: "Admin Account Temporarily Locked",
    headerBg: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)",
    badgeBg: "#fef2f2",
    badgeColor: "#991b1b",
    badgeBorder: "#fca5a5",
    intro:
      "Your ExpensePro Admin account has been temporarily locked for 15 minutes after 5 consecutive failed sign-in or 2FA verification attempts.",
  },
};

const adminSecurityAlertEmail = ({
  name = "Admin",
  eventType,
  timestampIST = "",
  ipAddress = "Unknown",
  extraNote = "",
}) => {
  const cfg = EVENT_COPY[eventType] || EVENT_COPY.TOTP_ENABLED;
  const safeName = escapeHtml(name);
  const safeTime = escapeHtml(timestampIST);
  const safeIp = escapeHtml(ipAddress);
  const safeNote = escapeHtml(extraNote);

  const bodyHtml = `
    <p style="margin:0 0 14px;">Hello <strong>${safeName}</strong>,</p>
    <div style="background:${cfg.badgeBg};border:1px solid ${cfg.badgeBorder};border-radius:10px;padding:14px 16px;color:${cfg.badgeColor};margin:0 0 18px;font-size:14px;">
      ${escapeHtml(cfg.intro)}
    </div>

    ${
      safeNote
        ? `<p style="margin:0 0 16px;font-size:14px;color:#334155;"><strong>Details:</strong> ${safeNote}</p>`
        : ""
    }

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin:0 0 18px;font-size:13px;color:#475569;">
      <p style="margin:0 0 4px;"><strong>Time (IST):</strong> ${safeTime || "Just now"}</p>
      <p style="margin:0;"><strong>IP Address:</strong> ${safeIp}</p>
    </div>

    <div style="background:#fef2f2;border-left:4px solid #dc2626;border-radius:8px;padding:12px 15px;font-size:13px;color:#991b1b;">
      If you did <strong>not</strong> authorize this action, contact a Super Admin immediately to deactivate your account and rotate your security key.
    </div>
  `;

  return {
    subject: `[Security Alert] ExpensePro Admin — ${cfg.subjectTitle}`,
    html: wrapEmailTemplate({
      title: cfg.subjectTitle,
      headerBg: cfg.headerBg,
      headerTitle: cfg.subjectTitle,
      bodyHtml,
    }),
  };
};

module.exports = adminSecurityAlertEmail;
