const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const newsletterWelcomeEmail = ({ email, unsubscribeUrl, isResubscribe = false }) => {
  const safeEmail = escapeHtml(email || "");
  const safeUnsub = escapeHtml(unsubscribeUrl || `${CLIENT_URL}/unsubscribe`);

  const headline = isResubscribe
    ? "Welcome Back to ExpensePro Updates!"
    : "You're Subscribed to ExpensePro Updates!";

  const intro = isResubscribe
    ? `You&rsquo;ve successfully re-subscribed <strong>${safeEmail}</strong> to <strong>ExpensePro</strong> product announcements, new feature launches, and helpful money-management tips.`
    : `Thanks for subscribing <strong>${safeEmail}</strong>! You&rsquo;ll now be the first to know whenever we launch new <strong>ExpensePro</strong> features, smart automation updates, and major releases.`;

  const bodyHtml = `
    <p style="font-size:15px;line-height:1.65;color:#334155;margin-top:0;">Hi there,</p>
    <p style="font-size:14.5px;line-height:1.65;color:#334155;">${intro}</p>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:15px 18px;margin:20px 0;">
      <div style="font-size:13.5px;font-weight:700;color:#0f172a;margin-bottom:8px;">What you&rsquo;ll receive:</div>
      <ul style="margin:0;padding-left:18px;color:#475569;font-size:13px;line-height:1.7;">
        <li>Major feature releases (AI tools, smart automation, analytics &amp; mobile PWA updates)</li>
        <li>Tips to track expenses, split group bills, and grow your Net Worth faster</li>
        <li>Zero spam &mdash; we only email when something genuinely useful ships</li>
      </ul>
    </div>

    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:14px 16px;margin:18px 0;text-align:center;">
      <p style="margin:0 0 12px;font-size:13.5px;color:#1e3a8a;">
        Want to start tracking expenses right now? It&rsquo;s free to create an account.
      </p>
      <a href="${CLIENT_URL}/register" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:11px 26px;border-radius:9px;font-weight:700;font-size:14px;">Create Free Account &rarr;</a>
    </div>

    <p style="margin:22px 0 0;font-size:12px;color:#64748b;line-height:1.6;text-align:center;">
      Didn&rsquo;t request this or changed your mind? You can unsubscribe anytime in one click:<br />
      <a href="${safeUnsub}" style="color:#2563eb;text-decoration:underline;font-weight:600;">Unsubscribe from ExpensePro announcements</a>
    </p>
  `;

  return wrapEmailTemplate({
    title: headline,
    headerBg: "linear-gradient(135deg, #2563eb 0%, #0d9488 100%)",
    headerTitle: headline,
    bodyHtml,
  });
};

module.exports = newsletterWelcomeEmail;
