const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const FEATURE_HIGHLIGHTS = [
  {
    badge: "AI NEW",
    badgeBg: "#e0e7ff",
    badgeColor: "#4338ca",
    title: "Bank Statement PDF Auto-Parser (In-Memory & De-Duplicated)",
    desc: "Upload HDFC, SBI, ICICI, Axis, or Kotak statement PDFs — including password-protected PDFs — processed strictly in memory (never stored!) with automatic duplicate detection, UPI cleanup, and bulk import preview.",
  },
  {
    badge: "AI NEW",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
    title: "Ask ExpensePro — Read-Only AI Finance Chat",
    desc: "Ask natural questions like \"How much did I spend on food last 3 months?\" or \"Combine today and yesterday\" for instant answers with inline KPI cards, charts & live currency conversion — plus saved chat history with Pin/Unpin, date groups, and smart follow-up tips. Strictly read-only, zero PII sent.",
  },
  {
    badge: "AI NEW",
    badgeBg: "#ccfbf1",
    badgeColor: "#0f766e",
    title: "UPI Merchant Cleaner & 3-Tier Auto-Categorizer",
    desc: "Automatically transforms messy UPI/bank narrations (like UPI/DR/4298/ZOMATO.OKAXIS) into clean merchants and categories across CSV/Excel import and Add Transaction — learning your fixes permanently.",
  },
  {
    badge: "AI NEW",
    badgeBg: "#dcfce7",
    badgeColor: "#047857",
    title: "AI Receipt & Invoice Scanner (OCR + Group Item Split)",
    desc: "Snap or upload any receipt inside Transactions or Group Expenses to auto-extract merchant, date, tax, total, and itemized dishes — assign items to friends with automatic tax/discount splitting! Processed in memory only, zero image storage.",
  },
  {
    badge: "AI NEW",
    badgeBg: "#ede9fe",
    badgeColor: "#6d28d9",
    title: "AI Smart Entry (Natural Language + Voice)",
    desc: "Type or speak \"Paid 320 for Blinkit groceries yesterday\" inside Add Transaction to auto-fill amount, type, category, date & merchant — powered by ExpensePro AI with hands-free voice confirmation and full privacy redaction.",
  },
  {
    badge: "NEW",
    badgeBg: "#dcfce7",
    badgeColor: "#047857",
    title: "Live India Mutual Fund & SIP NAV Tracker",
    desc: "Search any Indian Mutual Fund via free MFapi.in data, track live daily AMFI NAVs, unrealized gains/returns, SIP commitments & portfolio allocation.",
  },
  {
    badge: "NEW",
    badgeBg: "#fee2e2",
    badgeColor: "#b91c1c",
    title: "Debt, EMI & Loan Payoff Planner",
    desc: "Compare Avalanche (lowest interest) vs Snowball (fastest wins) strategies, simulate extra monthly payments, and view full EMI amortization schedules.",
  },
  {
    badge: "NEW",
    badgeBg: "#fef3c7",
    badgeColor: "#b45309",
    title: "Financial Health Score (0–100), Forecasts & Ctrl+K Palette",
    desc: "Get a live 5-pillar Financial Health Score with actionable tips, budget burn-rate predictions, Z-score spending spike alerts, and a keyboard-first Ctrl+K quick jump bar.",
  },
  {
    badge: "NEW",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
    title: "Accounts, Wallets, Transfers & Net Worth",
    desc: "Track Bank Accounts, Cash, Credit Cards, Investments & Loans separately with credit limits, billing/due days, internal transfers excluded from Income/Expense, and live Net Worth charts.",
  },
  {
    badge: "NEW",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
    title: "Installable App (PWA) & Offline Support",
    desc: "Install ExpensePro right on your Android, iOS, or Windows Home Screen with our custom app icon and instant branded offline experience.",
  },
  {
    badge: "NEW",
    badgeBg: "#dcfce7",
    badgeColor: "#047857",
    title: "Instant Push Notifications (VAPID)",
    desc: "Get free browser & lock-screen alerts for Budget 80% / Over-Budget warnings, upcoming Bill Reminders (7d, tomorrow & today), and Group Expenses — with granular toggles.",
  },
  {
    badge: "NEW",
    badgeBg: "#e0e7ff",
    badgeColor: "#4338ca",
    title: "Multi-Currency & Indian / International Numbering",
    desc: "Switch cleanly between 10 global currencies (INR, USD, EUR, GBP, AED, SGD, CAD, AUD, JPY, CHF) with live daily ECB rates and Lakhs/Crores or K/M/B formatting across all pages, charts, exports & forms.",
  },
  {
    badge: "NEW",
    badgeBg: "#fef3c7",
    badgeColor: "#b45309",
    title: "Recurring Transactions & Auto-Subscriptions",
    desc: "Automate rent, salary, SIPs, EMIs, and subscriptions with zero duplicates — plus Skip Next Cycle, Pause/Resume, and Run Now controls.",
  },
  {
    badge: "NEW",
    badgeBg: "#fae8ff",
    badgeColor: "#86198f",
    title: "Smart Audit — Duplicate & Subscription Detector",
    desc: "Automatically flags possible double-entries within 48 hours and detects repeating monthly or yearly subscriptions with total annual cost.",
  },
  {
    badge: "NEW",
    badgeBg: "#ccfbf1",
    badgeColor: "#0f766e",
    title: "UPI Settlement QR & Smart Debt Simplification",
    desc: "Settle shared Group Expenses in one tap via GPay, PhonePe, Paytm, or BHIM QR codes, with min-cash-flow debt simplification to cut unnecessary transfers.",
  },
  {
    badge: "UPGRADED",
    badgeBg: "#f1f5f9",
    badgeColor: "#334155",
    title: "Nordic Trust UI, Dashboard & Analytics",
    desc: "Refreshed Light & Dark modes, sticky collapsible sidebar, Last 1 Year default overview with Custom Range picker, interactive charts, CSV/Excel import, and printable PDF reports.",
  },
  {
    badge: "SECURITY",
    badgeBg: "#fee2e2",
    badgeColor: "#b91c1c",
    title: "WhatsApp OTP, 42-Country Validation & Account Controls",
    desc: "Fast WhatsApp & SMS OTP verification, country-aware phone checks, Google OAuth, mandatory signup phone OTP, and DPDP-compliant 7-day account deletion.",
  },
];

const UPCOMING_FEATURES = [
  {
    title: "Pricing Plans & Family Subscription Tiers",
    desc: "Transparent Free, Plus, Family, and Pro plans tailored for individuals, households, and freelancers.",
  },
  {
    title: "Monthly Financial Report Card",
    desc: "Automated 1st-of-month email & push digest summarizing savings rate, top categories, spikes, and goal ETAs.",
  },
  {
    title: "WhatsApp Expense Logging Bot",
    desc: "Log expenses, send receipt photos, and check monthly balance summaries directly from WhatsApp.",
  },
  {
    title: "Household / Shared Family Mode",
    desc: "Share selected wallets, budgets, and goals with family members while keeping personal accounts private.",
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
    : "We&rsquo;ve shipped our biggest upgrade to <strong>ExpensePro</strong> yet — featuring <strong>ExpensePro AI</strong> (read-only finance chat with saved history, voice smart entry, receipt OCR &amp; UPI auto-categorization), plus an <strong>installable mobile app (PWA)</strong>, <strong>free Push Alerts</strong>, <strong>live Multi-Currency conversion</strong>, <strong>Mutual Fund/SIP tracking</strong>, <strong>Debt Planner</strong>, and <strong>1-tap UPI QR settlements</strong>.";

  const testBanner = isTest
    ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:12.5px;color:#92400e;">
        <strong>TEST PREVIEW:</strong> This test email was sent only to your Super Admin inbox. It does not count toward your daily 50-email limit or any user cooldown.
      </div>`
    : "";

  const featuresHtml = FEATURE_HIGHLIGHTS.map(
    (f) => `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 15px;margin-bottom:10px;">
        <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:4px;line-height:1.4;">
          <span style="display:inline-block;background:${f.badgeBg};color:${f.badgeColor};font-size:10px;font-weight:800;letter-spacing:0.04em;padding:2px 7px;border-radius:999px;vertical-align:middle;margin-right:6px;">${escapeHtml(f.badge)}</span>
          &#10003; ${escapeHtml(f.title)}
        </div>
        <div style="font-size:13px;color:#475569;line-height:1.5;">${escapeHtml(f.desc)}</div>
      </div>`
  ).join("");

  const upcomingHtml = UPCOMING_FEATURES.map(
    (u) => `<li style="margin-bottom:9px;color:#334155;font-size:13px;line-height:1.5;">
        <strong style="color:#0f172a;">${escapeHtml(u.title)}</strong> &mdash; ${escapeHtml(u.desc)}
      </li>`
  ).join("");

  const safeUnsub = unsubscribeUrl
    ? escapeHtml(unsubscribeUrl)
    : `${CLIENT_URL}/user/user-profile?tab=security`;

  const bodyHtml = `${testBanner}
    <p>Hi <strong style="color:#2563eb;">${safeName}</strong>,</p>
    <p style="font-size:14.5px;line-height:1.65;color:#334155;">${introText}</p>

    <h3 style="font-size:15px;font-weight:700;color:#0f172a;margin:22px 0 12px;">What&rsquo;s New &amp; Live Now</h3>
    ${featuresHtml}

    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:14px 16px;margin:22px 0 18px;">
      <div style="font-size:13.5px;font-weight:800;color:#1e3a8a;margin-bottom:8px;">
        <span style="display:inline-block;background:#1d4ed8;color:#ffffff;font-size:10px;font-weight:800;letter-spacing:0.05em;padding:2px 7px;border-radius:999px;vertical-align:middle;margin-right:6px;">COMING SOON</span>
        On Our Roadmap
      </div>
      <ul style="margin:0;padding-left:18px;">
        ${upcomingHtml}
      </ul>
    </div>

    <p style="text-align:center;margin:24px 0 12px;">
      <a href="${CLIENT_URL}/login" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:13px 30px;border-radius:10px;font-weight:700;font-size:14.5px;">Explore Upgraded ExpensePro &rarr;</a>
    </p>
    <p style="text-align:center;font-size:12.5px;color:#64748b;margin:0 0 18px;">
      Tip: Open <strong>My Profile</strong> to enable <strong>Push Alerts</strong>, pick your <strong>Display Currency</strong>, and add your <strong>UPI ID</strong> for 1-tap group settlements.<br />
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
    headerTitle: "Big New Upgrade in ExpensePro",
    bodyHtml,
  });
};

module.exports = productUpdateEmail;
