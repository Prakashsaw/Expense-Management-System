import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import moment from "moment";
import {
  formatCurrency,
  getActiveCurrencyCode,
  getActiveCurrencySymbol,
} from "../../../utils/formatters";

export const CURRENCY_SYMBOLS = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
  SGD: "S$",
  JPY: "¥",
  AED: "AED ",
};

export const CURRENCY_OPTIONS = [
  { code: "INR", label: "INR (₹) — Indian Rupee" },
  { code: "USD", label: "USD ($) — US Dollar" },
  { code: "EUR", label: "EUR (€) — Euro" },
  { code: "GBP", label: "GBP (£) — British Pound" },
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "SGD", label: "SGD (S$) — Singapore Dollar" },
  { code: "CAD", label: "CAD (CA$) — Canadian Dollar" },
  { code: "AUD", label: "AUD (A$) — Australian Dollar" },
];

export const GROUP_TYPES = ["Friends", "Travel", "Roommates", "Family", "Other"];

export const GROUP_TYPE_META = {
  Friends: { label: "Friends", color: "#2563eb", softBg: "rgba(37, 99, 235, 0.12)" },
  Travel: { label: "Travel", color: "#0284c7", softBg: "rgba(2, 132, 199, 0.12)" },
  Roommates: { label: "Roommates", color: "#059669", softBg: "rgba(5, 150, 105, 0.12)" },
  Family: { label: "Family", color: "#d97706", softBg: "rgba(217, 119, 6, 0.12)" },
  Other: { label: "Other", color: "#64748b", softBg: "rgba(100, 116, 139, 0.12)" },
};

export const PAYMENT_METHODS = [
  "UPI",
  "Cash",
  "Bank Transfer",
  "Credit Card",
  "Debit Card",
  "Other",
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Groceries",
  "Travel",
  "Stay & Rent",
  "Utilities",
  "Shopping",
  "Entertainment",
  "Medical",
  "Fuel",
  "Other",
];

export const getCurrencySymbol = (currency = "INR") => {
  const code = String(currency || "INR").toUpperCase();
  if (code === "INR") {
    return getActiveCurrencySymbol(getActiveCurrencyCode());
  }
  return CURRENCY_SYMBOLS[code] || `${code} `;
};

export const getRawCurrencySymbol = (currency = "INR") => {
  const code = String(currency || "INR").toUpperCase();
  return CURRENCY_SYMBOLS[code] || `${code} `;
};

export const formatMoney = (amount, currency = "INR", options = {}) => {
  const code = String(currency || "INR").toUpperCase();
  const { raw = false, decimals } = options;

  if (code === "INR" && !raw) {
    return formatCurrency(amount, {
      decimals: decimals !== undefined ? decimals : getActiveCurrencyCode() !== "INR",
    });
  }

  if (raw && code === "INR") {
    return formatCurrency(amount, {
      currency: "INR",
      raw: true,
      decimals: decimals !== undefined ? decimals : (Number(amount) || 0) % 1 !== 0,
    });
  }

  const sym = getRawCurrencySymbol(code);
  const val = Number(amount) || 0;
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString(code === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${val < 0 ? "-" : ""}${sym}${formatted}`;
};

export const getInitials = (name = "U") =>
  String(name || "U")
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const AVATAR_PALETTE = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#0284c7",
  "#7c3aed",
  "#db2777",
  "#0d9488",
];

export const getAvatarColor = (seed = "") => {
  let hash = 0;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i++) hash = s.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
};

export const getCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user")) || null;
  } catch {
    return null;
  }
};

export const getBalanceLabel = (balance, currency = "INR") => {
  const val = Number(balance) || 0;
  if (val > 0.01) {
    return { text: `You owe ${formatMoney(val, currency)}`, short: `Owes ${formatMoney(val, currency)}`, tone: "owe" };
  }
  if (val < -0.01) {
    return { text: `You are owed ${formatMoney(Math.abs(val), currency)}`, short: `Owed ${formatMoney(Math.abs(val), currency)}`, tone: "owed" };
  }
  return { text: "All settled up", short: "Settled", tone: "settled" };
};

export const exportGroupExpensesExcel = (group, expenses = []) => {
  if (!expenses.length) return false;
  const rows = expenses.map((e, idx) => ({
    "S.No": idx + 1,
    Date: e.date ? moment(e.date).format("YYYY-MM-DD") : "",
    Expense: e.expenseName,
    Category: e.category,
    "Amount": e.amount,
    Currency: e.currency || group.currency || "INR",
    "Paid By": e.paidBy?.name || "",
    "Split Method": e.splitMethod,
    "Split Details": (e.splits || [])
      .map((s) => `${s.name}: ${formatMoney(s.amount, group.currency)}`)
      .join(" | "),
    Status: e.requiresApproval
      ? "Pending Approval"
      : e.isSettled
      ? "Settled"
      : "Unsettled",
    Description: e.description || "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Group Expenses");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const safeName = String(group.groupName || "Group").replace(/[^a-zA-Z0-9_-]/g, "_");
  saveAs(
    new Blob([buf], { type: "application/octet-stream" }),
    `${safeName}_Expenses_${moment().format("DD-MM-YYYY")}.xlsx`
  );
  return true;
};

export const parseEmailsList = (raw) => {
  const tokens = String(raw || "").split(/[,;\r\n]+/);
  const seen = new Set();
  const valid = [];
  const invalid = [];
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
  for (const t of tokens) {
    const clean = t.trim().toLowerCase();
    if (!clean) continue;
    if (!re.test(clean)) {
      if (!invalid.includes(clean)) invalid.push(clean);
      continue;
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      valid.push(clean);
    }
  }
  return { valid, invalid };
};
