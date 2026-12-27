const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const FEATURE_HIGHLIGHTS = [
  {
    title: "Modern Nordic Trust UI + Dark Mode",
    desc: "Refreshed Light & Dark themes, sticky collapsible sidebar, mobile-friendly drawers, and crisp tabular currency alignment.",
  },
  {
    title: "Unified Dashboard & Interactive Analytics",
    desc: "Track Net Balance, Savings Rate, cashflow bar charts, category breakdowns, upcoming bills, and budget alerts at a glance.",
  },
  {
    title: "Budgets, Savings Goals & Bill Reminders",
    desc: "Monitor spending limits, track savings milestones, and get automatic bill reminder emails 7 days, 1 day, and on due dates.",
  },
  {
    title: "Group Expense Splitting & Settlements",
    desc: "Split trips, roommate, or family bills fairly with transparent balances and simple settlement tracking.",
  },
  {
    title: "CSV/Excel Import & PDF Reports",
    desc: "Bulk-import transactions, run multi-filter searches, and export clean Excel spreadsheets or printable PDF summaries.",
  },
  {
    title: "Enhanced Security & Account Controls",
    desc: "Google OAuth & OTP login, secondary email verification, searchable FAQ, and DPDP-compliant 7-day account deletion controls.",
  },
];

const productUpdateEmail = ({
  userName,
  customIntro = "",
  unsubscribeUrl,
  isTest = false,
}) => {
  const safeName = escapeHtml(userName || "there");
  const trimmedIntro = String(customIntro || "").trim();
  const introText = trimmedIntro
    ? escapeHtml(trimmedIntro).replace(/\n/g, "<br />")
    : "We have rolled out a major upgrade to <strong>ExpensePro</strong> with a brand-new modern design, smarter budgeting tools, interactive analytics, and improved security — all ready for you to explore today.";

  const testBanner = isTest
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:12.5px;color:#92400e;">
        <strong>TEST PREVIEW:</strong> This test email was sent only to your Super Admin inbox. It does not count toward your daily 50-email limit or any user cooldown.
      </div>`
    : "";

  const featuresHtml = FEATURE_HIGHLIGHTS.map(
    (f) => `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 15px;margin-bottom:10px;">
        <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:3px;">&#10003; ${escapeHtml(f.title)}</div>
        <div style="font-size:13px;color:#475569;line-height:1.5;">${escapeHtml(f.desc)}</div>
      </div>`
  ).join("");

  const safeUnsub = unsubscribeUrl ? escapeHtml(unsubscribeUrl) : `${CLIENT_URL}/user/user-profile?tab=security`;

  const bodyHtml = `${testBanner}
    <p>Hi <strong style="color:#2563eb;">${safeName}</strong>,</p>
    <p style="font-size:14.5px;line-height:1.65;color:#334155;">${introText}</p>

    <h3 style="font-size:15px;font-weight:700;color:#0f172a;margin:22px 0 12px;">What&rsquo;s New in ExpensePro</h3>
    ${featuresHtml}

    <p style="text-align:center;margin:26px 0 12px;">
      <a href="${CLIENT_URL}/login" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:13px 30px;border-radius:10px;font-weight:700;font-size:14.5px;">Explore Upgraded ExpensePro &rarr;</a>
    </p>
    <p style="text-align:center;font-size:12.5px;color:#64748b;margin:0 0 18px;">
      Have questions? Visit our <a href="${CLIENT_URL}/faq" style="color:#2563eb;text-decoration:none;">FAQ</a> or <a href="${CLIENT_URL}/contact-us" style="color:#2563eb;text-decoration:none;">Contact Support</a>.
    </p>

    <hr style="border:none;border-top:1px solid #e2e8f0;margin:22px 0 14px;" />
    <p style="font-size:11.5px;color:#94a3b8;line-height:1.5;text-align:center;margin:0;">
      You received this product update because you have a verified ExpensePro account.<br />
      Don&rsquo;t want future product announcements?
      <a href="${safeUnsub}" style="color:#64748b;text-decoration:underline;">Unsubscribe with one click</a>.
      (Security, OTP, password reset, and bill reminder emails are unaffected.)
    </p>`;

  return wrapEmailTemplate({
    title: "What's New in ExpensePro",
    headerBg: "linear-gradient(135deg, #0b0e13 0%, #0f172a 58%, #1e3a8a 100%)",
    headerTitle: "Welcome to the Upgraded ExpensePro",
    bodyHtml,
  });
};

module.exports = productUpdateEmail;
