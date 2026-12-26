const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const wrapEmailTemplate = ({
  title,
  headerBg = "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
  headerTitle,
  bodyHtml,
}) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; max-width: 100% !important; }
      .email-content { padding: 20px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:36px 16px;background:#f1f5f9;">
    <tr>
      <td align="center">
        <h1 style="margin:0 0 22px;color:#4f46e5;font-size:24px;font-weight:800;">Expense Management System</h1>
        <table role="presentation" class="email-container" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(15,23,42,0.1);">
          <tr>
            <td style="background:${headerBg};padding:26px 36px;text-align:center;">
              <h2 style="margin:0;color:#ffffff;font-size:21px;font-weight:700;">${escapeHtml(headerTitle)}</h2>
            </td>
          </tr>
          <tr>
            <td class="email-content" style="padding:34px 36px;color:#334155;font-size:15px;line-height:1.65;">
              ${bodyHtml}
              <p style="margin:24px 0 0;color:#0f172a;font-size:14px;">
                Best regards,<br />
                <strong style="color:#4f46e5;">ExpensePro Team</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 36px;text-align:center;color:#94a3b8;font-size:12px;">
              Prakash &amp; Company Pvt. Ltd &bull; BCIT Park, Bangalore, Karnataka, India 560064
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

module.exports = { escapeHtml, wrapEmailTemplate };
