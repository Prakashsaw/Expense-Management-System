import moment from "moment";

export const SUPPORTED_CURRENCIES = [
  { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", name: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
  { code: "AED", symbol: "AED ", name: "UAE Dirham", locale: "en-AE" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", locale: "en-SG" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", locale: "en-CA" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", locale: "en-AU" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", locale: "ja-JP" },
  { code: "CHF", symbol: "CHF ", name: "Swiss Franc", locale: "de-CH" },
];

const CURRENCY_META_MAP = SUPPORTED_CURRENCIES.reduce((acc, c) => {
  acc[c.code] = c;
  return acc;
}, {});

const FALLBACK_RATES_FROM_INR = {
  INR: 1,
  USD: 0.0119,
  EUR: 0.011,
  GBP: 0.0094,
  AED: 0.0437,
  SGD: 0.016,
  CAD: 0.0166,
  AUD: 0.0183,
  JPY: 1.82,
  CHF: 0.0105,
};

// Live module-level preferences updated immediately by CurrencyContext
let globalPrefs = {
  currency: "INR",
  numberFormat: "indian", // "indian" (Lakhs/Crores) | "international" (K/M/B)
  fxRates: { ...FALLBACK_RATES_FROM_INR },
};

// Hydrate from localStorage synchronously so first paint uses the user's chosen currency
try {
  const saved = JSON.parse(localStorage.getItem("expensepro_currency_prefs") || "null");
  if (saved) {
    if (saved.preferredCurrency && CURRENCY_META_MAP[saved.preferredCurrency]) {
      globalPrefs.currency = saved.preferredCurrency;
    }
    if (saved.numberFormat === "indian" || saved.numberFormat === "international") {
      globalPrefs.numberFormat = saved.numberFormat;
    }
    if (saved.fxRates && typeof saved.fxRates === "object") {
      globalPrefs.fxRates = { ...FALLBACK_RATES_FROM_INR, ...saved.fxRates };
    }
  }
} catch {
  // Ignore storage errors
}

export const setGlobalCurrencyPrefs = ({ currency, numberFormat, fxRates }) => {
  if (currency && CURRENCY_META_MAP[currency]) {
    globalPrefs.currency = currency;
  }
  if (numberFormat === "indian" || numberFormat === "international") {
    globalPrefs.numberFormat = numberFormat;
  }
  if (fxRates && typeof fxRates === "object") {
    globalPrefs.fxRates = { ...FALLBACK_RATES_FROM_INR, ...fxRates };
  }
};

export const getGlobalCurrencyPrefs = () => ({ ...globalPrefs });

export const getCurrencyMeta = (code = "INR") =>
  CURRENCY_META_MAP[String(code).toUpperCase()] || CURRENCY_META_MAP.INR;

export const getActiveCurrencyCode = () => globalPrefs.currency || "INR";

export const getActiveCurrencySymbol = (code = globalPrefs.currency) =>
  getCurrencyMeta(code).symbol.trim();

export const getFxRateFromInr = (
  targetCode = globalPrefs.currency,
  rates = globalPrefs.fxRates
) => {
  const code = String(targetCode || "INR").toUpperCase();
  if (code === "INR") return 1;
  const rate = Number(rates?.[code] ?? FALLBACK_RATES_FROM_INR[code] ?? 1);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
};

/**
 * Converts an INR ledger amount into the user's preferred display currency using cached ECB rates.
 */
export const convertFromInr = (value, targetCode = globalPrefs.currency, rates = globalPrefs.fxRates) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const code = String(targetCode || "INR").toUpperCase();
  if (code === "INR") return num;
  return num * getFxRateFromInr(code, rates);
};

/**
 * Converts a display-currency amount back into INR ledger base currency using cached ECB rates.
 */
export const convertToInr = (value, fromCode = globalPrefs.currency, rates = globalPrefs.fxRates) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const code = String(fromCode || "INR").toUpperCase();
  if (code === "INR") return Math.round((num + Number.EPSILON) * 100) / 100;
  const rate = getFxRateFromInr(code, rates);
  return Math.round(((num / rate) + Number.EPSILON) * 100) / 100;
};

/**
 * Rounds an INR ledger amount into the active display currency for Edit form inputs.
 */
export const toInputAmount = (
  inrValue,
  targetCode = globalPrefs.currency,
  rates = globalPrefs.fxRates
) => {
  const num = Number(inrValue);
  if (!Number.isFinite(num)) return 0;
  const code = String(targetCode || "INR").toUpperCase();
  const converted = convertFromInr(num, code, rates);
  if (code === "JPY") return Math.round(converted);
  return Math.round((converted + Number.EPSILON) * 100) / 100;
};

/**
 * Converts a user-entered form amount from the active display currency back to INR for storage.
 */
export const fromInputAmount = (
  displayValue,
  fromCode = globalPrefs.currency,
  rates = globalPrefs.fxRates
) => convertToInr(displayValue, fromCode, rates);

/**
 * Safe universal parser for Ant Design InputNumber across all currency symbols.
 */
export const parseCurrencyInput = (value) =>
  String(value ?? "").replace(/[^\d.-]/g, "");

/**
 * Formats a numeric value using the user's preferred display currency AND numbering style
 * (Indian: ₹12,34,567 vs International: $1,234,567).
 * Pass `{ currency: "INR", raw: true }` whenever displaying an un-converted fixed value.
 */
export const formatCurrency = (
  value,
  { decimals = false, currency = null, numberFormat = null, raw = false } = {}
) => {
  const numInput = Number(value);
  if (!Number.isFinite(numInput)) {
    const meta = getCurrencyMeta(currency || globalPrefs.currency);
    return `${meta.symbol}0`;
  }

  const targetCurrency = currency && CURRENCY_META_MAP[currency] ? currency : globalPrefs.currency;
  const formatStyle =
    numberFormat === "indian" || numberFormat === "international"
      ? numberFormat
      : globalPrefs.numberFormat;

  const displayNum = raw ? numInput : convertFromInr(numInput, targetCurrency);
  const meta = getCurrencyMeta(targetCurrency);
  const locale = formatStyle === "indian" ? "en-IN" : "en-US";
  const maxFrac = targetCurrency === "JPY" ? 0 : decimals || targetCurrency !== "INR" ? 2 : 0;
  const minFrac =
    targetCurrency === "JPY"
      ? 0
      : decimals || (targetCurrency !== "INR" && Math.abs(displayNum % 1) > 0.0001)
      ? 2
      : 0;

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: targetCurrency,
      maximumFractionDigits: maxFrac,
      minimumFractionDigits: minFrac,
    }).format(displayNum);
  } catch {
    return `${meta.symbol}${displayNum.toFixed(maxFrac)}`;
  }
};

/**
 * Formats large values in compact Indian (K / L / Cr) OR International (K / M / B / T) notation.
 */
export const formatCompactCurrency = (
  value,
  { currency = null, numberFormat = null, raw = false, maxDecimals = 2 } = {}
) => {
  const numInput = Number(value);
  const targetCurrency = currency && CURRENCY_META_MAP[currency] ? currency : globalPrefs.currency;
  const formatStyle =
    numberFormat === "indian" || numberFormat === "international"
      ? numberFormat
      : globalPrefs.numberFormat;
  const meta = getCurrencyMeta(targetCurrency);

  if (!Number.isFinite(numInput)) return `${meta.symbol}0`;

  const val = raw ? numInput : convertFromInr(numInput, targetCurrency);
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);

  const fmt = (n, suffix) => {
    const fixed = n.toFixed(maxDecimals).replace(/\.?0+$/, "");
    return `${sign}${meta.symbol}${fixed}${suffix}`;
  };

  if (formatStyle === "indian") {
    if (abs >= 1e7) return fmt(abs / 1e7, "Cr");
    if (abs >= 1e5) return fmt(abs / 1e5, "L");
    if (abs >= 1e3) return fmt(abs / 1e3, "K");
    return `${sign}${meta.symbol}${Math.round(abs).toLocaleString("en-IN")}`;
  }

  if (abs >= 1e12) return fmt(abs / 1e12, "T");
  if (abs >= 1e9) return fmt(abs / 1e9, "B");
  if (abs >= 1e6) return fmt(abs / 1e6, "M");
  if (abs >= 1e3) return fmt(abs / 1e3, "K");
  return `${sign}${meta.symbol}${Math.round(abs).toLocaleString("en-US")}`;
};

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/**
 * Format a numeric value as full USD currency (Admin Console — unchanged).
 */
export const formatUSD = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "$0";
  return usdFormatter.format(num);
};

/**
 * Format large numeric values in compact USD notation (K, M, B, T) (Admin Console — unchanged).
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
