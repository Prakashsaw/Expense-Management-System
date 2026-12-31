import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { message } from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DashboardOutlined,
  SwapOutlined,
  AreaChartOutlined,
  BankOutlined,
  WalletOutlined,
  TrophyOutlined,
  SyncOutlined,
  SafetyCertificateOutlined,
  BellOutlined,
  FolderOutlined,
  TeamOutlined,
  UserOutlined,
  LockOutlined,
  QuestionCircleOutlined,
  CustomerServiceOutlined,
  BulbOutlined,
  GlobalOutlined,
  EnterOutlined,
  CalculatorOutlined,
  FundOutlined,
  ThunderboltOutlined,
  ScanOutlined,
  MessageOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import "./CommandPalette.css";

const QUICK_CURRENCIES = [
  { code: "INR", label: "INR (₹)" },
  { code: "USD", label: "USD ($)" },
  { code: "EUR", label: "EUR (€)" },
  { code: "GBP", label: "GBP (£)" },
  { code: "AED", label: "AED" },
  { code: "SGD", label: "SGD (S$)" },
];

const CommandPalette = ({ open, onClose }) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { preferredCurrency, numberFormat, updatePreferences } = useCurrency();

  const items = useMemo(() => {
    const list = [
      // Quick Actions
      {
        id: "act-ask-ai",
        group: "Quick Actions",
        title: "Ask ExpensePro (Read-Only AI Chat)",
        desc: "Ask questions about spending, trends, budgets, bills & Net Worth",
        keywords: "ask expensepro ai chat question assistant read only trend spending",
        icon: MessageOutlined,
        run: () => window.dispatchEvent(new CustomEvent("expensepro:open-ask-ai")),
      },
      {
        id: "act-import-pdf",
        group: "Quick Actions",
        title: "Import Bank Statement PDF (Auto-Parser)",
        desc: "Upload HDFC, SBI, ICICI, Axis, or Kotak PDF with duplicate checks",
        keywords: "pdf bank statement hdfc sbi icici axis kotak import password parser",
        icon: UploadOutlined,
        run: () => navigate("/user/transactions?importPdf=1"),
      },
      {
        id: "act-import-clean",
        group: "Quick Actions",
        title: "Import CSV/Excel + UPI Auto-Categorizer",
        desc: "Bulk import bank/UPI statements with instant cleanup & learned rules",
        keywords: "import csv excel upi clean merchant auto categorize bank",
        icon: UploadOutlined,
        run: () => navigate("/user/transactions?import=1"),
      },
      {
        id: "act-scan-receipt",
        group: "Quick Actions",
        title: "Scan Receipt / Invoice (AI OCR)",
        desc: "Snap or upload a bill to extract total, tax & split items",
        keywords: "scan receipt invoice bill ocr photo camera upload split items",
        icon: ScanOutlined,
        run: () => navigate("/user/transactions?scanReceipt=1"),
      },
      {
        id: "act-smart-entry",
        group: "Quick Actions",
        title: "AI Smart Entry (Voice / Text)",
        desc: "Describe or speak an expense to auto-fill with ExpensePro AI",
        keywords: "ai smart entry voice mic speak natural language parse auto fill",
        icon: ThunderboltOutlined,
        run: () => navigate("/user/transactions?smartEntry=1"),
      },
      {
        id: "act-add-tx",
        group: "Quick Actions",
        title: "Add New Transaction",
        desc: "Record an income or expense entry",
        keywords: "new add create expense income entry",
        icon: PlusOutlined,
        run: () => navigate("/user/transactions?new=1"),
      },
      {
        id: "act-transfer",
        group: "Quick Actions",
        title: "Accounts & Internal Transfer",
        desc: "Open wallets, credit cards & Net Worth",
        keywords: "transfer bank wallet net worth credit card",
        icon: BankOutlined,
        run: () => navigate("/user/accounts"),
      },
      {
        id: "act-forecasts",
        group: "Quick Actions",
        title: "Run Smart Audit, Forecasts & Health Score",
        desc: "Duplicates, subscriptions, burn-rate, spikes & 0–100 score",
        keywords: "audit scan forecast spike anomaly subscription duplicate health score grade",
        icon: SafetyCertificateOutlined,
        run: () => navigate("/user/insights"),
      },
      {
        id: "act-theme",
        group: "Quick Actions",
        title: `Switch to ${isDark ? "Light" : "Dark"} Mode`,
        desc: "Toggle appearance theme immediately",
        keywords: "theme dark light mode appearance",
        icon: BulbOutlined,
        run: () => {
          toggleTheme();
          message.success(`Switched to ${isDark ? "Light" : "Dark"} Mode`);
        },
      },
      // Navigation
      {
        id: "nav-dashboard",
        group: "Navigate",
        title: "Dashboard",
        keywords: "home overview summary kpi",
        icon: DashboardOutlined,
        run: () => navigate("/user"),
      },
      {
        id: "nav-tx",
        group: "Navigate",
        title: "Transactions",
        keywords: "ledger list search export pdf excel",
        icon: SwapOutlined,
        run: () => navigate("/user/transactions"),
      },
      {
        id: "nav-analytics",
        group: "Navigate",
        title: "Analytics",
        keywords: "charts graphs trends breakdown",
        icon: AreaChartOutlined,
        run: () => navigate("/user/analytics"),
      },
      {
        id: "nav-investments",
        group: "Navigate",
        title: "Mutual Funds & SIP Tracker",
        desc: "Live daily AMFI NAVs, gains & portfolio allocation",
        keywords: "mutual fund sip nav mf investment portfolio amfi mfapi",
        icon: FundOutlined,
        run: () => navigate("/user/investments"),
      },
      {
        id: "nav-debt-planner",
        group: "Navigate",
        title: "Debt, EMI & Loan Payoff Planner",
        desc: "Compare Snowball vs. Avalanche & amortization schedules",
        keywords: "debt emi loan payoff snowball avalanche interest apr schedule",
        icon: CalculatorOutlined,
        run: () => navigate("/user/debt-planner"),
      },
      {
        id: "nav-budgets",
        group: "Navigate",
        title: "Budgets",
        keywords: "limits alerts spending monthly",
        icon: WalletOutlined,
        run: () => navigate("/user/budgets"),
      },
      {
        id: "nav-goals",
        group: "Navigate",
        title: "Savings Goals",
        keywords: "targets milestones save",
        icon: TrophyOutlined,
        run: () => navigate("/user/goals"),
      },
      {
        id: "nav-recurring",
        group: "Navigate",
        title: "Recurring & Subscriptions",
        keywords: "rent salary sip emi auto schedule",
        icon: SyncOutlined,
        run: () => navigate("/user/recurring"),
      },
      {
        id: "nav-bills",
        group: "Navigate",
        title: "Bill Reminders",
        keywords: "due bills utilities notify",
        icon: BellOutlined,
        run: () => navigate("/user/bills"),
      },
      {
        id: "nav-categories",
        group: "Navigate",
        title: "Categories",
        keywords: "labels custom icons",
        icon: FolderOutlined,
        run: () => navigate("/user/categories"),
      },
      {
        id: "nav-groups",
        group: "Navigate",
        title: "Group Expenses",
        keywords: "split upi qr friends roommates trip",
        icon: TeamOutlined,
        run: () => navigate("/user/groups"),
      },
      {
        id: "nav-profile",
        group: "Navigate",
        title: "My Profile & Settings",
        keywords: "currency push notifications upi phone",
        icon: UserOutlined,
        run: () => navigate("/user/user-profile"),
      },
      {
        id: "nav-security",
        group: "Navigate",
        title: "Security & Password",
        keywords: "password delete account email",
        icon: LockOutlined,
        run: () => navigate("/user/user-profile?tab=security"),
      },
      {
        id: "nav-faq",
        group: "Navigate",
        title: "FAQ",
        keywords: "help questions answers",
        icon: QuestionCircleOutlined,
        run: () => navigate("/faq"),
      },
      {
        id: "nav-contact",
        group: "Navigate",
        title: "Contact Support",
        keywords: "feedback support message",
        icon: CustomerServiceOutlined,
        run: () => navigate("/contact-us"),
      },
      // Switch Currency
      ...QUICK_CURRENCIES.filter((c) => c.code !== preferredCurrency).map((c) => ({
        id: `cur-${c.code}`,
        group: "Switch Display Currency",
        title: `Display in ${c.label}`,
        desc: "Converts views instantly; keeps INR ledger intact",
        keywords: `currency fx switch ${c.code} money`,
        icon: GlobalOutlined,
        run: async () => {
          await updatePreferences({ preferredCurrency: c.code, numberFormat });
          message.success(`Display currency switched to ${c.code}!`);
        },
      })),
    ];

    return list;
  }, [navigate, isDark, toggleTheme, preferredCurrency, numberFormat, updatePreferences]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      `${item.title} ${item.desc || ""} ${item.keywords || ""} ${item.group}`
        .toLowerCase()
        .includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item) => {
    if (!item) return;
    onClose();
    Promise.resolve(item.run()).catch(() => {});
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        executeItem(filtered[activeIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  // Group items preserving order
  const groups = [];
  const seen = new Map();
  filtered.forEach((item, idx) => {
    if (!seen.has(item.group)) {
      const grp = { label: item.group, rows: [] };
      seen.set(item.group, grp);
      groups.push(grp);
    }
    seen.get(item.group).rows.push({ item, flatIdx: idx });
  });

  return (
    <div
      className="cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div className="cmdk-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-search-row">
          <SearchOutlined className="cmdk-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="cmdk-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, action, or switch currency..."
          />
          <button type="button" className="cmdk-esc" onClick={onClose}>
            ESC
          </button>
        </div>

        <div className="cmdk-list">
          {filtered.length === 0 ? (
            <div className="cmdk-empty">No commands matching &ldquo;{query}&rdquo;</div>
          ) : (
            groups.map((grp) => (
              <div key={grp.label}>
                <div className="cmdk-group-label">{grp.label}</div>
                {grp.rows.map(({ item, flatIdx }) => {
                  const Icon = item.icon;
                  const isActive = flatIdx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`cmdk-item ${isActive ? "active" : ""}`}
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => executeItem(item)}
                    >
                      <div className="cmdk-item-left">
                        <Icon className="cmdk-item-icon" />
                        <div>
                          <div className="cmdk-item-title">{item.title}</div>
                          {item.desc && <div className="cmdk-item-desc">{item.desc}</div>}
                        </div>
                      </div>
                      {isActive && (
                        <span className="cmdk-item-hint">
                          <EnterOutlined />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="cmdk-footer">
          <span>
            <kbd>&uarr;</kbd>
            <kbd>&darr;</kbd> navigate &nbsp;
            <kbd>Enter</kbd> select &nbsp;
            <kbd>Esc</kbd> close
          </span>
          <span>ExpensePro Quick Jump</span>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
