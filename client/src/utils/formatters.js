import moment from "moment";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * Format a numeric value as INR currency (e.g., ₹12,500 or ₹12,500.50).
 */
export const formatCurrency = (value, { decimals = false } = {}) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "₹0";
  return decimals ? inrFormatter.format(num) : inrCompactFormatter.format(num);
};

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/**
 * Format a numeric value as full USD currency (e.g., $11,126,724,774).
 */
export const formatUSD = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "$0";
  return usdFormatter.format(num);
};

/**
 * Format large numeric values in compact USD notation (K, M, B, T).
 * Example: 2079802608 -> "$2.08B", 12000000000 -> "$12B"
 */
export const formatCompactUSD = (value, maxDecimals = 2) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "$0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);

  const fmt = (n, suffix) => {
    const fixed = n.toFixed(maxDecimals).replace(/\.?0+$/, "");
    return `${sign}$${fixed}${suffix}`;
  };

  if (abs >= 1e12) return fmt(abs / 1e12, "T");
  if (abs >= 1e9) return fmt(abs / 1e9, "B");
  if (abs >= 1e6) return fmt(abs / 1e6, "M");
  if (abs >= 1e3) return fmt(abs / 1e3, "K");
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
};

/**
 * Safely compute percentage without returning NaN or Infinity.
 */
export const safePercent = (part, total, decimals = 0) => {
  const p = Number(part);
  const t = Number(total);
  if (!Number.isFinite(p) || !Number.isFinite(t) || t <= 0) {
    return 0;
  }
  const value = (p / t) * 100;
  return Number(Math.min(Math.max(value, 0), 100).toFixed(decimals));
};

/**
 * Format a date string or Date object safely.
 */
export const formatDate = (date, pattern = "YYYY-MM-DD") => {
  if (!date) return "-";
  const m = moment(date);
  return m.isValid() ? m.format(pattern) : "-";
};

/**
 * Human-readable relative due label for bill reminders.
 */
export const getRelativeDueLabel = (dueDate) => {
  if (!dueDate) return { text: "No due date", status: "default" };
  const today = moment().startOf("day");
  const due = moment(dueDate).startOf("day");
  const diff = due.diff(today, "days");

  if (diff < 0) {
    return {
      text: `${Math.abs(diff)} day${Math.abs(diff) === 1 ? "" : "s"} overdue`,
      status: "error",
    };
  }
  if (diff === 0) return { text: "Due today", status: "warning" };
  if (diff === 1) return { text: "Due tomorrow", status: "warning" };
  if (diff <= 7) return { text: `Due in ${diff} days`, status: "processing" };
  return { text: due.format("DD MMM YYYY"), status: "default" };
};
