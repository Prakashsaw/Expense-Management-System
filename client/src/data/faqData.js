export const FAQ_CATEGORIES = [
  "All",
  "Getting Started",
  "Transactions & Exports",
  "Budgets, Bills & Goals",
  "Group Expenses",
  "Security & Privacy",
  "Account & Deletion",
];

export const FAQ_ITEMS = [
  // Getting Started
  {
    id: "free-to-use",
    category: "Getting Started",
    featured: true,
    question: "Is ExpensePro completely free to use?",
    answer:
      "Yes — all core ExpensePro features are free to use. You can track unlimited personal and group transactions, create budgets and savings goals, receive automated bill reminders, and export reports to Excel or PDF without entering any payment card details.",
    action: { label: "Get Started Free", to: "/register", authOnly: false },
  },
  {
    id: "bank-linking",
    category: "Getting Started",
    featured: true,
    question: "Do I need to link my bank account or share UPI credentials?",
    answer:
      "No. ExpensePro never asks for your bank login, debit/credit card numbers, or UPI PIN. You record entries manually or bulk-import CSV/Excel bank statements, keeping full ownership and privacy over your financial credentials.",
  },
  {
    id: "google-signin",
    category: "Getting Started",
    featured: false,
    question: "Can I sign in or register using my Google account?",
    answer:
      "Yes. You can use one-click Google OAuth 2.0 sign-in from the Login page, Sign Up page, or the quick sign-in suggestion on the homepage — alongside traditional Email & Password registration with OTP verification.",
    action: { label: "Go to Login", to: "/login", authOnly: false },
  },

  // Transactions & Exports
  {
    id: "bulk-import",
    category: "Transactions & Exports",
    featured: true,
    question: "Can I import existing transactions from Excel or CSV?",
    answer:
      "Yes. Open Transactions and click Import to upload CSV or Excel (.xlsx) files. ExpensePro validates each row and imports multiple income and expense entries in seconds so you can bring your existing records straight in.",
    action: { label: "Open Transactions", to: "/user/transactions", authOnly: true },
  },
  {
    id: "export-reports",
    category: "Transactions & Exports",
    featured: false,
    question: "How do I export my expenses for taxes or personal records?",
    answer:
      "Use the Excel or PDF export buttons on the Transactions page to download your currently filtered view. Excel exports include clean date-stamped filenames, and PDF reports format summaries ready for printing or archiving.",
    action: { label: "Open Transactions", to: "/user/transactions", authOnly: true },
  },
  {
    id: "search-filters",
    category: "Transactions & Exports",
    featured: false,
    question: "Can I search and filter transactions by date range, category, or amount?",
    answer:
      "Yes. Filter by quick presets (Last 7 Days, 30 Days, 1 Year, or Custom Date Range), toggle Income/Expense/All, search keywords instantly, or open Advanced Search for multi-criteria filtering.",
  },

  // Budgets, Bills & Goals
  {
    id: "budget-alerts",
    category: "Budgets, Bills & Goals",
    featured: false,
    question: "How do budget alerts and progress tracking work?",
    answer:
      "Create monthly or category-specific spending limits inside Budgets. Live progress bars track your actual spending against each limit and highlight warning or over-budget statuses automatically so you can adjust early.",
    action: { label: "Manage Budgets", to: "/user/budgets", authOnly: true },
  },
  {
    id: "bill-reminders",
    category: "Budgets, Bills & Goals",
    featured: true,
    question: "When are automated bill reminder emails sent?",
    answer:
      "Our automated scheduler checks active unpaid bills every hour and emails reminders 7 days before, 1 day before, and on the due date. This works seamlessly for both Email & Password and Google OAuth accounts.",
    action: { label: "View Bill Reminders", to: "/user/bills", authOnly: true },
  },
  {
    id: "savings-goals",
    category: "Budgets, Bills & Goals",
    featured: false,
    question: "What are Savings Goals and how do I track progress?",
    answer:
      "Savings Goals let you set named financial targets (like an emergency fund, laptop, or vacation), allocate funds over time, and monitor percentage progress and remaining amounts right from your workspace.",
    action: { label: "Open Savings Goals", to: "/user/goals", authOnly: true },
  },
  {
    id: "custom-categories",
    category: "Budgets, Bills & Goals",
    featured: false,
    question: "Can I create my own income and expense categories?",
    answer:
      "Yes. Visit Categories to add custom labels with personalized icons and colors for both Income and Expense entries, making your analytics charts and reports truly tailored to your life.",
    action: { label: "Manage Categories", to: "/user/categories", authOnly: true },
  },

  // Group Expenses
  {
    id: "group-splitting",
    category: "Group Expenses",
    featured: true,
    question: "How does splitting group expenses work?",
    answer:
      "Create a shared group (Family, Roommates, Travel, Friends, or Other) and split any bill using Equal, Custom, Percentage, or Exact amounts. ExpensePro calculates who owes whom and tracks completed settlements clearly.",
    action: { label: "Open Group Expenses", to: "/user/groups", authOnly: true },
  },
  {
    id: "group-invites",
    category: "Group Expenses",
    featured: false,
    question: "Can I invite friends or roommates to a group by email?",
    answer:
      "Yes. Group owners and admins can invite members via email directly inside Group Expenses. Invited users receive an email notification and can start adding shared expenses and tracking settlements right away.",
  },
  {
    id: "group-after-deletion",
    category: "Group Expenses",
    featured: false,
    question: "What happens to a shared group if a member deletes their account?",
    answer:
      "Solo groups with no other members are permanently deleted. Shared multi-member groups preserve their full expense and settlement history — the departed member is anonymized as \"Deleted User\" and, if they were the owner, the oldest remaining active member is automatically promoted to Owner.",
  },

  // Security & Privacy
  {
    id: "account-security",
    category: "Security & Privacy",
    featured: false,
    question: "How is my account and financial data protected?",
    answer:
      "Passwords are hashed with Bcrypt, sessions use signed JWT access tokens with silent refresh-token rotation, signups require email OTP verification, and API endpoints enforce strict authentication, role-based access control, and CORS allowlists.",
  },
  {
    id: "dpdp-privacy",
    category: "Security & Privacy",
    featured: false,
    question: "Is ExpensePro aligned with data privacy regulations like India's DPDP Act 2023?",
    answer:
      "Yes. Terms & Conditions and Privacy Policy consent is explicitly collected and timestamped during registration, sensitive data is never sold to third parties, and users can permanently delete their personal records at any time.",
    action: { label: "Read Privacy Policy", to: "/privacy-policy" },
  },
  {
    id: "phone-secondary-email",
    category: "Security & Privacy",
    featured: false,
    question: "How do I verify my phone number or add a secondary email?",
    answer:
      "Open My Profile to add or edit your phone number (with country code selector, default India +91, and 60-second OTP resend cooldown). Under Security & Password, you can also add and verify a backup secondary email address.",
    action: { label: "Open My Profile", to: "/user/user-profile", authOnly: true },
  },

  // Account & Deletion
  {
    id: "change-password",
    category: "Account & Deletion",
    featured: false,
    question: "How do I change or reset my password?",
    answer:
      "Signed-in Email & Password users can update their password under My Profile → Security & Password. If you forgot it, use Forgot Password on the Login screen. Google OAuth users manage passwords directly through their Google account.",
    action: { label: "Security & Password", to: "/user/user-profile?tab=security", authOnly: true },
  },
  {
    id: "delete-account",
    category: "Account & Deletion",
    featured: true,
    question: "How do I delete my account — and can I cancel if I change my mind?",
    answer:
      "Go to My Profile → Security & Password → Danger Zone and request deletion (confirmed by your password for Email users, or typing DELETE for Google users). We apply a 7-day grace period with daily 09:00 AM IST email reminders, allowing one-click cancellation anytime before Day 7. On Day 7, personal data is permanently removed.",
    action: { label: "Manage Deletion", to: "/user/user-profile?tab=security", authOnly: true },
  },
];
