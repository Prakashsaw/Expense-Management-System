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
